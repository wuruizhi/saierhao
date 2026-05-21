// ===== MAIN APP =====
const TYPE_NAMES = { fire:'火',water:'水',grass:'草',electric:'电',light:'光',dark:'暗',normal:'普通' };
const TYPE_ICONS = { 
  fire: '<img src="/img/icons/type_fire.svg" class="type-svg-icon">',
  water: '<img src="/img/icons/type_water.svg" class="type-svg-icon">',
  grass: '<img src="/img/icons/type_grass.svg" class="type-svg-icon">',
  electric: '<img src="/img/icons/type_electric.svg" class="type-svg-icon">',
  light: '<img src="/img/icons/type_light.svg" class="type-svg-icon">',
  dark: '<img src="/img/icons/type_dark.svg" class="type-svg-icon">',
  normal: '<img src="/img/icons/type_normal.svg" class="type-svg-icon">'
};
const PLANET_ICONS = ['','🌋','🌊','🌲','⚡','🌗'];
var currentBattleId = null, currentUserId = null, currentUsername = null, currentEquips = {}, pvpRoomId = null, pvpInviteFrom = null, pvpTeam = [], pvpActiveIndex = 0, battlePpMap = {};
var currentFollowPetInstanceId = null, currentFollowPetId = null;
let SKILLS_MAP = {};
function getSkillName(sid) { const s = SKILLS_MAP[sid]; return s ? s.name : `技能#${sid}`; }
function getSkillDef(sid) { return SKILLS_MAP[sid] || null; }
function formatMoney(m) { return m >= 90000000 ? '💰 ∞' : `💰 ${m}`; }

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

// ===== STARS BACKGROUND =====
(function initStars(){
  const c = document.getElementById('stars-canvas'), ctx = c.getContext('2d');
  let stars = [];
  function resize(){ c.width=innerWidth; c.height=innerHeight; stars=[]; for(let i=0;i<150;i++) stars.push({x:Math.random()*c.width,y:Math.random()*c.height,r:Math.random()*1.5+.5,s:Math.random()*.5+.1,o:Math.random()}); }
  function draw(){ ctx.clearRect(0,0,c.width,c.height); stars.forEach(s=>{ s.o+=s.s*.02; ctx.beginPath(); ctx.arc(s.x,s.y,s.r,0,Math.PI*2); ctx.fillStyle=`rgba(200,210,255,${(.3+Math.sin(s.o)*.3).toFixed(2)})`; ctx.fill(); }); requestAnimationFrame(draw); }
  addEventListener('resize',resize); resize(); draw();
})();

// ===== SCREEN MANAGEMENT =====
function showScreen(id){
  const sceneScreen = document.getElementById('screen-scene');
  if (sceneScreen && sceneScreen.classList.contains('active') && id !== 'scene' && id !== 'battle') {
    if (window.ws) window.ws.send({ type: 'leave_scene' });
    if (window.stopSceneRefresh) window.stopSceneRefresh();
  }
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById('screen-'+id).classList.add('active');
  // Persistent top bar for game screens
  var gameScreens = ['hub','planet-detail','scene','battle','pvp-battle'];
  var showBar = gameScreens.includes(id);
  document.getElementById('top-bar').classList.toggle('visible', showBar);
  document.body.classList.toggle('has-topbar', showBar);
}
function showSection(id){ document.querySelectorAll('.hub-section').forEach(s=>s.classList.remove('active')); document.getElementById('section-'+id).classList.add('active'); document.querySelectorAll('.hub-nav-btn').forEach(b=>b.classList.toggle('active',b.dataset.section===id)); }
function toast(msg,type='success'){ const t=document.createElement('div'); t.className=`toast ${type}`; t.textContent=msg; document.getElementById('toast-container').appendChild(t); setTimeout(()=>t.remove(),3000); }

// ===== AUTH =====
let authMode = 'login';
document.querySelectorAll('.auth-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    authMode = tab.dataset.tab;
    document.querySelectorAll('.auth-tab').forEach(t=>t.classList.toggle('active',t===tab));
    const btnContent = document.querySelector('#auth-submit .btn-content');
    if (btnContent) {
      btnContent.textContent = authMode==='login' ? '启动跃迁程序' : '建立新连接';
    } else {
      document.getElementById('auth-submit').textContent = authMode==='login'?'登录':'注册';
    }
  });
});

document.getElementById('auth-form').addEventListener('submit', async(e) => {
  e.preventDefault();
  const u=document.getElementById('auth-username').value.trim(), p=document.getElementById('auth-password').value;
  const errEl=document.getElementById('auth-error');
  errEl.textContent='';
  try {
    const data = authMode==='login' ? await API.login(u,p) : await API.register(u,p);
    API.setToken(data.token);
    currentUserId = data.userId;
    ws.connect(data.token);
    
    // Play warp effect before loading game
    const warp = document.getElementById('warp-overlay');
    if(warp) {
      warp.classList.add('active');
      setTimeout(async () => {
        await loadGame();
        setTimeout(() => warp.classList.remove('active'), 300);
      }, 800); // switch screen at peak of warp
    } else {
      await loadGame();
    }
  } catch(err){ errEl.textContent=err.message; }
});

// Logout with confirmation
document.getElementById('btn-logout').addEventListener('click', () => {
  showConfirmDialog('确认退出', '确定要退出登录吗？当前游戏进度已自动保存。', () => {
    API.clearToken();
    currentUserId = null;
    currentBattleId = null;
    if (ws && ws.disconnect) ws.disconnect();
    showScreen('auth');
    toast('已安全退出登录');
  });
});

// Generic confirm dialog utility
function showConfirmDialog(title, message, onConfirm) {
  // Remove existing dialog if any
  const existing = document.getElementById('confirm-dialog-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'confirm-dialog-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.6);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;animation:fadeIn .2s ease';

  const dialog = document.createElement('div');
  dialog.style.cssText = 'background:rgba(15,20,50,0.95);border:1px solid rgba(100,120,255,0.3);border-radius:16px;padding:28px 32px;min-width:320px;max-width:400px;box-shadow:0 20px 60px rgba(0,0,0,0.5),0 0 30px rgba(0,245,212,0.1);text-align:center;animation:slideUp .3s ease';

  dialog.innerHTML = `
    <div style="font-size:18px;font-weight:700;color:#f8fafc;margin-bottom:12px">${title}</div>
    <div style="font-size:14px;color:#94a3b8;margin-bottom:24px;line-height:1.6">${message}</div>
    <div style="display:flex;gap:12px;justify-content:center">
      <button id="confirm-dialog-cancel" style="flex:1;padding:10px 20px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:rgba(148,163,184,0.1);color:#94a3b8;font-size:14px;font-weight:600;cursor:pointer;transition:all .2s">取消</button>
      <button id="confirm-dialog-ok" style="flex:1;padding:10px 20px;border-radius:10px;border:1px solid rgba(239,68,68,0.5);background:rgba(239,68,68,0.15);color:#ef4444;font-size:14px;font-weight:600;cursor:pointer;transition:all .2s">确认退出</button>
    </div>
  `;

  overlay.appendChild(dialog);
  document.body.appendChild(overlay);

  // Cancel
  document.getElementById('confirm-dialog-cancel').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

  // Confirm
  document.getElementById('confirm-dialog-ok').addEventListener('click', () => {
    overlay.remove();
    onConfirm();
  });

  // ESC to cancel
  const escHandler = (e) => { if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', escHandler); } };
  document.addEventListener('keydown', escHandler);
}

// ===== GAME LOAD =====
async function loadGame(){
  try {
    const data = await API.profile();
    currentUserId = data.player.user_id;
    currentEquips = data.player.equips || {};
    
    // Load skills map now that we are authenticated
    try {
      if (Object.keys(SKILLS_MAP).length === 0) {
        const { skills } = await API.getSkills();
        if (skills) skills.forEach(s => { SKILLS_MAP[s.id] = s; });
      }
    } catch(e) { console.error('Failed to load skills:', e); }

    document.getElementById('hub-username').textContent = data.player.user_id ? `训练师` : '';
    document.getElementById('hub-money').textContent = formatMoney(data.player.money);
    if(data.player.starter_pet_id === 0){ showStarterScreen(); }
    else { await loadHub(data); }
  } catch(err){ showScreen('auth'); API.clearToken(); }
}

// ===== STARTER =====
let selectedStarter = null;
function showStarterScreen(){
  showScreen('starter');
  const grid = document.getElementById('starter-grid');
  grid.innerHTML = '';
  [1,4,7].forEach(id => {
    const pets = {1:{name:'小火猴',type:'fire',desc:'性格活泼，尾巴跳动着火焰'},4:{name:'水灵蛙',type:'water',desc:'温顺可爱，能分泌水珠'},7:{name:'叶小芽',type:'grass',desc:'头顶嫩绿叶片，温和善良'}};
    const p = pets[id];
    const card = document.createElement('div');
    card.className = 'starter-card glass-card';
    card.innerHTML = `<div class="pet-sprite-container" id="starter-sprite-${id}"></div><div class="pet-name">${p.name}</div><div class="pet-type-badge type-${p.type}">${TYPE_ICONS[p.type]} ${TYPE_NAMES[p.type]}系</div><div class="pet-desc">${p.desc}</div>`;
    card.addEventListener('click', ()=>{
      document.querySelectorAll('.starter-card').forEach(c=>c.classList.remove('selected'));
      card.classList.add('selected');
      selectedStarter = id;
      document.getElementById('confirm-starter').disabled = false;
    });
    grid.appendChild(card);
    renderPetSprite(document.getElementById(`starter-sprite-${id}`), id, 120);
  });
}
document.getElementById('confirm-starter').addEventListener('click', async()=>{
  if(!selectedStarter) return;
  try {
    await API.chooseStarter(selectedStarter);
    toast('获得了初始精灵！');
    await loadGame();
  } catch(err){ toast(err.message,'error'); }
});

// ===== HUB =====
async function loadHub(data){
  showScreen('hub');
  const me = await API.me();
  currentUsername = me.username;
  currentEquips = data.player.equips || {};
  document.getElementById('hub-username').textContent = me.username;
  document.getElementById('hub-money').textContent = formatMoney(data.player.money);
  if (document.getElementById('my-elo-rating')) {
    document.getElementById('my-elo-rating').textContent = `积分: ${data.player.elo_rating || 1000}`;
  }
  loadPlanets();
  loadDailyQuests();
  loadStoryQuests();
  
  // Preload shop data for wardrobe rendering in scenes
  if (!shopDataCache) {
    try {
      shopDataCache = await API.shopList();
    } catch (e) {
      console.error('Failed to preload shop data', e);
    }
  }

  // Bind hub navigation
  document.querySelectorAll('.hub-nav-btn').forEach(btn => {
    btn.onclick = null; // clear old listeners
    btn.addEventListener('click', () => {
      showScreen('hub');
      showSection(btn.dataset.section);
      if(btn.dataset.section === 'team'){ refreshTeam(); if(window.loadEssences) loadEssences(); }
      if(btn.dataset.section === 'shop' && window.loadShop) loadShop();
      if(btn.dataset.section === 'wardrobe' && window.loadWardrobe) loadWardrobe();
      if(btn.dataset.section === 'pokedex') loadPokedex();
      if(btn.dataset.section === 'social') loadSocial();
      if(btn.dataset.section === 'quests') { loadDailyQuests(); loadStoryQuests(); }
      if(btn.dataset.section === 'bag') loadBag();
      if(btn.dataset.section === 'gacha') loadGacha();
      if(btn.dataset.section === 'expedition') loadExpeditions();
      if(btn.dataset.section === 'base') loadBase();
    });
  });

  loadTeam(data);
}

// ===== PLANETS =====
async function loadPlanets(){
  try {
    const data = await API.getMaps();
    const galaxies = data.galaxies || [];
    const profile = await API.profile();
    const maxLv = Math.max(...(profile.teamPets.length?profile.teamPets.map(p=>p.level):[1]));
    
    const galaxyGrid = document.getElementById('galaxy-grid');
    const planetGrid = document.getElementById('planet-grid');
    const btnBack = document.getElementById('btn-back-galaxy');
    const title = document.getElementById('planets-title');
    
    // Initial state: show galaxies, hide planets
    galaxyGrid.style.display = 'grid';
    planetGrid.style.display = 'none';
    btnBack.style.display = 'none';
    title.textContent = '星系探险';
    
    // Render Galaxies
    galaxyGrid.innerHTML = '';
    galaxies.forEach(g => {
      const locked = maxLv < g.requiredLevel;
      const container = document.createElement('div');
      container.className = `planet-container${locked ? ' locked' : ''}`;
      // Use neutral styling for galaxies
      container.style.setProperty('--planet-color', '#a855f7');
      container.style.setProperty('--planet-color-rgb', '168, 85, 247');
      
      const model = document.createElement('div');
      model.className = 'planet-model';
      model.style.backgroundImage = `url('/img/galaxies/galaxy_${g.id}.png?v=ares2')`;
      model.style.backgroundSize = 'cover';
      
      const info = document.createElement('div');
      info.className = 'planet-info';
      info.style.transition = 'opacity 0.3s';
      info.innerHTML = `<div class="planet-name">${g.name}</div><div class="planet-desc">${g.description}</div><div class="planet-req">${locked ? `需要 Lv.${g.requiredLevel}` : '点击进入星系'}</div>`;
      
      if(!locked) {
        model.addEventListener('click', () => {
          model.classList.add('zoom-in');
          info.style.opacity = '0';
          Array.from(galaxyGrid.children).forEach(child => {
            if (child !== container) child.style.opacity = '0';
          });
          
          setTimeout(() => {
            renderPlanets(g, maxLv, planetGrid, galaxyGrid, btnBack, title);
            model.classList.remove('zoom-in');
            info.style.opacity = '1';
            Array.from(galaxyGrid.children).forEach(child => child.style.opacity = '1');
          }, 600);
        });
      }
      
      container.appendChild(model);
      container.appendChild(info);
      galaxyGrid.appendChild(container);
    });
    
    // Back button logic
    btnBack.onclick = () => {
      planetGrid.style.display = 'none';
      galaxyGrid.style.display = 'grid';
      btnBack.style.display = 'none';
      title.textContent = '星系探险';
    };

  } catch(err){ toast(err.message,'error'); }
}

function renderPlanets(galaxy, maxLv, planetGrid, galaxyGrid, btnBack, title) {
  galaxyGrid.style.display = 'none';
  planetGrid.style.display = 'grid';
  btnBack.style.display = 'block';
  title.textContent = `${galaxy.name} - 星球`;
  
  planetGrid.innerHTML = '';
  galaxy.planets.forEach(m => {
    const locked = maxLv < m.requiredLevel;
    const colors = {fire:'#ff4757',water:'#3b82f6',grass:'#22c55e',electric:'#facc15',neutral:'#a855f7',dark:'#a855f7',light:'#facc15'};
    const pColor = colors[m.theme] || '#00f5d4';
    
    const container = document.createElement('div');
    container.className = `planet-container${locked ? ' locked' : ''}`;
    container.style.setProperty('--planet-color', pColor);
    
    let rgb = '0, 245, 212';
    if(pColor.startsWith('#')) {
      const r = parseInt(pColor.slice(1,3), 16);
      const g = parseInt(pColor.slice(3,5), 16);
      const b = parseInt(pColor.slice(5,7), 16);
      rgb = `${r}, ${g}, ${b}`;
    }
    container.style.setProperty('--planet-color-rgb', rgb);
    
    const model = document.createElement('div');
    model.className = 'planet-model';
    model.style.backgroundImage = `url('/img/planets/planet_${m.id}.png?v=ares2')`;
    
    const info = document.createElement('div');
    info.className = 'planet-info';
    info.style.transition = 'opacity 0.3s';
    info.innerHTML = `<div class="planet-name">${m.name}</div><div class="planet-desc">${m.description}</div><div class="planet-req">${locked ? `需要 Lv.${m.requiredLevel}` : '点击降落'}</div>`;
    
    if(!locked) {
      model.addEventListener('click', () => {
        model.classList.add('zoom-in');
        info.style.opacity = '0';
        Array.from(planetGrid.children).forEach(child => {
          if (child !== container) child.style.opacity = '0';
        });
        
        setTimeout(() => {
          goToPlanet(m.id, galaxy.id);
          setTimeout(() => {
            model.classList.remove('zoom-in');
            info.style.opacity = '1';
            Array.from(planetGrid.children).forEach(child => child.style.opacity = '1');
          }, 500);
        }, 700);
      });
    }
    
    container.appendChild(model);
    container.appendChild(info);
    planetGrid.appendChild(container);
  });
}

// ===== TEAM =====
let _allTeamPets = [], _allStoragePets = [];
async function loadTeam(data){
  if(!data){ data = await API.profile(); }
  _allTeamPets = data.teamPets; _allStoragePets = data.storagePets;
  renderPetOverview(data.teamPets, data.storagePets);
  renderFilteredPets();
  document.getElementById('team-count').textContent = `${data.teamPets.length}/6`;

  // Sync follow pet state
  const followPetInstanceId = data.player.follow_pet_id || 0;
  const allPets = [...(data.teamPets || []), ...(data.storagePets || [])];
  const followPet = allPets.find(p => p.id === followPetInstanceId);
  currentFollowPetInstanceId = followPetInstanceId;
  currentFollowPetId = followPet ? followPet.pet_id : null;
  window.currentFollowPetInstanceId = currentFollowPetInstanceId;
  window.currentFollowPetId = currentFollowPetId;
}
async function refreshTeam(){ await loadTeam(); }

function renderPetOverview(team, storage) {
  const all = [...team, ...storage];
  const totalPets = all.length;
  const maxLv = all.length ? Math.max(...all.map(p=>p.level)) : 0;
  const totalPower = all.reduce((s,p) => s + (p.max_hp||0) + (p.attack||0) + (p.defense||0) + (p.speed||0) + (p.sp_attack||0) + (p.sp_defense||0), 0);
  const el = document.getElementById('pet-overview-stats');
  if(!el) return;
  el.innerHTML = `
    <div class="pet-stat-card"><div class="pet-stat-value">${totalPets}</div><div class="pet-stat-label">精灵总数</div></div>
    <div class="pet-stat-card"><div class="pet-stat-value">${maxLv}</div><div class="pet-stat-label">最高等级</div></div>
    <div class="pet-stat-card"><div class="pet-stat-value">${totalPower}</div><div class="pet-stat-label">总战力</div></div>
    <div class="pet-stat-card"><div class="pet-stat-value">${team.length}/6</div><div class="pet-stat-label">队伍</div></div>
  `;
}

function renderFilteredPets() {
  const search = (document.getElementById('pet-search-input')?.value || '').trim().toLowerCase();
  const typeFilter = document.getElementById('pet-filter-type')?.value || 'all';
  const sortOption = document.getElementById('pet-sort')?.value || 'default';
  
  const filterFn = p => {
    if (search && !(p.nickname||'').toLowerCase().includes(search) && !(p.petDef?.name||'').toLowerCase().includes(search)) return false;
    if (typeFilter !== 'all' && p.petDef?.type !== typeFilter) return false;
    return true;
  };
  
  const sortFn = (a, b) => {
    if (sortOption === 'level_desc') return b.level - a.level;
    if (sortOption === 'level_asc') return a.level - b.level;
    if (sortOption === 'hp_desc') return b.max_hp - a.max_hp;
    return 0; // Default
  };

  const filteredTeam = _allTeamPets.filter(filterFn).sort(sortFn);
  const filteredStorage = _allStoragePets.filter(filterFn).sort(sortFn);

  renderPetGrid('team-grid', filteredTeam, true);
  renderPetGrid('storage-grid', filteredStorage, false);
}

// Bind search/filter
document.getElementById('pet-search-input')?.addEventListener('input', renderFilteredPets);
document.getElementById('pet-filter-type')?.addEventListener('change', renderFilteredPets);
document.getElementById('pet-sort')?.addEventListener('change', renderFilteredPets);

function getPetTalentInfo(pet) {
  const ivs = pet.ivs ? (typeof pet.ivs === 'string' ? JSON.parse(pet.ivs) : pet.ivs) : {};
  const totalIV = Object.values(ivs).reduce((a, b) => a + (b || 15), 0);
  let grade = 'D', text = '差', color = 'var(--text-dim)';
  if (totalIV >= 165) { grade = 'S'; text = '顶尖'; color = '#f59e0b'; }
  else if (totalIV >= 135) { grade = 'A'; text = '优秀'; color = '#a855f7'; }
  else if (totalIV >= 90) { grade = 'B'; text = '良好'; color = '#3b82f6'; }
  else if (totalIV >= 50) { grade = 'C'; text = '一般'; color = '#22c55e'; }
  return { grade, text, color, totalIV };
}

function getPetSpeciesRarity(petDef) {
  if (!petDef || !petDef.baseStats) return { tier: 'N', text: '普通', color: '#22c55e' };
  const bs = petDef.baseStats;
  const bst = (bs.hp||0) + (bs.attack||0) + (bs.defense||0) + (bs.speed||0) + (bs.spAttack||0) + (bs.spDefense||0);
  if (bst >= 580) return { tier: 'UR', text: '传说', color: '#ef4444' }; // Red
  if (bst >= 480) return { tier: 'SSR', text: '史诗', color: '#f59e0b' }; // Orange
  if (bst >= 400) return { tier: 'SR', text: '稀有', color: '#a855f7' }; // Purple
  if (bst >= 300) return { tier: 'R', text: '高级', color: '#3b82f6' }; // Blue
  return { tier: 'N', text: '普通', color: '#22c55e' }; // Green
}

function renderPetGrid(containerId, pets, isTeam){
  const grid = document.getElementById(containerId);
  grid.innerHTML = '';
  if(!pets||pets.length===0){ grid.innerHTML='<p style="color:var(--text-dim);padding:20px">暂无精灵</p>'; return; }
  pets.forEach(p=>{
    const hpPct = (p.current_hp/p.max_hp*100);
    const hpColor = hpPct>50?'var(--hp-green)':hpPct>25?'var(--hp-yellow)':'var(--hp-red)';
    const card = document.createElement('div');
    card.className = 'pet-card glass-card';
    const talent = getPetTalentInfo(p);
    const rarity = getPetSpeciesRarity(p.petDef);
    card.innerHTML = `<div class="pet-sprite-container" id="pg-sprite-${p.id}"></div><div class="pet-name">${p.nickname} <span style="font-size:10px;color:${talent.color};border:1px solid ${talent.color};border-radius:3px;padding:0 2px;" title="决定个体属性成长高低">天资:${talent.grade}</span></div><div class="pet-level">Lv.${p.level} <span class="pet-type-badge type-${p.petDef?.type||'normal'}" style="font-size:11px;padding:1px 6px">${TYPE_ICONS[p.petDef?.type]||''}</span> <span style="font-size:10px;color:${rarity.color};font-weight:bold" title="决定该品种精灵的初始强度上限">种族:${rarity.tier}</span></div><div class="pet-hp-mini"><div class="pet-hp-mini-fill" style="width:${hpPct}%;background:${hpColor}"></div></div>`;
    card.addEventListener('click',()=>showPetDetail(p, isTeam));
    grid.appendChild(card);
    renderPetSprite(document.getElementById(`pg-sprite-${p.id}`), p.pet_id, 80);
  });
}

// ===== PET DETAIL MODAL =====
function showPetDetail(pet, isTeam){
  const modal = document.getElementById('modal-pet-detail');
  modal.classList.add('active');
  const header = document.getElementById('pet-detail-header');
  
  const talent = getPetTalentInfo(pet);
  const rarity = getPetSpeciesRarity(pet.petDef);
  const ivs = pet.ivs ? JSON.parse(pet.ivs) : {};
  const evs = pet.evs ? JSON.parse(pet.evs) : {};

  const natureStr = pet.nature ? `<span style="margin-left:8px;font-size:13px;color:var(--neon-purple);">性格: ${pet.nature}</span>` : '';
  const abilityStr = pet.ability || pet.petDef?.ability ? `<div style="margin-top:4px;font-size:13px;color:#facc15;">特性: ${pet.ability || pet.petDef.ability}</div>` : '';
  
  header.innerHTML = `
    <div class="pet-sprite-container" id="pd-sprite"></div>
    <div class="pet-name">${pet.nickname} <span style="font-size:13px;color:${talent.color};border:1px solid ${talent.color};border-radius:4px;padding:0 4px;" title="决定这只精灵个体的潜力高低(满分186)，当前总资质: ${talent.totalIV}">天资: ${talent.grade} (${talent.text})</span> <span style="font-size:13px;color:${rarity.color};font-weight:bold;margin-left:4px" title="决定这个品种的精灵基础实力强弱">[种族: ${rarity.tier} ${rarity.text}]</span>${natureStr}</div>
    <div>Lv.${pet.level} · <span class="pet-type-badge type-${pet.petDef?.type||'normal'}">${TYPE_ICONS[pet.petDef?.type]||''} ${TYPE_NAMES[pet.petDef?.type]||''}系</span></div>
    <div style="margin-top:4px;font-size:13px;color:var(--text-secondary)">HP: ${pet.current_hp}/${pet.max_hp}</div>
    ${abilityStr}
  `;
  renderPetSprite(document.getElementById('pd-sprite'), pet.pet_id, 120);

  const stats = document.getElementById('pet-detail-stats');
  const statNames = {attack:'物攻',defense:'物防',sp_attack:'法攻',sp_defense:'法防',speed:'速度',hp:'生命'};
  const maxStat = 300;
  stats.innerHTML = Object.entries(statNames).map(([k,n])=>{
    const statKey = k === 'sp_attack' ? 'spAttack' : k === 'sp_defense' ? 'spDefense' : k;
    const v = k==='hp' ? pet.max_hp : (pet[k]||0); 
    const pct = Math.min(100,v/maxStat*100);
    const color = pct>60?'var(--hp-green)':pct>35?'var(--hp-yellow)':'var(--hp-red)';
    const iv = ivs[statKey] !== undefined ? ivs[statKey] : 15;
    return `<div class="stat-bar-row" title="潜力值(IV): ${iv}/31"><span class="stat-label">${n}</span><div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${pct}%;background:${color}"></div></div><span class="stat-value">${v} <span style="font-size:10px;color:var(--text-dim);">(${iv})</span></span></div>`;
  }).join('');

  const skillsDiv = document.getElementById('pet-detail-skills');
  const skills = Array.isArray(pet.skills)?pet.skills:[];
  skillsDiv.innerHTML = `<h4>技能</h4>${skills.length?skills.map(sid=>{
    const sk = getSkillDef(sid);
    return `<span class="skill-btn" style="display:inline-block;margin:4px;cursor:default" title="${sk?sk.description:''}"><span class="skill-name">${getSkillName(sid)}</span><span class="skill-meta" style="font-size:10px;display:block">威力:${sk?sk.power||'-':'-'} ${sk&&sk.category==='status'?'辅助':sk&&sk.category==='physical'?'物攻':'法攻'}</span></span>`;
  }).join(''):'<p style="color:var(--text-dim)">暂无技能</p>'}`;

  const actions = document.getElementById('pet-detail-actions');
  let actionsHtml = isTeam
    ? `<button class="btn btn-danger btn-sm" onclick="swapPet(${pet.id},false)">移至仓库</button>`
    : `<button class="btn btn-primary btn-sm" onclick="swapPet(${pet.id},true)">加入队伍</button>
       <button class="btn btn-danger btn-sm" style="background:var(--hp-red);margin-left:4px;" onclick="releasePet(${pet.id})">放生</button>`;
  actionsHtml += ` <button class="btn btn-sm" style="background:linear-gradient(135deg,#facc15,#f59e0b);color:#000;margin-left:4px;" onclick="showCandyPanel(${pet.id})">🍬 喂糖果</button>`;
  actionsHtml += ` <button class="btn btn-sm" style="background:linear-gradient(135deg,#00ffcc,#00bfff);color:#000;margin-left:4px;" onclick="openSkillManage(${pet.id})">🛠️ 技能管理</button>`;
  
  const isFollowing = (pet.id === window.currentFollowPetInstanceId);
  const followBtnText = isFollowing ? '🔴 取消跟随' : '🐾 精灵跟随';
  const followBtnStyle = isFollowing
    ? 'background:rgba(239,68,68,0.2);border:1px solid var(--hp-red);color:var(--hp-red);margin-left:4px;'
    : 'background:linear-gradient(135deg,#a855f7,#6366f1);color:#fff;margin-left:4px;';
  
  actionsHtml += ` <button class="btn btn-sm" style="${followBtnStyle}" onclick="toggleFollowPet(${pet.id}, ${isFollowing})">${followBtnText}</button>`;
  
  actions.innerHTML = actionsHtml;

  // Candy panel (initially hidden)
  const candyPanel = document.createElement('div');
  candyPanel.id = 'candy-panel';
  candyPanel.style.cssText = 'display:none;margin-top:12px;';
  actions.appendChild(candyPanel);
}
document.getElementById('modal-close').addEventListener('click',()=>document.getElementById('modal-pet-detail').classList.remove('active'));

async function swapPet(id, toTeam){
  try { await API.swapPet(id,toTeam); toast(toTeam?'已加入队伍':'已移至仓库'); document.getElementById('modal-pet-detail').classList.remove('active'); refreshTeam(); }
  catch(err){ toast(err.message,'error'); }
}
window.swapPet = swapPet;

async function releasePet(id) {
  if (!confirm('确定要放生这只精灵吗？此操作不可逆转。')) return;
  try {
    const res = await API.releasePet(id);
    toast(res.message);
    document.getElementById('modal-pet-detail').classList.remove('active');
    refreshTeam();
    // Update money display
    const profile = await API.profile();
    document.getElementById('hub-money').textContent = formatMoney(profile.player.money);
  } catch (err) { toast(err.message, 'error'); }
}
window.releasePet = releasePet;

// ===== SKILL MANAGEMENT =====
let currentSkillManagePetId = null;
let currentSkillManageEquipped = [];
let currentSkillManageUnlocked = [];

function openSkillManage(petInstanceId) {
  const pet = [..._allTeamPets, ..._allStoragePets].find(p => p.id === petInstanceId);
  if (!pet) return;
  
  currentSkillManagePetId = pet.id;
  currentSkillManageEquipped = Array.isArray(pet.skills) ? [...pet.skills] : JSON.parse(pet.skills || '[]');
  
  if (!pet.petDef || !pet.petDef.learnset) return;
  
  currentSkillManageUnlocked = pet.petDef.learnset
    .filter(s => s.level <= pet.level)
    .map(s => s.skillId);
    
  renderSkillManage();
  document.getElementById('modal-skill-manage').classList.add('active');
}
window.openSkillManage = openSkillManage;

document.getElementById('skill-manage-close').addEventListener('click', () => {
  document.getElementById('modal-skill-manage').classList.remove('active');
});

function renderSkillManage() {
  const eqGrid = document.getElementById('equipped-skills-grid');
  const unGrid = document.getElementById('unlocked-skills-grid');
  
  eqGrid.innerHTML = currentSkillManageEquipped.map(sid => {
    const sk = getSkillDef(sid);
    return `<div class="skill-btn" style="cursor:pointer;" onclick="toggleSkill('${sid}', true)">
      <span class="skill-name">${getSkillName(sid)}</span>
      <span class="skill-meta" style="font-size:10px;display:block">威力:${sk?sk.power||'-':'-'}</span>
    </div>`;
  }).join('');
  
  const unequipped = currentSkillManageUnlocked.filter(sid => !currentSkillManageEquipped.includes(sid));
  unGrid.innerHTML = unequipped.map(sid => {
    const sk = getSkillDef(sid);
    return `<div class="skill-btn" style="cursor:pointer; opacity:0.7;" onclick="toggleSkill('${sid}', false)">
      <span class="skill-name">${getSkillName(sid)}</span>
      <span class="skill-meta" style="font-size:10px;display:block">威力:${sk?sk.power||'-':'-'}</span>
    </div>`;
  }).join('');
}
window.renderSkillManage = renderSkillManage;

function toggleSkill(skillId, isEquipping) {
  const normalizedSkillId = Number(skillId);
  if (!Number.isInteger(normalizedSkillId)) return;

  if (isEquipping) {
    currentSkillManageEquipped = currentSkillManageEquipped.filter(s => s !== normalizedSkillId);
  } else {
    if (currentSkillManageEquipped.length >= 4) {
      toast('最多只能装备 4 个技能！', 'error');
      return;
    }
    if (!currentSkillManageEquipped.includes(normalizedSkillId)) {
      currentSkillManageEquipped.push(normalizedSkillId);
    }
  }
  renderSkillManage();
}
window.toggleSkill = toggleSkill;

document.getElementById('btn-save-skills').addEventListener('click', async () => {
  if (!currentSkillManagePetId) return;
  if (currentSkillManageEquipped.length === 0) {
    toast('至少需要装备 1 个技能！', 'error');
    return;
  }
  try {
    const res = await API.changeSkills(currentSkillManagePetId, currentSkillManageEquipped);
    toast(res.message);
    document.getElementById('modal-skill-manage').classList.remove('active');
    await refreshTeam();
    const updatedPet = [..._allTeamPets, ..._allStoragePets].find(p => p.id === currentSkillManagePetId);
    if (updatedPet) showPetDetail(updatedPet, updatedPet.in_team === 1);
  } catch (err) {
    toast(err.message, 'error');
  }
});

// ===== HEAL =====
document.getElementById('heal-btn').addEventListener('click', async()=>{
  try { const r=await API.heal(); document.getElementById('heal-result').textContent=r.message; toast('治疗完成！'); refreshTeam(); }
  catch(err){ toast(err.message,'error'); }
});

// ===== PLANET DETAIL (fully self-contained) =====
async function showPlanetDetail(mapId) {
  console.log('[showPlanetDetail] START mapId:', mapId);
  try {
    const { galaxies } = await API.getMaps();
    let map = null;
    for (const g of (galaxies || [])) {
      const found = g.planets.find(m => m.id == mapId);
      if (found) { map = found; break; }
    }
    if (!map) { toast('星球不存在', 'error'); return; }
    const profile = await API.profile();
    const maxLv = Math.max(...(profile.teamPets.length ? profile.teamPets.map(p=>p.level) : [1]));
    document.getElementById('planet-detail-title').textContent = `${PLANET_ICONS[map.id]||'🪐'} ${map.name}`;
    document.getElementById('planet-detail-desc').textContent = map.description;
    const grid = document.getElementById('scene-select-grid');
    grid.innerHTML = '';
    (map.scenes||[]).forEach((sc, idx) => {
      const locked = maxLv < (sc.requiredLevel || 1);
      const card = document.createElement('div');
      card.className = `scene-card glass-card${locked?' locked':''}`;
      card.innerHTML = `<div class="scene-icon">${sc.icon}</div><div class="scene-card-name">${sc.name}</div><div class="scene-card-desc">${sc.description}</div><div class="scene-card-level">${locked?'🔒 需要 Lv.'+sc.requiredLevel:'Lv.'+sc.wildPets[0].minLevel+'-'+sc.wildPets[sc.wildPets.length-1].maxLevel}</div>${sc.boss?'<div class="scene-boss-tag">👑 Boss</div>':''}`;
      if (!locked) card.addEventListener('click', () => enterScene(mapId, idx));
      grid.appendChild(card);
    });
    showScreen('planet-detail');
    console.log('[showPlanetDetail] END - showed planet-detail screen with', map.scenes.length, 'scenes');
  } catch(e) { console.error('[showPlanetDetail] ERROR:', e); toast(e.message, 'error'); }
}

// Planet card click entry point
async function goToPlanet(mapId) {
  console.log('[goToPlanet] mapId:', mapId);
  try {
    const res = await API.getStoryQuests();
    const planetData = res.storyData[mapId];
    
    if (!planetData) {
      showPlanetDetail(mapId);
      return;
    }

    const quest = res.quests.find(q => q.planet_id == mapId);
    
    if (!quest) {
      // Quest not started yet
      promptQuestStart(mapId, async () => {
        // Accept
        try {
          await API.advanceStoryQuest(mapId);
          toast('剧情任务已开启！');
          loadStoryQuests(); // Update global tracker
          showPlanetDetail(mapId);
          checkAndPlayPlanetDialogue(mapId, 0); // Check for dialogue on step 0
        } catch (e) {
          toast(e.message, 'error');
        }
      }, () => {
        // Decline (Free explore)
        showPlanetDetail(mapId);
      });
    } else if (quest.status === 'active') {
      // Quest is active, just enter but maybe play dialogue if step is dialogue
      showPlanetDetail(mapId);
      checkAndPlayPlanetDialogue(mapId, quest.quest_step);
    } else {
      // Completed
      showPlanetDetail(mapId);
    }
  } catch (e) {
    console.error(e);
    showPlanetDetail(mapId);
  }
}
window.goToPlanet = goToPlanet;

async function checkAndPlayPlanetDialogue(mapId, step) {
  try {
    const res = await API.getStoryQuests();
    const planetData = res.storyData[mapId];
    if (!planetData) return;
    
    let activeStep = step;
    if (activeStep === undefined || activeStep === null) {
      const activeQuest = res.quests.find(q => q.planet_id == mapId && q.status === 'active');
      if (!activeQuest) return;
      activeStep = activeQuest.quest_step;
    }
    
    const stepData = planetData.steps.find(s => s.step === activeStep);
    if (!stepData) return;
    
    // Do not auto-play dialogues for npc_talk steps, as they are triggered by clicking the NPC
    if (stepData.type === 'npc_talk') return;
    // Don't replay battle/boss_battle dialogues if already seen this session
    if (stepData.type === 'battle' || stepData.type === 'boss_battle') {
      const seenKey = 'seen_dialogue_' + mapId + '_' + step;
      if (sessionStorage.getItem(seenKey)) return;
      sessionStorage.setItem(seenKey, '1');
    }
    
    // Play start dialogues if they exist
    const dialogues = stepData.startDialogues || [];
    if (dialogues.length === 0) {
      if (stepData.type === 'dialogue') {
        // If it's a pure dialogue step with no text (shouldn't happen), just advance
        API.advanceStoryQuest(mapId).then((advRes) => loadStoryQuests());
      }
      return;
    }
    
    // Play dialogue sequence
    let q = [];
    dialogues.forEach(d => {
      let spriteUrl = null;
      if (d.avatar === 'player') spriteUrl = '/img/player.png?v=15';
      else if (d.avatar && d.avatar.startsWith('npc_')) spriteUrl = `/img/npcs/${d.avatar}.png`;
      else if (d.avatar && d.avatar.startsWith('boss_')) spriteUrl = `/img/pets/${d.avatar.split('_')[1]}.png`;
      else if (d.avatar === 'rogers') spriteUrl = '/img/npcs/npc_engineer.png'; // Fallback
      
      q.push({
        name: d.character,
        text: d.text,
        spriteUrl: spriteUrl,
        action: d.action
      });
    });
    
    let idx = 0;
    const playNext = () => {
      if (idx < q.length) {
        const d = q[idx++];
        showDialogue(d.name, d.text, d.spriteUrl, playNext, d.action);
      } else {
        // Dialogue finished
        if (stepData.type === 'dialogue') {
          // If it's a dialogue-only step, advance the quest automatically
          API.advanceStoryQuest(mapId).then((advRes) => {
            if (advRes && advRes.rewards) {
              const parts = [];
              if (advRes.rewards.money) parts.push('💰 ' + advRes.rewards.money);
              if (advRes.rewards.exp) parts.push('✨ 经验 ' + advRes.rewards.exp);
              if (parts.length > 0) toast('获得: ' + parts.join(', '));
            }
            loadStoryQuests(); // refresh tracker
            // Maybe check next step's dialogue immediately?
            checkAndPlayPlanetDialogue(mapId, step + 1);
          });
        } else if (stepData.type === 'boss_battle') {
          // Auto-trigger the boss battle
          setTimeout(() => {
            if (window.startSceneBattle) {
              window.startSceneBattle('quest_boss');
            } else {
              toast('无法启动Boss战，请重试', 'error');
            }
          }, 500);
        }
      }
    };
    playNext();
  } catch (e) {
    console.error(e);
  }
}
window.checkAndPlayPlanetDialogue = checkAndPlayPlanetDialogue;

// Scene entry: tries 3D exploration (scene.js), falls back to direct battle
async function enterScene(mapId, sceneIndex) {
  console.log('[enterScene] mapId:', mapId, 'sceneIndex:', sceneIndex, 'has enterScene3D:', typeof window.enterScene3D);
  if (window.enterScene3D && typeof window.enterScene3D === 'function') {
    return window.enterScene3D(mapId, sceneIndex);
  }
  // Fallback: direct battle
  try {
    const data = await API.explore(mapId, sceneIndex);
    currentBattleId = data.battleId;
    showScreen('battle');
    document.getElementById('btn-capture').style.display = '';
    if (data.wildPet?.isBoss) {
      document.getElementById('battle-log').innerHTML = '<p style="color:#ffd700;font-weight:bold">👑 Boss出现了！</p>';
    }
    setupBattle(data.playerPet, data.wildPet);
  } catch(err) { toast(err.message,'error'); }
}

// Legacy
async function startExplore(mapId){
  try {
    const data = await API.explore(mapId, 0);
    currentBattleId = data.battleId;
    showScreen('battle');
    document.getElementById('btn-capture').style.display = '';
    setupBattle(data.playerPet, data.wildPet);
  } catch(err){ toast(err.message,'error'); }
}

// ===== SHOP =====
function renderIconHtml(icon) {
  if (icon && icon.startsWith('/img/')) {
    return `<img src="${icon}" style="width:1.2em;height:1.2em;object-fit:contain;vertical-align:-0.2em;">`;
  }
  return icon;
}

let shopDataCache = null;
let shopActiveGroup = 'supply';
let shopActiveSub = 0;

const SHOP_CATEGORIES = {
  supply: [
    { key: 'capsules', label: '🔵 胶囊', icon: '🔵' },
    { key: 'candies', label: '🍬 糖果', icon: '🍬' },
    { key: 'boosters', label: '💪 强化', icon: '💪' },
    { key: 'others', label: '📦 道具', icon: '📦' },
  ],
  fashion: [
    { key: 'head', label: '🎩 头饰', icon: '🎩' },
    { key: 'body', label: '👕 服饰', icon: '👕' },
    { key: 'back', label: '🦸 背饰', icon: '🦸' },
    { key: 'accessory', label: '👓 饰品', icon: '👓' },
  ],
  base: [
    { key: 'furniture', label: '🪑 家具', icon: '🪑' }
  ]
};

function getShopItems(group, subKey) {
  if (!shopDataCache) return [];
  if (group === 'supply' || group === 'base') {
    return shopDataCache[subKey] || [];
  } else {
    return (shopDataCache.wardrobe || []).filter(w => w.part === subKey);
  }
}

async function loadShop() {
  try {
    shopDataCache = await API.shopList();
    document.getElementById('hub-money').textContent = formatMoney(shopDataCache.playerMoney);
    renderShopTabs();
    renderShopItems();
  } catch(err) { toast(err.message, 'error'); }
}

function renderShopTabs() {
  // Top tabs
  document.querySelectorAll('.shop-top-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.group === shopActiveGroup);
    btn.onclick = () => {
      shopActiveGroup = btn.dataset.group;
      shopActiveSub = 0;
      renderShopTabs();
      renderShopItems();
    };
  });

  // Sub tabs
  const subContainer = document.getElementById('shop-sub-tabs');
  subContainer.innerHTML = '';
  const subs = SHOP_CATEGORIES[shopActiveGroup];
  subs.forEach((cat, i) => {
    const items = getShopItems(shopActiveGroup, cat.key);
    const btn = document.createElement('button');
    btn.className = `shop-sub-tab${i === shopActiveSub ? ' active' : ''}`;
    btn.innerHTML = `${cat.label} <span class="shop-sub-count">${items.length}</span>`;
    btn.addEventListener('click', () => {
      shopActiveSub = i;
      renderShopTabs();
      renderShopItems();
    });
    subContainer.appendChild(btn);
  });
}

// ===== BAG =====
async function loadBag() {
  try {
    const res = await API.inventory();
    const grid = document.getElementById('bag-grid');
    grid.innerHTML = '';
    if (!res.items || res.items.length === 0) {
      grid.innerHTML = '<p style="color:var(--text-dim);padding:24px;text-align:center">你的背包空空如也，快去商店或者探索吧！</p>';
      return;
    }
    
    const categories = [
      { id: 'capsules', name: '🔮 捕捉胶囊', filter: i => i.item_id.startsWith('capsule_') },
      { id: 'candies', name: '🍬 经验道具', filter: i => i.item_id.startsWith('candy_') },
      { id: 'boosters', name: '💪 强化道具', filter: i => i.item_id.startsWith('booster_') },
      { id: 'others', name: '📦 其他道具', filter: i => !i.item_id.startsWith('capsule_') && !i.item_id.startsWith('candy_') && !i.item_id.startsWith('booster_') }
    ];

    categories.forEach(cat => {
      const items = res.items.filter(cat.filter);
      if (items.length > 0) {
        const title = document.createElement('h3');
        title.style.cssText = 'margin: 15px 0 10px; font-size: 15px; border-bottom: 1px solid var(--border-color); padding-bottom: 5px; color: var(--neon-cyan);';
        title.textContent = cat.name;
        grid.appendChild(title);
        
        const subGrid = document.createElement('div');
        subGrid.className = 'shop-grid';
        items.forEach(item => {
          const el = document.createElement('div');
          el.className = 'shop-item';
          el.innerHTML = `
            <span class="shop-item-icon">${renderIconHtml(item.def.icon)}</span>
            <div class="shop-item-info">
              <div class="shop-item-name">${item.def.name}</div>
              <div class="shop-item-desc">${item.def.description || ''}</div>
            </div>
            <span class="shop-item-owned">拥有: ${item.quantity}</span>
          `;
          subGrid.appendChild(el);
        });
        grid.appendChild(subGrid);
      }
    });
  } catch(err) { toast(err.message, 'error'); }
}

function renderShopItems() {
  const panel = document.getElementById('shop-item-panel');
  panel.innerHTML = '';
  const subs = SHOP_CATEGORIES[shopActiveGroup];
  const cat = subs[shopActiveSub];
  if (!cat) return;
  const items = getShopItems(shopActiveGroup, cat.key);

  if (items.length === 0) {
    panel.innerHTML = '<p style="color:var(--text-dim);padding:24px;text-align:center">暂无商品</p>';
    return;
  }

  items.forEach(item => {
    const qty = shopDataCache.inventory[item.id] || 0;
    const row = document.createElement('div');
    row.className = 'shop-item';
    row.innerHTML = `
      <span class="shop-item-icon">${renderIconHtml(item.icon)}</span>
      <div class="shop-item-info">
        <span class="shop-item-name">${item.name}</span>
        <span class="shop-item-desc">${item.description || ''}</span>
      </div>
      <span class="shop-item-owned">拥有: ${qty}</span>
      <button class="btn btn-sm shop-buy-btn">${item.price === 0 ? '免费' : '🛒 ' + item.price + '💰'}</button>
    `;
    const btn = row.querySelector('.shop-buy-btn');
    const ownedSpan = row.querySelector('.shop-item-owned');
    btn.addEventListener('click', async () => {
      if (confirm(`花费 ${item.price}💰 购买 ${item.name} 吗？`)) {
        try {
          const res = await API.shopBuy(item.id, 1);
          document.getElementById('hub-money').textContent = formatMoney(res.playerMoney);
          if (shopDataCache) {
            shopDataCache.playerMoney = res.playerMoney;
            shopDataCache.inventory[item.id] = res.newQuantity;
          }
          toast(res.message);
          ownedSpan.textContent = `拥有: ${res.newQuantity}`;
        } catch(err) { toast(err.message, 'error'); }
      }
    });
    panel.appendChild(row);
  });
}
window.loadShop = loadShop;



// ===== WARDROBE =====
let currentWardrobeTab = 'head';

async function loadWardrobe() {
  if (!shopDataCache) shopDataCache = await API.shopList();
  renderWardrobeAvatar();
  renderWardrobeGrid();
}

document.querySelectorAll('.wardrobe-tabs .pokedex-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.wardrobe-tabs .pokedex-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentWardrobeTab = tab.dataset.part;
    renderWardrobeGrid();
  });
});

function renderWardrobeGrid() {
  const grid = document.getElementById('wardrobe-grid');
  grid.innerHTML = '';
  
  const items = (shopDataCache.wardrobe || []).filter(w => w.part === currentWardrobeTab);
  
  // Add "Unequip" option
  const unequipBtn = document.createElement('div');
  unequipBtn.className = 'wardrobe-item-card';
  if (!currentEquips[currentWardrobeTab]) unequipBtn.classList.add('equipped');
  unequipBtn.innerHTML = `<span class="wardrobe-item-icon">❌</span><div class="wardrobe-item-name">脱下</div>`;
  unequipBtn.onclick = () => equipItem(null, currentWardrobeTab);
  grid.appendChild(unequipBtn);

  items.forEach(item => {
    // Only show if owned
    const owned = shopDataCache.inventory[item.id] > 0;
    if (!owned) return;
    
    const isEquipped = currentEquips[item.part] === item.id;
    const div = document.createElement('div');
    div.className = `wardrobe-item-card ${isEquipped ? 'equipped' : ''}`;
    div.innerHTML = `
      <span class="wardrobe-item-icon">${renderIconHtml(item.icon)}</span>
      <div class="wardrobe-item-name">${item.name}</div>
      ${isEquipped ? '<div class="wardrobe-equipped-badge">已装备</div>' : ''}
    `;
    div.onclick = () => equipItem(item.id, item.part);
    grid.appendChild(div);
  });
}

async function equipItem(itemId, part) {
  try {
    await API.equipWardrobe(itemId, part);
    if (itemId) {
      currentEquips[part] = itemId;
    } else {
      delete currentEquips[part];
    }
    renderWardrobeGrid();
    renderWardrobeAvatar();
    
    // Update real avatar if in scene
    if (document.getElementById('player-avatar')) {
      const wrapper = document.getElementById('player-avatar').querySelector('.player-img-wrapper');
      applyEquipsToWrapper(wrapper, currentEquips);
    }
  } catch(e) {
    toast(e.message, 'error');
  }
}

function applyEquipsToWrapper(wrapper, equips) {
  wrapper.querySelectorAll('.player-part').forEach(el => el.remove());
  
  if (!shopDataCache || !shopDataCache.wardrobe) return;
  const wardrobeData = shopDataCache.wardrobe;
  
  ['back', 'body', 'head', 'accessory'].forEach(part => {
    if (equips[part]) {
      const itemDef = wardrobeData.find(w => w.id === equips[part]);
      if (itemDef) {
        const div = document.createElement('div');
        div.className = `player-part player-part-${part}`;
        div.dataset.itemId = itemDef.id;
        div.innerHTML = `<span class="part-icon">${renderIconHtml(itemDef.icon)}</span>`;
        wrapper.appendChild(div);
      }
    }
  });
}

window.applyEquipsToWrapper = applyEquipsToWrapper;

function renderWardrobeAvatar() {
  document.getElementById('wardrobe-name-tag').textContent = currentUsername || '我的赛尔';
  const wrapper = document.querySelector('#wardrobe-avatar-preview .player-img-wrapper');
  applyEquipsToWrapper(wrapper, currentEquips);
}

function renderBattlePlayerPet(pp) {
  document.getElementById('player-name').textContent = pp.nickname||pp.petDef?.name;
  document.getElementById('player-level').textContent = `Lv.${pp.level}`;
  document.getElementById('player-type').innerHTML = `${TYPE_ICONS[pp.petDef?.type]||''}`;
  document.getElementById('player-type').className = `battle-pet-type type-${pp.petDef?.type||'normal'}`;
  updateHpBar('player', pp.current_hp, pp.max_hp);
  renderStatusEffects('player', pp);
  renderPetSprite(document.getElementById('player-sprite'), pp.pet_id, 140);
  renderBattleSkillButtons(pp);
}
window.renderBattlePlayerPet = renderBattlePlayerPet;

function renderBattleSkillButtons(pp) {
  const skills = Array.isArray(pp.skills)?pp.skills:(typeof pp.skills==='string'?JSON.parse(pp.skills):[]);
  const grid = document.getElementById('skill-grid');
  grid.innerHTML = '';
  skills.forEach(sid=>{
    const sk = getSkillDef(sid);
    const maxPp = sk ? (sk.pp || 99) : 99;
    const curPp = battlePpMap[sid] !== undefined ? battlePpMap[sid] : maxPp;
    const noPp = curPp <= 0;
    const btn = document.createElement('button');
    btn.className = 'skill-btn';
    if(sk) btn.classList.add(`type-${sk.type}`);
    if(noPp) btn.style.opacity = '0.4';
    btn.innerHTML = `<span class="skill-name">${getSkillName(sid)}</span><span class="skill-meta">${sk?sk.description:'点击使用'}</span><span class="skill-pp" style="font-size:11px;color:${noPp?'var(--hp-red)':'var(--text-secondary)'};">${curPp}/${maxPp}</span>`;
    btn.disabled = noPp;
    btn.addEventListener('click',()=>doBattleAction(sid));
    grid.appendChild(btn);
  });
}

function setupBattle(pp, wp, weather){
  const wInd = document.getElementById('battle-weather-indicator');
  const weatherMap = { 'sun': '☀️ 晴天', 'rain': '🌧️ 雨天', 'sandstorm': '🌪️ 沙暴', 'hail': '❄️ 冰雹' };
  if (weather && weatherMap[weather]) {
    wInd.textContent = weatherMap[weather];
    wInd.style.display = 'block';
  } else {
    wInd.style.display = 'none';
  }

  // Initialize PP map for the player pet
  const skills = Array.isArray(pp.skills) ? pp.skills : (typeof pp.skills==='string'?JSON.parse(pp.skills):[]);
  battlePpMap = {};
  skills.forEach(sid => {
    const sk = getSkillDef(sid);
    battlePpMap[sid] = sk ? (sk.pp || 99) : 99;
  });
  window._currentBattlePet = pp;
  renderBattlePlayerPet(pp);
  document.getElementById('enemy-name').textContent = `野生 ${wp.nickname||wp.petDef?.name}`;
  document.getElementById('enemy-level').textContent = `Lv.${wp.level}`;
  document.getElementById('enemy-type').innerHTML = `${TYPE_ICONS[wp.petDef?.type]||''}`;
  document.getElementById('enemy-type').className = `battle-pet-type type-${wp.petDef?.type||'normal'}`;
  updateHpBar('enemy', wp.current_hp, wp.max_hp);
  renderStatusEffects('enemy', wp);
  renderPetSprite(document.getElementById('enemy-sprite'), wp.pet_id, 140);

  document.getElementById('battle-log').innerHTML = `<p>野生的 ${wp.petDef?.name} 出现了！</p>`;
}

function updateHpBar(side, current, max){
  const pct = Math.max(0,Math.min(100,current/max*100));
  const bar = document.getElementById(`${side}-hp-bar`);
  bar.style.width = pct+'%';
  bar.className = 'hp-bar'+(pct<=25?' low':pct<=50?' medium':'');
  document.getElementById(`${side}-hp-text`).textContent = `${Math.max(0,current)} / ${max}`;
}

function renderStatusEffects(side, pet) {
  const container = document.getElementById(`${side}-status`);
  if (!container) return;
  container.innerHTML = '';
  if (!pet.statusEffects || pet.statusEffects.length === 0) return;
  
  const labels = { burn: '灼烧', poison: '中毒', freeze: '冰冻', paralyze: '麻痹', stun: '眩晕', debuff: '减益' };
  pet.statusEffects.forEach(eff => {
    const el = document.createElement('div');
    el.className = `status-icon status-${eff.type}`;
    el.textContent = `${labels[eff.type] || eff.type} (${eff.turns})`;
    container.appendChild(el);
  });
}

async function playBattleAnimationSequence(results, isPvp) {
  const log = document.getElementById(isPvp ? 'pvp-battle-log' : 'battle-log');
  let pPrefix = isPvp ? 'pvp-player' : 'player';
  let ePrefix = isPvp ? 'pvp-enemy' : 'enemy';
  
  let pText = document.getElementById(pPrefix + '-hp-text').textContent;
  let eText = document.getElementById(ePrefix + '-hp-text').textContent;
  let ppHp = parseInt(pText.split('/')[0]);
  let ppMax = parseInt(pText.split('/')[1]);
  let epHp = parseInt(eText.split('/')[0]);
  let wpMax = parseInt(eText.split('/')[1]);

  for(let i=0; i<results.length; i++) {
    const res = results[i];
    
    const p = document.createElement('p'); 
    if (isPvp) {
       p.textContent = `${res.attackerName}使用了${res.skillName}！`;
    } else {
       p.textContent = res.message;
       if(res.critical) p.classList.add('critical'); 
       if(res.typeMultiplier>1) p.classList.add('effective'); 
       if(res.typeMultiplier<1) p.classList.add('not-effective'); 
       if(res.statusEffect) p.style.color='#f59e0b'; 
       if(res.skipped) p.style.color='#60a5fa'; 
       if(res.shieldAbsorbed>0) p.style.color='#67e8f9';
    }
    log.appendChild(p);
    log.scrollTop = log.scrollHeight;
    
    const isPlayerAttacking = isPvp ? (res.attackerId === currentUserId) : res.isPlayerAttacking;
    const attackerSpriteId = isPlayerAttacking ? (pPrefix + '-sprite') : (ePrefix + '-sprite');
    const defenderSpriteId = isPlayerAttacking ? (ePrefix + '-sprite') : (pPrefix + '-sprite');
    
    const attEl = document.getElementById(attackerSpriteId);
    const defEl = document.getElementById(defenderSpriteId);
    
    if (attEl && !res.skipped) {
      attEl.classList.add(isPlayerAttacking ? 'anim-dash-right' : 'anim-dash-left');
      await new Promise(r => setTimeout(r, 200)); 
    }
    
    if(res.damage > 0 || (isPvp && !res.missed)) {
      if(defEl) {
        defEl.classList.add('anim-shake');
        const impact = document.createElement('div');
        impact.className = 'impact-fx';
        defEl.parentElement.appendChild(impact);
        setTimeout(() => impact.remove(), 300);
        
        if (res.damage > 0) {
          const dmgText = document.createElement('div');
          dmgText.className = `damage-text ${res.critical ? 'critical' : ''}`;
          dmgText.textContent = `-${res.damage}`;
          defEl.parentElement.appendChild(dmgText);
          setTimeout(() => dmgText.remove(), 1000);
          
          if (isPlayerAttacking) {
            epHp = Math.max(0, epHp - res.damage);
            updateHpBar(ePrefix, epHp, wpMax);
          } else {
            ppHp = Math.max(0, ppHp - res.damage);
            updateHpBar(pPrefix, ppHp, ppMax);
          }
        }
      }
      if(isPvp) {
         const dp=document.createElement('p'); 
         dp.textContent = res.missed ? '没有命中！' : `造成${res.damage}伤害！${res.critical?' 暴击！':''}`;
         if(res.critical) dp.classList.add('critical');
         log.appendChild(dp);
         log.scrollTop = log.scrollHeight;
      }
      setTimeout(() => defEl && defEl.classList.remove('anim-shake'), 600);
    } else if (res.heal > 0) {
      if(attEl) {
          const healText = document.createElement('div');
          healText.className = `damage-text heal`;
          healText.textContent = `+${res.heal}`;
          attEl.parentElement.appendChild(healText);
          setTimeout(() => healText.remove(), 1000);
          if (isPlayerAttacking) {
            ppHp = Math.min(ppMax, ppHp + res.heal);
            updateHpBar(pPrefix, ppHp, ppMax);
          } else {
            epHp = Math.min(wpMax, epHp + res.heal);
            updateHpBar(ePrefix, epHp, wpMax);
          }
      }
    }
    
    if (attEl) {
      setTimeout(() => attEl.classList.remove('anim-dash-right', 'anim-dash-left'), 300);
    }
    await new Promise(r => setTimeout(r, 800));
  }
}

async function doBattleAction(skillId){
  if(!currentBattleId) return;
  document.querySelectorAll('.skill-btn').forEach(b=>b.disabled=true);
  try {
    const r = await API.battleAction(currentBattleId, skillId);
    
    // Update PP map from server response
    if (r.playerPpMap) { battlePpMap = r.playerPpMap; }
    
    await playBattleAnimationSequence(r.results, false);

    if(r.playerPet) { updateHpBar('player', r.playerPet.current_hp, r.playerPet.max_hp); renderStatusEffects('player', r.playerPet); }
    if(r.wildPet) { updateHpBar('enemy', r.wildPet.current_hp, r.wildPet.max_hp); renderStatusEffects('enemy', r.wildPet); }

    const log = document.getElementById('battle-log');
    if(r.battleEnd){
      currentBattleId = null;
      if(r.playerWin){
        const p=document.createElement('p'); p.textContent=`🎉 胜利！获得 ${r.expGain} 经验 ${r.moneyGain?'+ '+r.moneyGain+'💰':''}`; p.style.color='var(--neon-cyan)'; log.appendChild(p);
        
        // Random Quest Materials Drop on victory
        if (window.QuestSystem && window.currentMapId !== null) {
          const mapId = window.currentMapId;
          let droppedItem = null;
          let droppedName = "";
          
          if (mapId === 1 && Math.random() < 0.6) {
            droppedItem = Math.random() < 0.5 ? 'sulfur' : 'charcoal';
            droppedName = droppedItem === 'sulfur' ? '硫磺矿石' : '木炭灰';
          } else if (mapId === 2 && Math.random() < 0.6) {
            droppedItem = 'pearl';
            droppedName = '深海珍珠';
          } else if (mapId === 4 && Math.random() < 0.6) {
            droppedItem = 'iron_ore';
            droppedName = '铁矿石';
          } else if (mapId === 6 && Math.random() < 0.6) {
            droppedItem = 'frost_water';
            droppedName = '冰霜之水';
          }
          
          if (droppedItem) {
            window.QuestSystem.addMaterial(droppedItem, 1);
            const dp = document.createElement('p');
            dp.textContent = `🎁 战利品掉落: [${droppedName}] x1 (已放入任务背包)`;
            dp.style.color = '#10b981';
            dp.style.fontWeight = 'bold';
            log.appendChild(dp);
          }
        }

        if(r.bossReward){
          const bp=document.createElement('p'); bp.textContent=`👑 Boss奖励：${r.bossReward.essenceName} + ${r.bossReward.money}💰`; bp.style.color='#ffd700'; log.appendChild(bp);
        }
        if(r.levelResult?.evolved){
          setTimeout(()=>showEvolution(r.levelResult), 1500);
        }
        if(r.levelResult?.levelUps?.length){
          const lp=document.createElement('p'); lp.textContent=`⬆️ 升级到 Lv.${r.levelResult.levelUps[r.levelResult.levelUps.length-1]}！`; lp.style.color='var(--exp-blue)'; log.appendChild(lp);
        }
      } else {
        const p=document.createElement('p'); p.textContent='😢 战斗失败...'; p.style.color='var(--hp-red)'; log.appendChild(p);
      }
      log.scrollTop = log.scrollHeight;
      const retFn = window.returnFromBattle || (()=>{ showScreen('hub'); loadPlanets(); refreshTeam(); });
      setTimeout(async () => {
        if (localStorage.getItem('saierhao_auto_heal') === 'true') {
          try { await API.heal(); toast('战斗结束，精灵体力已自动恢复！', 'success'); } catch(e){}
        }
        
        if (r.storyEndDialogues && r.storyEndDialogues.length > 0) {
          let eq = [];
          r.storyEndDialogues.forEach(d => {
            let spriteUrl = null;
            if (d.avatar === 'player') spriteUrl = '/img/player.png?v=15';
            else if (d.avatar && d.avatar.startsWith('npc_')) spriteUrl = `/img/npcs/${d.avatar}.png`;
            else if (d.avatar && d.avatar.startsWith('boss_')) spriteUrl = `/img/pets/${d.avatar.split('_')[1]}.png`;
            else if (d.avatar === 'rogers') spriteUrl = '/img/npcs/npc_engineer.png';
            eq.push({ name: d.character, text: d.text, spriteUrl: spriteUrl, action: d.action });
          });
          let eidx = 0;
          const playEndNext = () => {
            if (eidx < eq.length) {
              const d = eq[eidx++];
              showDialogue(d.name, d.text, d.spriteUrl, playEndNext, d.action);
            } else {
              retFn();
            }
          };
          playEndNext();
        } else {
          retFn();
        }
      }, r.playerWin&&r.levelResult?.evolved?4000:2500);
      return;
    }
    if (r.petFainted && r.nextPet) {
      const p=document.createElement('p');
      p.textContent=`${r.playerPet?.nickname || '我方精灵'}倒下了，${r.nextPet.nickname}上场！`;
      p.style.color='var(--exp-blue)';
      log.appendChild(p);
      log.scrollTop = log.scrollHeight;
      // Reset PP for new pet
      const nextSkills = Array.isArray(r.nextPet.skills) ? r.nextPet.skills : [];
      battlePpMap = {};
      nextSkills.forEach(sid => { const sk = getSkillDef(sid); battlePpMap[sid] = sk ? (sk.pp || 99) : 99; });
      window._currentBattlePet = r.nextPet;
      renderBattlePlayerPet(r.nextPet);
      document.querySelectorAll('.skill-btn').forEach(b=>{ if(b.style.opacity !== '0.4') b.disabled=false; });
      return;
    }
  } catch(err){ toast(err.message,'error'); }
  if (window._currentBattlePet) {
    renderBattleSkillButtons(window._currentBattlePet);
  }
  document.querySelectorAll('.skill-btn').forEach(b=>{ if(b.style.opacity !== '0.4') b.disabled=false; });
}

// Capture - now uses capsule modal
document.getElementById('btn-capture').addEventListener('click', ()=>{
  if(!currentBattleId) return;
  if(window.showCapsuleSelect) showCapsuleSelect();
  else toast('请先购买胶囊','error');
});

// Run
document.getElementById('btn-run').addEventListener('click', async()=>{
  if(!currentBattleId) return;
  try { await API.runAway(currentBattleId); currentBattleId=null; toast('成功逃跑！'); const retFn = window.returnFromBattle || (()=>showScreen('hub')); retFn(); }
  catch(err){ toast(err.message,'error'); }
});

// ===== EVOLUTION =====
function showEvolution(result){
  if(!result.evolved) return;
  const overlay = document.getElementById('evolution-overlay');
  overlay.classList.add('active');
  renderPetSprite(document.getElementById('evolution-old'), result.oldPetId || result.pet.pet_id, 120);
  renderPetSprite(document.getElementById('evolution-new'), result.newPetId, 120);
  document.getElementById('evolution-name').textContent = `进化为 ${result.pet.nickname}！`;
}
document.getElementById('evolution-ok').addEventListener('click',()=>document.getElementById('evolution-overlay').classList.remove('active'));

// ===== PVP =====
ws.on('online_players', (msg) => {
  const list = document.getElementById('online-players-list');
  list.innerHTML = '';
  msg.players.filter(p=>p.userId!==currentUserId).forEach(p=>{
    const item = document.createElement('div');
    item.className = 'player-list-item';
    item.innerHTML = `<span class="player-name">🟢 ${p.username}</span><button class="btn btn-primary btn-sm" onclick="invitePvp(${p.userId})">邀请对战</button>`;
    list.appendChild(item);
  });
  if(list.children.length===0) list.innerHTML='<p style="color:var(--text-dim);padding:16px;text-align:center">暂无其他在线玩家</p>';
});

window.invitePvp = (targetId) => { ws.send({type:'pvp_invite',targetUserId:targetId}); toast('已发送对战邀请'); };

ws.on('pvp_invitation', (msg) => {
  pvpInviteFrom = msg.fromUserId;
  document.getElementById('pvp-invite-text').textContent = `${msg.fromUsername} 向你发起了对战邀请！`;
  document.getElementById('modal-pvp-invite').classList.add('active');
});
document.getElementById('pvp-accept').addEventListener('click',()=>{ ws.send({type:'pvp_accept',fromUserId:pvpInviteFrom}); document.getElementById('modal-pvp-invite').classList.remove('active'); });
document.getElementById('pvp-reject').addEventListener('click',()=>{ ws.send({type:'pvp_reject',fromUserId:pvpInviteFrom}); document.getElementById('modal-pvp-invite').classList.remove('active'); });

ws.on('pvp_invite_sent', ()=>toast('邀请已发送，等待对方回应'));
ws.on('pvp_rejected', (msg)=>toast(`${msg.byUsername} 拒绝了你的邀请`,'error'));
ws.on('pvp_error', (msg)=>toast(msg.message,'error'));

ws.on('pvp_start', (msg) => {
  pvpRoomId = msg.roomId;
  pvpTeam = msg.yourTeam || [];
  pvpActiveIndex = msg.yourActiveIndex || 0;
  showScreen('pvp-battle');
  
  const wInd = document.getElementById('pvp-weather-indicator');
  const weatherMap = { 'sun': '☀️ 晴天', 'rain': '🌧️ 雨天', 'sandstorm': '🌪️ 沙暴', 'hail': '❄️ 冰雹' };
  if (msg.weather && weatherMap[msg.weather]) {
    wInd.textContent = weatherMap[msg.weather];
    wInd.style.display = 'block';
  } else {
    wInd.style.display = 'none';
  }

  const pp=msg.yourPet, ep=msg.opponentPet;
  document.getElementById('pvp-player-name').textContent=pp.nickname;
  document.getElementById('pvp-player-level').textContent=`Lv.${pp.level}`;
  updateHpBar('pvp-player', pp.current_hp, pp.max_hp);
  renderPetSprite(document.getElementById('pvp-player-sprite'),pp.pet_id,140);
  document.getElementById('pvp-enemy-name').textContent=ep.nickname;
  document.getElementById('pvp-enemy-level').textContent=`Lv.${ep.level}`;
  updateHpBar('pvp-enemy', ep.current_hp, ep.max_hp);
  renderPetSprite(document.getElementById('pvp-enemy-sprite'),ep.pet_id,140);
  renderPvpSkillGrid(pp);
  document.getElementById('pvp-battle-log').innerHTML='<p>PVP 对战开始！</p>';
  // Enable/disable switch button based on alive team members
  updatePvpSwitchButton();
});

function renderPvpSkillGrid(pp) {
  const grid=document.getElementById('pvp-skill-grid');
  grid.innerHTML='';
  const ppMap = pp._ppMap || {};
  (pp.skills||[]).forEach(sid=>{
    const sk = getSkillDef(sid);
    const maxPp = sk ? (sk.pp || 99) : 99;
    const curPp = ppMap[sid] !== undefined ? ppMap[sid] : maxPp;
    const noPp = curPp <= 0;
    const btn=document.createElement('button'); btn.className='skill-btn';
    if(sk) btn.classList.add(`type-${sk.type}`);
    if(noPp) btn.style.opacity = '0.4';
    btn.innerHTML=`<span class="skill-name">${getSkillName(sid)}</span><span class="skill-meta">${sk?sk.description:'使用'}</span><span class="skill-pp" style="font-size:11px;color:${noPp?'var(--hp-red)':'var(--text-secondary)'};">${curPp}/${maxPp}</span>`;
    btn.disabled = noPp;
    btn.addEventListener('click',()=>{ ws.send({type:'pvp_action',roomId:pvpRoomId,skillId:sid}); setPvpActionsDisabled(true); });
    grid.appendChild(btn);
  });
}

function setPvpActionsDisabled(disabled) {
  document.getElementById('pvp-skill-grid').querySelectorAll('.skill-btn').forEach(b=>b.disabled=disabled);
  const switchBtn = document.getElementById('btn-pvp-switch');
  if (switchBtn) switchBtn.disabled = disabled;
}

function updatePvpSwitchButton() {
  const switchBtn = document.getElementById('btn-pvp-switch');
  if (!switchBtn) return;
  const aliveOthers = pvpTeam.filter((p, i) => i !== pvpActiveIndex && p.current_hp > 0);
  switchBtn.disabled = aliveOthers.length === 0;
  switchBtn.style.opacity = aliveOthers.length === 0 ? '0.4' : '1';
}

document.getElementById('btn-pvp-switch').addEventListener('click', () => {
  if (!pvpRoomId || pvpTeam.length <= 1) return;
  const grid = document.getElementById('pvp-switch-grid');
  grid.innerHTML = '';
  pvpTeam.forEach((pet, idx) => {
    const isActive = idx === pvpActiveIndex;
    const isFainted = pet.current_hp <= 0;
    const card = document.createElement('div');
    card.style.cssText = `display:flex; align-items:center; gap:12px; padding:12px; border-radius:10px; cursor:${isActive||isFainted?'not-allowed':'pointer'}; border:1px solid ${isActive?'var(--neon-cyan)':isFainted?'rgba(255,0,0,0.3)':'var(--glass-border)'}; background:${isActive?'rgba(0,245,212,0.08)':isFainted?'rgba(255,0,0,0.05)':'rgba(255,255,255,0.03)'}; opacity:${isFainted?'0.5':'1'}; transition:all 0.2s;`;
    const spriteDiv = document.createElement('div');
    spriteDiv.style.cssText = 'width:48px; height:48px; flex-shrink:0;';
    card.appendChild(spriteDiv);
    setTimeout(() => renderPetSprite(spriteDiv, pet.pet_id, 48), 0);
    const hpPct = Math.max(0, Math.min(100, pet.current_hp / pet.max_hp * 100));
    const hpColor = hpPct <= 25 ? 'var(--hp-red)' : hpPct <= 50 ? 'var(--hp-yellow)' : 'var(--hp-green)';
    const info = document.createElement('div');
    info.style.cssText = 'flex:1;';
    info.innerHTML = `
      <div style="font-weight:bold;color:${isActive?'var(--neon-cyan)':'#fff'};font-size:14px;">${pet.nickname} <span style="font-size:12px;color:var(--text-secondary);">Lv.${pet.level}</span>${isActive?' <span style="color:var(--neon-cyan);font-size:11px;">（上场中）</span>':''}</div>
      <div style="display:flex;align-items:center;gap:8px;margin-top:4px;">
        <div style="flex:1;height:6px;background:rgba(255,255,255,0.1);border-radius:3px;overflow:hidden;"><div style="height:100%;width:${hpPct}%;background:${hpColor};border-radius:3px;transition:width 0.3s;"></div></div>
        <span style="font-size:11px;color:var(--text-secondary);min-width:60px;text-align:right;">${Math.max(0,pet.current_hp)}/${pet.max_hp}</span>
      </div>
      ${isFainted?'<div style="font-size:11px;color:var(--hp-red);margin-top:2px;">已倒下</div>':''}
    `;
    card.appendChild(info);
    if (!isActive && !isFainted) {
      card.onmouseenter = () => { card.style.borderColor='var(--neon-cyan)'; card.style.background='rgba(0,245,212,0.06)'; };
      card.onmouseleave = () => { card.style.borderColor='var(--glass-border)'; card.style.background='rgba(255,255,255,0.03)'; };
      card.onclick = () => {
        ws.send({type:'pvp_switch', roomId:pvpRoomId, petIndex:idx});
        document.getElementById('modal-pvp-switch').classList.remove('active');
        setPvpActionsDisabled(true);
      };
    }
    grid.appendChild(card);
  });
  document.getElementById('modal-pvp-switch').classList.add('active');
});

document.getElementById('pvp-switch-close').addEventListener('click', () => {
  document.getElementById('modal-pvp-switch').classList.remove('active');
});

ws.on('pvp_waiting', (msg)=>{ const log=document.getElementById('pvp-battle-log'); const p=document.createElement('p'); p.textContent=msg.message; p.style.color='var(--text-secondary)'; log.appendChild(p); log.scrollTop=log.scrollHeight; });

// Ranked Matchmaking handlers
document.getElementById('btn-ranked-match')?.addEventListener('click', () => {
  ws.send({ type: 'pvp_queue_join' });
});
document.getElementById('btn-ranked-cancel')?.addEventListener('click', () => {
  ws.send({ type: 'pvp_queue_leave' });
});

ws.on('pvp_queue_joined', () => {
  document.getElementById('btn-ranked-match').style.display = 'none';
  document.getElementById('btn-ranked-cancel').style.display = 'block';
  toast('已加入天梯排位队列，正在寻找对手...', 'success');
});

ws.on('pvp_queue_left', () => {
  document.getElementById('btn-ranked-match').style.display = 'block';
  document.getElementById('btn-ranked-cancel').style.display = 'none';
  toast('已取消匹配');
});

ws.on('pvp_ranked_result', (msg) => {
  toast(`排位赛结算：${msg.result === 'win' ? '胜利' : '失败'}！积分: ${msg.oldElo} -> ${msg.newElo}`, msg.result === 'win' ? 'success' : 'error');
  document.getElementById('my-elo-rating').textContent = `积分: ${msg.newElo}`;
});

ws.on('pvp_turn_result', async (msg) => {
  setPvpActionsDisabled(true);
  
  // Update team data
  if (msg.yourTeam) { pvpTeam = msg.yourTeam; }
  if (msg.yourActiveIndex !== undefined) { pvpActiveIndex = msg.yourActiveIndex; }
  
  await playBattleAnimationSequence(msg.results, true);
  
  const log=document.getElementById('pvp-battle-log');
  if(msg.yourPet) {
    updateHpBar('pvp-player',msg.yourPet.current_hp,msg.yourPet.max_hp);
    if(msg.youSwitched) {
      document.getElementById('pvp-player-name').textContent=msg.yourPet.nickname;
      document.getElementById('pvp-player-level').textContent=`Lv.${msg.yourPet.level}`;
      renderPetSprite(document.getElementById('pvp-player-sprite'),msg.yourPet.pet_id,140);
      renderPvpSkillGrid(msg.yourPet);
      const p=document.createElement('p'); p.textContent=`你换上了 ${msg.yourPet.nickname}！`; p.style.color='#f59e0b'; log.appendChild(p);
    }
  }
  if(msg.opponentPet) {
    updateHpBar('pvp-enemy',msg.opponentPet.current_hp,msg.opponentPet.max_hp);
    if(msg.opponentSwitched) {
      document.getElementById('pvp-enemy-name').textContent=msg.opponentPet.nickname;
      document.getElementById('pvp-enemy-level').textContent=`Lv.${msg.opponentPet.level}`;
      renderPetSprite(document.getElementById('pvp-enemy-sprite'),msg.opponentPet.pet_id,140);
      const p=document.createElement('p'); p.textContent=`对手换上了 ${msg.opponentPet.nickname}！`; p.style.color='#f59e0b'; log.appendChild(p);
    }
  }
  if(msg.battleEnd){
    const won=msg.winnerId===currentUserId;
    const p=document.createElement('p'); p.textContent=won?'🎉 你赢了！':'😢 你输了...'; p.style.color=won?'var(--neon-cyan)':'var(--hp-red)'; log.appendChild(p);
    log.scrollTop=log.scrollHeight;
    setTimeout(()=>{ 
      showScreen('hub'); 
      refreshTeam(); 
      document.getElementById('btn-ranked-match').style.display = 'block';
      document.getElementById('btn-ranked-cancel').style.display = 'none';
    },3000);
  } else {
    setPvpActionsDisabled(false);
    updatePvpSwitchButton();
  }
});

ws.on('pvp_opponent_disconnected', ()=>{ toast('对手已断开连接','error'); setTimeout(()=>showScreen('hub'),1500); });

// ===== POKEDEX =====
let _pokedexData = null;
let _pokedexMode = 'pets'; // 'pets' or 'boss'
let _pokedexSearchTerm = '';

document.getElementById('pokedex-search-input')?.addEventListener('input', (e) => {
  _pokedexSearchTerm = e.target.value.trim().toLowerCase();
  renderPokedex();
});

['pokedex-filter-type', 'pokedex-filter-form', 'pokedex-filter-skill'].forEach(id => {
  document.getElementById(id)?.addEventListener('change', () => {
    renderPokedex();
  });
});

document.querySelectorAll('#section-pokedex .pokedex-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#section-pokedex .pokedex-tab').forEach(t => t.classList.toggle('active', t === tab));
    _pokedexMode = tab.dataset.dex;
    renderPokedex();
  });
});

async function loadPokedex() {
  if (!_pokedexData) {
    try {
      _pokedexData = await API.pokedex();
    } catch(e) { toast(e.message, 'error'); return; }
  }
  renderPokedex();
}

function renderPokedex() {
  if (!_pokedexData) return;
  const container = document.getElementById('pokedex-container');
  container.innerHTML = '';
  let pets = _pokedexData.pets || [];
  const typeLabels = {
    fire: `${TYPE_ICONS.fire} 火系`,
    water: `${TYPE_ICONS.water} 水系`,
    grass: `${TYPE_ICONS.grass} 草系`,
    electric: `${TYPE_ICONS.electric} 电系`,
    light: `${TYPE_ICONS.light} 光系`,
    dark: `${TYPE_ICONS.dark} 暗系`,
    normal: `${TYPE_ICONS.normal} 普通系`
  };
  
  // Populate skills dropdown once
  const skillSelect = document.getElementById('pokedex-filter-skill');
  if (skillSelect && skillSelect.children.length <= 1 && _pokedexData.skills) {
    _pokedexData.skills.sort((a, b) => a.name.localeCompare(b.name)).forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.innerHTML = `${s.name} (${TYPE_NAMES[s.type]||s.type}系)`;
      skillSelect.appendChild(opt);
    });
  }

  // Get filter values
  const filterType = document.getElementById('pokedex-filter-type')?.value || 'all';
  const filterForm = document.getElementById('pokedex-filter-form')?.value || 'all';
  const filterSkillId = parseInt(document.getElementById('pokedex-filter-skill')?.value || '0', 10);

  // Apply filters
  pets = pets.filter(p => {
    // 1. Search term
    if (_pokedexSearchTerm) {
      const searchTypeStr = (TYPE_NAMES[p.type] || p.type) + '系';
      if (!p.name.toLowerCase().includes(_pokedexSearchTerm) && !searchTypeStr.toLowerCase().includes(_pokedexSearchTerm)) {
        return false;
      }
    }
    // 2. Type filter
    if (filterType !== 'all' && p.type !== filterType) return false;
    // 3. Form filter
    if (filterForm !== 'all' && p.form !== filterForm) return false;
    // 4. Skill filter
    if (filterSkillId > 0) {
      const canLearn = p.learnset?.some(s => s.skillId === filterSkillId);
      if (!canLearn) return false;
    }
    return true;
  });
  
  if (_pokedexMode === 'boss') {
    // Boss pokedex: show Boss evolution lines
    const bossLines = [
      { name: '焱龙帝系列', ids: [19,20,21], theme: 'fire', planet: '火焰星' },
      { name: '渊鲲王系列', ids: [22,23,24], theme: 'water', planet: '海洋星' },
      { name: '蛮荒古树系列', ids: [25,26,27], theme: 'grass', planet: '丛林星' },
      { name: '天雷兽系列', ids: [28,29,30], theme: 'electric', planet: '雷霆星' },
      { name: '虚空魔神系列', ids: [31,32,33], theme: 'dark', planet: '光暗星' }
    ];
    bossLines.forEach(line => {
      const section = document.createElement('div');
      section.className = 'dex-boss-section glass-card';
      section.innerHTML = `<h3 class="dex-boss-title"><span class="dex-boss-planet">${line.planet}</span> ${line.name}</h3>`;
      const grid = document.createElement('div');
      grid.className = 'dex-evo-chain';
      
      let drawnCount = 0;
      line.ids.forEach(id => {
        const pet = pets.find(p => p.id === id);
        if (!pet) return;
        if (drawnCount > 0) {
          const arrow = document.createElement('div');
          arrow.className = 'dex-evo-arrow';
          arrow.textContent = '→';
          grid.appendChild(arrow);
        }
        drawnCount++;
        const card = document.createElement('div');
        card.className = `dex-card dex-card-boss type-${pet.type}`;
        card.innerHTML = `<div class="dex-card-sprite" id="dex-sp-${pet.id}"></div><div class="dex-card-name">${pet.name}</div><div class="dex-card-form">${pet.form}</div>`;
        card.addEventListener('click', () => showDexDetail(pet));
        grid.appendChild(card);
        setTimeout(() => renderPetSprite(document.getElementById(`dex-sp-${pet.id}`), pet.id, 72), 0);
      });
      
      if (drawnCount > 0) {
        section.appendChild(grid);
        container.appendChild(section);
      }
    });
  } else {
    // Normal pet pokedex: group by type
    const normalPets = pets.filter(p => !p.isBossLine);
    const types = ['fire','water','grass','electric','light','dark','normal'];
    types.forEach(type => {
      const typePets = normalPets.filter(p => p.type === type);
      if (typePets.length === 0) return;
      const section = document.createElement('div');
      section.className = 'dex-type-section';
      section.innerHTML = `<h3 class="dex-type-title">${typeLabels[type] || type}</h3>`;
      const grid = document.createElement('div');
      grid.className = 'dex-grid';
      typePets.forEach(pet => {
        const rarity = getPetSpeciesRarity(pet);
        const card = document.createElement('div');
        card.className = `dex-card type-${pet.type}`;
        card.innerHTML = `<div class="dex-card-sprite" id="dex-sp-${pet.id}"></div><div class="dex-card-name">${pet.name}</div><div class="dex-card-form">${pet.form} <span style="font-size:10px;color:${rarity.color};font-weight:bold;margin-left:4px">[种族:${rarity.tier}]</span></div>`;
        card.addEventListener('click', () => showDexDetail(pet));
        grid.appendChild(card);
        setTimeout(() => renderPetSprite(document.getElementById(`dex-sp-${pet.id}`), pet.id, 64, true), 0);
      });
      section.appendChild(grid);
      container.appendChild(section);
    });
  }
}

function showDexDetail(pet) {
  const modal = document.getElementById('modal-dex-detail');
  const content = document.getElementById('dex-detail-content');
  modal.classList.add('active');
  
  // Build evolution chain
  let evoHtml = '';
  if (pet.isBossLine || pet.evolution || pet.form !== '幼体') {
    // Find entire evo chain
    const allPets = _pokedexData.pets;
    let chain = [pet];
    // Find root
    let root = pet;
    let visited = new Set([pet.id]);
    for (let i = 0; i < 5; i++) {
      const parent = allPets.find(p => p.evolution && p.evolution.to === root.id);
      if (parent && !visited.has(parent.id)) { root = parent; visited.add(parent.id); chain.unshift(parent); }
      else break;
    }
    // Find children
    let current = pet;
    visited = new Set(chain.map(c => c.id));
    for (let i = 0; i < 5; i++) {
      if (!current.evolution) break;
      const next = allPets.find(p => p.id === current.evolution.to);
      if (next && !visited.has(next.id)) { chain.push(next); visited.add(next.id); current = next; }
      else break;
    }
    // De-dup and keep order
    const uniqueChain = [];
    const seen = new Set();
    chain.forEach(c => { if (!seen.has(c.id)) { seen.add(c.id); uniqueChain.push(c); } });
    
    evoHtml = `<div class="dex-detail-section"><h4>进化链</h4><div class="dex-evo-chain dex-evo-detail">`;
    uniqueChain.forEach((ep, idx) => {
      if (idx > 0) evoHtml += `<div class="dex-evo-arrow">→<br><small>Lv.${uniqueChain[idx-1].evolution?.level || '?'}</small></div>`;
      const isActive = ep.id === pet.id ? ' dex-evo-active' : '';
      evoHtml += `<div class="dex-evo-node${isActive}"><div class="dex-card-sprite" id="dex-detail-sp-${ep.id}"></div><div class="dex-card-name">${ep.name}</div><div class="dex-card-form">${ep.form}</div></div>`;
    });
    evoHtml += '</div></div>';
  }
  
  // Stats
  const statNames = {hp:'HP',attack:'物攻',defense:'物防',spAttack:'法攻',spDefense:'法防',speed:'速度'};
  const maxStat = 160;
  let statsHtml = '<div class="dex-detail-section"><h4>基础属性</h4>';
  Object.entries(statNames).forEach(([k,n]) => {
    const v = pet.baseStats[k] || 0;
    const pct = Math.min(100, v / maxStat * 100);
    statsHtml += `<div class="stat-bar-row"><span class="stat-label">${n}</span><div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${pct}%;background:${pct>60?'var(--hp-green)':pct>35?'var(--hp-yellow)':'var(--hp-red)'}"></div></div><span class="stat-value">${v}</span></div>`;
  });
  statsHtml += '</div>';

  // Skills
  let skillsHtml = '<div class="dex-detail-section"><h4>可学习技能</h4><div class="dex-skills-list">';
  (pet.learnset || []).forEach(ls => {
    const sk = SKILLS_MAP[ls.skillId];
    skillsHtml += `<div class="dex-skill-item"><span class="dex-skill-level">Lv.${ls.level}</span><span class="dex-skill-name">${sk ? sk.name : '技能#'+ls.skillId}</span><span class="dex-skill-info">${sk ? (sk.power ? '威力'+sk.power : '辅助') : ''}</span></div>`;
  });
  skillsHtml += '</div></div>';
  
  // Lore & Capture guide
  let loreHtml = '';
  if (pet.lore) loreHtml += `<div class="dex-detail-section"><h4>📜 背景故事</h4><p class="dex-lore">${pet.lore}</p></div>`;
  if (pet.captureGuide) loreHtml += `<div class="dex-detail-section"><h4>🎯 收服攻略</h4><p class="dex-capture">${pet.captureGuide}</p></div>`;
  if (pet.captureNotes) loreHtml += `<div class="dex-detail-section dex-warning"><p>${pet.captureNotes}</p></div>`;
  
  content.innerHTML = `
    <div class="dex-detail-header">
      <div class="dex-detail-sprite" id="dex-detail-main-sprite"></div>
      <h2 class="dex-detail-name">${pet.name}</h2>
      <div class="dex-detail-badges">
        <span class="pet-type-badge type-${pet.type}">${TYPE_ICONS[pet.type]||''} ${TYPE_NAMES[pet.type]||''}系</span>
        <span class="dex-form-badge">${pet.form}</span>
        <span style="font-size:12px;color:${getPetSpeciesRarity(pet).color};font-weight:bold;padding:2px 8px;border:1px solid ${getPetSpeciesRarity(pet).color};border-radius:12px;" title="决定这个品种的精灵基础实力强弱">种族阶层: ${getPetSpeciesRarity(pet).tier} ${getPetSpeciesRarity(pet).text}</span>
        ${pet.isBossLine ? '<span class="dex-boss-badge">👑 Boss系列</span>' : ''}
      </div>
      <p class="dex-detail-desc">${pet.description}</p>
    </div>
    ${evoHtml}
    ${statsHtml}
    ${skillsHtml}
    ${loreHtml}
  `;
  
  setTimeout(() => {
    renderPetSprite(document.getElementById('dex-detail-main-sprite'), pet.id, 120);
    // Render evo chain sprites
    if (_pokedexData) {
      _pokedexData.pets.forEach(p => {
        const el = document.getElementById(`dex-detail-sp-${p.id}`);
        if (el) renderPetSprite(el, p.id, 56);
      });
    }
  }, 0);
}

document.getElementById('dex-detail-close').addEventListener('click', () => {
  document.getElementById('modal-dex-detail').classList.remove('active');
});

// ===== INIT =====
(async function init(){
  const autoHealToggle = document.getElementById('auto-heal-toggle');
  if (autoHealToggle) {
    autoHealToggle.checked = localStorage.getItem('saierhao_auto_heal') === 'true';
    autoHealToggle.addEventListener('change', (e) => {
      localStorage.setItem('saierhao_auto_heal', e.target.checked);
      if (e.target.checked) toast('已开启自动治疗！');
    });
  }

  // ===== CHAT SYSTEM =====
  let chatOpen = false;
  let chatUnread = 0;
  const chatToggle = document.getElementById('chat-float-toggle');
  const chatPanel = document.getElementById('chat-float-panel');
  const chatClose = document.getElementById('chat-float-close');
  const chatMessages = document.getElementById('chat-messages');
  const chatInput = document.getElementById('chat-input');
  const chatSend = document.getElementById('chat-send');
  const chatBadge = document.getElementById('chat-unread-badge');

  function toggleChat() {
    chatOpen = !chatOpen;
    chatPanel.classList.toggle('open', chatOpen);
    if (chatOpen) {
      chatUnread = 0;
      chatBadge.style.display = 'none';
      chatMessages.scrollTop = chatMessages.scrollHeight;
      chatInput.focus();
    }
  }

  if (chatToggle) chatToggle.addEventListener('click', toggleChat);
  if (chatClose) chatClose.addEventListener('click', () => { chatOpen = true; toggleChat(); });

  function renderChatMsg(msg, prepend = false) {
    const div = document.createElement('div');
    const isSelf = msg.userId === currentUserId;
    div.className = `chat-msg${isSelf ? ' self' : ''}`;
    const t = new Date(msg.time);
    const timeStr = `${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}`;
    div.innerHTML = `
      <div class="chat-msg-user">${escapeHtml(msg.username)}</div>
      <div class="chat-msg-text">${escapeHtml(msg.text)}</div>
      <div class="chat-msg-time">${timeStr}</div>
    `;
    if (prepend) chatMessages.prepend(div);
    else chatMessages.appendChild(div);
    return div;
  }



  function sendChat() {
    const text = chatInput.value.trim();
    if (!text || !window.ws) return;
    window.ws.send({ type: 'chat_message', text });
    chatInput.value = '';
  }

  if (chatSend) chatSend.addEventListener('click', sendChat);
  if (chatInput) chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); sendChat(); }
  });

  // WebSocket chat handlers
  if (window.ws) {
    window.ws.on('chat_history', (msg) => {
      chatMessages.innerHTML = '';
      (msg.messages || []).forEach(m => renderChatMsg(m));
      chatMessages.scrollTop = chatMessages.scrollHeight;
    });

    window.ws.on('chat_new', (msg) => {
      renderChatMsg(msg.message);
      if (window.showSceneChatBubble) {
        window.showSceneChatBubble(msg.message.userId, msg.message.text, currentUserId);
      }
      chatMessages.scrollTop = chatMessages.scrollHeight;
      if (!chatOpen) {
        chatUnread++;
        chatBadge.textContent = chatUnread > 99 ? '99+' : chatUnread;
        chatBadge.style.display = 'flex';
      }
    });
  }

  // Hook chat nav button is removed because we now use a floating chat only

  if(API.token){
    try { ws.connect(API.token); await loadGame(); } catch(e){ showScreen('auth'); }
  } else { showScreen('auth'); }

  // Cyber card 3D tilt
  const authContainer = document.querySelector('.auth-container');
  const authCard = document.querySelector('.cyber-card');
  if (authContainer && authCard) {
    authContainer.addEventListener('mousemove', (e) => {
      const rect = authCard.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;
      const rotateX = -y / 20;
      const rotateY = x / 20;
      authCard.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
    });
    authContainer.addEventListener('mouseleave', () => {
      authCard.style.transform = `perspective(1000px) rotateX(0) rotateY(0)`;
    });
  }
})();

// ===== SOCIAL (Friends & Leaderboard) =====
async function loadSocial() {
  // Setup tabs
  document.querySelectorAll('#section-social .pokedex-tab').forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll('#section-social .pokedex-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('social-friends').style.display = tab.dataset.social === 'friends' ? 'block' : 'none';
      document.getElementById('social-leaderboard').style.display = tab.dataset.social === 'leaderboard' ? 'block' : 'none';
      document.getElementById('social-achievements').style.display = tab.dataset.social === 'achievements' ? 'block' : 'none';
      if (tab.dataset.social === 'friends') loadFriends();
      if (tab.dataset.social === 'achievements') loadAchievements();
      if (tab.dataset.social === 'leaderboard') {
        const activeLb = document.querySelector('#social-leaderboard .shop-sub-tab.active');
        if(activeLb) loadLeaderboard(activeLb.dataset.lb);
        else loadLeaderboard('money');
      }
    };
  });

  // Setup leaderboard sub-tabs
  document.querySelectorAll('#social-leaderboard .shop-sub-tab').forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll('#social-leaderboard .shop-sub-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      loadLeaderboard(tab.dataset.lb);
    };
  });

  // Setup add friend button
  const addBtn = document.getElementById('btn-add-friend');
  if (addBtn) {
    addBtn.onclick = async () => {
      const input = document.getElementById('friend-username');
      const username = input.value.trim();
      if (!username) return;
      try {
        const res = await API.addFriend(username);
        toast(res.message);
        input.value = '';
        loadFriends();
      } catch(e) { toast(e.message, 'error'); }
    };
  }

  // Initial load
  loadFriends();
}

async function loadFriends() {
  const container = document.getElementById('friends-list');
  if (!container) return;
  container.innerHTML = '<p style="color:var(--text-dim)">加载中...</p>';
  try {
    const res = await API.getFriends();
    container.innerHTML = '';
    if (!res.friends || res.friends.length === 0) {
      container.innerHTML = '<p style="color:var(--text-dim)">暂无好友</p>';
      return;
    }
    res.friends.forEach(f => {
      const card = document.createElement('div');
      card.className = 'glass-card';
      card.style.padding = '12px';
      card.style.display = 'flex';
      card.style.justifyContent = 'space-between';
      card.style.alignItems = 'center';
      
      let statusHtml = '';
      if (f.status === 'accepted') {
        statusHtml = '<span style="color:var(--hp-green);font-size:12px;">✅ 已添加</span>';
      } else {
        if (f.sender_id === currentUserId) {
          statusHtml = '<span style="color:var(--text-dim);font-size:12px;">⌛ 等待验证</span>';
        } else {
          statusHtml = `
            <button class="btn btn-primary btn-xs" onclick="acceptFriend(${f.friendship_id})">接受</button>
            <button class="btn btn-danger btn-xs" onclick="removeFriend(${f.friendship_id})">拒绝</button>
          `;
        }
      }

      card.innerHTML = `
        <div style="font-weight:bold; font-size: 15px;">👤 ${escapeHtml(f.username)}</div>
        <div style="display:flex; gap:6px; align-items:center;">
          ${statusHtml}
          ${f.status === 'accepted' ? `<button class="btn btn-danger btn-xs" onclick="removeFriend(${f.friendship_id})">删除</button>` : ''}
        </div>
      `;
      container.appendChild(card);
    });
  } catch (e) {
    container.innerHTML = `<p style="color:var(--hp-red)">${e.message}</p>`;
  }
}

async function acceptFriend(id) {
  try { await API.acceptFriend(id); toast('已添加好友'); loadFriends(); } catch(e) { toast(e.message, 'error'); }
}
window.acceptFriend = acceptFriend;

async function removeFriend(id) {
  try { await API.removeFriend(id); toast('已删除'); loadFriends(); } catch(e) { toast(e.message, 'error'); }
}
window.removeFriend = removeFriend;

async function loadLeaderboard(type) {
  const container = document.getElementById('leaderboard-list');
  if (!container) return;
  container.innerHTML = '<p style="color:var(--text-dim)">加载中...</p>';
  try {
    const res = await API.getLeaderboard(type);
    container.innerHTML = '';
    if (!res.topPlayers || res.topPlayers.length === 0) {
      container.innerHTML = '<p style="color:var(--text-dim)">暂无数据</p>';
      return;
    }
    res.topPlayers.forEach((p, idx) => {
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.justifyContent = 'space-between';
      row.style.padding = '10px 15px';
      row.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
      row.style.alignItems = 'center';

      let rankColor = 'var(--text-primary)';
      let rankIcon = `#${idx + 1}`;
      if (idx === 0) { rankColor = '#ffd700'; rankIcon = '🥇 1'; }
      if (idx === 1) { rankColor = '#c0c0c0'; rankIcon = '🥈 2'; }
      if (idx === 2) { rankColor = '#cd7f32'; rankIcon = '🥉 3'; }

      let scoreLabel = '';
      if (type === 'money') scoreLabel = '💰 ' + p.score;
      else if (type === 'level') scoreLabel = 'Lv.' + p.score;
      else if (type === 'pets') scoreLabel = p.score + ' 只';
      else if (type === 'pvp') scoreLabel = p.score + ' 胜';

      row.innerHTML = `
        <div style="font-weight:bold; color:${rankColor}; width: 50px;">${rankIcon}</div>
        <div style="flex:1; font-weight:500;">${escapeHtml(p.username)}</div>
        <div style="color:var(--neon-cyan); font-weight:bold;">${scoreLabel}</div>
      `;
      container.appendChild(row);
    });
  } catch (e) {
    container.innerHTML = `<p style="color:var(--hp-red)">${e.message}</p>`;
  }
}

// ===== ACHIEVEMENTS =====
async function loadAchievements() {
  try {
    // Check for new unlocks first
    const checkRes = await API.checkAchievements();
    if (checkRes.newUnlocks && checkRes.newUnlocks.length > 0) {
      showAchievementCelebration(checkRes.newUnlocks[0]);
    }
    const res = await API.getAchievements();
    const header = document.getElementById('achievement-header');
    const grid = document.getElementById('achievement-grid');
    if (!header || !grid) return;
    const pct = res.total > 0 ? (res.unlockedCount / res.total * 100) : 0;
    header.innerHTML = `
      <span class="achievement-progress-text">${res.unlockedCount}/${res.total}</span>
      <div class="achievement-progress-bar"><div class="achievement-progress-fill" style="width:${pct}%"></div></div>
    `;
    grid.innerHTML = '';
    res.achievements.forEach(a => {
      const card = document.createElement('div');
      card.className = `achievement-card ${a.unlocked ? 'unlocked' : 'locked'}`;
      card.innerHTML = `
        <div class="achievement-icon">${a.icon}</div>
        <div class="achievement-info">
          <div class="achievement-name">${a.name}</div>
          <div class="achievement-desc">${a.desc}</div>
          ${a.unlocked && a.unlockedAt ? `<div class="achievement-time">✅ ${new Date(a.unlockedAt).toLocaleDateString()}</div>` : ''}
        </div>
        <span class="achievement-badge">${a.unlocked ? '已解锁' : '🔒'}</span>
      `;
      grid.appendChild(card);
    });
  } catch(e) { toast(e.message, 'error'); }
}

function showAchievementCelebration(achievement) {
  const el = document.getElementById('achievement-celebration');
  if (!el) return;
  document.getElementById('achievement-celebration-icon').textContent = achievement.icon;
  document.getElementById('achievement-celebration-name').textContent = achievement.name;
  document.getElementById('achievement-celebration-desc').textContent = achievement.desc;
  el.classList.add('active');
  setTimeout(() => el.classList.remove('active'), 3000);
}

// ===== DAILY QUESTS =====
async function loadDailyQuests() {
  try {
    const res = await API.getDailyQuests();
    document.getElementById('quest-reset-hint').textContent = `今日任务 (${res.today}) · 每日0点重置`;
    const list = document.getElementById('quest-list');
    if (!list) return;
    list.innerHTML = '';
    let hasClaimable = false;
    window._trackerData = window._trackerData || { story: null, dailies: [] };
    window._trackerData.dailies = res.quests;
    res.quests.forEach(q => {
      const done = q.progress >= q.target;
      const claimed = !!q.reward_claimed;
      if (done && !claimed) hasClaimable = true;
      const pct = Math.min(100, q.target > 0 ? q.progress / q.target * 100 : 0);
      const card = document.createElement('div');
      card.className = `quest-card ${done ? 'completed' : ''} ${claimed ? 'claimed' : ''}`;
      card.innerHTML = `
        <div class="quest-header">
          <span class="quest-icon">${q.icon}</span>
          <div class="quest-info"><div class="quest-name">${q.name}</div><div class="quest-desc">${q.desc}</div></div>
        </div>
        <div class="quest-progress-bar"><div class="quest-progress-fill" style="width:${pct}%"></div></div>
        <div class="quest-progress-text">${q.progress}/${q.target}</div>
        <div class="quest-reward">
          <span class="quest-reward-amount">奖励: ${q.reward_money} 💰</span>
          ${claimed ? '<span style="color:var(--text-dim);font-size:13px">✅ 已领取</span>' : (done ? `<button class="quest-claim-btn" data-qid="${q.id}">领取奖励</button>` : '<span style="color:var(--text-dim);font-size:13px">进行中...</span>')}
        </div>
      `;
      if (done && !claimed) {
        card.querySelector('.quest-claim-btn')?.addEventListener('click', async () => {
          try {
            const r = await API.claimQuestReward(q.id);
            toast(r.message);
            document.getElementById('hub-money').textContent = formatMoney(r.playerMoney);
            loadDailyQuests();
          } catch(e) { toast(e.message, 'error'); }
        });
      }
      list.appendChild(card);
    });
    // Red dot
    const dot = document.getElementById('quest-red-dot');
    if (dot) dot.style.display = hasClaimable ? 'block' : 'none';
    if (window.renderQuestTracker) window.renderQuestTracker();
  } catch(e) { toast(e.message, 'error'); }
}

// ===== STORY QUESTS =====
async function loadStoryQuests() {
  try {
    const res = await API.getStoryQuests();
    const list = document.getElementById('story-quest-list');
    if (!list) return;
    list.innerHTML = '';
    
    window._trackerData = window._trackerData || { stories: [], dailies: [] };
    window._trackerData.stories = [];

    if (!res.quests || res.quests.length === 0) {
      list.innerHTML = '<p style="color:var(--text-dim);padding:20px;text-align:center;">暂无主线剧情，去各大星球探索吧！</p>';
      const tracker = document.getElementById('quest-tracker-container');
      if (tracker) tracker.style.display = 'none';
      return;
    }

    res.quests.forEach(q => {
      const pData = res.storyData[q.planet_id];
      if (!pData) return;
      
      const stepDef = pData.steps.find(s => s.step === q.quest_step);
      const card = document.createElement('div');
      card.className = 'story-quest-card';
      let statusHtml = '';
      
      let targetType = '';
      let targetId = '';
      if (stepDef) {
        if (stepDef.type === 'npc_talk' || stepDef.type === 'dialogue') {
          targetType = 'npc';
          targetId = stepDef.targetId || '';
        } else if (stepDef.type === 'boss_battle') {
          targetType = 'boss';
        }
      }

      if (q.status === 'completed') {
        statusHtml = '<span style="color:var(--hp-green)">✅ 已通关</span>';
      } else {
        // Show meaningful progress text based on step type
        let progressText = '';
        if (stepDef) {
          if (stepDef.type === 'npc_talk') {
            progressText = '💬 前往与NPC对话';
          } else if (stepDef.type === 'dialogue') {
            progressText = '📖 剧情进行中';
          } else if (stepDef.type === 'boss_battle') {
            progressText = `⚔️ 击败Boss (${q.progress}/${stepDef.targetCount})`;
          } else {
            progressText = `进度: ${q.progress}/${stepDef.targetCount}`;
          }
        }
        statusHtml = `
          <div style="display:flex; flex-direction:column; gap:6px; align-items:flex-end;">
            <span style="color:var(--neon-cyan)">${progressText}</span>
            <button class="btn btn-sm btn-outline-danger quest-abandon-btn" data-pid="${q.planet_id}" style="padding: 2px 6px; font-size: 11px; background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.4); color: #f87171; border-radius: 4px; cursor: pointer;">放弃任务</button>
          </div>
        `;

        window._trackerData.stories.push({
          id: q.id,
          planet_id: q.planet_id,
          quest_step: q.quest_step,
          title: `${pData.planetName} - 剧情任务`,
          desc: stepDef ? stepDef.description : '正在探索...',
          progress: progressText,
          planetId: q.planet_id,
          sceneIndex: q.targetSceneIndex || 0,
          targetType: targetType,
          targetId: targetId
        });
      }

      card.innerHTML = `
        <div class="story-quest-info">
          <h4>${pData.planetName} - 剧情任务</h4>
          <p>${q.status === 'completed' ? '本星球的危机已经解除。' : (stepDef ? stepDef.description : '正在探索中...')}</p>
        </div>
        <div class="story-quest-status">
          ${statusHtml}
        </div>
      `;

      if (q.status !== 'completed') {
        card.style.cursor = 'pointer';
        card.addEventListener('click', (e) => {
          if (e.target.classList.contains('quest-abandon-btn')) return;
          document.getElementById('section-quests').classList.remove('active');
          window.navigateQuest(q.planet_id, q.targetSceneIndex || 0, targetType, targetId);
        });

        card.querySelector('.quest-abandon-btn')?.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (confirm('确定要放弃该主线任务吗？放弃后进度将重置，您需要重新进入本星球接受任务。')) {
            try {
              await API.abandonStoryQuest(q.planet_id);
              toast('任务已放弃');
              loadStoryQuests();
            } catch (err) {
              toast(err.message, 'error');
            }
          }
        });
      }

      list.appendChild(card);
    });

    if (window.renderQuestTracker) window.renderQuestTracker();
  } catch(e) { console.error('Failed to load story quests:', e); }
}

window.navigateQuest = function(planetId, sceneIndex, targetType, targetId) {
  console.log('[navigateQuest] navigating to planet:', planetId, 'scene:', sceneIndex, 'target:', targetType, targetId);
  showSection('planets');
  if (targetType) {
    window._questNavigationTarget = { type: targetType, id: targetId };
  } else {
    window._questNavigationTarget = null;
  }
  enterScene(planetId, sceneIndex);
};

window.renderQuestTracker = function() {
  const container = document.getElementById('quest-tracker-container');
  const listEl = document.getElementById('quest-tracker-list');
  const filter = document.getElementById('quest-tracker-filter')?.value || 'all';
  if (!container || !listEl) return;
  
  let html = '';
  const data = window._trackerData || { stories: [], dailies: [] };
  
  if ((filter === 'all' || filter === 'story') && data.stories && data.stories.length > 0) {
    data.stories.forEach(story => {
      html += `
        <div class="quest-tracker-item" style="position:relative; padding-right:32px;">
          <div style="cursor:pointer;" onclick="window.navigateQuest('${story.planetId}', ${story.sceneIndex}, '${story.targetType}', '${story.targetId}')">
            <div style="font-weight:bold;color:var(--neon-blue);font-size:13px;margin-bottom:2px;">[主线] ${story.title}</div>
            <div style="color:var(--text-secondary);font-size:12px;word-break:break-all;">${story.desc}</div>
            <div style="color:var(--neon-cyan);font-size:12px;margin-top:2px;">${story.progress}</div>
          </div>
          <button class="quest-tracker-abandon-btn" data-pid="${story.planetId}" title="放弃任务" style="position:absolute; right:8px; top:8px; background:transparent; border:none; color:var(--text-dim); cursor:pointer; font-size:12px; padding:2px;">❌</button>
        </div>
      `;
    });
  }
  
  if ((filter === 'all' || filter === 'daily') && data.dailies && data.dailies.length > 0) {
    const activeDailies = data.dailies.filter(q => !q.reward_claimed).slice(0, 3);
    activeDailies.forEach(q => {
      const done = q.progress >= q.target;
      html += `
        <div class="quest-tracker-item">
          <div style="font-weight:bold;color:var(--exp-blue);font-size:13px;margin-bottom:2px;">[日常] ${q.name}</div>
          <div style="color:${done ? 'var(--hp-green)' : 'var(--text-secondary)'};font-size:12px;">进度: ${q.progress}/${q.target} ${done ? '(可领取)' : ''}</div>
        </div>
      `;
    });
  }
  
  if (html) {
    container.style.display = 'block';
    listEl.innerHTML = html;
    
    // Bind abandon button listeners
    listEl.querySelectorAll('.quest-tracker-abandon-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const pid = btn.dataset.pid;
        if (confirm('确定要放弃该主线任务吗？放弃后进度将重置，您需要重新进入本星球接受任务。')) {
          try {
            await API.abandonStoryQuest(pid);
            toast('任务已放弃');
            loadStoryQuests();
          } catch (err) {
            toast(err.message, 'error');
          }
        }
      });
    });
  } else {
    container.style.display = 'none';
  }
};

window.loadStoryQuests = loadStoryQuests;

// Quest tabs logic
document.querySelectorAll('#section-quests .pokedex-tabs .pokedex-tab').forEach(tab => {
  if (tab.id === 'quest-tab-daily' || tab.id === 'quest-tab-story') {
    tab.addEventListener('click', () => {
      document.getElementById('quest-tab-daily').classList.remove('active');
      document.getElementById('quest-tab-story').classList.remove('active');
      tab.classList.add('active');
      
      if (tab.id === 'quest-tab-daily') {
        document.getElementById('quest-daily-panel').style.display = 'block';
        document.getElementById('quest-story-panel').style.display = 'none';
        document.getElementById('quest-reset-hint').style.display = 'block';
      } else {
        document.getElementById('quest-daily-panel').style.display = 'none';
        document.getElementById('quest-story-panel').style.display = 'block';
        document.getElementById('quest-reset-hint').style.display = 'none';
      }
    });
  }
});

// ===== DIALOGUE AND STORY PROMPTS =====
let dialogueQueue = [];
let isDialoguePlaying = false;


function clearDialogueEffects() {
  const container = document.getElementById('app-container');
  if (container) container.classList.remove('shake-effect');
  
  const spawns = document.querySelectorAll('.dynamic-spawn');
  spawns.forEach(el => el.remove());
}

function handleDialogueAction(action) {
  if (!action) return;
  
  if (action === 'shake') {
    const container = document.getElementById('app-container');
    if (container) {
      container.classList.remove('shake-effect');
      void container.offsetWidth; // trigger reflow
      container.classList.add('shake-effect');
    }
  } else if (action === 'flash') {
    const flash = document.createElement('div');
    flash.className = 'flash-effect';
    document.body.appendChild(flash);
    setTimeout(() => {
      if (document.body.contains(flash)) document.body.removeChild(flash);
    }, 800);
  } else if (action.startsWith('spawn_npc:')) {
    const npcId = action.split(':')[1];
    const spawn = document.createElement('img');
    spawn.src = `/img/npcs/${npcId}.png`;
    spawn.className = 'dynamic-spawn';
    document.getElementById('scene-view').appendChild(spawn);
  } else if (action.startsWith('spawn_pet:')) {
    const petId = action.split(':')[1];
    const spawn = document.createElement('img');
    spawn.src = `/img/pets/${petId}.png`;
    spawn.className = 'dynamic-spawn';
    document.getElementById('scene-view').appendChild(spawn);
  }
}

function showDialogue(name, text, spriteUrl, callback, action) {
  dialogueQueue.push({ name, text, spriteUrl, callback, action });
  if (!isDialoguePlaying) {
    playNextDialogue();
  }
}

let _dialogueAdvanceHandler = null;

function clearDialogue() {
  dialogueQueue = [];
  isDialoguePlaying = false;
  const overlay = document.getElementById('dialogue-overlay');
  if (overlay) overlay.classList.remove('active');
  if (_dialogueAdvanceHandler) {
    overlay.removeEventListener('click', _dialogueAdvanceHandler);
    overlay.removeEventListener('touchend', _dialogueAdvanceHandler);
    _dialogueAdvanceHandler = null;
  }
  clearDialogueEffects();
}
window.clearDialogue = clearDialogue;

function playNextDialogue() {
  const overlay = document.getElementById('dialogue-overlay');
  
  // Clean up previous handler if any
  if (_dialogueAdvanceHandler) {
    overlay.removeEventListener('click', _dialogueAdvanceHandler);
    overlay.removeEventListener('touchend', _dialogueAdvanceHandler);
    _dialogueAdvanceHandler = null;
  }
  
  if (dialogueQueue.length === 0) {
    overlay.classList.remove('active');
    isDialoguePlaying = false;
    clearDialogueEffects();
    return;
  }
  
  isDialoguePlaying = true;
  const dialog = dialogueQueue.shift();
  
  const nameEl = document.getElementById('dialogue-name');
  const textEl = document.getElementById('dialogue-text');
  const avatarEl = document.getElementById('dialogue-avatar');
  
  nameEl.textContent = dialog.name;
  textEl.innerHTML = dialog.text;
  
  if (dialog.action) {
    handleDialogueAction(dialog.action);
  }
  
  // Set avatar with fallback
  if (dialog.spriteUrl) {
    avatarEl.style.backgroundImage = `url(${dialog.spriteUrl})`;
    avatarEl.style.backgroundSize = 'contain';
    avatarEl.style.backgroundRepeat = 'no-repeat';
    avatarEl.style.backgroundPosition = 'center';
  } else {
    avatarEl.style.backgroundImage = 'none';
  }
  
  overlay.classList.add('active');
  
  // Click/touch to advance
  _dialogueAdvanceHandler = (e) => {
    e.preventDefault();
    e.stopPropagation();
    overlay.removeEventListener('click', _dialogueAdvanceHandler);
    overlay.removeEventListener('touchend', _dialogueAdvanceHandler);
    _dialogueAdvanceHandler = null;
    if (dialog.callback) dialog.callback();
    playNextDialogue();
  };
  
  // Slight delay to prevent immediate clicking if triggered by a click
  setTimeout(() => {
    overlay.addEventListener('click', _dialogueAdvanceHandler);
    overlay.addEventListener('touchend', _dialogueAdvanceHandler);
  }, 300);
}
window.showDialogue = showDialogue;

function promptQuestStart(planetId, onAccept, onDecline) {
  const modal = document.getElementById('modal-story-prompt');
  
  const btnAccept = document.getElementById('btn-story-accept');
  const btnDecline = document.getElementById('btn-story-decline');
  
  // Remove old listeners
  const newAccept = btnAccept.cloneNode(true);
  const newDecline = btnDecline.cloneNode(true);
  btnAccept.parentNode.replaceChild(newAccept, btnAccept);
  btnDecline.parentNode.replaceChild(newDecline, btnDecline);
  
  newAccept.addEventListener('click', () => {
    modal.style.display = 'none';
    if (onAccept) onAccept();
  });
  
  newDecline.addEventListener('click', () => {
    modal.style.display = 'none';
    if (onDecline) onDecline();
  });
  
  modal.style.display = 'flex';
}
window.promptQuestStart = promptQuestStart;

// ===== GACHA =====
async function loadGacha() {
  try {
    const res = await API.getGachaPools();
    const container = document.getElementById('gacha-pools');
    if (!container) return;
    container.innerHTML = '';
    document.getElementById('gacha-result-area').style.display = 'none';
    res.pools.forEach(pool => {
      const card = document.createElement('div');
      card.className = 'gacha-pool-card glass-card';
      let tags = '';
      if (pool.hasRare) tags += '<span class="gacha-tag gacha-tag-rare">含稀有</span>';
      if (pool.hasLegendary) tags += '<span class="gacha-tag gacha-tag-legendary">含传说</span>';
      card.innerHTML = `
        <div class="gacha-pool-icon">${pool.icon}</div>
        <div class="gacha-pool-name">${pool.name}</div>
        <div class="gacha-pool-price">${pool.price} 💰</div>
        <div class="gacha-pool-tags">${tags}<span class="gacha-tag" style="background:rgba(255,255,255,.05);color:var(--text-dim)">${pool.itemCount}种奖品</span></div>
        <button class="btn gacha-pull-btn">🎲 抽一次</button>
      `;
      card.querySelector('.gacha-pull-btn').addEventListener('click', () => pullGacha(pool.key));
      container.appendChild(card);
    });
  } catch(e) { toast(e.message, 'error'); }
}

async function pullGacha(poolKey) {
  // Show spinning animation
  const overlay = document.getElementById('gacha-overlay');
  if (overlay) {
    overlay.classList.add('active');
    // Reset animation
    const ball = overlay.querySelector('.gacha-ball');
    if(ball) { ball.style.animation = 'none'; ball.offsetHeight; ball.style.animation = ''; }
  }
  try {
    const res = await API.pullGacha(poolKey);
    document.getElementById('hub-money').textContent = formatMoney(res.playerMoney);
    // Wait for animation
    await new Promise(r => setTimeout(r, 1800));
    if (overlay) overlay.classList.remove('active');
    // Show result
    const area = document.getElementById('gacha-result-area');
    area.style.display = 'block';
    let rarityHtml = '';
    if (res.result.rarity === 'rare') rarityHtml = '<div class="gacha-result-rarity rare">★ 稀有 ★</div>';
    if (res.result.rarity === 'legendary') rarityHtml = '<div class="gacha-result-rarity legendary">★★ 传说 ★★</div>';
    area.innerHTML = `
      <div class="gacha-result-icon">${res.result.icon}</div>
      <div class="gacha-result-name">${res.result.name}</div>
      <div class="gacha-result-type">${res.message}</div>
      ${rarityHtml}
      <p style="color:var(--text-dim);font-size:12px;margin-top:10px">保底计数: ${res.pity}/10</p>
    `;
    area.style.animation = 'none'; area.offsetHeight; area.style.animation = '';
    toast(res.message);
  } catch(e) {
    if (overlay) overlay.classList.remove('active');
    toast(e.message, 'error');
  }
}

// ===== SOCIAL TAB ENHANCEMENT (achievements & guild tab) =====
const _origLoadSocial = loadSocial;
loadSocial = async function() {
  await _origLoadSocial();
  // Re-bind tabs to include achievements and guild
  document.querySelectorAll('#section-social .pokedex-tab').forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll('#section-social .pokedex-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('social-friends').style.display = tab.dataset.social === 'friends' ? 'block' : 'none';
      document.getElementById('social-leaderboard').style.display = tab.dataset.social === 'leaderboard' ? 'block' : 'none';
      document.getElementById('social-achievements').style.display = tab.dataset.social === 'achievements' ? 'block' : 'none';
      document.getElementById('social-guild').style.display = tab.dataset.social === 'guild' ? 'block' : 'none';
      
      if (tab.dataset.social === 'friends') loadFriends();
      if (tab.dataset.social === 'leaderboard') {
        const activeLb = document.querySelector('#social-leaderboard .shop-sub-tab.active');
        loadLeaderboard(activeLb?.dataset.lb || 'money');
      }
      if (tab.dataset.social === 'achievements') loadAchievements();
      if (tab.dataset.social === 'guild') loadGuild();
    };
  });
};

// ===== ENHANCED HEAL =====
const origHealBtn = document.getElementById('heal-btn');
if (origHealBtn) {
  origHealBtn.replaceWith(origHealBtn.cloneNode(true));
  document.getElementById('heal-btn').addEventListener('click', async () => {
    const icon = document.querySelector('.heal-icon');
    if (icon) { icon.classList.add('healing'); setTimeout(() => icon.classList.remove('healing'), 1000); }
    // Particles
    const center = document.querySelector('.heal-center');
    if (center) {
      for(let i=0;i<6;i++) {
        const p = document.createElement('span');
        p.className = 'heal-particle';
        p.textContent = ['✨','💚','💖','🌟','❤️‍🩹','💫'][i];
        p.style.left = (20 + Math.random()*60) + '%';
        p.style.top = (40 + Math.random()*30) + '%';
        p.style.animationDelay = (i*0.1) + 's';
        center.appendChild(p);
        setTimeout(() => p.remove(), 2000);
      }
    }
    try {
      const r = await API.heal();
      document.getElementById('heal-result').textContent = r.message;
      toast('治疗完成！');
      refreshTeam();
    } catch(err) { toast(err.message, 'error'); }
  });
}

// Check achievements periodically after battles
const _origDoBattleAction = doBattleAction;
// Expose for quest tracking
window.trackQuestProgress = async function(type) {
  // Now handled by server
};

// ===== RECHARGE / REDEEM =====
const btnRecharge = document.getElementById('btn-recharge');
const modalRecharge = document.getElementById('modal-recharge');
const btnSubmitRecharge = document.getElementById('btn-submit-recharge');
const inputRecharge = document.getElementById('recharge-code-input');

if (btnRecharge && modalRecharge) {
  btnRecharge.addEventListener('click', () => {
    inputRecharge.value = '';
    modalRecharge.classList.add('active');
  });
}

if (btnSubmitRecharge && inputRecharge) {
  btnSubmitRecharge.addEventListener('click', async () => {
    const code = inputRecharge.value.trim();
    if (!code) { toast('请输入兑换码', 'error'); return; }
    
    btnSubmitRecharge.disabled = true;
    btnSubmitRecharge.textContent = '兑换中...';
    try {
      const res = await API.redeemCode(code);
      toast(res.message, 'success');
      modalRecharge.classList.remove('active');
      
      // Update money UI immediately
      const me = await API.profile();
      if (me && me.player) {
        document.getElementById('hub-money').textContent = formatMoney(me.player.money);
      }
      
      // Reload bag if we are on the bag tab
      if (document.getElementById('section-bag').classList.contains('active')) {
        if (typeof loadBag === 'function') loadBag();
      }
      
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btnSubmitRecharge.disabled = false;
      btnSubmitRecharge.textContent = '立即兑换';
    }
  });
}

// ===== EXPEDITION LOGIC =====
async function loadExpeditions() {
  try {
    const res = await API.getExpeditions();
    const list = document.getElementById('expedition-list');
    list.innerHTML = '';
    
    if (res.expeditions.length === 0) {
      list.innerHTML = '<div style="text-align:center; padding: 20px; color: var(--text-dim);">当前没有进行中的派遣任务。</div>';
    } else {
      res.expeditions.forEach(exp => {
        const div = document.createElement('div');
        div.className = `quest-card ${exp.completed ? 'completed' : ''}`;
        
        let progressHtml = '';
        let btnHtml = '';
        
        if (exp.completed) {
          progressHtml = `<div class="quest-progress-text" style="color: var(--neon-cyan);">任务已完成！</div>`;
          btnHtml = `<button class="quest-claim-btn" onclick="claimExpedition(${exp.id})">领取奖励</button>`;
        } else {
          const hours = Math.floor(exp.remainingTime / 3600);
          const minutes = Math.floor((exp.remainingTime % 3600) / 60);
          const percent = Math.min(100, Math.floor(((exp.duration - exp.remainingTime) / exp.duration) * 100));
          progressHtml = `
            <div class="quest-progress-bar"><div class="quest-progress-fill" style="width: ${percent}%"></div></div>
            <div class="quest-progress-text">剩余时间：${hours}小时 ${minutes}分钟</div>
          `;
          btnHtml = `
            <div style="display:flex; gap:8px;">
              <button class="btn btn-danger btn-sm" onclick="cancelExpedition(${exp.id})" title="中止派遣并召回精灵，但不会获得任何奖励">中止召回</button>
              <button class="quest-claim-btn" disabled>进行中</button>
            </div>
          `;
        }
        
        div.innerHTML = `
          <div class="quest-header">
            <div class="quest-icon">🚀</div>
            <div class="quest-info">
              <div class="quest-name">${exp.petName} 的派遣任务</div>
              <div class="quest-desc">目标星球：星系边缘 · 预计时长：${exp.duration / 3600}小时</div>
            </div>
            ${btnHtml}
          </div>
          ${progressHtml}
        `;
        list.appendChild(div);
      });
    }
  } catch (err) {
    toast(err.message, 'error');
  }
}

window.claimExpedition = async function(id) {
  try {
    const res = await API.claimExpedition(id);
    toast(res.message, 'success');
    loadExpeditions();
    
    const me = await API.profile();
    if (me && me.player) {
      document.getElementById('hub-money').textContent = formatMoney(me.player.money);
    }
  } catch (err) {
    toast(err.message, 'error');
  }
};

window.cancelExpedition = async function(id) {
  if (!confirm('确定要提前召回精灵吗？中止任务将无法获得任何奖励！')) return;
  try {
    const res = await API.cancelExpedition(id);
    toast(res.message, 'success');
    loadExpeditions();
  } catch (err) {
    toast(err.message, 'error');
  }
};

let selectedExpeditionPetId = null;
let selectedExpeditionDuration = 2;

document.getElementById('btn-new-expedition')?.addEventListener('click', async () => {
  try {
    const me = await API.profile();
    const expRes = await API.getExpeditions();
    
    const busyPetIds = expRes.expeditions.map(e => e.petId);
    const availablePets = (me.storagePets || []).filter(p => !busyPetIds.includes(p.id));

    if (availablePets.length === 0) {
      toast('没有可派遣的闲置精灵！（队伍中的精灵和正在派遣中的精灵无法出任务）', 'error');
      return;
    }
    
    const grid = document.getElementById('expedition-pet-select-grid');
    grid.innerHTML = '';
    selectedExpeditionPetId = null;
    document.getElementById('btn-submit-expedition').disabled = true;
    
    availablePets.forEach(pet => {
      const card = document.createElement('div');
      card.className = 'glass-card pet-select-card';
      card.style.cssText = 'padding: 10px; cursor: pointer; display: flex; align-items: center; gap: 10px; border: 1px solid transparent; transition: all 0.2s;';
      
      card.innerHTML = `
        <div style="width:40px; height:40px; background:var(--glass-bg); border-radius:8px; display:flex; align-items:center; justify-content:center; overflow:hidden;" id="modal-pet-icon-${pet.id}"></div>
        <div style="flex:1">
          <div style="font-weight:bold;">${pet.nickname}</div>
          <div style="font-size:12px; color:var(--text-dim);">Lv.${pet.level}</div>
        </div>
      `;
      
      card.addEventListener('click', () => {
        document.querySelectorAll('.pet-select-card').forEach(c => {
          c.style.borderColor = 'transparent';
          c.style.background = 'var(--glass-bg)';
        });
        card.style.borderColor = 'var(--neon-cyan)';
        card.style.background = 'rgba(0, 245, 212, 0.1)';
        selectedExpeditionPetId = pet.id;
        document.getElementById('btn-submit-expedition').disabled = false;
      });
      
      grid.appendChild(card);
      renderPetSprite(document.getElementById(`modal-pet-icon-${pet.id}`), pet.pet_id, 40);
    });
    
    document.getElementById('modal-expedition-select').classList.add('active');
  } catch (err) {
    toast(err.message, 'error');
  }
});

document.querySelectorAll('#expedition-duration-options .duration-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#expedition-duration-options .duration-btn').forEach(b => {
      b.classList.remove('btn-primary');
      b.classList.add('btn-secondary');
    });
    btn.classList.remove('btn-secondary');
    btn.classList.add('btn-primary');
    selectedExpeditionDuration = parseInt(btn.dataset.duration);
  });
});

document.getElementById('btn-submit-expedition')?.addEventListener('click', async () => {
  if (!selectedExpeditionPetId) return;
  try {
    const res = await API.startExpedition(selectedExpeditionPetId, 1, selectedExpeditionDuration);
    toast(res.message, 'success');
    document.getElementById('modal-expedition-select').classList.remove('active');
    loadExpeditions();
  } catch (err) {
    toast(err.message, 'error');
  }
});

// ===== GUILD LOGIC =====
async function loadGuild() {
  try {
    const res = await API.getGuilds();
    if (res.myGuildId) {
      document.getElementById('guild-unjoined').style.display = 'none';
      document.getElementById('guild-joined').style.display = 'block';
      loadMyGuild();
    } else {
      document.getElementById('guild-unjoined').style.display = 'block';
      document.getElementById('guild-joined').style.display = 'none';
      
      const list = document.getElementById('guild-list');
      list.innerHTML = '';
      if(res.guilds.length === 0) {
        list.innerHTML = '<div style="color:var(--text-dim); text-align:center;">暂无战队，你可以创建一个！</div>';
      } else {
        res.guilds.forEach(g => {
          const div = document.createElement('div');
          div.className = 'player-list-item glass-card';
          div.innerHTML = `
            <div>
              <div class="player-name">${g.name} <span style="font-size:11px; color:var(--text-dim);">(Lv.${g.level})</span></div>
              <div style="font-size:11px; color:var(--text-secondary);">队长: ${g.creator_name} | 人数: ${g.member_count}/50</div>
            </div>
            <button class="btn btn-primary btn-sm" onclick="joinGuild(${g.id})">申请加入</button>
          `;
          list.appendChild(div);
        });
      }
    }
  } catch(e) {
    toast(e.message, 'error');
  }
}

async function loadMyGuild() {
  try {
    const res = await API.getMyGuild();
    document.getElementById('my-guild-name').textContent = res.guild.name + ' (Lv.' + res.guild.level + ')';
    document.getElementById('my-guild-info').textContent = `经验: ${res.guild.exp} / ${res.guild.level * 10000} | 公告: ${res.guild.notice}`;
    
    const list = document.getElementById('guild-members-list');
    list.innerHTML = '';
    res.members.forEach(m => {
      const div = document.createElement('div');
      div.className = `leaderboard-row ${m.user_id === res.myMembership.user_id ? 'leaderboard-row-self' : ''}`;
      div.innerHTML = `
        <div class="lb-rank" style="font-size: 14px; width: 40px; color:var(--text-dim);">${m.role === 'leader'?'队长':'队员'}</div>
        <div class="lb-name">${m.username}</div>
        <div class="lb-score">贡献: ${m.contribution}</div>
      `;
      list.appendChild(div);
    });
  } catch(e) {
    toast(e.message, 'error');
  }
}

document.getElementById('btn-create-guild')?.addEventListener('click', async () => {
  const name = document.getElementById('guild-create-name').value;
  if (!name) return toast('请输入战队名称', 'error');
  try {
    const res = await API.createGuild(name);
    toast(res.message, 'success');
    loadGuild();
    // Update money UI immediately
    const me = await API.profile();
    if (me && me.player) {
      document.getElementById('hub-money').textContent = formatMoney(me.player.money);
    }
  } catch(e) { toast(e.message, 'error'); }
});

window.joinGuild = async function(id) {
  try {
    const res = await API.joinGuild(id);
    toast(res.message, 'success');
    loadGuild();
  } catch(e) { toast(e.message, 'error'); }
};

document.getElementById('btn-guild-leave')?.addEventListener('click', async () => {
  if(!confirm('确定要退出当前战队吗？')) return;
  try {
    const res = await API.leaveGuild();
    toast(res.message, 'success');
    loadGuild();
  } catch(e) { toast(e.message, 'error'); }
});

document.getElementById('btn-guild-donate')?.addEventListener('click', async () => {
  try {
    const res = await API.donateGuild(10000);
    toast(res.message, 'success');
    loadMyGuild();
    // Update money UI immediately
    const me = await API.profile();
    if (me && me.player) {
      document.getElementById('hub-money').textContent = formatMoney(me.player.money);
    }
  } catch(e) { toast(e.message, 'error'); }
});


// ===== BASE SYSTEM =====
let baseItems = [];
let baseInventory = [];
let basePets = [];
let allPlayerPets = [];

document.getElementById('tab-base-furniture')?.addEventListener('click', () => {
  document.getElementById('tab-base-furniture').style.borderBottom = '2px solid var(--neon-cyan)';
  document.getElementById('tab-base-furniture').style.color = 'var(--text-primary)';
  document.getElementById('tab-base-pets').style.borderBottom = 'none';
  document.getElementById('tab-base-pets').style.color = 'var(--text-dim)';
  document.getElementById('base-inventory-list').style.display = 'flex';
  document.getElementById('base-pets-list').style.display = 'none';
});

document.getElementById('tab-base-pets')?.addEventListener('click', () => {
  document.getElementById('tab-base-pets').style.borderBottom = '2px solid var(--neon-cyan)';
  document.getElementById('tab-base-pets').style.color = 'var(--text-primary)';
  document.getElementById('tab-base-furniture').style.borderBottom = 'none';
  document.getElementById('tab-base-furniture').style.color = 'var(--text-dim)';
  document.getElementById('base-inventory-list').style.display = 'none';
  document.getElementById('base-pets-list').style.display = 'flex';
});

async function loadBase() {
  try {
    const invData = await API.inventory();
    baseInventory = invData.items.filter(i => i.item_id.startsWith('base_'));
    
    const baseData = await API.getBase();
    baseItems = baseData.items.map(i => ({
      id: i.id,
      itemId: i.item_id,
      x: i.x,
      y: i.y,
      rotation: i.rotation,
      placed: i.placed === 1
    }));

    const petsData = await API.getBasePets();
    allPlayerPets = petsData.pets || [];
    basePets = allPlayerPets.filter(p => p.in_base === 1).map(p => ({
      ...p,
      x: Math.random() * 500 + 100,
      y: Math.random() * 300 + 100
    }));
    
    renderBaseInventory();
    renderBasePetsList();
    renderBaseViewport();
  } catch(e) {
    toast(e.message, 'error');
  }
}

// Sidebar toggle logic
document.getElementById('btn-collapse-sidebar')?.addEventListener('click', () => {
  const sidebar = document.getElementById('base-sidebar');
  if(sidebar) {
    sidebar.style.width = '0px';
    sidebar.style.padding = '0px';
    sidebar.style.opacity = '0';
  }
  const btnExp = document.getElementById('btn-expand-sidebar');
  if(btnExp) btnExp.style.display = 'block';
});

document.getElementById('btn-expand-sidebar')?.addEventListener('click', () => {
  const sidebar = document.getElementById('base-sidebar');
  if(sidebar) {
    sidebar.style.width = '250px';
    sidebar.style.padding = '15px';
    sidebar.style.opacity = '1';
  }
  const btnExp = document.getElementById('btn-expand-sidebar');
  if(btnExp) btnExp.style.display = 'none';
});

let basePlayerPos = { x: 300, y: 300 }; // px
let basePlayerMoving = false;
let basePlayerMoveAnim = null;
let basePlayerAvatar = null;

function createBasePlayerAvatar(vp) {
  basePlayerAvatar = document.createElement('div');
  basePlayerAvatar.id = 'base-player-avatar';
  basePlayerAvatar.className = 'player-avatar';
  basePlayerAvatar.style.left = basePlayerPos.x + 'px';
  basePlayerAvatar.style.top = basePlayerPos.y + 'px';
  basePlayerAvatar.style.zIndex = '40';
  basePlayerAvatar.style.pointerEvents = 'none';
  
  const imgWrapper = document.createElement('div');
  imgWrapper.className = 'player-img-wrapper';
  
  const img = document.createElement('img');
  img.src = '/img/player.png?v=15';
  img.alt = '赛尔';
  img.className = 'player-sprite';
  img.draggable = false;
  imgWrapper.appendChild(img);
  
  if (typeof applyEquipsToWrapper === 'function' && typeof currentEquips !== 'undefined') {
    applyEquipsToWrapper(imgWrapper, currentEquips);
  }
  
  const shadow = document.createElement('div');
  shadow.className = 'player-ground-shadow';
  imgWrapper.appendChild(shadow);
  
  basePlayerAvatar.appendChild(imgWrapper);
  
  const tag = document.createElement('div');
  tag.className = 'player-name-tag';
  tag.textContent = window.currentUsername || '我的赛尔';
  basePlayerAvatar.appendChild(tag);
  
  vp.appendChild(basePlayerAvatar);
}

function moveBasePlayerTo(targetX, targetY) {
  if (!basePlayerAvatar || basePlayerMoving) return;
  basePlayerMoving = true;

  const startX = basePlayerPos.x;
  const startY = basePlayerPos.y;
  const dx = targetX - startX;
  const dy = targetY - startY;
  const distance = Math.sqrt(dx*dx + dy*dy);
  const duration = Math.min(2000, Math.max(300, distance * 5)); // faster speed
  
  const imgWrapper = basePlayerAvatar.querySelector('.player-img-wrapper');
  if (dx < -2) imgWrapper.style.transform = 'scaleX(-1)';
  else if (dx > 2) imgWrapper.style.transform = 'scaleX(1)';
  
  basePlayerAvatar.classList.add('walking');
  
  const vp = document.getElementById('base-viewport');
  const indicator = document.createElement('div');
  indicator.className = 'click-indicator';
  indicator.style.left = targetX + 'px';
  indicator.style.top = targetY + 'px';
  vp.appendChild(indicator);
  setTimeout(() => indicator.remove(), 600);
  
  const startTime = performance.now();
  
  function step(now) {
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / duration);
    const ease = 1 - Math.pow(1 - progress, 3);
    
    basePlayerPos.x = startX + dx * ease;
    basePlayerPos.y = startY + dy * ease;
    basePlayerAvatar.style.left = basePlayerPos.x + 'px';
    basePlayerAvatar.style.top = basePlayerPos.y + 'px';
    
    const bob = Math.sin(elapsed * 0.01) * 3;
    basePlayerAvatar.querySelector('.player-sprite').style.transform = `translateY(${bob}px)`;
    
    if (progress < 1) {
      basePlayerMoveAnim = requestAnimationFrame(step);
    } else {
      basePlayerMoving = false;
      basePlayerAvatar.classList.remove('walking');
      basePlayerAvatar.querySelector('.player-sprite').style.transform = '';
    }
  }
  
  if (basePlayerMoveAnim) cancelAnimationFrame(basePlayerMoveAnim);
  basePlayerMoveAnim = requestAnimationFrame(step);
}

function renderBasePetsList() {
  const list = document.getElementById('base-pets-list');
  if(!list) return;
  list.innerHTML = '';
  
  allPlayerPets.forEach(pet => {
    const inBase = pet.in_base === 1;
    
    const itemEl = document.createElement('div');
    itemEl.className = `glass-card`;
    itemEl.style.cssText = `padding:10px; display:flex; align-items:center; gap:10px;`;
    
    const talent = getPetTalentInfo(pet);
    itemEl.innerHTML = `
      <div style="width:40px; height:40px; background:var(--glass-bg); border-radius:8px; display:flex; align-items:center; justify-content:center; overflow:hidden;" id="base-pet-icon-${pet.id}"></div>
      <div style="flex:1">
        <div style="font-weight:bold;">${pet.nickname} <span style="font-size:10px;color:${talent.color};border:1px solid ${talent.color};border-radius:3px;padding:0 2px;">天资:${talent.grade}</span></div>
        <div style="font-size:12px; color:var(--text-dim);">Lv.${pet.level}</div>
      </div>
      <button class="btn btn-sm ${inBase ? 'btn-danger' : 'btn-primary'}">${inBase ? '收回' : '放入'}</button>
    `;
    
    itemEl.querySelector('button').addEventListener('click', async () => {
      try {
        await API.toggleBasePet(pet.id, !inBase);
        pet.in_base = inBase ? 0 : 1;
        if (!inBase) {
          basePets.push({ ...pet, x: 400, y: 300 });
        } else {
          basePets = basePets.filter(bp => bp.id !== pet.id);
        }
        renderBasePetsList();
        renderBaseViewport();
      } catch(e) { toast(e.message, 'error'); }
    });
    
    list.appendChild(itemEl);
    renderPetSprite(document.getElementById(`base-pet-icon-${pet.id}`), pet.pet_id, 40);
  });
}

function renderBaseInventory() {
  const list = document.getElementById('base-inventory-list');
  list.innerHTML = '';
  
  baseInventory.forEach(inv => {
    const placedCount = baseItems.filter(bi => bi.itemId === inv.item_id && bi.placed).length;
    const available = inv.quantity - placedCount;
    
    const itemEl = document.createElement('div');
    itemEl.className = `glass-card ${available <= 0 ? 'locked' : ''}`;
    itemEl.style.cssText = `padding:10px; cursor:pointer; display:flex; align-items:center; gap:10px; user-select:none;`;
    itemEl.innerHTML = `
      <div style="font-size:24px;">${inv.def.icon}</div>
      <div style="flex:1">
        <div style="font-weight:bold;">${inv.def.name}</div>
        <div style="font-size:12px; color:var(--text-dim);">拥有: ${inv.quantity} / 可用: ${available}</div>
      </div>
    `;
    
    if (available > 0) {
      itemEl.addEventListener('click', () => {
        baseItems.push({
          itemId: inv.item_id,
          x: 100, y: 100, rotation: 0, placed: true,
          def: inv.def
        });
        renderBaseInventory();
        renderBaseViewport();
      });
    }
    list.appendChild(itemEl);
  });
}

let activeDragItem = null;
let dragStartX, dragStartY, dragInitialX, dragInitialY;

window.addEventListener('mousemove', e => {
  if(!activeDragItem) return;
  activeDragItem.item.x = dragInitialX + (e.clientX - dragStartX);
  activeDragItem.item.y = dragInitialY + (e.clientY - dragStartY);
  activeDragItem.el.style.left = activeDragItem.item.x + 'px';
  activeDragItem.el.style.top = activeDragItem.item.y + 'px';
});

window.addEventListener('mouseup', () => {
  if(activeDragItem) {
    activeDragItem.el.style.zIndex = '';
    activeDragItem = null;
  }
});

function renderBaseViewport() {
  const vp = document.getElementById('base-viewport');
  if(!vp) return;
  
  // Safely cleanup old dynamic elements instead of clearing innerHTML
  vp.querySelectorAll('.base-furniture, .base-pet, .player-avatar, .click-indicator').forEach(el => el.remove());
  
  // Click to move player
  vp.onclick = (e) => {
    if(e.target.closest('button') || e.target.closest('.base-furniture')) return;
    const rect = vp.getBoundingClientRect();
    const targetX = e.clientX - rect.left;
    const targetY = e.clientY - rect.top;
    const clampedX = Math.max(20, Math.min(rect.width - 20, targetX));
    const clampedY = Math.max(50, Math.min(rect.height - 20, targetY));
    moveBasePlayerTo(clampedX, clampedY);
  };
  
  // Render player avatar
  createBasePlayerAvatar(vp);
  
  const getDef = id => baseInventory.find(i => i.item_id === id)?.def || { icon:'📦', name:'未知' };
  
  baseItems.filter(i => i.placed).forEach((item) => {
    const def = item.def || getDef(item.itemId);
    const el = document.createElement('div');
    el.className = 'base-furniture';
    el.style.cssText = `
      position: absolute; left: ${item.x}px; top: ${item.y}px;
      font-size: 48px; cursor: move; user-select: none;
      transform: rotate(${item.rotation}deg);
      transition: transform 0.2s;
    `;
    el.innerHTML = def.icon;
    el.title = "拖拽移动，右键收起，双击旋转";
    
    el.addEventListener('mousedown', e => {
      if(e.button !== 0) return; 
      activeDragItem = { item, el };
      dragStartX = e.clientX; dragStartY = e.clientY;
      dragInitialX = item.x; dragInitialY = item.y;
      el.style.zIndex = 100;
      e.stopPropagation();
    });
    
    el.addEventListener('dblclick', () => {
      item.rotation = (item.rotation + 90) % 360;
      el.style.transform = `rotate(${item.rotation}deg)`;
    });
    
    el.addEventListener('contextmenu', e => {
      e.preventDefault();
      item.placed = false;
      renderBaseInventory();
      renderBaseViewport();
    });
    
    vp.appendChild(el);
  });

  // Render roaming pets
  let petIntervals = window.basePetIntervals || [];
  petIntervals.forEach(clearInterval);
  window.basePetIntervals = [];

  basePets.forEach(pet => {
    const el = document.createElement('div');
    el.className = 'base-pet';
    el.style.cssText = `
      position: absolute; left: ${pet.x}px; top: ${pet.y}px;
      width: 100px; height: 100px;
      transition: left 2s ease-in-out, top 2s ease-in-out;
      pointer-events: none;
      z-index: 10;
    `;
    vp.appendChild(el);
    renderPetSprite(el, pet.pet_id, 100);
    
    // Roaming AI
    const interval = setInterval(() => {
      if(Math.random() > 0.4 && vp.contains(el)) {
        pet.x = Math.max(20, Math.min(vp.clientWidth - 120, pet.x + (Math.random() - 0.5) * 200));
        pet.y = Math.max(100, Math.min(vp.clientHeight - 150, pet.y + (Math.random() - 0.5) * 200));
        el.style.left = pet.x + 'px';
        el.style.top = pet.y + 'px';
        // Flip sprite direction based on movement
        const img = el.querySelector('img');
        if (img) {
          img.style.transform = (Math.random() > 0.5) ? 'scaleX(-1)' : 'scaleX(1)';
        }
      }
    }, 2500);
    window.basePetIntervals.push(interval);
  });
}

document.getElementById('btn-save-base')?.addEventListener('click', async () => {
  try {
    const res = await API.saveBase(baseItems.filter(i => i.placed));
    toast(res.message, 'success');
  } catch(e) { toast(e.message, 'error'); }
});

document.getElementById('btn-claim-base-exp')?.addEventListener('click', async () => {
  try {
    const res = await API.claimBaseExp();
    toast(res.message, 'success');
    if (res.expGain > 0) {
      loadBasePets(); // Refresh levels
    }
  } catch(e) { toast(e.message, 'error'); }
});

// ===== QUEST TRACKER TOGGLE =====
const questTrackerToggle = document.getElementById('quest-tracker-toggle');
if (questTrackerToggle) {
  questTrackerToggle.addEventListener('click', () => {
    const container = document.getElementById('quest-tracker-container');
    container.classList.toggle('collapsed');
    questTrackerToggle.textContent = container.classList.contains('collapsed') ? '展开' : '收起';
  });
}

const questTrackerFilter = document.getElementById('quest-tracker-filter');
if (questTrackerFilter) {
  questTrackerFilter.addEventListener('change', () => {
    if (window.renderQuestTracker) window.renderQuestTracker();
  });
}
// ===== DAILY CHECK-IN =====
document.getElementById('nav-checkin').addEventListener('click', () => {
  apiCall('/api/player/checkin-status').then(res => {
    document.getElementById('modal-checkin').classList.add('active');
    
    if (res.canCheckIn) {
      document.getElementById('checkin-red-dot').style.display = 'inline-block';
    } else {
      document.getElementById('checkin-red-dot').style.display = 'none';
    }
    
    const grid = document.getElementById('checkin-days-grid');
    grid.innerHTML = '';
    const rewards = [
      { day: 1, text: '普通胶囊x5' },
      { day: 2, text: '小型经验糖x3' },
      { day: 3, text: '高级胶囊x3' },
      { day: 4, text: '中型经验糖x2' },
      { day: 5, text: '孵化加速器x1' },
      { day: 6, text: '大师胶囊x1' },
      { day: 7, text: '传说胶囊x1' }
    ];
    
    for (let i = 1; i <= 7; i++) {
      const isChecked = i <= (res.streak % 7) || (res.streak > 0 && res.streak % 7 === 0 && !res.canCheckIn);
      const isToday = res.canCheckIn && i === (res.streak % 7) + 1;
      
      let borderCol = isChecked ? 'var(--neon-green)' : (isToday ? 'var(--neon-cyan)' : 'var(--border-color)');
      let bgCol = isChecked ? 'rgba(0,255,100,0.1)' : (isToday ? 'rgba(0,255,255,0.1)' : 'rgba(255,255,255,0.05)');
      
      grid.innerHTML += `
        <div style="border: 1px solid ${borderCol}; background: ${bgCol}; border-radius: 8px; padding: 10px; position: relative;">
          <div style="font-size: 12px; color: var(--text-dim); margin-bottom: 5px;">第${i}天</div>
          <div style="font-size: 20px; margin-bottom: 5px;">🎁</div>
          <div style="font-size: 11px; color: var(--text-secondary);">${rewards[i-1].text}</div>
          ${isChecked ? '<div style="position:absolute; top:-5px; right:-5px; font-size: 16px;">✅</div>' : ''}
        </div>
      `;
    }
    
    document.getElementById('checkin-status-text').textContent = `当前连续签到：${res.streak} 天 (总计: ${res.total}次)`;
    
    const btn = document.getElementById('btn-do-checkin');
    if (res.canCheckIn) {
      btn.disabled = false;
      btn.innerHTML = '<span class="btn-content">立即签到</span>';
    } else {
      btn.disabled = true;
      btn.innerHTML = '<span class="btn-content">今日已签到</span>';
    }
  });
});

document.getElementById('btn-close-checkin').addEventListener('click', () => {
  document.getElementById('modal-checkin').classList.remove('active');
});

document.getElementById('btn-do-checkin').addEventListener('click', () => {
  apiCall('/api/player/checkin', 'POST').then(res => {
    if (res.success) {
      showToast(res.message);
      document.getElementById('modal-checkin').classList.remove('active');
      document.getElementById('checkin-red-dot').style.display = 'none';
      fetchHubData(); // update money etc.
    } else {
      showToast(res.error, true);
    }
  });
});

window.toggleFollowPet = async function(petInstanceId, isFollowing) {
  try {
    const targetId = isFollowing ? 0 : petInstanceId;
    const res = await API.setFollowPet(targetId);
    toast(res.message);
    document.getElementById('modal-pet-detail').classList.remove('active');
    
    // Update local variables
    window.currentFollowPetInstanceId = res.followPetInstanceId;
    window.currentFollowPetId = res.followPetId;
    
    // If the websocket is connected and we are in a scene, notify other players in the scene
    if (window.ws && typeof window.ws.send === 'function') {
      window.ws.send({ type: 'scene_follow_pet_changed', followPetId: res.followPetId });
    }
    
    // Also, if the player follow pet on the map needs to be updated instantly:
    if (typeof window.updatePlayerFollowPet === 'function') {
      window.updatePlayerFollowPet(res.followPetId);
    }
    
    refreshTeam();
  } catch(err) {
    toast(err.message || '操作失败', 'error');
  }
};
