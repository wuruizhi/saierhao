const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const fs = require('fs');
const path = require('path');

// Load story quests data
const storyQuestsData = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/story_quests.json'), 'utf8'));
const mapsData = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/maps.json'), 'utf8'));

function createQuestRouter(db) {
  const router = express.Router();

  // Helper to get player_id from req.userId
  const getPlayerId = (userId) => {
    const player = db.prepare('SELECT id FROM players WHERE user_id = ?').get(userId);
    return player ? player.id : null;
  };

  const enrichQuest = (q) => {
    if (!q) return q;
    let targetSceneIndex = 0;
    const planetData = storyQuestsData.planets[q.planet_id];
    if (planetData) {
      const stepDef = planetData.steps.find(s => s.step === q.quest_step);
      if (stepDef) {
        let planetMap = null;
        for (const g of (mapsData.galaxies || [])) {
          const found = g.planets.find(m => m.id == q.planet_id);
          if (found) { planetMap = found; break; }
        }
        if (planetMap && planetMap.scenes) {
          if (stepDef.type === 'npc_talk' && stepDef.targetId) {
            const sceneIdx = planetMap.scenes.findIndex(sc => 
              (sc.npcs || []).some(npc => npc.id === stepDef.targetId)
            );
            if (sceneIdx !== -1) targetSceneIndex = sceneIdx;
          } else if (stepDef.type === 'boss_battle') {
            const sceneIdx = planetMap.scenes.findIndex(sc => sc.boss !== undefined && sc.boss !== null);
            if (sceneIdx !== -1) targetSceneIndex = sceneIdx;
          }
        }
      }
    }
    return { ...q, targetSceneIndex };
  };

  // Get current story quests progress
  router.get('/story', authMiddleware, (req, res) => {
    try {
      const playerId = getPlayerId(req.userId);
      if (!playerId) return res.status(404).json({ error: 'Player not found' });

      const stmt = db.prepare('SELECT * FROM player_story_quests WHERE player_id = ?');
      const quests = stmt.all(playerId).map(enrichQuest);
      res.json({ quests, storyData: storyQuestsData.planets });
    } catch (err) {
      console.error('Get story quests error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Start or advance a story quest
  router.post('/story/advance', authMiddleware, (req, res) => {
    try {
      const playerId = getPlayerId(req.userId);
      if (!playerId) return res.status(404).json({ error: 'Player not found' });

      const { planetId } = req.body;
      const planetData = storyQuestsData.planets[planetId];
      if (!planetData) {
        return res.status(400).json({ error: 'Invalid planet ID' });
      }

      // Check current progress
      const stmt = db.prepare('SELECT * FROM player_story_quests WHERE player_id = ? AND planet_id = ?');
      let quest = stmt.get(playerId, planetId);

      if (!quest) {
        // Start the first step
        const insertStmt = db.prepare('INSERT INTO player_story_quests (player_id, planet_id, quest_step, progress, status) VALUES (?, ?, 0, 0, \'active\')');
        insertStmt.run(playerId, planetId);
        
        const createdQuest = db.prepare('SELECT * FROM player_story_quests WHERE player_id = ? AND planet_id = ?').get(playerId, planetId);
        return res.json({ success: true, message: 'Quest started', step: 0, quest: enrichQuest(createdQuest) });
      }

      const currentStepDef = planetData.steps.find(s => s.step === quest.quest_step);
      if (!currentStepDef) {
        return res.status(400).json({ error: 'Quest already fully completed or invalid' });
      }

      if (quest.status === 'completed') {
        return res.status(400).json({ error: 'This planet quest is already completed.' });
      }

      // If this is a dialogue or npc_talk step, advancing it means we completed the dialogue.
      if (currentStepDef.type === 'dialogue' || currentStepDef.type === 'npc_talk') {
        // Grant rewards for this step
        if (currentStepDef.rewards) {
          if (currentStepDef.rewards.money) {
            db.prepare('UPDATE players SET money = money + ? WHERE id = ?').run(currentStepDef.rewards.money, playerId);
          }
          if (currentStepDef.rewards.exp) {
            // Give exp to lead pet
            const leadPet = db.prepare('SELECT id FROM player_pets WHERE player_id = ? AND in_team = 1 ORDER BY team_order ASC LIMIT 1').get(playerId);
            if (leadPet) {
              db.prepare('UPDATE player_pets SET exp = exp + ? WHERE id = ?').run(currentStepDef.rewards.exp, leadPet.id);
            }
          }
        }

        const nextStep = quest.quest_step + 1;
        const nextStepDef = planetData.steps.find(s => s.step === nextStep);
        
        if (nextStepDef) {
          db.prepare('UPDATE player_story_quests SET quest_step = ?, progress = 0 WHERE player_id = ? AND planet_id = ?').run(nextStep, playerId, planetId);
        } else {
          db.prepare('UPDATE player_story_quests SET status = \'completed\' WHERE player_id = ? AND planet_id = ?').run(playerId, planetId);
        }
      }

      // Return fresh quest data
      const updatedQuest = db.prepare('SELECT * FROM player_story_quests WHERE player_id = ? AND planet_id = ?').get(playerId, planetId);
      res.json({ success: true, quest: enrichQuest(updatedQuest), rewards: currentStepDef.rewards || null });

    } catch (err) {
      console.error('Advance story quest error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Abandon story quest progress on a planet
  router.post('/story/abandon', authMiddleware, (req, res) => {
    try {
      const playerId = getPlayerId(req.userId);
      if (!playerId) return res.status(404).json({ error: 'Player not found' });

      const { planetId } = req.body;
      if (!planetId) {
        return res.status(400).json({ error: 'Planet ID required' });
      }

      // Delete the quest progress from the database
      const stmt = db.prepare('DELETE FROM player_story_quests WHERE player_id = ? AND planet_id = ?');
      stmt.run(playerId, planetId);

      res.json({ success: true, message: 'Quest abandoned successfully.' });
    } catch (err) {
      console.error('Abandon story quest error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

module.exports = createQuestRouter;
