// ===== MAIN QUEST SYSTEM (story.js) =====
(function() {
  // Styles for the Quest Panel & Entities
  const style = document.createElement('style');
  style.textContent = `
    .quest-tracker-bar {
      display: none;
      position: fixed;
      top: 66px;
      left: 50%;
      transform: translateX(-50%);
      width: 90%;
      max-width: 900px;
      background: rgba(10, 15, 45, 0.85);
      border: 1px solid rgba(0, 245, 212, 0.3);
      border-radius: 12px;
      padding: 10px 20px;
      z-index: 99;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 4px 30px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.1);
      backdrop-filter: blur(15px);
      -webkit-backdrop-filter: blur(15px);
      animation: slide-down 0.4s cubic-bezier(.2, .8, .2, 1) forwards;
      gap: 15px;
    }
    @keyframes slide-down {
      from { transform: translate(-50%, -20px); opacity: 0; }
      to { transform: translate(-50%, 0); opacity: 1; }
    }
    .quest-tracker-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .quest-tracker-tag {
      font-size: 13px;
      font-weight: 700;
      color: var(--neon-cyan);
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .quest-tracker-desc {
      font-size: 14px;
      color: var(--text-primary);
    }
    .quest-materials-tracker {
      display: flex;
      gap: 12px;
      margin-top: 4px;
      font-size: 12px;
      color: var(--text-secondary);
      flex-wrap: wrap;
    }
    .quest-materials-tracker span {
      background: rgba(255, 255, 255, 0.05);
      padding: 2px 6px;
      border-radius: 4px;
      border: 1px solid rgba(255, 255, 255, 0.1);
    }
    .quest-materials-tracker span.met {
      border-color: rgba(0, 245, 212, 0.5);
      color: var(--neon-cyan);
      background: rgba(0, 245, 212, 0.05);
    }
    .quest-tracker-actions {
      display: flex;
      gap: 8px;
    }
    .quest-tracker-actions .cyber-btn {
      padding: 6px 12px;
      font-size: 12px;
      background: rgba(0, 245, 212, 0.1);
      border: 1px solid var(--neon-cyan);
      color: var(--neon-cyan);
    }
    .quest-tracker-actions .cyber-btn:hover {
      background: var(--neon-cyan);
      color: #000;
    }
    .quest-tracker-toggle {
      flex-shrink: 0;
      padding: 6px 12px;
      min-height: 32px;
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.15);
      background: rgba(255,255,255,0.06);
      color: var(--text-secondary);
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .quest-tracker-toggle:hover { color: var(--neon-cyan); border-color: var(--neon-cyan); }
    .quest-tracker-bar.collapsed .quest-tracker-desc,
    .quest-tracker-bar.collapsed .quest-materials-tracker,
    .quest-tracker-bar.collapsed .quest-tracker-actions { display: none; }
    .quest-tracker-bar.collapsed .quest-tracker-content { min-width: 0; }
    .quest-tracker-bar.collapsed .quest-tracker-tag { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .quest-tracker-bar.collapsed .quest-tracker-tag > span { display: none; }
    .quest-tracker-bar.collapsed .quest-tracker-tag::after { content: '📜 主线任务'; font-size: 12px; color: var(--neon-cyan); }
    @media (max-width: 768px) {
      .quest-tracker-bar {
        top: auto;
        bottom: calc(16px + env(safe-area-inset-bottom));
        left: 8px;
        right: 8px;
        width: auto;
        max-width: none;
        transform: none;
        padding: 8px 10px;
        gap: 8px;
        border-radius: 10px;
        max-height: 60dvh;
        overflow-y: auto;
        animation: none;
      }
      .quest-tracker-bar.collapsed { left: 8px; right: auto; width: auto; max-width: calc(100vw - 72px); }
      .quest-tracker-bar .quest-tracker-tag { font-size: 12px; min-width: 0; }
      .quest-tracker-bar .quest-tracker-tag > span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .quest-tracker-desc { font-size: 12px; }
      .quest-tracker-actions { flex-wrap: wrap; }
      .quest-tracker-actions .cyber-btn { padding: 6px 10px !important; font-size: 11px; }
      .quest-materials-tracker { gap: 6px; font-size: 11px; }
    }

    /* Scene Interactive Entities styling */
    .scene-quest-entity {
      position: absolute;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      z-index: 10;
      transition: transform 0.3s;
    }
    .scene-quest-entity:hover {
      transform: scale(1.1);
    }
    .quest-entity-icon {
      font-size: 55px;
      filter: drop-shadow(0 0 8px rgba(255, 255, 255, 0.6));
      animation: float-anim 2s ease-in-out infinite alternate;
    }
    .quest-entity-label {
      background: rgba(0, 0, 0, 0.75);
      color: #fff;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: bold;
      border: 1px solid var(--neon-cyan);
      margin-top: 4px;
      white-space: nowrap;
    }
    
    @keyframes float-anim {
      from { transform: translateY(0px); }
      to { transform: translateY(-8px); }
    }
    
    /* Boss Glow Summoning Circle */
    .boss-summon-ring {
      position: absolute;
      bottom: -15px;
      left: 50%;
      transform: translateX(-50%) rotateX(70deg);
      width: 140px;
      height: 140px;
      border-radius: 50%;
      border: 4px dashed rgba(168, 85, 247, 0.8);
      box-shadow: 0 0 30px rgba(168, 85, 247, 0.8), inset 0 0 30px rgba(168, 85, 247, 0.8);
      animation: spin-summon 8s linear infinite;
      pointer-events: none;
      z-index: -1;
    }
    @keyframes spin-summon {
      0% { transform: translateX(-50%) rotateX(70deg) rotate(0deg); }
      100% { transform: translateX(-50%) rotateX(70deg) rotate(360deg); }
    }
    
    /* Clash explosion */
    .fight-spark {
      position: absolute;
      font-size: 40px;
      z-index: 25;
      animation: explode-fade 0.8s ease-out forwards;
      pointer-events: none;
    }
    @keyframes explode-fade {
      0% { transform: scale(0.5); opacity: 1; }
      50% { transform: scale(1.3); opacity: 1; }
      100% { transform: scale(1.6); opacity: 0; }
    }
    
    /* NPC Dialogue bubble style */
    .scene-chat-bubble {
      position: absolute;
      background: rgba(0,0,0,0.85);
      border: 1px solid var(--neon-cyan);
      color: #fff;
      padding: 4px 8px;
      border-radius: 8px;
      font-size: 11px;
      white-space: nowrap;
      pointer-events: none;
      z-index: 20;
      animation: fade-up-chat 2s ease-in-out forwards;
    }
    @keyframes fade-up-chat {
      0% { transform: translate(-50%, -20px); opacity: 0; }
      15% { transform: translate(-50%, -35px); opacity: 1; }
      85% { transform: translate(-50%, -35px); opacity: 1; }
      100% { transform: translate(-50%, -45px); opacity: 0; }
    }
  `;
  document.head.appendChild(style);

  // Quest definitions
  const QUEST_STAGES = [
    {
      stage: 0,
      name: "启航与准备",
      desc: "找到主界面的【雷蒙教官】，向他汇报赛尔号的探索计划。",
      materials: {}
    },
    {
      stage: 1,
      name: "火山落石阻碍",
      desc: "击败火山星野怪收集3个【硫磺矿石】和3个【木炭灰】，并在面板联系教官合成[动力炸药]炸开熔岩入口的落石。",
      materials: { sulfur: 3, charcoal: 3 }
    },
    {
      stage: 2,
      name: "海洋之歌",
      desc: "在海洋星【浅海沙滩】寻找并发掘[奇异海螺]，平息汹涌的海浪结界。",
      materials: {}
    },
    {
      stage: 3,
      name: "古树结界与神柱",
      desc: "前往克洛斯星【蘑菇森林】，将三根[三色神柱]调整为相同的【绿色】，解除Boss神殿屏障。",
      materials: {}
    },
    {
      stage: 4,
      name: "闪电避雷针",
      desc: "收集5个【铁矿石】（击败赫尔卡星精灵），联系肖恩制作[避雷针]装入闪电峡谷的[避雷插槽]。",
      materials: { iron_ore: 5 }
    },
    {
      stage: 5,
      name: "防毒面罩",
      desc: "海底与剧毒深渊封锁！收集3个【深海珍珠】（海洋星掉落）和3个【活性炭】（由雷蒙处理木炭灰），让肖恩合成[防毒面罩]以穿过毒雾入口。",
      materials: { pearl: 3, active_charcoal: 3 }
    },
    {
      stage: 6,
      name: "熔核冷却",
      desc: "火山熔岩炉过载！使用5个【冰霜之水】（击败暗影星/寒冰洞窟精灵）联系肖恩制作冰霜冷却剂，冷却【猩红血池】的熔炉。",
      materials: { frost_water: 5 }
    },
    {
      stage: 7,
      name: "双生电磁核心",
      desc: "进入机械星【合金要塞】，将场景中左右两侧的[双生核心]全部激活，关闭中枢主脑的防御屏障。",
      materials: {}
    },
    {
      stage: 8,
      name: "时空终焉对决",
      desc: "主线防御全面解除！前往时之狭间的【时间尽头】击败时光领主，重置崩塌的时空！",
      materials: {}
    }
  ];

  const MATERIAL_NAMES = {
    sulfur: "硫磺矿石",
    charcoal: "木炭灰",
    iron_ore: "铁矿石",
    pearl: "深海珍珠",
    active_charcoal: "活性炭",
    frost_water: "冰霜之水",
    dynamite: "动力炸药",
    conch: "奇异海螺",
    lightning_rod: "避雷针",
    gas_mask: "防毒面罩",
    frost_coolant: "冰霜冷却剂"
  };

  const QuestSystem = {
    stage: 0,
    backpack: {},

    init() {
      // Load saved state
      const savedStage = localStorage.getItem('saierhao_quest_stage');
      const savedBackpack = localStorage.getItem('saierhao_quest_backpack');
      
      this.stage = savedStage !== null ? parseInt(savedStage, 10) : 0;
      try {
        this.backpack = savedBackpack ? JSON.parse(savedBackpack) : {};
      } catch (e) {
        this.backpack = {};
      }

      // Initialize all items in backpack if missing
      Object.keys(MATERIAL_NAMES).forEach(k => {
        if (this.backpack[k] === undefined) this.backpack[k] = 0;
      });

      this.injectQuestUI();
      this.updateTrackerUI();
      this.setupHandlers();
    },

    save() {
      localStorage.setItem('saierhao_quest_stage', this.stage);
      localStorage.setItem('saierhao_quest_backpack', JSON.stringify(this.backpack));
      this.updateTrackerUI();
      
      // Update scene entities dynamically if we are in one
      if (window.renderSceneEntities && window.currentMapId !== null) {
        window.renderSceneEntities();
      }
    },

    addMaterial(key, count) {
      if (this.backpack[key] === undefined) this.backpack[key] = 0;
      this.backpack[key] += count;
      toast(`🎒 获得任务材料: [${MATERIAL_NAMES[key]}] +${count}`);
      this.save();
    },

    hasMaterial(key, count) {
      return (this.backpack[key] || 0) >= count;
    },

    consumeMaterial(key, count) {
      if (this.hasMaterial(key, count)) {
        this.backpack[key] -= count;
        this.save();
        return true;
      }
      return false;
    },

    advanceStage() {
      if (this.stage < QUEST_STAGES.length - 1) {
        this.stage++;
        toast(`🏆 任务阶段升级！进入 [${QUEST_STAGES[this.stage].name}]`);
        this.save();
      }
    },

    injectQuestUI() {
      // Check if already injected
      if (document.getElementById('quest-tracker-bar')) return;

      const bar = document.createElement('div');
      bar.id = 'quest-tracker-bar';
      bar.className = 'quest-tracker-bar';

      bar.innerHTML = `
        <div class="quest-tracker-content">
          <div class="quest-tracker-tag">
            <span>⚡</span>
            <span>主线探索进度 (阶段 <span id="quest-stage-num">0</span>) : <strong id="quest-stage-name">...</strong></span>
          </div>
          <div id="quest-stage-desc" class="quest-tracker-desc">...</div>
          <div id="quest-materials-tracker" class="quest-materials-tracker"></div>
        </div>
        <button class="quest-tracker-toggle" id="quest-tracker-toggle-btn" type="button">收起</button>
        <div class="quest-tracker-actions">
          <button class="btn btn-sm cyber-btn" id="btn-quest-contact-ramon">📞 联系雷蒙</button>
          <button class="btn btn-sm cyber-btn" id="btn-quest-contact-shawn">📞 联系肖恩</button>
        </div>
      `;

      document.body.appendChild(bar);
      if (window.innerWidth <= 768) {
        bar.classList.add('collapsed');
        const toggleBtn = document.getElementById('quest-tracker-toggle-btn');
        if (toggleBtn) toggleBtn.textContent = '展开';
      }
    },

    updateTrackerUI() {
      const def = QUEST_STAGES[this.stage];
      if (!def) return;

      const stageNumEl = document.getElementById('quest-stage-num');
      const stageNameEl = document.getElementById('quest-stage-name');
      const stageDescEl = document.getElementById('quest-stage-desc');
      const materialsEl = document.getElementById('quest-materials-tracker');

      if (stageNumEl) stageNumEl.textContent = this.stage;
      if (stageNameEl) stageNameEl.textContent = def.name;
      if (stageDescEl) stageDescEl.textContent = def.desc;

      if (materialsEl) {
        materialsEl.innerHTML = '';
        
        // Show stage-specific targets
        if (def.materials && Object.keys(def.materials).length > 0) {
          Object.entries(def.materials).forEach(([item, target]) => {
            const has = this.backpack[item] || 0;
            const span = document.createElement('span');
            span.textContent = `${MATERIAL_NAMES[item]}: ${has}/${target}`;
            if (has >= target) {
              span.className = 'met';
            }
            materialsEl.appendChild(span);
          });
        }
        
        // Also show crafted tools currently held
        const tools = ['dynamite', 'conch', 'lightning_rod', 'gas_mask', 'frost_coolant'];
        tools.forEach(tool => {
          const qty = this.backpack[tool] || 0;
          if (qty > 0) {
            const span = document.createElement('span');
            span.className = 'met';
            span.style.borderColor = '#a855f7';
            span.style.color = '#c084fc';
            span.textContent = `携带: ${MATERIAL_NAMES[tool]} x${qty}`;
            materialsEl.appendChild(span);
          }
        });
      }
    },

  setupHandlers() {
    const toggleBtn = document.getElementById('quest-tracker-toggle-btn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const bar = document.getElementById('quest-tracker-bar');
        if (!bar) return;
        const collapsed = bar.classList.toggle('collapsed');
        toggleBtn.textContent = collapsed ? '展开' : '收起';
      });
    }
    document.getElementById('btn-quest-contact-ramon').addEventListener('click', () => {
        this.talkToRamon();
      });
      document.getElementById('btn-quest-contact-shawn').addEventListener('click', () => {
        this.talkToShawn();
      });

      // Intercept showScreen
      const origShowScreen = window.showScreen;
      window.showScreen = (id) => {
        if (origShowScreen) origShowScreen(id);
        const tracker = document.getElementById('quest-tracker-bar');
        if (tracker) {
          const show = window.innerWidth <= 768
            ? id === 'hub'
            : (id === 'hub' || id === 'scene' || id === 'planet-detail');
          tracker.style.display = show ? 'flex' : 'none';
        }
      };
    },

    talkToRamon() {
      const talk = (text, actions = null) => {
        showDialogue("雷蒙教官", text, "/img/npcs/npc_engineer.png", null, actions);
      };

      if (this.stage === 0) {
        talk("小赛尔，我们的星际能源站正受到暗黑势力的干扰！据肖恩探测，火山星发现了奇异矿脉波。不过去往核心区域的通道被火山岩石坍塌阻断了，我们需要制作[动力炸药]！我命令你立刻动身去火山星收集【硫磺矿石】和【木炭灰】！", [
          {
            text: "收到，立刻出发！",
            cb: () => {
              this.advanceStage();
            }
          }
        ]);
      } 
      else if (this.stage === 1) {
        const hasMaterials = this.hasMaterial('sulfur', 3) && this.hasMaterial('charcoal', 3);
        if (hasMaterials) {
          talk("哈哈！材料全部收集齐了！我已经为你调配好高能引信，立刻把它们合成为[动力炸药]吧！", [
            {
              text: "合成动力炸药",
              cb: () => {
                this.consumeMaterial('sulfur', 3);
                this.consumeMaterial('charcoal', 3);
                this.addMaterial('dynamite', 1);
                talk("非常好！炸药已存入任务背包，快去火山星入口，把坍塌的落石炸碎！");
              }
            }
          ]);
        } else {
          talk(`火山星的落石很厚！我需要 3个【硫磺矿石】和 3个【木炭灰】来配置动力炸药。加油！\n目前：硫磺矿石 ${this.backpack.sulfur}/3, 木炭灰 ${this.backpack.charcoal}/3。`);
        }
      }
      else if (this.stage === 5) {
        // Offer active charcoal crafting
        if (this.hasMaterial('charcoal', 3)) {
          talk("你要做活性炭去防毒？没问题，我可以用高温熔炉帮你把【木炭灰】提纯成【活性炭】！", [
            {
              text: "提纯活性炭",
              cb: () => {
                this.consumeMaterial('charcoal', 3);
                this.addMaterial('active_charcoal', 3);
                talk("活性炭提炼成功！快去找肖恩制作防毒面罩吧！");
              }
            }
          ]);
        } else {
          talk("肖恩在研究的防毒面罩需要活性炭。如果你有3个【木炭灰】，我可以帮你熔炼成活性炭！");
        }
      }
      else {
        talk("我们的星际先锋队伍已经遍布各大行星。勇往直前，小赛尔，宇宙的和平就靠你了！");
      }
    },

    talkToShawn() {
      const talk = (text, actions = null) => {
        showDialogue("博士肖恩", text, "/img/npcs/npc_mech_engineer.png", null, actions);
      };

      if (this.stage === 4) {
        if (this.hasMaterial('iron_ore', 5)) {
          talk("嗯，雷鸣电磁流非常狂暴！只要将这5个【铁矿石】熔铸，加上我的高导电合金，就可以做成[避雷针]了！", [
            {
              text: "熔铸避雷针",
              cb: () => {
                this.consumeMaterial('iron_ore', 5);
                this.addMaterial('lightning_rod', 1);
                talk("避雷针制作完成了！去闪电峡谷，把它插进地下的避雷插槽中，就能导走雷电屏障！");
              }
            }
          ]);
        } else {
          talk(`赫尔卡星的雷暴实在太密集了，强行挑战Boss雷伊会被雷电撕碎！收集5个【铁矿石】，我为你做一根高压避雷针！\n目前：铁矿石 ${this.backpack.iron_ore}/5。`);
        }
      }
      else if (this.stage === 5) {
        const hasMat = this.hasMaterial('pearl', 3) && this.hasMaterial('active_charcoal', 3);
        if (hasMat) {
          talk("深海珍珠的极光气孔，配合教官为你制作的活性炭，这正是制作[防毒面罩]的绝佳材料！开始合成吧！", [
            {
              text: "制作防毒面罩",
              cb: () => {
                this.consumeMaterial('pearl', 3);
                this.consumeMaterial('active_charcoal', 3);
                this.addMaterial('gas_mask', 1);
                talk("防毒面罩已佩戴！现在你可以安全地穿过毒瘴星剧毒泥潭，前往最深处的万毒之渊了！");
              }
            }
          ]);
        } else {
          talk(`毒瘴星最底层的万毒之渊满是毒雾！把 3个【深海珍珠】（海洋星野怪掉落）和 3个【活性炭】交给我，我帮你特制防毒面罩！\n目前：深海珍珠 ${this.backpack.pearl}/3, 活性炭 ${this.backpack.active_charcoal}/3。`);
        }
      }
      else if (this.stage === 6) {
        if (this.hasMaterial('frost_water', 5)) {
          talk("好冷的水！将这5个【冰霜之水】原料浓缩，加上极速制冷剂，就能做出[冰霜冷却剂]！", [
            {
              text: "制作冰霜冷却剂",
              cb: () => {
                this.consumeMaterial('frost_water', 5);
                this.addMaterial('frost_coolant', 1);
                talk("冰霜冷却剂制作成功！前往熔核星，用它来降温底部的熔岩熔炉吧！");
              }
            }
          ]);
        } else {
          talk(`熔核星底部的地壳已经完全融化，熔岩滚滚！去暗影星或寒冰洞窟收集5个【冰霜之水】，我为你调配强力冰霜冷却剂！\n目前：冰霜之水 ${this.backpack.frost_water}/5。`);
        }
      }
      else {
        talk("我的探测器随时都在监控星球异常。小赛尔，遇到可疑机关尽管来找我！");
      }
    }
  };

  // Expose globally
  window.QuestSystem = QuestSystem;
  
  // Auto-init on script load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      QuestSystem.init();
    });
  } else {
    QuestSystem.init();
  }
})();
