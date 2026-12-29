// ===== EXPLORATION ENGINE & INTERACTIVE ENTITIES (explore.js) =====
(function() {
  
  // 1. Edge Teleportation Checker
  setInterval(() => {
    if (!window.currentMapId || window.currentSceneIndex === undefined || window.currentSceneIndex === null || !window.playerMoving || !window.playerPos) return;
    
    const mapId = window.currentMapId;
    const currentIdx = window.currentSceneIndex;
    const x = window.playerPos.x;
    
    // Left edge transition (x <= 6%)
    if (x <= 6) {
      if (currentIdx > 0) {
        console.log("[Edge Teleport] Left edge triggered");
        if (window.playerMoveAnim) cancelAnimationFrame(window.playerMoveAnim);
        window.playerMoving = false;
        window.enterScene3D(mapId, currentIdx - 1, { x: 88, y: 80 });
      }
    }
    // Right edge transition (x >= 94%)
    else if (x >= 94) {
      API.getMaps().then(({ galaxies = [] }) => {
        let map = null;
        for (const g of galaxies) { map = (g.planets || []).find(m => m.id === mapId); if (map) break; }
        if (map && map.scenes && currentIdx < map.scenes.length - 1) {
          console.log("[Edge Teleport] Right edge triggered");
          if (window.playerMoveAnim) cancelAnimationFrame(window.playerMoveAnim);
          window.playerMoving = false;
          window.enterScene3D(mapId, currentIdx + 1, { x: 12, y: 80 });
        }
      }).catch(e => {});
    }
  }, 150);

  // 2. Wrap enterScene3D to render interactive entities and add boss effect
  const origEnterScene3D = window.enterScene3D;
  window.enterScene3D = async function(mapId, sceneIndex, spawnPos) {
    // Check transition blockages
    if (!checkTransitAllowed(mapId, window.currentSceneIndex, sceneIndex)) {
      // Reposition player slightly back so they don't loop trigger
      if (window.playerAvatar) {
        if (window.playerPos.x <= 15) window.playerPos.x = 20;
        if (window.playerPos.x >= 85) window.playerPos.x = 80;
        window.playerAvatar.style.left = window.playerPos.x + '%';
      }
      return;
    }
    
    await origEnterScene3D(mapId, sceneIndex, spawnPos);
    
    // Draw entities & boss glow
    renderSceneEntities();
    addBossSummonCircles();
  };

  // 3. Dialogue helper for entities
  function showDialogue(name, text, spriteUrl = null, cb = null, actions = null) {
    if (window.showDialogue) {
      window.showDialogue(name, text, spriteUrl, cb, actions);
    } else {
      alert(`[${name}] ${text}`);
      if (cb) cb();
    }
  }

  // 4. Transit rules (gas mask, dynamite, conch)
  function checkTransitAllowed(mapId, fromIdx, toIdx) {
    if (!window.QuestSystem) return true; // QuestSystem not loaded yet, allow transit
    const stage = window.QuestSystem.stage;
    
    // Planet 1 (火山星): Scene 0 -> 1 blocked by rocks
    if (mapId === 1 && fromIdx === 0 && toIdx === 1 && stage < 2) {
      toast("⚠️ 前方通道被巨大落石堵死，请使用动力炸药清除！", "error");
      return false;
    }
    
    // Planet 2 (海洋星): Scene 0 -> 1 blocked by magic wave
    if (mapId === 2 && fromIdx === 0 && toIdx === 1 && stage < 3) {
      toast("⚠️ 海浪结界波涛汹涌，需要使用[奇异海螺]平息浪潮！", "error");
      return false;
    }

    // Planet 13 (毒瘴星): Scene 1 -> 2 blocked by poison mist
    if (mapId === 13 && fromIdx === 1 && toIdx === 2 && !window.QuestSystem.hasMaterial('gas_mask', 1)) {
      toast("⚠️ 万毒之渊毒雾弥漫，防毒面罩尚未装备，你被剧毒气流击退了！", "error");
      return false;
    }

    return true;
  }

  // 5. Boss Fight constraints
  const origStartSceneBattle = window.startSceneBattle;
  window.startSceneBattle = async function(spawnId) {
    let isBoss = false;
    if (spawnId === 'quest_boss') {
      isBoss = true;
    } else {
      const petEl = document.querySelector(`.scene-pet[data-spawn-id="${spawnId}"]`);
      if (petEl && petEl.classList.contains('scene-boss')) {
        isBoss = true;
      }
    }

    if (isBoss && window.QuestSystem) {
      const mapId = window.currentMapId;
      const stage = window.QuestSystem.stage;

      if (mapId === 1 && stage < 2) {
        toast("⚠️ 核心岩浆汹涌，请先炸开[火山落石]！", "error"); return;
      }
      if (mapId === 2 && stage < 3) {
        toast("⚠️ 奇遇结界仍未解除，请先在浅海寻找[奇异海螺]！", "error"); return;
      }
      if (mapId === 3 && stage < 4) {
        toast("⚠️ 结界未解，请先调整三根[三色神柱]全部为【绿色】！", "error"); return;
      }
      if (mapId === 4 && stage < 5) {
        toast("⚠️ 雷暴狂暴，请先在[避雷插槽]安置避雷针！", "error"); return;
      }
      if (mapId === 9 && stage < 8) {
        toast("⚠️ 量子核心屏障未解除，请激活合金要塞的[双生核心]！", "error"); return;
      }
      if (mapId === 10 && stage < 7) {
        toast("⚠️ 猩红领主熔岩狂暴，请先使用[冰霜冷却剂]冷却核心炉！", "error"); return;
      }
      if (mapId === 13 && stage < 6) {
        toast("⚠️ 剧毒雾气遮蔽了视线，请装备[防毒面罩]！", "error"); return;
      }
    }

    await origStartSceneBattle(spawnId);
  };

  // 6. Draw interactive entities
  window.pillarStates = window.pillarStates || ['Red', 'Blue', 'Red'];
  window.leftCoreActive = window.leftCoreActive || false;
  window.rightCoreActive = window.rightCoreActive || false;

  function renderSceneEntities() {
    const vp = document.getElementById('scene-viewport');
    if (!vp) return;
    
    // Clear old entities
    vp.querySelectorAll('.scene-quest-entity').forEach(el => el.remove());
    
    const mapId = window.currentMapId;
    const sceneIdx = window.currentSceneIndex;
    if (!window.QuestSystem) return;
    const stage = window.QuestSystem.stage;
    
    // 1) Volcanic Rocks on Planet 1, Scene 0
    if (mapId === 1 && sceneIdx === 0 && stage === 1) {
      createEntity(vp, "火山落石", "🪨", 80, 50, () => {
        walkToInteract(80, 50, () => {
          if (window.QuestSystem.hasMaterial('dynamite', 1)) {
            showDialogue("火山落石", "一块巨大的落石挡在通道中央。你想使用[动力炸药]将它炸开吗？", null, null, [
              {
                text: "使用动力炸药爆破",
                cb: () => {
                  window.QuestSystem.consumeMaterial('dynamite', 1);
                  playExplosionAnimation(80, 50, () => {
                    window.QuestSystem.advanceStage();
                    renderSceneEntities();
                    showDialogue("任务系统", "轰隆隆！巨大的落石被成功炸飞，前往烈焰峡谷的道路开启了！");
                  });
                }
              },
              { text: "暂时离开" }
            ]);
          } else {
            showDialogue("火山落石", "巨石非常坚硬，必须使用[动力炸药]爆破才能清除。可以在任务面板联系雷蒙教官合成炸药。");
          }
        });
      });
    }
    
    // 2) Mysterious Conch on Planet 2, Scene 0
    if (mapId === 2 && sceneIdx === 0 && stage === 2) {
      createEntity(vp, "奇异海螺", "🐚", 35, 72, () => {
        walkToInteract(35, 72, () => {
          window.QuestSystem.addMaterial('conch', 1);
          window.QuestSystem.advanceStage();
          renderSceneEntities();
          showDialogue("奇异海螺", "你捡到了奇异海螺！海螺散发出温润的极光，潮汐声让远方的海浪结界慢慢平静了。");
        });
      });
    }
    
    // 3) Three-color Pillars on Planet 3, Scene 1
    if (mapId === 3 && sceneIdx === 1 && stage === 3) {
      const colors = { 'Red': '🔴 红色', 'Blue': '🔵 蓝色', 'Green': '🟢 绿色' };
      const nextColors = { 'Red': 'Blue', 'Blue': 'Green', 'Green': 'Red' };
      
      for (let i = 0; i < 3; i++) {
        const xPos = 28 + i * 22;
        const curCol = window.pillarStates[i];
        
        createEntity(vp, `三色神柱 ${i+1}\n(${colors[curCol]})`, "⛩️", xPos, 40, () => {
          walkToInteract(xPos, 40, () => {
            window.pillarStates[i] = nextColors[curCol];
            renderSceneEntities();
            
            // Check win condition
            if (window.pillarStates[0] === 'Green' && window.pillarStates[1] === 'Green' && window.pillarStates[2] === 'Green') {
              playGlowAnimation(() => {
                window.QuestSystem.advanceStage();
                renderSceneEntities();
                showDialogue("三色神柱", "嗡——三根神柱同时共鸣，发出绿色的极光束！古树之心的防御盾解除了！");
              });
            }
          });
        });
      }
    }
    
    // 4) Lightning Rod Socket on Planet 4, Scene 1
    if (mapId === 4 && sceneIdx === 1 && stage === 4) {
      createEntity(vp, "避雷插槽", "🔌", 50, 35, () => {
        walkToInteract(50, 35, () => {
          if (window.QuestSystem.hasMaterial('lightning_rod', 1)) {
            showDialogue("避雷插槽", "这处古老的电磁接收底座空着，需要插入避雷针导流雷电。", null, null, [
              {
                text: "安放避雷针",
                cb: () => {
                  window.QuestSystem.consumeMaterial('lightning_rod', 1);
                  playLightningAnimation(() => {
                    window.QuestSystem.advanceStage();
                    renderSceneEntities();
                    showDialogue("避雷插槽", "咔嚓！避雷针成功固定，疯狂的电流瞬间被吸入地下！通往雷神殿堂的安全通道已建立！");
                  });
                }
              },
              { text: "离开" }
            ]);
          } else {
            showDialogue("避雷插槽", "空中雷霆滚滚。你需要一根[避雷针]引流电流。可以收集铁矿石联系肖恩博士制作。");
          }
        });
      });
    }

    // 5) Lava Furnace on Planet 10, Scene 1
    if (mapId === 10 && sceneIdx === 1 && stage === 6) {
      createEntity(vp, "熔岩核心炉", "🔥", 60, 55, () => {
        walkToInteract(60, 55, () => {
          if (window.QuestSystem.hasMaterial('frost_coolant', 1)) {
            showDialogue("熔岩核心炉", "核心炉极度炽热，滚烫的烈焰封锁了去路。是否注入冰霜冷却剂降温？", null, null, [
              {
                text: "使用冰霜冷却剂",
                cb: () => {
                  window.QuestSystem.consumeMaterial('frost_coolant', 1);
                  playFreezeAnimation(() => {
                    window.QuestSystem.advanceStage();
                    renderSceneEntities();
                    showDialogue("核心熔炉", "嗤——！急剧降温的冷气喷发，猩红炉心的岩浆开始凝固，空气温度迅速恢复正常！");
                  });
                }
              },
              { text: "离开" }
            ]);
          } else {
            showDialogue("熔岩核心炉", "核心炉正散发出致命的热浪！需要使用[冰霜冷却剂]进行降温。去联系肖恩制作吧。");
          }
        });
      });
    }

    // 6) Twin Cores on Planet 9, Scene 1
    if (mapId === 9 && sceneIdx === 1 && stage === 7) {
      const leftIcon = window.leftCoreActive ? "🟢" : "🎛️";
      const rightIcon = window.rightCoreActive ? "🟢" : "🎛️";
      
      createEntity(vp, `双生核心 (左)\n[${window.leftCoreActive?'已激活':'关闭'}]`, leftIcon, 20, 45, () => {
        walkToInteract(20, 45, () => {
          window.leftCoreActive = !window.leftCoreActive;
          renderSceneEntities();
          checkTwinCoresWin();
        });
      });

      createEntity(vp, `双生核心 (右)\n[${window.rightCoreActive?'已激活':'关闭'}]`, rightIcon, 80, 45, () => {
        walkToInteract(80, 45, () => {
          window.rightCoreActive = !window.rightCoreActive;
          renderSceneEntities();
          checkTwinCoresWin();
        });
      });
    }
  }

  function checkTwinCoresWin() {
    if (window.leftCoreActive && window.rightCoreActive) {
      playLightningAnimation(() => {
        window.QuestSystem.advanceStage();
        renderSceneEntities();
        showDialogue("量子屏障", "滴——双生电磁谐振成功！中枢主脑的力场发生器被彻底瘫痪，能量罩消散了！");
      });
    }
  }

  window.renderSceneEntities = renderSceneEntities;

  // 7. Create Entity Node helper
  function createEntity(vp, name, icon, x, y, clickCb) {
    const el = document.createElement('div');
    el.className = 'scene-quest-entity';
    el.style.left = x + '%';
    el.style.top = y + '%';
    
    el.innerHTML = `
      <div class="quest-entity-icon">${icon}</div>
      <div class="quest-entity-label">${name.replace('\n', '<br>')}</div>
    `;
    
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      clickCb();
    });
    el.addEventListener('touchstart', (e) => {
      e.stopPropagation();
      e.preventDefault();
      clickCb();
    }, { passive: false });
    
    vp.appendChild(el);
  }

  function walkToInteract(targetX, targetY, callback) {
    const offsetX = targetX + (window.playerPos.x < targetX ? -6 : 6);
    const offsetY = targetY + 2;
    if (window.movePlayerTo) {
      window.movePlayerTo(offsetX, offsetY, () => {
        const dist = Math.sqrt((window.playerPos.x - targetX)**2 + (window.playerPos.y - targetY)**2);
        if (dist < 15) {
          callback();
        }
      });
    } else {
      callback();
    }
  }

  // 8. Visual Effects (Animations)
  function playExplosionAnimation(x, y, cb) {
    const vp = document.getElementById('scene-viewport');
    vp.style.animation = 'shake 0.5s ease';
    setTimeout(() => { vp.style.animation = ''; }, 500);
    
    // Spawn explosion sparkles
    for (let i = 0; i < 5; i++) {
      const spark = document.createElement('div');
      spark.className = 'fight-spark';
      spark.textContent = '💥';
      spark.style.left = (x + (Math.random()-0.5)*15) + '%';
      spark.style.top = (y + (Math.random()-0.5)*15) + '%';
      vp.appendChild(spark);
      setTimeout(() => spark.remove(), 800);
    }
    setTimeout(cb, 1000);
  }

  function playGlowAnimation(cb) {
    const vp = document.getElementById('scene-viewport');
    const overlay = document.createElement('div');
    overlay.style.position = 'absolute';
    overlay.style.inset = '0';
    overlay.style.background = 'rgba(0, 245, 212, 0.4)';
    overlay.style.zIndex = '30';
    overlay.style.pointerEvents = 'none';
    overlay.style.transition = 'opacity 0.6s';
    vp.appendChild(overlay);
    setTimeout(() => { overlay.style.opacity = '0'; }, 100);
    setTimeout(() => { overlay.remove(); cb(); }, 600);
  }

  function playLightningAnimation(cb) {
    const vp = document.getElementById('scene-viewport');
    const overlay = document.createElement('div');
    overlay.style.position = 'absolute';
    overlay.style.inset = '0';
    overlay.style.background = '#fff';
    overlay.style.zIndex = '30';
    overlay.style.pointerEvents = 'none';
    overlay.style.opacity = '0.9';
    vp.appendChild(overlay);
    
    setTimeout(() => { overlay.style.opacity = '0'; }, 150);
    setTimeout(() => { overlay.style.opacity = '0.7'; }, 250);
    setTimeout(() => { overlay.style.opacity = '0'; }, 400);
    setTimeout(() => { overlay.remove(); cb(); }, 600);
  }

  function playFreezeAnimation(cb) {
    const vp = document.getElementById('scene-viewport');
    const overlay = document.createElement('div');
    overlay.style.position = 'absolute';
    overlay.style.inset = '0';
    overlay.style.background = 'rgba(59, 130, 246, 0.4)';
    overlay.style.zIndex = '30';
    overlay.style.pointerEvents = 'none';
    overlay.style.transition = 'opacity 0.8s';
    vp.appendChild(overlay);
    setTimeout(() => { overlay.style.opacity = '0'; }, 100);
    setTimeout(() => { overlay.remove(); cb(); }, 800);
  }

  // 9. Boss summon circle
  function addBossSummonCircles() {
    const boss = document.querySelector('.scene-boss');
    if (boss && !boss.querySelector('.boss-summon-ring')) {
      const ring = document.createElement('div');
      ring.className = 'boss-summon-ring';
      boss.appendChild(ring);
    }
  }
  window.addBossSummonCircles = addBossSummonCircles;

  // 10. Random Pet Clash Logic
  setInterval(() => {
    if (!window.currentMapId || window.currentSceneIndex === undefined || window.currentSceneIndex === null) return;
    const pets = Array.from(document.querySelectorAll('.scene-pet'));
    if (pets.length < 2) return;
    
    const now = Date.now();
    
    for (let i = 0; i < pets.length; i++) {
      for (let j = i + 1; j < pets.length; j++) {
        const p1 = pets[i];
        const p2 = pets[j];
        
        if (p1.classList.contains('scene-boss') || p2.classList.contains('scene-boss')) continue;
        
        const lastFight1 = parseInt(p1.dataset.lastFight || '0', 10);
        const lastFight2 = parseInt(p2.dataset.lastFight || '0', 10);
        if (now - lastFight1 < 12000 || now - lastFight2 < 12000) continue;
        
        const x1 = parseFloat(p1.style.left);
        const y1 = parseFloat(p1.style.top);
        const x2 = parseFloat(p2.style.left);
        const y2 = parseFloat(p2.style.top);
        
        const dist = Math.sqrt((x1 - x2)**2 + (y1 - y2)**2);
        if (dist < 5.5) { // Close enough to start a fight!
          p1.dataset.lastFight = now;
          p2.dataset.lastFight = now;
          
          triggerPetClash(p1, p2, (x1 + x2)/2, (y1 + y2)/2);
        }
      }
    }
  }, 600);

  function triggerPetClash(p1, p2, midX, midY) {
    const vp = document.getElementById('scene-viewport');
    if (!vp) return;
    
    // Play spark animation
    const spark = document.createElement('div');
    spark.className = 'fight-spark';
    spark.textContent = '💥';
    spark.style.left = midX + '%';
    spark.style.top = midY + '%';
    vp.appendChild(spark);
    
    // Add bounce animations to pets
    p1.style.transform = 'translateY(-10px) scale(1.1)';
    p2.style.transform = 'translateY(-10px) scale(1.1)';
    
    // Chat dialogues
    const p1Name = p1.dataset.petName || '野外精灵';
    const p2Name = p2.dataset.petName || '野外精灵';
    
    const lines = [
      ["吃我一记铁头功！", "哼，看我的神光惩戒！"],
      ["你撞到我了，尝尝雷电！", "水流喷射，怕你不成！"],
      ["闪开！别挡道！", "打就打，树叶狂风！"],
      ["尝尝火焰的威力！", "狂风守护，毫无效果！"]
    ];
    const pickedLines = lines[Math.floor(Math.random() * lines.length)];
    
    showPetBubble(p1, pickedLines[0]);
    setTimeout(() => showPetBubble(p2, pickedLines[1]), 400);

    setTimeout(() => {
      p1.style.transform = '';
      p2.style.transform = '';
      spark.remove();
    }, 1200);
  }

  function showPetBubble(petEl, text) {
    const bubble = document.createElement('div');
    bubble.className = 'scene-chat-bubble';
    bubble.textContent = text;
    bubble.style.left = '50%';
    bubble.style.top = '-20px';
    petEl.appendChild(bubble);
    setTimeout(() => bubble.remove(), 2000);
  }

})();
