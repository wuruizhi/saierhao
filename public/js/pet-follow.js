// ===== PET COMPANION FOLLOWING SYSTEM (pet-follow.js) =====
// Your lead team pet follows you in the exploration scene with
// trailing movement, idle animations, scene emotes, and click interaction.
(function () {
  'use strict';

  // ── CSS ──────────────────────────────────────────────────────
  const style = document.createElement('style');
  style.textContent = `
    /* Follow-pet container */
    .follow-pet {
      position: absolute;
      z-index: 9;
      pointer-events: auto;
      cursor: pointer;
      transition: left 0.35s cubic-bezier(.4,0,.2,1), top 0.35s cubic-bezier(.4,0,.2,1);
      filter: drop-shadow(0 2px 6px rgba(0,0,0,.45));
    }
    .follow-pet .pet-3d-container { position: relative; }
    .follow-pet .scene-pet-sprite { display: flex; align-items: flex-end; justify-content: center; }
    .follow-pet .pet-ground-shadow {
      width: 36px; height: 8px; margin: -2px auto 0;
      background: radial-gradient(ellipse, rgba(0,0,0,.35) 0%, transparent 70%);
      border-radius: 50%;
    }

    /* Idle bobbing */
    .follow-pet.idle .pet-3d-container {
      animation: follow-bob 2.4s ease-in-out infinite;
    }
    @keyframes follow-bob {
      0%, 100% { transform: translateY(0); }
      50%      { transform: translateY(-6px); }
    }

    /* Walking bounce */
    .follow-pet.walking .pet-3d-container {
      animation: follow-walk 0.35s ease-in-out infinite alternate;
    }
    @keyframes follow-walk {
      0%   { transform: translateY(0) rotate(-3deg); }
      100% { transform: translateY(-4px) rotate(3deg); }
    }

    /* Name / level tag */
    .follow-pet-tag {
      text-align: center;
      font-size: 10px;
      font-weight: 700;
      color: var(--neon-cyan);
      text-shadow: 0 1px 3px rgba(0,0,0,.7);
      margin-top: 2px;
      white-space: nowrap;
      pointer-events: none;
    }

    /* Mood emote bubble */
    .follow-emote {
      position: absolute;
      top: -22px;
      left: 50%;
      transform: translateX(-50%);
      font-size: 18px;
      animation: emote-pop 2.2s ease-out forwards;
      pointer-events: none;
      z-index: 12;
    }
    @keyframes emote-pop {
      0%   { opacity: 0; transform: translate(-50%, 4px) scale(.5); }
      15%  { opacity: 1; transform: translate(-50%, -6px) scale(1.1); }
      25%  { transform: translate(-50%, -4px) scale(1); }
      80%  { opacity: 1; transform: translate(-50%, -4px) scale(1); }
      100% { opacity: 0; transform: translate(-50%, -14px) scale(.8); }
    }

    /* Info tooltip on click */
    .follow-pet-info {
      position: absolute;
      bottom: calc(100% + 8px);
      left: 50%;
      transform: translateX(-50%);
      background: rgba(8,12,38,.92);
      border: 1px solid var(--neon-cyan);
      border-radius: 10px;
      padding: 10px 14px;
      min-width: 160px;
      z-index: 30;
      pointer-events: auto;
      animation: info-slide .3s ease-out;
      box-shadow: 0 4px 20px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.08);
    }
    @keyframes info-slide {
      from { opacity: 0; transform: translate(-50%, 6px); }
      to   { opacity: 1; transform: translate(-50%, 0); }
    }
    .follow-pet-info .fpi-name {
      font-weight: 800; font-size: 14px; color: var(--neon-cyan);
      margin-bottom: 4px;
    }
    .follow-pet-info .fpi-row {
      font-size: 12px; color: var(--text-secondary);
      display: flex; justify-content: space-between; gap: 8px;
    }
    .follow-pet-info .fpi-row span:last-child { color: var(--text-primary); font-weight: 600; }
    .follow-pet-info .fpi-mood {
      margin-top: 6px; text-align: center; font-size: 20px;
    }
    .follow-pet-info .fpi-hint {
      margin-top: 4px; text-align: center; font-size: 11px; color: var(--text-dim);
    }

    /* Happiness bar */
    .follow-happiness-bar {
      width: 100%; height: 6px; border-radius: 3px;
      background: rgba(255,255,255,.1); margin-top: 6px; overflow: hidden;
    }
    .follow-happiness-fill {
      height: 100%; border-radius: 3px;
      background: linear-gradient(90deg, #f59e0b, #22c55e);
      transition: width .4s ease;
    }
  `;
  document.head.appendChild(style);

  // ── State ────────────────────────────────────────────────────
  let followPetEl = null;       // DOM element
  let followPetId = null;       // species pet_id (for sprite)
  let followPetData = null;     // { nickname, level, pet_id, current_hp, max_hp }
  let followPos = { x: 48, y: 82 };
  let happiness = 70;           // 0-100
  let lastEmoteTime = 0;
  let infoVisible = false;
  let trailHistory = [];        // ring-buffer of player positions for delay

  const TRAIL_DELAY = 12;       // frames of lag behind player (≈ 0.6s)
  const EMOTE_COOLDOWN = 12000; // ms between auto-emotes

  // Scene-themed emote sets
  const SCENE_EMOTES = {
    fire:     ['🔥','😰','💦','🥵'],
    water:    ['🫧','🐟','💧','🌊'],
    grass:    ['🌿','🍃','🌸','🦋'],
    electric: ['⚡','😬','💡','🔋'],
    dark:     ['👀','😨','🌑','💀'],
    neutral:  ['✨','😊','💫','🎵']
  };
  const HAPPY_EMOTES  = ['😊','❤️','🥰','✨','💖','🎶'];
  const PET_EMOTES    = ['❤️','💕','😻','🥰','✨'];

  // ── Core: create / update / remove ──────────────────────────
  function getPlayerFollowPetEl() { return followPetEl; }

  async function updatePlayerFollowPet(petId) {
    if (!petId && !followPetId) {
      // Try to load lead pet from team
      try {
        const data = await API.getTeam();
        if (data.team && data.team.length > 0) {
          const lead = data.team[0];
          followPetId = lead.pet_id;
          followPetData = lead;
        }
      } catch (e) { return; }
    } else if (petId) {
      followPetId = petId;
    }

    if (!followPetId) return;

    const vp = document.getElementById('scene-viewport');
    if (!vp) return;

    // Remove old
    removeFollowPet();

    // Create element
    followPetEl = document.createElement('div');
    followPetEl.className = 'follow-pet idle';
    followPetEl.id = 'follow-pet';

    const pet3d = document.createElement('div');
    pet3d.className = 'pet-3d-container';

    const spriteDiv = document.createElement('div');
    spriteDiv.className = 'scene-pet-sprite';
    renderPetSprite(spriteDiv, followPetId, 44);
    pet3d.appendChild(spriteDiv);

    const shadow = document.createElement('div');
    shadow.className = 'pet-ground-shadow';
    pet3d.appendChild(shadow);

    followPetEl.appendChild(pet3d);

    // Tag
    const tag = document.createElement('div');
    tag.className = 'follow-pet-tag';
    tag.textContent = followPetData
      ? `${followPetData.nickname} Lv.${followPetData.level}`
      : '我的伙伴';
    followPetEl.appendChild(tag);

    // Position near player
    followPos.x = (window.playerPos?.x || 50) - 3;
    followPos.y = (window.playerPos?.y || 80) + 2;
    followPetEl.style.left = followPos.x + '%';
    followPetEl.style.top = followPos.y + '%';

    // Click → show info
    followPetEl.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleInfo();
    });

    // Pet interaction (double-click → pet it)
    followPetEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      petThePet();
    });

    vp.appendChild(followPetEl);

    // Initialize trail buffer
    trailHistory = [];
    for (let i = 0; i < TRAIL_DELAY; i++) {
      trailHistory.push({ x: followPos.x, y: followPos.y });
    }

    // Save ID globally
    window.currentFollowPetId = followPetId;
  }

  function removeFollowPet() {
    if (followPetEl) {
      followPetEl.remove();
      followPetEl = null;
    }
    infoVisible = false;
  }

  // ── Trail-following animation loop ──────────────────────────
  // Runs at ~20 fps, reads player position, pushes to ring buffer,
  // and positions the follow-pet at the oldest buffered position.
  setInterval(() => {
    if (!followPetEl || !window.playerPos) return;

    const px = window.playerPos.x;
    const py = window.playerPos.y;

    // Push current player pos
    trailHistory.push({ x: px, y: py });
    if (trailHistory.length > TRAIL_DELAY) trailHistory.shift();

    // Read delayed position
    const delayed = trailHistory[0];
    const dx = delayed.x - followPos.x;
    const dy = delayed.y - followPos.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Only move if far enough
    if (dist > 1.5) {
      followPos.x += dx * 0.18;
      followPos.y += dy * 0.18;
      followPetEl.style.left = followPos.x + '%';
      followPetEl.style.top = followPos.y + '%';

      // Flip based on direction
      const container = followPetEl.querySelector('.pet-3d-container');
      if (container) {
        container.style.transform = dx < -0.5 ? 'scaleX(-1)' : '';
      }

      // Walking animation
      if (!followPetEl.classList.contains('walking')) {
        followPetEl.classList.remove('idle');
        followPetEl.classList.add('walking');
      }
    } else {
      // Idle
      if (!followPetEl.classList.contains('idle')) {
        followPetEl.classList.remove('walking');
        followPetEl.classList.add('idle');
      }
    }

    // Auto-emote timer
    const now = Date.now();
    if (now - lastEmoteTime > EMOTE_COOLDOWN) {
      lastEmoteTime = now;
      autoEmote();
    }
  }, 50);

  // ── Scene-aware auto-emotes ─────────────────────────────────
  function autoEmote() {
    if (!followPetEl) return;

    // Detect current scene theme
    const vp = document.getElementById('scene-viewport');
    const bg = vp?.style.background || '';
    let theme = 'neutral';
    for (const t of ['fire', 'water', 'grass', 'electric', 'dark']) {
      if (bg.includes(t)) { theme = t; break; }
    }

    const pool = SCENE_EMOTES[theme] || SCENE_EMOTES.neutral;
    const emote = pool[Math.floor(Math.random() * pool.length)];
    showEmote(emote);
  }

  function showEmote(emoji) {
    if (!followPetEl) return;
    // Remove old emotes
    followPetEl.querySelectorAll('.follow-emote').forEach(e => e.remove());

    const el = document.createElement('div');
    el.className = 'follow-emote';
    el.textContent = emoji;
    followPetEl.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  // ── Pet the pet (double-click) ──────────────────────────────
  function petThePet() {
    happiness = Math.min(100, happiness + 8);
    const emote = PET_EMOTES[Math.floor(Math.random() * PET_EMOTES.length)];
    showEmote(emote);

    // Bounce animation
    if (followPetEl) {
      followPetEl.style.transition = 'transform .15s ease';
      followPetEl.style.transform = 'scale(1.15)';
      setTimeout(() => {
        followPetEl.style.transform = '';
        setTimeout(() => { followPetEl.style.transition = ''; }, 150);
      }, 150);
    }

    toast(`${followPetData?.nickname || '伙伴'} 很开心！亲密度 +8 ❤️`);

    // Update info if visible
    if (infoVisible) renderInfo();
  }

  // ── Info tooltip ────────────────────────────────────────────
  function toggleInfo() {
    if (infoVisible) {
      followPetEl?.querySelector('.follow-pet-info')?.remove();
      infoVisible = false;
    } else {
      renderInfo();
      infoVisible = true;
    }
  }

  function renderInfo() {
    if (!followPetEl) return;
    followPetEl.querySelector('.follow-pet-info')?.remove();

    const d = followPetData || {};
    const moodEmoji = happiness >= 80 ? '😊' : happiness >= 50 ? '😐' : '😢';
    const moodText  = happiness >= 80 ? '心情很好' : happiness >= 50 ? '还行吧' : '不太开心';

    const info = document.createElement('div');
    info.className = 'follow-pet-info';
    info.innerHTML = `
      <div class="fpi-name">${d.nickname || '我的伙伴'}</div>
      <div class="fpi-row"><span>等级</span><span>Lv.${d.level || '?'}</span></div>
      <div class="fpi-row"><span>体力</span><span>${d.current_hp ?? '?'}/${d.max_hp ?? '?'}</span></div>
      <div class="fpi-row"><span>心情</span><span>${moodEmoji} ${moodText}</span></div>
      <div class="follow-happiness-bar">
        <div class="follow-happiness-fill" style="width:${happiness}%"></div>
      </div>
      <div class="fpi-hint">💡 双击宠物可以抚摸它</div>
    `;

    // Close when clicking outside
    info.addEventListener('click', (e) => e.stopPropagation());

    followPetEl.appendChild(info);

    // Auto-close after 5s
    setTimeout(() => {
      if (infoVisible) {
        info.remove();
        infoVisible = false;
      }
    }, 5000);
  }

  // ── Happiness decay ─────────────────────────────────────────
  setInterval(() => {
    if (happiness > 20) happiness -= 1;
  }, 30000); // -1 every 30s

  // ── Hooks for scene.js integration ──────────────────────────
  window.updatePlayerFollowPet = updatePlayerFollowPet;
  window.getPlayerFollowPetEl = getPlayerFollowPetEl;
  window.removeFollowPet = removeFollowPet;

  // Auto-spawn when entering a scene (called by scene.js renderSceneSpawns)
  // If the hook is already in scene.js lines 112-114 we just need to
  // make sure the function is available. Also listen for screen changes.
  const _origShowScreen = window.showScreen;
  if (_origShowScreen) {
    window.showScreen = function (id) {
      _origShowScreen(id);
      if (id === 'scene') {
        // Small delay to let scene render first
        setTimeout(() => {
          if (!followPetEl) updatePlayerFollowPet();
        }, 300);
      } else {
        removeFollowPet();
      }
    };
  }
})();
