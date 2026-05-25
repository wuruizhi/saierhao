// ===== PET COMPANION FOLLOWING SYSTEM (pet-follow.js) =====
// Your lead team pet follows you in the exploration scene with
// trailing movement, idle animations, scene emotes, click interaction,
// ELEMENTAL AURA glow, and PARTICLE TRAIL effects.
(function () {
  'use strict';

  // ── Element Visual Config ───────────────────────────────────
  const ELEMENT_VFX = {
    fire:     { aura: 'rgba(245,158,11,0.55)', aura2: 'rgba(239,68,68,0.3)', particle: '🔥', particleAlt: '🌋', trailColor: '#f59e0b' },
    water:    { aura: 'rgba(59,130,246,0.55)',  aura2: 'rgba(6,182,212,0.3)',  particle: '🫧', particleAlt: '💧', trailColor: '#3b82f6' },
    grass:    { aura: 'rgba(34,197,94,0.55)',   aura2: 'rgba(132,204,22,0.3)', particle: '🍃', particleAlt: '🌿', trailColor: '#22c55e' },
    electric: { aura: 'rgba(234,179,8,0.55)',   aura2: 'rgba(250,204,21,0.3)', particle: '⚡', particleAlt: '💡', trailColor: '#eab308' },
    dark:     { aura: 'rgba(168,85,247,0.55)',  aura2: 'rgba(109,40,217,0.3)', particle: '🌑', particleAlt: '💀', trailColor: '#a855f7' },
    light:    { aura: 'rgba(253,224,71,0.55)',  aura2: 'rgba(254,249,195,0.3)',particle: '✨', particleAlt: '💫', trailColor: '#fde047' },
    normal:   { aura: 'rgba(148,163,184,0.45)', aura2: 'rgba(203,213,225,0.25)',particle: '✨', particleAlt: '💫', trailColor: '#94a3b8' }
  };

  // ── CSS ──────────────────────────────────────────────────────
  const style = document.createElement('style');
  style.textContent = `
    .follow-pet {
      position: absolute;
      z-index: 9;
      pointer-events: auto;
      cursor: pointer;
      filter: drop-shadow(0 2px 6px rgba(0,0,0,.45));
    }
    .follow-pet .pet-3d-container { position: relative; }
    .follow-pet .follow-flip-wrapper { display: inline-block; transition: transform .15s ease; }
    .follow-pet .scene-pet-sprite { display: flex; align-items: flex-end; justify-content: center; }
    .follow-pet .pet-ground-shadow {
      width: 36px; height: 8px; margin: -2px auto 0;
      background: radial-gradient(ellipse, rgba(0,0,0,.35) 0%, transparent 70%);
      border-radius: 50%;
    }

    /* ── Elemental Aura Glow ── */
    .follow-pet-aura {
      position: absolute;
      bottom: -4px; left: 50%;
      width: 52px; height: 14px;
      transform: translateX(-50%);
      border-radius: 50%;
      pointer-events: none;
      z-index: -1;
      animation: aura-pulse 2.2s ease-in-out infinite;
    }
    @keyframes aura-pulse {
      0%, 100% { transform: translateX(-50%) scale(1);   opacity: 0.7; }
      50%      { transform: translateX(-50%) scale(1.35); opacity: 1; }
    }
    /* Secondary outer ring */
    .follow-pet-aura-ring {
      position: absolute;
      bottom: -8px; left: 50%;
      width: 66px; height: 18px;
      transform: translateX(-50%);
      border-radius: 50%;
      pointer-events: none;
      z-index: -2;
      animation: aura-ring-pulse 3s ease-in-out infinite;
    }
    @keyframes aura-ring-pulse {
      0%, 100% { transform: translateX(-50%) scale(1);   opacity: 0.3; }
      50%      { transform: translateX(-50%) scale(1.5);  opacity: 0.6; }
    }

    /* ── Particle Trails ── */
    .follow-particle {
      position: absolute;
      pointer-events: none;
      z-index: 8;
      font-size: 12px;
      animation: particle-drift 1s ease-out forwards;
    }
    @keyframes particle-drift {
      0%   { opacity: 1; transform: translate(0, 0) scale(1) rotate(0deg); }
      60%  { opacity: 0.6; }
      100% { opacity: 0; transform: translate(var(--pdx), var(--pdy)) scale(0.3) rotate(var(--pr)); }
    }
    /* Electric particles have a sharper, faster animation */
    .follow-particle.electric-particle {
      animation: spark-flash 0.4s ease-out forwards;
    }
    @keyframes spark-flash {
      0%   { opacity: 1; transform: scale(1.2); }
      30%  { opacity: 1; transform: scale(0.8) rotate(15deg); }
      100% { opacity: 0; transform: scale(0) rotate(-30deg); }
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

    .follow-pet-tag {
      text-align: center; font-size: 10px; font-weight: 700;
      color: var(--neon-cyan); text-shadow: 0 1px 3px rgba(0,0,0,.7);
      margin-top: 2px; white-space: nowrap; pointer-events: none;
    }
    .follow-emote {
      position: absolute; top: -22px; left: 50%;
      transform: translateX(-50%); font-size: 18px;
      animation: emote-pop 2.2s ease-out forwards;
      pointer-events: none; z-index: 12;
    }
    @keyframes emote-pop {
      0%   { opacity: 0; transform: translate(-50%, 4px) scale(.5); }
      15%  { opacity: 1; transform: translate(-50%, -6px) scale(1.1); }
      25%  { transform: translate(-50%, -4px) scale(1); }
      80%  { opacity: 1; }
      100% { opacity: 0; transform: translate(-50%, -14px) scale(.8); }
    }

    .follow-pet-info {
      position: absolute; bottom: calc(100% + 8px); left: 50%;
      transform: translateX(-50%);
      background: rgba(8,12,38,.92); border: 1px solid var(--neon-cyan);
      border-radius: 10px; padding: 10px 14px; min-width: 160px;
      z-index: 30; pointer-events: auto;
      animation: info-slide .3s ease-out;
      box-shadow: 0 4px 20px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.08);
    }
    @keyframes info-slide {
      from { opacity: 0; transform: translate(-50%, 6px); }
      to   { opacity: 1; transform: translate(-50%, 0); }
    }
    .follow-pet-info .fpi-name { font-weight: 800; font-size: 14px; color: var(--neon-cyan); margin-bottom: 4px; }
    .follow-pet-info .fpi-row { font-size: 12px; color: var(--text-secondary); display: flex; justify-content: space-between; gap: 8px; }
    .follow-pet-info .fpi-row span:last-child { color: var(--text-primary); font-weight: 600; }
    .follow-pet-info .fpi-hint { margin-top: 4px; text-align: center; font-size: 11px; color: var(--text-dim); }
    .follow-happiness-bar { width: 100%; height: 6px; border-radius: 3px; background: rgba(255,255,255,.1); margin-top: 6px; overflow: hidden; }
    .follow-happiness-fill { height: 100%; border-radius: 3px; background: linear-gradient(90deg, #f59e0b, #22c55e); transition: width .4s ease; }
  `;
  document.head.appendChild(style);

  // ── State ────────────────────────────────────────────────────
  let followPetEl = null;
  let followFlipWrapper = null;
  let followPetId = null;
  let followPetData = null;
  let followPetType = 'normal';   // element type for VFX
  let followPos = { x: 48, y: 82 };
  let happiness = 70;
  let lastEmoteTime = 0;
  let infoVisible = false;
  let trailHistory = [];
  let clickTimer = null;
  let particleCounter = 0;        // throttle particle spawning

  const TRAIL_DELAY = 12;
  const EMOTE_COOLDOWN = 12000;
  const CLICK_DELAY = 250;
  const MAX_PARTICLES = 20;       // DOM cap for particle nodes

  const SCENE_EMOTES = {
    fire: ['🔥','😰','💦','🥵'], water: ['🫧','🐟','💧','🌊'],
    grass: ['🌿','🍃','🌸','🦋'], electric: ['⚡','😬','💡','🔋'],
    dark: ['👀','😨','🌑','💀'], neutral: ['✨','😊','💫','🎵']
  };
  const PET_EMOTES = ['❤️','💕','😻','🥰','✨'];

  // ── Core ─────────────────────────────────────────────────────
  function getPlayerFollowPetEl() { return followPetEl; }

  async function updatePlayerFollowPet(petId) {
    if (!petId && !followPetId) {
      try {
        const data = await API.getTeam();
        if (data.team && data.team.length > 0) {
          const lead = data.team[0];
          followPetId = lead.pet_id;
          followPetData = lead;
          followPetType = lead.petDef?.type || 'normal';
        }
      } catch (e) { return; }
    } else if (petId) {
      followPetId = petId;
    }
    if (!followPetId) return;

    const vp = document.getElementById('scene-viewport');
    if (!vp) return;

    removeFollowPet();

    const vfx = ELEMENT_VFX[followPetType] || ELEMENT_VFX.normal;

    // ── Build DOM ──
    followPetEl = document.createElement('div');
    followPetEl.className = 'follow-pet idle';
    followPetEl.id = 'follow-pet';

    const pet3d = document.createElement('div');
    pet3d.className = 'pet-3d-container';

    // Flip wrapper (separate from animation)
    followFlipWrapper = document.createElement('div');
    followFlipWrapper.className = 'follow-flip-wrapper';

    const spriteDiv = document.createElement('div');
    spriteDiv.className = 'scene-pet-sprite';
    renderPetSprite(spriteDiv, followPetId, 44);
    followFlipWrapper.appendChild(spriteDiv);
    pet3d.appendChild(followFlipWrapper);

    // Ground shadow
    const shadow = document.createElement('div');
    shadow.className = 'pet-ground-shadow';
    pet3d.appendChild(shadow);

    // ── Elemental Aura (inner glow) ──
    const aura = document.createElement('div');
    aura.className = 'follow-pet-aura';
    aura.style.background = `radial-gradient(ellipse, ${vfx.aura} 0%, transparent 70%)`;
    aura.style.boxShadow = `0 0 12px 4px ${vfx.aura}`;
    pet3d.appendChild(aura);

    // ── Elemental Aura (outer ring) ──
    const ring = document.createElement('div');
    ring.className = 'follow-pet-aura-ring';
    ring.style.background = `radial-gradient(ellipse, ${vfx.aura2} 0%, transparent 70%)`;
    ring.style.boxShadow = `0 0 20px 6px ${vfx.aura2}`;
    pet3d.appendChild(ring);

    followPetEl.appendChild(pet3d);

    // Name tag
    const tag = document.createElement('div');
    tag.className = 'follow-pet-tag';
    tag.textContent = followPetData
      ? `${followPetData.nickname} Lv.${followPetData.level}`
      : '我的伙伴';
    followPetEl.appendChild(tag);

    // Position
    followPos.x = (window.playerPos?.x || 50) - 3;
    followPos.y = (window.playerPos?.y || 80) + 2;
    followPetEl.style.left = followPos.x + '%';
    followPetEl.style.top = followPos.y + '%';

    // Click (timer-based single/double)
    followPetEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (clickTimer) {
        clearTimeout(clickTimer); clickTimer = null;
        petThePet();
      } else {
        clickTimer = setTimeout(() => { clickTimer = null; toggleInfo(); }, CLICK_DELAY);
      }
    });

    vp.appendChild(followPetEl);

    // Trail buffer
    trailHistory = [];
    for (let i = 0; i < TRAIL_DELAY; i++) {
      trailHistory.push({ x: followPos.x, y: followPos.y });
    }

    window.currentFollowPetId = followPetId;
  }

  function removeFollowPet() {
    if (followPetEl) { followPetEl.remove(); followPetEl = null; followFlipWrapper = null; }
    infoVisible = false;
    if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; }
    // Clean up stale particles
    document.querySelectorAll('.follow-particle').forEach(p => p.remove());
  }

  // ── Particle Trail System ───────────────────────────────────
  function spawnParticle() {
    const vp = document.getElementById('scene-viewport');
    if (!vp || !followPetEl) return;

    // Throttle: cap DOM particles
    const existing = vp.querySelectorAll('.follow-particle');
    if (existing.length >= MAX_PARTICLES) return;

    const vfx = ELEMENT_VFX[followPetType] || ELEMENT_VFX.normal;
    const emoji = Math.random() > 0.35 ? vfx.particle : vfx.particleAlt;

    const p = document.createElement('div');
    p.className = 'follow-particle' + (followPetType === 'electric' ? ' electric-particle' : '');

    // Random drift offsets via CSS custom properties
    const driftX = (Math.random() - 0.5) * 30;
    const driftY = -(10 + Math.random() * 25);
    const rotation = (Math.random() - 0.5) * 180;
    p.style.setProperty('--pdx', driftX + 'px');
    p.style.setProperty('--pdy', driftY + 'px');
    p.style.setProperty('--pr', rotation + 'deg');

    p.textContent = emoji;

    // Position at the pet's current location with slight random offset
    const ox = followPos.x + (Math.random() - 0.5) * 4;
    const oy = followPos.y + (Math.random() - 0.5) * 2 + 2;
    p.style.left = ox + '%';
    p.style.top = oy + '%';

    vp.appendChild(p);

    // Auto-cleanup
    const duration = followPetType === 'electric' ? 400 : 1000;
    setTimeout(() => { if (p.parentNode) p.remove(); }, duration);
  }

  // ── Trail-following animation loop ──────────────────────────
  setInterval(() => {
    if (!followPetEl || !window.playerPos) return;

    const px = window.playerPos.x;
    const py = window.playerPos.y;

    trailHistory.push({ x: px, y: py });
    if (trailHistory.length > TRAIL_DELAY) trailHistory.shift();

    const delayed = trailHistory[0];
    const dx = delayed.x - followPos.x;
    const dy = delayed.y - followPos.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist > 1.5) {
      followPos.x += dx * 0.18;
      followPos.y += dy * 0.18;
      followPetEl.style.left = followPos.x + '%';
      followPetEl.style.top = followPos.y + '%';

      if (followFlipWrapper) {
        followFlipWrapper.style.transform = dx < -0.5 ? 'scaleX(-1)' : '';
      }

      if (!followPetEl.classList.contains('walking')) {
        followPetEl.classList.remove('idle');
        followPetEl.classList.add('walking');
      }

      // ── Spawn particles while walking ──
      particleCounter++;
      if (particleCounter % 3 === 0) { // every ~150ms
        spawnParticle();
      }
    } else {
      if (!followPetEl.classList.contains('idle')) {
        followPetEl.classList.remove('walking');
        followPetEl.classList.add('idle');
      }
      particleCounter = 0;
    }

    // Auto-emote
    const now = Date.now();
    if (now - lastEmoteTime > EMOTE_COOLDOWN) {
      lastEmoteTime = now;
      autoEmote();
    }
  }, 50);

  // ── Emotes ──────────────────────────────────────────────────
  function autoEmote() {
    if (!followPetEl) return;
    const vp = document.getElementById('scene-viewport');
    const bg = vp?.style.background || '';
    let theme = 'neutral';
    for (const t of ['fire', 'water', 'grass', 'electric', 'dark']) {
      if (bg.includes(t)) { theme = t; break; }
    }
    const pool = SCENE_EMOTES[theme] || SCENE_EMOTES.neutral;
    showEmote(pool[Math.floor(Math.random() * pool.length)]);
  }

  function showEmote(emoji) {
    if (!followPetEl) return;
    followPetEl.querySelectorAll('.follow-emote').forEach(e => e.remove());
    const el = document.createElement('div');
    el.className = 'follow-emote';
    el.textContent = emoji;
    followPetEl.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  // ── Pet interaction ─────────────────────────────────────────
  function petThePet() {
    happiness = Math.min(100, happiness + 8);
    showEmote(PET_EMOTES[Math.floor(Math.random() * PET_EMOTES.length)]);
    const el = followPetEl;
    if (el) {
      el.style.transition = 'transform .15s ease';
      el.style.transform = 'scale(1.15)';
      setTimeout(() => {
        if (el && el.parentNode) {
          el.style.transform = '';
          setTimeout(() => { if (el && el.parentNode) el.style.transition = ''; }, 150);
        }
      }, 150);
    }
    if (typeof toast === 'function') toast(`${followPetData?.nickname || '伙伴'} 很开心！亲密度 +8 ❤️`);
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
    const vfx = ELEMENT_VFX[followPetType] || ELEMENT_VFX.normal;
    const typeNames = { fire:'火',water:'水',grass:'草',electric:'电',dark:'暗',light:'光',normal:'普' };

    const info = document.createElement('div');
    info.className = 'follow-pet-info';
    info.style.borderColor = vfx.trailColor;
    info.innerHTML = `
      <div class="fpi-name" style="color:${vfx.trailColor}">${d.nickname || '我的伙伴'}</div>
      <div class="fpi-row"><span>等级</span><span>Lv.${d.level || '?'}</span></div>
      <div class="fpi-row"><span>属性</span><span style="color:${vfx.trailColor}">${typeNames[followPetType] || '?'}系</span></div>
      <div class="fpi-row"><span>体力</span><span>${d.current_hp ?? '?'}/${d.max_hp ?? '?'}</span></div>
      <div class="fpi-row"><span>心情</span><span>${moodEmoji} ${moodText}</span></div>
      <div class="follow-happiness-bar">
        <div class="follow-happiness-fill" style="width:${happiness}%;background:linear-gradient(90deg,${vfx.trailColor},${vfx.aura})"></div>
      </div>
      <div class="fpi-hint">💡 双击宠物可以抚摸它</div>
    `;
    info.addEventListener('click', (e) => e.stopPropagation());
    followPetEl.appendChild(info);
    setTimeout(() => { if (infoVisible && info.parentNode) { info.remove(); infoVisible = false; } }, 5000);
  }

  // ── Happiness decay ─────────────────────────────────────────
  setInterval(() => { if (happiness > 20) happiness -= 1; }, 30000);

  // ── Hooks ───────────────────────────────────────────────────
  window.updatePlayerFollowPet = updatePlayerFollowPet;
  window.getPlayerFollowPetEl = getPlayerFollowPetEl;
  window.removeFollowPet = removeFollowPet;

  const _origShowScreen = window.showScreen;
  if (_origShowScreen) {
    window.showScreen = function (id) {
      _origShowScreen(id);
      if (id === 'scene') {
        setTimeout(() => { if (!followPetEl) updatePlayerFollowPet(); }, 300);
      } else {
        removeFollowPet();
      }
    };
  }
})();
