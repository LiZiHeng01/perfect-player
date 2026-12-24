/* ============================================================
 * Perfect Player — Expansion Pack
 * 赛季战术目标 + 历史球星卡图鉴 + 生涯结局图鉴
 *
 * 设计原则：
 *  - 不改主引擎核心逻辑，全部通过包裹（monkey-patch）现有全局函数接入。
 *  - 新数据独立持久化，避免污染主存档；赛季战术与目标随主存档保存。
 *  - 所有面向玩家的文案使用简体中文。
 *
 * 借鉴来源：
 *  - Hoop Forge：赛季目标、战术选择、盲盒式阵容构建思路
 *  - 历史球星卡收集类项目：跨周目图鉴、卡包与套卡
 *  - nba-career-sim：退役结局收集
 * ============================================================ */
(function () {
  'use strict';

  var PPX = window.PP_EXP = window.PP_EXP || {};
  var VERSION = '1.0.0';
  var META_KEY = ppModeKey('pp_scout_v1');
  var META_SCHEMA = 1;
  var PACK_COST = 100;
  var PACK_SIZE = 5;
  var DUP_POINTS = 10;
  var SET_REWARD = 60;
  var ALL_GOALS_BONUS = 30;
  var PARTICIPATION_POINTS = 10;
  var PITY_LIMIT = 40;
  var MAX_GOAL_HISTORY = 24;
  var IS_AUTOMATION = false;
  try { IS_AUTOMATION = !!navigator.webdriver; } catch (e) { IS_AUTOMATION = false; }

  /* ==================== 小工具 ==================== */
  function $(id) { return document.getElementById(id); }
  function ce(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function num(v, fallback) { var n = Number(v); return isFinite(n) ? n : (fallback || 0); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function round1(v) { return Math.round(num(v) * 10) / 10; }
  function fmt(v) {
    var n = num(v);
    return Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : String(round1(n));
  }
  function displayName() {
    try { return (typeof getHupuDisplayName === 'function' && getHupuDisplayName()) || '我的球员'; }
    catch (e) { return '我的球员'; }
  }
  function teamName(abbr) {
    try { return (typeof getTeamName === 'function' && getTeamName(abbr)) || abbr; }
    catch (e) { return abbr || ''; }
  }
  function career() {
    try {
      var s = (typeof STATE !== 'undefined') ? STATE : ((typeof window.STATE !== 'undefined') ? window.STATE : null);
      return s && s.career ? s.career : null;
    } catch (e) { return null; }
  }
  function gameState() {
    try { return (typeof STATE !== 'undefined') ? STATE : ((typeof window.STATE !== 'undefined') ? window.STATE : null); }
    catch (e) { return null; }
  }
  function seasonNo() {
    var c = career();
    return c ? (num(c.seasonCount) + 1) : 1;
  }
  function isPlayoffsNow() {
    var s = gameState();
    return !!(s && s.season && s.season.isPlayoffs);
  }
  function toast(msg, opts) {
    opts = opts || {};
    try {
      if (window.PP_FX && typeof window.PP_FX.toast === 'function') { window.PP_FX.toast(msg, opts); return; }
    } catch (e) {}
    var wrap = $('ppx-toast-wrap');
    if (!wrap) { wrap = ce('div'); wrap.id = 'ppx-toast-wrap'; wrap.className = 'ppx-toast-wrap'; document.body.appendChild(wrap); }
    var t = ce('div', 'ppx-toast');
    t.textContent = msg;
    wrap.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('show'); });
    setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 280);
    }, opts.duration || 2600);
  }

  /* ==================== 独立持久化（球探点 / 卡牌 / 结局） ==================== */
  var _metaCache = null;
  function emptyMeta() {
    return {
      v: META_SCHEMA,
      points: 0,
      freePacks: 0,
      pity: 0,
      totalPacks: 0,
      cards: {},
      sets: {},
      endings: {},
      goals: { total: 0, achieved: 0, allThree: 0, history: [] },
      createdAt: Date.now()
    };
  }
  function normalizeMeta(raw) {
    var base = emptyMeta();
    if (!raw || typeof raw !== 'object') return base;
    base.points = Math.max(0, Math.round(num(raw.points)));
    base.freePacks = Math.max(0, Math.round(num(raw.freePacks)));
    base.pity = Math.max(0, Math.round(num(raw.pity)));
    base.totalPacks = Math.max(0, Math.round(num(raw.totalPacks)));
    base.createdAt = num(raw.createdAt, Date.now());
    if (raw.cards && typeof raw.cards === 'object') {
      Object.keys(raw.cards).forEach(function (k) {
        var n = Math.max(0, Math.round(num(raw.cards[k])));
        if (n > 0) base.cards[k] = n;
      });
    }
    if (raw.sets && typeof raw.sets === 'object') {
      Object.keys(raw.sets).forEach(function (k) { if (raw.sets[k]) base.sets[k] = true; });
    }
    if (raw.endings && typeof raw.endings === 'object') {
      Object.keys(raw.endings).forEach(function (k) {
        var v = raw.endings[k];
        base.endings[k] = { count: Math.max(1, Math.round(num(v && v.count, 1))), firstAt: num(v && v.firstAt, Date.now()) };
      });
    }
    if (raw.goals && typeof raw.goals === 'object') {
      base.goals.total = Math.max(0, Math.round(num(raw.goals.total)));
      base.goals.achieved = Math.max(0, Math.round(num(raw.goals.achieved)));
      base.goals.allThree = Math.max(0, Math.round(num(raw.goals.allThree)));
      if (Array.isArray(raw.goals.history)) {
        base.goals.history = raw.goals.history.slice(-MAX_GOAL_HISTORY).map(function (h) {
          return {
            season: num(h && h.season),
            tactic: String((h && h.tactic) || 'balanced'),
            achieved: Math.max(0, Math.round(num(h && h.achieved))),
            total: Math.max(0, Math.round(num(h && h.total))),
            points: Math.max(0, Math.round(num(h && h.points))),
            at: num(h && h.at, Date.now())
          };
        });
      }
    }
    return base;
  }
  function loadMeta() {
    if (_metaCache) return _metaCache;
    var raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(META_KEY) || '{}');
      if (raw && Number(raw.v) !== META_SCHEMA) {
        // 只做字段补齐，不重置玩家已收集内容。
        raw.v = META_SCHEMA;
      }
    } catch (e) { raw = null; }
    _metaCache = normalizeMeta(raw);
    return _metaCache;
  }
  function saveMeta() {
    if (!_metaCache) return;
    try { localStorage.setItem(META_KEY, JSON.stringify(_metaCache)); } catch (e) {}
  }
  function meta() { return loadMeta(); }

  function addPoints(amount, reason) {
    amount = Math.round(num(amount));
    if (!amount) return 0;
    var m = meta();
    m.points = Math.max(0, m.points + amount);
    saveMeta();
    updateMenuPanel();
    if (amount > 0) toast('+' + amount + ' 球探点' + (reason ? ' · ' + reason : ''), { icon: '🔍' });
    return m.points;
  }

  /* ==================== 战术定义 ==================== */
  // attr 中的加成为“比赛期间临时属性”，不会写回 STATE.attrs。
  var TACTICS = {
    balanced: {
      id: 'balanced', icon: '⚖️', name: '均衡体系', short: '均衡',
      desc: '攻防两端保持平衡，没有明显短板。目标更全面，适合任何阵容。',
      flavor: '教练把战术板擦干净：把简单的事做到极致。',
      attr: {}, winBonus: 0, goalBias: 'balanced'
    },
    offense: {
      id: 'offense', icon: '🔥', name: '跑轰进攻', short: '跑轰',
      desc: '把节奏推到极限：三分、突破与转换一起开火，代价是防守端更容易被针对。',
      flavor: '“七秒之内出手。”教练只说了这一句。',
      attr: { threePT: 5, MID: 4, FIN: 4, ATH: 2, PDEF: -2, IDEF: -2 },
      winBonus: 0.012, goalBias: 'offense'
    },
    defense: {
      id: 'defense', icon: '🛡️', name: '铁血防守', short: '防守',
      desc: '收缩禁区、撕咬持球人。抢断与盖帽会明显增加，进攻空间则更拥挤。',
      flavor: '每一次对抗都像季后赛最后两分钟。',
      attr: { PDEF: 5, IDEF: 5, BLK: 4, REB: 3, threePT: -2, MID: -2 },
      winBonus: 0.015, goalBias: 'defense'
    },
    star: {
      icon: '👑', id: 'star', name: '巨星单打', short: '巨星',
      desc: '把球交给最好的球员。关键时刻更稳，个人数据更爆炸，但队友参与度下降。',
      flavor: '最后一攻，全场都知道球会到谁手里。',
      attr: { CLU: 7, MID: 4, FIN: 3, threePT: 2, PAS: -3 },
      winBonus: 0.018, goalBias: 'star'
    },
    teamwork: {
      id: 'teamwork', icon: '🤝', name: '团队篮球', short: '团队',
      desc: '分享球、无球跑动、快速传导。助攻与团队胜率提升，个人得分爆发略受限制。',
      flavor: '球在五个人之间飞，防守永远慢半拍。',
      attr: { PAS: 5, HAN: 4, ATH: 2, CLU: 2, FIN: -2 },
      winBonus: 0.02, goalBias: 'team'
    }
  };
  var TACTIC_ORDER = ['balanced', 'offense', 'defense', 'star', 'teamwork'];
  function tacticById(id) { return TACTICS[id] || TACTICS.balanced; }

  /* ==================== 赛季扩展状态（随主存档保存） ==================== */
  function careerExpansion() {
    var c = career();
    if (!c) return null;
    if (!c.expansion || typeof c.expansion !== 'object') c.expansion = { v: 1, seasons: {} };
    if (!c.expansion.seasons || typeof c.expansion.seasons !== 'object') c.expansion.seasons = {};
    return c.expansion;
  }
  function seasonState(no) {
    var exp = careerExpansion();
    if (!exp) return null;
    var key = String(no == null ? seasonNo() : no);
    var st = exp.seasons[key];
    if (!st || typeof st !== 'object') {
      st = { season: Number(key), tactic: null, tacticChosen: false, goals: [], settled: false, result: null, createdAt: Date.now() };
      exp.seasons[key] = st;
    }
    if (!Array.isArray(st.goals)) st.goals = [];
    return st;
  }
  function currentTacticId() {
    var st = seasonState();
    if (!st || !st.tacticChosen) return null;
    return st.tactic || null;
  }
  function latestSettledState() {
    var exp = careerExpansion();
    if (!exp) return null;
    var keys = Object.keys(exp.seasons).filter(function (k) {
      return exp.seasons[k] && exp.seasons[k].settled;
    }).sort(function (a, b) { return num(a) - num(b); });
    return keys.length ? exp.seasons[keys[keys.length - 1]] : null;
  }
  function currentTactic() {
    var id = currentTacticId();
    return id ? tacticById(id) : null;
  }

  /* ==================== 样式注入 ==================== */
  var CSS = [
    '.ppx-overlay{position:fixed;inset:0;z-index:9400;display:flex;align-items:center;justify-content:center;padding:12px;',
    '  background:rgba(20,12,4,.58);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);animation:ppxFade .2s ease}',
    '.ppx-overlay.ppx-bottom{align-items:flex-end;padding:0}',
    '.ppx-sheet{width:min(580px,100%);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;',
    '  background:var(--bg,#faf5eb);border:2px solid var(--border,#f0e0cc);border-radius:22px;box-shadow:0 18px 60px rgba(0,0,0,.34);',
    '  animation:ppxSlide .28s cubic-bezier(.2,.9,.3,1);padding-bottom:env(safe-area-inset-bottom,0px)}',
    '.ppx-overlay.ppx-bottom .ppx-sheet{border-radius:22px 22px 0 0;max-height:92vh}',
    '@keyframes ppxFade{from{opacity:0}to{opacity:1}}',
    '@keyframes ppxSlide{from{transform:translateY(22px) scale(.98);opacity:.4}to{transform:none;opacity:1}}',
    '.ppx-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:15px 16px 11px;border-bottom:1px solid var(--border,#f0e0cc);flex-shrink:0}',
    '.ppx-title{font-family:var(--font-display,sans-serif);font-size:18px;font-weight:800;color:var(--text,#2d1f0e);line-height:1.2}',
    '.ppx-sub{font-size:11.5px;color:var(--text-muted,#9a8a76);margin-top:2px;font-weight:500}',
    '.ppx-close{width:32px;height:32px;flex:0 0 32px;border-radius:50%;border:none;background:rgba(45,31,14,.08);color:var(--text,#2d1f0e);',
    '  font-size:15px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .12s}',
    '.ppx-close:active{transform:scale(.88)}',
    '.ppx-body{padding:13px 16px 18px;overflow-y:auto;-webkit-overflow-scrolling:touch}',
    '.ppx-foot{padding:10px 16px 16px;border-top:1px solid var(--border,#f0e0cc);display:flex;gap:8px;flex-shrink:0}',
    '.ppx-btn{border:none;cursor:pointer;border-radius:12px;font-family:var(--font-display,sans-serif);font-weight:800;font-size:14px;',
    '  padding:12px 16px;background:var(--orange,#ff6b35);color:#fff;box-shadow:0 3px 0 #c94d1e;transition:transform .1s,box-shadow .1s;flex:1}',
    '.ppx-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #c94d1e}',
    '.ppx-btn.ghost{background:transparent;color:var(--text-dim,#7a6a56);border:1.5px solid var(--border,#f0e0cc);box-shadow:none}',
    '.ppx-btn.gold{background:linear-gradient(135deg,#f7a600,#ff8a2a);color:#3a2400;box-shadow:0 3px 0 #c48a00}',
    '.ppx-btn:disabled{opacity:.42;box-shadow:none;cursor:not-allowed;transform:none}',
    '.ppx-tactic-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}',
    '.ppx-tactic{border:1.5px solid var(--border,#f0e0cc);background:var(--bg-card,#fffaf2);border-radius:15px;padding:11px;cursor:pointer;',
    '  transition:transform .12s,border-color .15s,box-shadow .15s;position:relative;overflow:hidden;text-align:left}',
    '.ppx-tactic:active{transform:scale(.98)}',
    '.ppx-tactic.on{border-color:var(--orange,#ff6b35);box-shadow:0 0 0 2px rgba(255,107,53,.18),0 6px 16px rgba(255,107,53,.12);background:linear-gradient(145deg,#fffaf2,#fff0e6)}',
    '.ppx-tactic-ic{font-size:22px;line-height:1}',
    '.ppx-tactic-name{font-family:var(--font-display,sans-serif);font-size:14px;font-weight:800;color:var(--text,#2d1f0e);margin:4px 0 2px}',
    '.ppx-tactic-desc{font-size:10.5px;line-height:1.45;color:var(--text-muted,#9a8a76)}',
    '.ppx-tactic-tag{display:inline-block;margin-top:5px;font-size:9.5px;font-weight:700;color:#b45309;background:rgba(247,166,0,.14);padding:2px 7px;border-radius:20px}',
    '.ppx-goal-list{display:flex;flex-direction:column;gap:8px;margin-top:11px}',
    '.ppx-goal{display:flex;align-items:flex-start;gap:10px;padding:10px 11px;border-radius:13px;background:var(--bg-card,#fffaf2);border:1.5px solid var(--border,#f0e0cc)}',
    '.ppx-goal-ic{width:34px;height:34px;flex:0 0 34px;border-radius:11px;background:rgba(255,107,53,.1);display:flex;align-items:center;justify-content:center;font-size:17px}',
    '.ppx-goal-main{flex:1;min-width:0}',
    '.ppx-goal-name{font-family:var(--font-display,sans-serif);font-size:13px;font-weight:800;color:var(--text,#2d1f0e)}',
    '.ppx-goal-desc{font-size:11px;color:var(--text-muted,#9a8a76);line-height:1.4;margin-top:1px}',
    '.ppx-goal-rew{font-size:10px;color:#b45309;font-weight:700;margin-top:3px}',
    '.ppx-goal-prog{height:5px;border-radius:4px;background:rgba(45,31,14,.09);overflow:hidden;margin-top:5px}',
    '.ppx-goal-prog i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#ff6b35,#f7a600);transition:width .4s}',
    '.ppx-goal.done{border-color:#7bc47f;background:linear-gradient(120deg,#f5fff5,#fffaf2)}',
    '.ppx-goal.done .ppx-goal-ic{background:rgba(76,175,80,.14)}',
    '.ppx-home-panel{padding:0 16px 12px;display:flex;flex-direction:column;gap:8px}',
    '.ppx-home-btn{display:flex;align-items:center;gap:11px;width:100%;text-align:left;border:1.5px solid var(--border,#f0e0cc);',
    '  background:linear-gradient(135deg,var(--bg-card,#fffaf2),#fff);border-radius:15px;padding:11px 12px;cursor:pointer;transition:transform .12s}',
    '.ppx-home-btn:active{transform:scale(.985)}',
    '.ppx-home-ic{width:40px;height:40px;flex:0 0 40px;border-radius:13px;background:linear-gradient(135deg,rgba(255,107,53,.14),rgba(247,166,0,.16));display:flex;align-items:center;justify-content:center;font-size:20px}',
    '.ppx-home-txt{flex:1;min-width:0}',
    '.ppx-home-txt b{display:block;font-family:var(--font-display,sans-serif);font-size:14px;color:var(--text,#2d1f0e)}',
    '.ppx-home-txt small{display:block;font-size:10.5px;color:var(--text-muted,#9a8a76);margin-top:2px;line-height:1.35}',
    '.ppx-home-arrow{font-size:20px;color:var(--text-muted,#9a8a76);flex:0 0 auto}',
    '.ppx-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}',
    '.ppx-chip{border:1.5px solid var(--border,#f0e0cc);background:var(--bg-card,#fffaf2);color:var(--text-dim,#7a6a56);',
    '  border-radius:20px;padding:5px 11px;font-size:11.5px;font-weight:700;cursor:pointer;transition:all .12s}',
    '.ppx-chip.on{background:var(--orange,#ff6b35);border-color:var(--orange,#ff6b35);color:#fff}',
    '.ppx-currency{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px;border-radius:14px;margin-bottom:11px;',
    '  background:linear-gradient(135deg,rgba(247,166,0,.13),rgba(255,107,53,.08));border:1.5px solid rgba(247,166,0,.3)}',
    '.ppx-currency b{font-family:var(--font-display,sans-serif);font-size:20px;color:#b45309}',
    '.ppx-currency span{font-size:11px;color:var(--text-muted,#9a8a76)}',
    '.ppx-pack-btn{flex:1;border:none;border-radius:12px;padding:11px 10px;cursor:pointer;font-family:var(--font-display,sans-serif);font-weight:800;font-size:13px;',
    '  background:linear-gradient(135deg,#ff6b35,#f7a600);color:#fff;box-shadow:0 3px 0 #c94d1e}',
    '.ppx-pack-btn:disabled{opacity:.42;box-shadow:none;cursor:not-allowed}',
    '.ppx-pack-btn.alt{background:var(--bg-card,#fffaf2);color:var(--text,#2d1f0e);border:1.5px solid var(--border,#f0e0cc);box-shadow:none}',
    '.ppx-card-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}',
    '@media(min-width:520px){.ppx-card-grid{grid-template-columns:repeat(4,1fr)}}',
    '.ppx-card{position:relative;border-radius:12px;overflow:hidden;border:2px solid #cbd5e1;background:#1f2937;aspect-ratio:3/4.15;cursor:pointer;',
    '  transition:transform .14s,box-shadow .14s;min-width:0}',
    '.ppx-card:active{transform:scale(.96)}',
    '.ppx-card img{width:100%;height:100%;object-fit:cover;object-position:top center;display:block;background:#26303d}',
    '.ppx-card .ppx-card-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 34%,rgba(0,0,0,.28) 58%,rgba(0,0,0,.88) 100%)}',
    '.ppx-card-rating{position:absolute;top:5px;left:5px;min-width:26px;height:26px;border-radius:8px;display:flex;align-items:center;justify-content:center;',
    '  font-family:var(--font-display,sans-serif);font-size:13px;font-weight:900;background:rgba(0,0,0,.62);color:#fff;border:1px solid rgba(255,255,255,.35)}',
    '.ppx-card-name{position:absolute;left:6px;right:6px;bottom:15px;color:#fff;font-family:var(--font-display,sans-serif);font-size:10.5px;font-weight:800;',
    '  line-height:1.2;text-shadow:0 1px 3px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ppx-card-meta{position:absolute;left:6px;right:6px;bottom:4px;color:rgba(255,255,255,.75);font-size:8.5px;display:flex;justify-content:space-between;gap:2px}',
    '.ppx-card.locked{filter:grayscale(1) brightness(.55);border-color:#475569}',
    '.ppx-card.locked .ppx-card-name{color:#cbd5e1}',
    '.ppx-card.locked:after{content:"未解锁";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#e2e8f0;font-size:11px;font-weight:800;',
    '  background:rgba(15,23,42,.32);letter-spacing:1px}',
    '.ppx-card.rare{border-color:#3fa9f5;box-shadow:0 0 0 1px rgba(63,169,245,.28)}',
    '.ppx-card.epic{border-color:#a78bfa;box-shadow:0 0 12px rgba(167,139,250,.24)}',
    '.ppx-card.legend{border-color:#f7a600;box-shadow:0 0 16px rgba(247,166,0,.34)}',
    '.ppx-card .ppx-dup{position:absolute;top:5px;right:5px;background:rgba(0,0,0,.66);color:#fbbf24;font-size:8.5px;font-weight:800;padding:2px 5px;border-radius:20px}',
    '.ppx-pack-stage{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}',
    '@media(min-width:480px){.ppx-pack-stage{grid-template-columns:repeat(3,1fr)}}',
    '.ppx-pack-card{opacity:0;transform:translateY(16px) rotateY(35deg);animation:ppxReveal .42s cubic-bezier(.2,.9,.3,1) forwards;perspective:600px}',
    '@keyframes ppxReveal{to{opacity:1;transform:none}}',
    '.ppx-pack-card .ppx-card{aspect-ratio:3/4.3}',
    '.ppx-pack-tag{text-align:center;font-size:10px;font-weight:800;margin-top:4px;color:#b45309;min-height:14px}',
    '.ppx-set-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px}',
    '.ppx-set{border:1.5px solid var(--border,#f0e0cc);background:var(--bg-card,#fffaf2);border-radius:11px;padding:8px 9px;display:flex;align-items:center;gap:7px}',
    '.ppx-set.done{border-color:#f7a600;background:linear-gradient(120deg,#fffaf2,#fff4d9)}',
    '.ppx-set-name{flex:1;font-family:var(--font-display,sans-serif);font-size:11.5px;font-weight:800;color:var(--text,#2d1f0e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ppx-set-count{font-size:10.5px;color:var(--text-muted,#9a8a76);font-weight:700}',
    '.ppx-ending-list{display:flex;flex-direction:column;gap:8px}',
    '.ppx-ending{display:flex;gap:10px;padding:10px 11px;border-radius:13px;background:var(--bg-card,#fffaf2);border:1.5px solid var(--border,#f0e0cc)}',
    '.ppx-ending.locked{opacity:.55;filter:grayscale(.6)}',
    '.ppx-ending.legend{border-color:#f7a600;background:linear-gradient(120deg,#fffaf2,#fff3d1)}',
    '.ppx-ending.epic{border-color:#c9b8f0}',
    '.ppx-ending-ic{width:38px;height:38px;flex:0 0 38px;border-radius:12px;background:rgba(45,31,14,.06);display:flex;align-items:center;justify-content:center;font-size:19px}',
    '.ppx-ending-main{flex:1;min-width:0}',
    '.ppx-ending-name{font-family:var(--font-display,sans-serif);font-size:13.5px;font-weight:800;color:var(--text,#2d1f0e)}',
    '.ppx-ending-desc{font-size:10.5px;color:var(--text-muted,#9a8a76);line-height:1.4;margin-top:1px}',
    '.ppx-ending-count{font-size:9.5px;color:#b45309;font-weight:800;margin-top:2px}',
    '.ppx-season-hud{margin:0 12px 8px;padding:9px 10px;border-radius:13px;border:1.5px solid var(--border,#f0e0cc);',
    '  background:linear-gradient(135deg,rgba(255,107,53,.07),rgba(247,166,0,.05));display:flex;flex-direction:column;gap:5px}',
    '.ppx-hud-top{display:flex;align-items:center;gap:7px;font-size:11.5px;font-weight:800;color:var(--text,#2d1f0e)}',
    '.ppx-hud-tac{display:flex;align-items:center;gap:5px;background:var(--orange,#ff6b35);color:#fff;padding:3px 8px;border-radius:20px;font-size:10px}',
    '.ppx-hud-goals{display:flex;gap:5px;flex-wrap:wrap}',
    '.ppx-hud-goal{font-size:9.5px;color:var(--text-dim,#7a6a56);background:rgba(45,31,14,.05);border-radius:20px;padding:3px 7px;font-weight:700}',
    '.ppx-hud-goal.done{background:rgba(76,175,80,.15);color:#2e7d32}',
    '.ppx-result-goals{margin:8px 0}',
    '.ppx-result-row{display:flex;justify-content:space-between;gap:8px;padding:5px 0;font-size:12px;border-bottom:1px solid var(--border-light,rgba(0,0,0,.06))}',
    '.ppx-result-row:last-child{border-bottom:none}',
    '.ppx-result-row .ok{color:#2e7d32;font-weight:800}',
    '.ppx-result-row .no{color:#b45309;font-weight:800}',
    '.ppx-toast-wrap{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:9500;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none}',
    '.ppx-toast{max-width:86vw;padding:10px 15px;border-radius:13px;background:rgba(45,31,14,.94);color:#fff7ec;font-size:13px;font-weight:700;',
    '  box-shadow:0 8px 26px rgba(0,0,0,.3);opacity:0;transform:translateY(12px);transition:opacity .25s,transform .25s;border:1.5px solid rgba(255,107,53,.4)}',
    '.ppx-toast.show{opacity:1;transform:none}',
    '.ppx-empty{text-align:center;padding:30px 16px;color:var(--text-muted,#9a8a76);font-size:12.5px;line-height:1.6}',
    '.ppx-empty b{display:block;font-size:28px;margin-bottom:6px}',
    '.ppx-hint{font-size:10.5px;color:var(--text-muted,#9a8a76);line-height:1.5;margin-top:9px}',
    '@media(prefers-reduced-motion:reduce){.ppx-overlay,.ppx-sheet,.ppx-pack-card{animation:none!important;opacity:1!important;transform:none!important}}'
  ];
  function injectStyle() {
    if ($('ppx-style')) return;
    var s = ce('style'); s.id = 'ppx-style'; s.textContent = CSS.join('');
    document.head.appendChild(s);
  }

  /* ==================== 赛季目标 ==================== */
  var GOAL_ICONS = {
    wins: '🏆', pts: '🔥', ast: '🎯', stocks: '🛡️', games35: '💥', pra: '📊',
    playoff: '🏀', playoff_round: '⚔️', allstar: '⭐', allnba: '🌟', mvp: '👑',
    threeM: '🎯', reb: '💪', dd: '🧱'
  };
  function userHonorLabels(season) {
    var labels = [];
    var awards = (season && season.awards) || [];
    awards.forEach(function (a) {
      if (typeof a === 'string') { labels.push(a); return; }
      if (a && a.isUser) labels.push(a.userHonorLabel || a.label || '');
    });
    return labels.filter(Boolean);
  }
  function hasHonorLabel(season, key) {
    return userHonorLabels(season).some(function (l) { return String(l).indexOf(key) >= 0; });
  }
  function gameLog(season) {
    return (season && Array.isArray(season._ppxGameStats)) ? season._ppxGameStats : [];
  }
  function statsGames(season) {
    var ps = (season && season.playerStats) || {};
    return Math.max(1, num(ps.games));
  }
  function perGame(season, key) {
    var ps = (season && season.playerStats) || {};
    return num(ps[key]) / statsGames(season);
  }
  function countGames(season, fn) {
    var log = gameLog(season).filter(function (g) { return !g.isPlayoff; });
    var count = 0;
    log.forEach(function (g) { if (fn(g)) count++; });
    return count;
  }
  function playoffDepth(season) {
    if (!season) return 0;
    var results = (season.playoffBracket && season.playoffBracket.results) || [];
    var my = results.filter(function (r) { return r && r.isMySeries; });
    var depth = 0;
    my.forEach(function (r) {
      var userWon = r.teamA === (gameState() && gameState().careerTeam) ? !!r.aWon : !r.aWon;
      if (userWon) depth = Math.max(depth, num(r.round) + 1);
      else if (num(r.round) === 3) depth = Math.max(depth, 4);
    });
    if (!my.length && season.playoffBracket) depth = Math.max(depth, 1);
    if (season.isChampion || (season.playoffResult || '').indexOf('总冠军') >= 0) depth = 5;
    return depth;
  }
  function metricValue(metric, season) {
    var ps = (season && season.playerStats) || {};
    var gp = statsGames(season);
    var wins = num(season && season.wins), losses = num(season && season.losses);
    switch (metric) {
      case 'wins': return wins;
      case 'winPct': return wins + losses > 0 ? wins / (wins + losses) : 0;
      case 'pts': return num(ps.pts) / gp;
      case 'reb': return num(ps.reb) / gp;
      case 'ast': return num(ps.ast) / gp;
      case 'stocks': return (num(ps.stl) + num(ps.blk)) / gp;
      case 'threeM': return num(ps.threeM) / gp;
      case 'pra': return (num(ps.pts) + num(ps.reb) + num(ps.ast)) / gp;
      case 'games35': return countGames(season, function (g) { return num(g.pts) >= 35; });
      case 'games30': return countGames(season, function (g) { return num(g.pts) >= 30; });
      case 'dd': return countGames(season, function (g) {
        var c = 0; if (num(g.pts) >= 10) c++; if (num(g.reb) >= 10) c++; if (num(g.ast) >= 10) c++;
        return c >= 2;
      });
      case 'triple': return countGames(season, function (g) {
        return num(g.pts) >= 10 && num(g.reb) >= 10 && num(g.ast) >= 10;
      });
      case 'playoff': {
        if (!season) return 0;
        var bracket = season.playoffBracket;
        var pi = season.playInState;
        if ((bracket && bracket.results && bracket.results.length) ||
            (pi && pi.playoffSeed && !pi.isEliminated)) return 1;
        // 常规赛刚结束、还没进入季后赛时，前六名已经锁定季后赛席位。
        // 七到十名要等附加赛结果，不能提前算作晋级。
        try {
          var schedule = season.schedule || [];
          var regularDone = schedule.length > 0 && schedule.every(function (g) { return g && g.simulated; });
          if (regularDone && typeof getConferenceSeed === 'function') {
            var gs = gameState() || {};
            var seed = num(getConferenceSeed(season.careerTeam || gs.careerTeam));
            if (seed >= 1 && seed <= 6) return 1;
          }
        } catch (e) {}
        return 0;
      }
      case 'playoff_round': return playoffDepth(season);
      case 'allstar': return hasHonorLabel(season, '全明星') ? 1 : 0;
      case 'allnba': return hasHonorLabel(season, '最佳阵容') ? 1 : 0;
      case 'mvp': return hasHonorLabel(season, 'MVP') ? 1 : 0;
      default: return 0;
    }
  }
  function makeGoal(kind, target, reward, desc) {
    var labels = {
      wins: '率队取得 ' + target + ' 胜',
      pts: '场均得分达到 ' + fmt(target) + ' 分',
      reb: '场均篮板达到 ' + fmt(target) + ' 个',
      ast: '场均助攻达到 ' + fmt(target) + ' 次',
      stocks: '场均抢断+盖帽达到 ' + fmt(target),
      threeM: '场均三分命中达到 ' + fmt(target) + ' 记',
      pra: '场均得分+篮板+助攻达到 ' + fmt(target),
      games35: '单场 35+ 得分达到 ' + target + ' 次',
      games30: '单场 30+ 得分达到 ' + target + ' 次',
      dd: '单场两双达到 ' + target + ' 次',
      triple: '单场三双达到 ' + target + ' 次',
      playoff: '带队进入季后赛',
      playoff_round: '季后赛至少赢下 ' + target + ' 轮',
      allstar: '入选全明星',
      allnba: '入选最佳阵容',
      mvp: '当选常规赛 MVP'
    };
    var descs = {
      wins: '常规赛结束时，球队胜场达到目标。阵容越强，目标越高。',
      pts: '用得分扛起进攻。跑轰体系的专属目标，场均数据在赛季结束后结算。',
      ast: '让球流动起来。团队篮球的专属目标，按常规赛场均助攻结算。',
      stocks: '用防守改变比赛。铁血防守的专属目标，按场均抢断+盖帽结算。',
      threeM: '用三分雨拉开空间。跑轰体系的进阶目标。',
      pra: '全面输出。均衡体系要求你在得分、篮板、助攻三端都留下痕迹。',
      games35: '巨星时刻。单场 35+ 的次数，衡量你接管比赛的能力。',
      games30: '稳定爆发。单场 30+ 的次数，衡量你的得分上限。',
      dd: '两双机器。用稳定的两双表现帮助球队。',
      triple: '全能战士。单场三双是比赛影响力的极致体现。',
      playoff: '把球队带进季后赛。',
      playoff_round: '不仅进季后赛，还要在系列赛中赢球。',
      allstar: '用表现赢得全联盟的认可，入选全明星。',
      allnba: '成为本赛季最好的球员之一，入选最佳阵容。',
      mvp: '拿下常规赛最有价值球员。'
    };
    return {
      id: kind + '_' + target,
      kind: kind,
      icon: GOAL_ICONS[kind] || '🎯',
      label: labels[kind] || kind,
      desc: desc || descs[kind] || '',
      target: Math.round(num(target) * 10) / 10,
      reward: reward,
      metric: kind
    };
  }

  function lastSeasonWins() {
    var c = career();
    var seasons = (c && c.seasons) || [];
    for (var i = seasons.length - 1; i >= 0; i--) {
      if (seasons[i] && seasons[i].wins != null) return num(seasons[i].wins);
    }
    return null;
  }
  function generateGoals(tacticId, seasonNumberOverride) {
    var s = gameState() || {};
    var c = career() || {};
    var ovr = num(s.finalOVR, 75);
    var age = num(c.currentAge, 22);
    var no = num(seasonNumberOverride, seasonNo()) || 1;
    var power = 72;
    try { if (typeof getTeamPowerScore === 'function') power = num(getTeamPowerScore(s.careerTeam), 72); } catch (e) {}
    var tactic = tacticById(tacticId);
    var winsBase;
    if (power >= 86) winsBase = 57;
    else if (power >= 82) winsBase = 52;
    else if (power >= 78) winsBase = 47;
    else if (power >= 74) winsBase = 42;
    else if (power >= 70) winsBase = 37;
    else winsBase = 32;
    if (ovr >= 92) winsBase += 4;
    else if (ovr >= 86) winsBase += 2;
    else if (ovr < 76) winsBase -= 2;
    if (age <= 21) winsBase -= 3;
    else if (age >= 35) winsBase -= 2;
    var prev = lastSeasonWins();
    if (prev != null) winsBase = Math.round(winsBase * 0.62 + prev * 0.38);
    winsBase = clamp(Math.round(winsBase + (Math.random() * 5 - 2)), 28, 68);
    var goals = [makeGoal('wins', winsBase, 40)];

    var statGoal;
    if (tactic.goalBias === 'offense') {
      statGoal = makeGoal('pts', clamp(21 + (ovr - 78) * 0.22 + (no - 1) * 0.25, 19, 31), 40);
    } else if (tactic.goalBias === 'defense') {
      statGoal = makeGoal('stocks', clamp(2.1 + (ovr - 78) * 0.045, 1.7, 4.2), 40);
    } else if (tactic.goalBias === 'star') {
      statGoal = makeGoal('games35', clamp(Math.round(3 + (ovr - 82) * 0.28 + (no - 1) * 0.15), 2, 12), 40);
    } else if (tactic.goalBias === 'team') {
      statGoal = makeGoal('ast', clamp(6.2 + (ovr - 78) * 0.055, 5, 10.5), 40);
    } else {
      statGoal = makeGoal('pra', clamp(29 + (ovr - 78) * 0.32, 26, 42), 40);
    }
    goals.push(statGoal);

    var third;
    if (ovr >= 92 && no >= 3) third = makeGoal('mvp', 1, 50);
    else if (power >= 81 && no >= 2) third = makeGoal('playoff_round', 2, 50);
    else if (ovr >= 86) third = makeGoal('allstar', 1, 50);
    else if (no >= 4) third = makeGoal('playoff_round', 1, 50);
    else third = makeGoal('playoff', 1, 50);
    goals.push(third);
    return goals;
  }

  function goalCtx(season) {
    return { season: season || (gameState() && gameState().season) || {} };
  }
  function evaluateGoal(goal, ctx) {
    var target = num(goal.target, 1);
    var value = metricValue(goal.metric || goal.kind, ctx.season);
    var achieved = value + 1e-9 >= target;
    var ratio = target > 0 ? clamp(value / target, 0, 1) : 1;
    return { value: value, achieved: achieved, ratio: ratio };
  }

  function settleSeasonGoals(no) {
    var st = seasonState(no);
    if (!st || st.settled) return st && st.result;
    var s = gameState();
    var season = (s && s.season) || {};
    if (!st.tacticChosen) {
      st.tactic = 'balanced';
      st.tacticChosen = true;
    }
    if (!st.goals.length) st.goals = generateGoals(st.tactic, no);
    var ctx = goalCtx(season);
    var rows = [];
    var achievedCount = 0;
    var points = PARTICIPATION_POINTS;
    st.goals.forEach(function (goal) {
      var r = evaluateGoal(goal, ctx);
      if (r.achieved) { achievedCount++; points += num(goal.reward); }
      rows.push({
        id: goal.id, kind: goal.kind, icon: goal.icon, label: goal.label,
        value: Math.round(r.value * 10) / 10, target: goal.target,
        achieved: r.achieved, reward: goal.reward
      });
    });
    var allThree = achievedCount >= 3;
    if (allThree) points += ALL_GOALS_BONUS;
    var m = meta();
    m.points += points;
    m.freePacks += allThree ? 1 : 0;
    m.goals.total += st.goals.length;
    m.goals.achieved += achievedCount;
    if (allThree) m.goals.allThree += 1;
    m.goals.history.push({
      season: num(no), tactic: st.tactic, achieved: achievedCount, total: st.goals.length,
      points: points, at: Date.now()
    });
    if (m.goals.history.length > MAX_GOAL_HISTORY) m.goals.history = m.goals.history.slice(-MAX_GOAL_HISTORY);
    st.settled = true;
    st.result = { achieved: achievedCount, total: st.goals.length, allThree: allThree, points: points, rows: rows, at: Date.now() };
    saveMeta();
    updateMenuPanel();
    toast('赛季目标结算：' + achievedCount + '/' + st.goals.length + ' 完成 · +' + points + ' 球探点' +
      (allThree ? ' · 获得 1 个免费卡包' : ''), { icon: '🎯', duration: 4200 });
    return st.result;
  }

  /* ==================== 生涯结局 ==================== */
  var ENDINGS = [
    { id: 'goat', icon: '🐐', name: 'GOAT 之神', rarity: 'legend', desc: '至少 5 次 MVP、6 座总冠军、6 次 FMVP，站在篮球之巅。' },
    { id: 'dynasty', icon: '🏆', name: '王朝缔造者', rarity: 'legend', desc: '生涯至少 4 座总冠军，定义一个时代。' },
    { id: 'one_team', icon: '🏙️', name: '一人一城', rarity: 'epic', desc: '在同一支球队效力至少 10 个赛季，成为城市的代名词。' },
    { id: 'scoring_king', icon: '📈', name: '三万分先生', rarity: 'epic', desc: '生涯总得分达到 30000 分。' },
    { id: 'dpoy_legend', icon: '🔒', name: '防守之神', rarity: 'epic', desc: '至少 3 次当选最佳防守球员。' },
    { id: 'iron_man', icon: '🪨', name: '常青树', rarity: 'rare', desc: '征战至少 18 个赛季，时间也追不上你。' },
    { id: 'nomad', icon: '✈️', name: '流浪巨星', rarity: 'rare', desc: '生涯效力至少 7 支球队，把天赋带到每座城市。' },
    { id: 'tragic', icon: '💔', name: '悲情英雄', rarity: 'epic', desc: '至少 2 次打进总决赛却始终无缘总冠军。' },
    { id: 'mvp_king', icon: '👑', name: 'MVP 收割机', rarity: 'epic', desc: '至少 3 次当选常规赛 MVP。' },
    { id: 'allstar_legend', icon: '⭐', name: '全明星常客', rarity: 'rare', desc: '至少 12 次入选全明星。' },
    { id: 'hof', icon: '🏛️', name: '名人堂传奇', rarity: 'rare', desc: '入选奈史密斯篮球名人堂。' },
    { id: 'champion_journeyman', icon: '🧳', name: '冠军拼图', rarity: 'common', desc: '效力至少 4 支球队，并至少拿到 1 座总冠军。' },
    { id: 'journeyman', icon: '🏀', name: '职业球员', rarity: 'common', desc: '走完一段属于自己的职业生涯。' }
  ];
  var ENDING_MAP = {};
  ENDINGS.forEach(function (e) { ENDING_MAP[e.id] = e; });

  function classifyEndings(legacy) {
    var c = career() || {};
    var seasons = c.seasons || [];
    var r = legacy || c.legacy || {};
    var teamCount = num(r.teamCount);
    if (!teamCount) {
      var seen = {};
      seasons.forEach(function (s) { if (s && s.team) seen[s.team] = true; });
      teamCount = Object.keys(seen).length;
    }
    var seasonsCount = num(r.seasonsCount, seasons.length);
    var finalsLost = 0;
    seasons.forEach(function (s) {
      var txt = (s && s.playoffResult) || '';
      if (txt.indexOf('总决赛') >= 0 && txt.indexOf('总冠军') < 0) finalsLost++;
    });
    var ids = [];
    function add(id) { if (ids.indexOf(id) < 0) ids.push(id); }
    if (num(r.mvp) >= 5 && num(r.championships) >= 6 && num(r.fmvp) >= 6) add('goat');
    if (num(r.championships) >= 4) add('dynasty');
    if (teamCount === 1 && seasonsCount >= 10) add('one_team');
    if (num(r.points) >= 30000) add('scoring_king');
    if (num(r.dpoy) >= 3) add('dpoy_legend');
    if (seasonsCount >= 18) add('iron_man');
    if (teamCount >= 7) add('nomad');
    if (finalsLost >= 2 && num(r.championships) === 0) add('tragic');
    if (num(r.mvp) >= 3) add('mvp_king');
    if (num(r.allStar) >= 12) add('allstar_legend');
    if (r.hof) add('hof');
    if (teamCount >= 4 && num(r.championships) >= 1) add('champion_journeyman');
    if (!ids.length) add('journeyman');
    return ids.slice(0, 3);
  }
  function recordCareerEndings(legacy) {
    var exp = careerExpansion();
    if (exp && exp.endingsRecorded) return exp.endingIds || [];
    var ids = classifyEndings(legacy);
    if (exp) { exp.endingsRecorded = true; exp.endingIds = ids.slice(); }
    var m = meta();
    var added = [];
    ids.forEach(function (id) {
      if (!m.endings[id]) {
        m.endings[id] = { count: 1, firstAt: Date.now() };
        added.push(id);
      } else {
        m.endings[id].count = Math.max(1, num(m.endings[id].count) + 1);
      }
    });
    saveMeta();
    updateMenuPanel();
    if (added.length) {
      setTimeout(function () {
        toast('结局图鉴解锁：' + added.map(function (id) { return ENDING_MAP[id] ? ENDING_MAP[id].name : id; }).join('、'), { icon: '📖', duration: 4200 });
      }, 900);
    }
    return ids;
  }
  function endingCount() { return Object.keys(meta().endings).length; }

  /* ==================== 历史球星卡图鉴 ==================== */
  var TEAM_ID_ABBR = {
    1:'BOS', 2:'BKN', 3:'NYK', 4:'PHI', 5:'TOR', 6:'CHI', 7:'CLE', 8:'DET', 9:'IND', 10:'MIL',
    11:'ATL', 12:'CHA', 13:'MIA', 14:'ORL', 15:'WAS', 16:'DEN', 17:'MIN', 18:'OKC', 19:'POR', 20:'UTA',
    21:'GSW', 22:'LAC', 23:'LAL', 24:'PHX', 25:'SAC', 26:'DAL', 27:'HOU', 28:'MEM', 29:'NOP', 30:'SAS'
  };
  var RARITY = {
    common: { id: 'common', name: '普通', color: '#9aa4b2', weight: 32 },
    rare:   { id: 'rare', name: '稀有', color: '#3fa9f5', weight: 17 },
    epic:   { id: 'epic', name: '史诗', color: '#a78bfa', weight: 7 },
    legend: { id: 'legend', name: '传说', color: '#f7a600', weight: 2 }
  };
  var RARITY_ORDER = ['common', 'rare', 'epic', 'legend'];
  var _cards = [];
  var _cardsById = {};
  var _cardsByTeam = {};
  var _cardsReady = false;
  var _cardsPromise = null;
  var _cardsError = '';

  function rarityOf(rating) {
    var r = num(rating);
    if (r >= 97) return 'legend';
    if (r >= 93) return 'epic';
    if (r >= 88) return 'rare';
    return 'common';
  }
  function normTeamPos(pos) {
    if (typeof pos === 'number' || /^[1-5]$/.test(String(pos))) {
      return ['PG', 'SG', 'SF', 'PF', 'C'][Math.max(0, Math.min(4, num(pos) - 1))];
    }
    return String(pos || 'SF').split('/')[0].trim() || 'SF';
  }
  function makeCard(input) {
    var team = input.team;
    var rating = clamp(num(input.rating, 80), 60, 99);
    var name = input.name || input.cname || '历史球星';
    var id = input.id || (team + '_' + (input.nameEn || name) + '_' + rating);
    return {
      id: String(id),
      name: name,
      nameEn: input.nameEn || '',
      team: team,
      pos: normTeamPos(input.pos),
      rating: rating,
      photo: input.photo || '',
      era: input.era || '',
      tier: input.tier || '',
      rarity: rarityOf(rating)
    };
  }
  function sortCards(list) {
    return list.slice().sort(function (a, b) {
      var t = String(a.team).localeCompare(String(b.team));
      if (t) return t;
      if (b.rating !== a.rating) return b.rating - a.rating;
      return String(a.name).localeCompare(String(b.name));
    });
  }
  function installCatalog(rawCards) {
    if (!rawCards || !rawCards.length) return false;
    var seen = {};
    var list = [];
    rawCards.forEach(function (card) {
      if (!card || !card.team || !card.name) return;
      if (seen[card.id]) return;
      seen[card.id] = true;
      list.push(card);
    });
    if (!list.length) return false;
    _cards = sortCards(list);
    _cardsById = {};
    _cardsByTeam = {};
    _cards.forEach(function (card) {
      _cardsById[card.id] = card;
      (_cardsByTeam[card.team] = _cardsByTeam[card.team] || []).push(card);
    });
    _cardsReady = true;
    return true;
  }
  function cardsFromRuntime() {
    var data = window.PERFECT_PLAYER_HISTORICAL_SURPRISE_DATA;
    if (!data || typeof data !== 'object') return [];
    var out = [];
    Object.keys(data).forEach(function (team) {
      (data[team] || []).forEach(function (p, idx) {
        if (!p || !p.name) return;
        out.push(makeCard({
          id: p._poolUid || (team + '_' + (p.name || '') + '_' + (p.ovr || 80)),
          name: p.cname || p.name,
          nameEn: p.name,
          team: team,
          pos: p.pos,
          rating: p._peakRating || p.ovr,
          photo: p._photoLocal || p._photoUrl || '',
          era: p._sourceLabel || '',
          tier: p._historicalTier || ''
        }));
      });
    });
    return out;
  }
  function cardsFromPeakTable(rows) {
    var out = [];
    (rows || []).forEach(function (r) {
      if (!r) return;
      var team = TEAM_ID_ABBR[num(r.teamId)] || '';
      if (!team) return;
      out.push(makeCard({
        id: r.uid || r.id,
        name: r.nameCn || r.name,
        nameEn: r.nameEn || r.name,
        team: team,
        pos: r.pos,
        rating: r.peakRating || r.rating,
        photo: r.photoLocal || r.fallbackPhotoLocal || '',
        era: r.source?.code===19 ? '跨赛季巅峰' : (r.source && r.source.label) || '',
        tier: r.historicalTier || ''
      }));
    });
    return out;
  }
  function fetchPeakTable() {
    if (typeof fetch !== 'function') return Promise.resolve([]);
    return fetch('assets/data/perfect-player-historical-peak-table.json?ppx=1')
      .then(function (res) { if (!res.ok) throw new Error('peak table ' + res.status); return res.json(); })
      .then(function (payload) { return cardsFromPeakTable(payload && payload.rows); })
      .catch(function () { return []; });
  }
  function ensureCards() {
    if (_cardsReady) return Promise.resolve(_cards);
    if (_cardsPromise) return _cardsPromise;
    if (installCatalog(cardsFromRuntime())) return Promise.resolve(_cards);
    _cardsPromise = new Promise(function (resolve) {
      var done = false;
      function resolveOnce() {
        if (done) return;
        done = true;
        _cardsPromise = null;
        resolve(_cards);
      }
      function finish(list) {
        if (done) return;
        if (list && list.length) installCatalog(list);
        if (_cardsReady) { resolveOnce(); return; }
        // 运行时数据缺失时，直接回退到静态巅峰表。
        fetchPeakTable().then(function (fallback) {
          if (!_cardsReady && fallback.length) installCatalog(fallback);
          if (!_cardsReady) _cardsError = '卡牌数据加载失败，请刷新页面后重试。';
          resolveOnce();
        });
      }
      var ready = window.PERFECT_PLAYER_DATA_READY;
      if (ready && typeof ready.then === 'function') {
        ready.then(function () {
          var list = cardsFromRuntime();
          if (list.length) finish(list);
          else fetchPeakTable().then(finish);
        }).catch(function () { fetchPeakTable().then(finish); });
      } else {
        fetchPeakTable().then(finish);
      }
    });
    return _cardsPromise;
  }
  function cardById(id) { return _cardsById[id] || null; }
  function ownedCardIds() { return Object.keys(meta().cards); }
  function ownedCount() { return ownedCardIds().length; }
  function teamCards(abbr) { return _cardsByTeam[abbr] || []; }
  function teamOwned(abbr) {
    var list = teamCards(abbr);
    var m = meta();
    var n = 0;
    list.forEach(function (c) { if (m.cards[c.id]) n++; });
    return { owned: n, total: list.length };
  }
  function setDone(abbr) {
    var p = teamOwned(abbr);
    return p.total > 0 && p.owned >= p.total;
  }
  function pickWeighted(pool) {
    if (!pool.length) return null;
    var total = 0;
    pool.forEach(function (c) { total += (RARITY[c.rarity] || RARITY.common).weight; });
    var roll = Math.random() * total;
    for (var i = 0; i < pool.length; i++) {
      roll -= (RARITY[pool[i].rarity] || RARITY.common).weight;
      if (roll <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  }
  function drawOne(forceMinRarity) {
    var pool = _cards;
    if (!pool.length) return null;
    if (forceMinRarity) {
      var minIdx = RARITY_ORDER.indexOf(forceMinRarity);
      var filtered = pool.filter(function (c) { return RARITY_ORDER.indexOf(c.rarity) >= minIdx; });
      if (filtered.length) pool = filtered;
    }
    return pickWeighted(pool);
  }
  function drawPack() {
    var m = meta();
    if (!_cardsReady || !_cards.length) return null;
    var result = { cards: [], refund: 0, setBonus: 0, sets: [], freeUsed: false };
    var drawn = [];
    var rarityHits = [];
    for (var i = 0; i < PACK_SIZE; i++) {
      var force = m.pity >= PITY_LIMIT - 1 ? 'epic' : null;
      var card = drawOne(force);
      if (!card) break;
      drawn.push(card);
      rarityHits.push(card.rarity);
      if (card.rarity === 'epic' || card.rarity === 'legend') m.pity = 0;
      else m.pity = Math.min(PITY_LIMIT + 5, m.pity + 1);
    }
    // 每包至少一张稀有及以上，避免整包普通卡带来的挫败感。
    var bestIdx = -1;
    for (var j = 0; j < drawn.length; j++) {
      if (RARITY_ORDER.indexOf(drawn[j].rarity) >= RARITY_ORDER.indexOf('rare') && bestIdx < 0) bestIdx = j;
    }
    if (bestIdx < 0 && drawn.length) {
      var replacement = drawOne('rare');
      if (replacement) {
        drawn[drawn.length - 1] = replacement;
        rarityHits[drawn.length - 1] = replacement.rarity;
        if (replacement.rarity === 'epic' || replacement.rarity === 'legend') m.pity = 0;
      }
    }
    var touchedTeams = {};
    drawn.forEach(function (card) {
      touchedTeams[card.team] = true;
      var owned = num(m.cards[card.id]);
      m.cards[card.id] = owned + 1;
      result.cards.push({ card: card, duplicate: owned > 0, count: owned + 1 });
      if (owned > 0) result.refund += DUP_POINTS;
    });
    m.totalPacks += 1;
    m.points += result.refund;
    Object.keys(touchedTeams).forEach(function (team) {
      if (!m.sets[team] && setDone(team)) {
        m.sets[team] = true;
        result.setBonus += SET_REWARD;
        result.sets.push(team);
      }
    });
    m.points += result.setBonus;
    saveMeta();
    return result;
  }
  function buyPack(useFree) {
    var m = meta();
    if (!_cardsReady) {
      ensureCards().then(function () { buyPack(useFree); });
      toast('正在读取历史球星卡…', { icon: '📚' });
      return;
    }
    if (useFree) {
      if (m.freePacks <= 0) { toast('没有可用的免费卡包'); return; }
      m.freePacks -= 1;
    } else {
      if (m.points < PACK_COST) { toast('球探点不足，还差 ' + (PACK_COST - m.points) + ' 点'); return; }
      m.points -= PACK_COST;
    }
    var res = drawPack();
    if (!res) { toast('卡包数据尚未就绪，请稍后再试'); return; }
    res.freeUsed = !!useFree;
    saveMeta();
    updateMenuPanel();
    showPackModal(res);
  }
  function allCardsCount() { return _cards.length; }
  function setDoneCount() { return Object.keys(meta().sets).length; }

  /* ==================== 通用弹层 ==================== */
  function removeOverlay(id) {
    var el = $(id);
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  function makeSheet(id, title, sub, bodyHtml, footHtml) {
    removeOverlay(id);
    var overlay = ce('div', 'ppx-overlay');
    overlay.id = id;
    overlay.innerHTML =
      '<div class="ppx-sheet" role="dialog" aria-modal="true">' +
        '<div class="ppx-head"><div><div class="ppx-title">' + title + '</div>' +
          (sub ? '<div class="ppx-sub">' + sub + '</div>' : '') + '</div>' +
          '<button class="ppx-close" data-ppx-close="1" aria-label="关闭">✕</button></div>' +
        '<div class="ppx-body">' + bodyHtml + '</div>' +
        (footHtml ? '<div class="ppx-foot">' + footHtml + '</div>' : '') +
      '</div>';
    document.body.appendChild(overlay);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay || e.target.closest('[data-ppx-close]')) closePpxOverlay(id);
    });
    return overlay;
  }
  function closePpxOverlay(id) { removeOverlay(id || ''); }
  function tacticCardHtml(t, selected) {
    return '<button class="ppx-tactic' + (selected ? ' on' : '') + '" data-tactic="' + t.id + '">' +
      '<span class="ppx-tactic-ic">' + t.icon + '</span>' +
      '<div class="ppx-tactic-name">' + t.name + '</div>' +
      '<div class="ppx-tactic-desc">' + t.desc + '</div>' +
      '<span class="ppx-tactic-tag">' + (t.winBonus > 0 ? '胜率 +' + Math.round(t.winBonus * 1000) / 10 + '%' : '攻防平衡') + '</span>' +
    '</button>';
  }
  function goalHtml(goal, ev) {
    var value = ev ? ev.value : 0;
    var ratio = ev ? ev.ratio : 0;
    var done = ev ? ev.achieved : false;
    return '<div class="ppx-goal' + (done ? ' done' : '') + '">' +
      '<div class="ppx-goal-ic">' + goal.icon + '</div>' +
      '<div class="ppx-goal-main"><div class="ppx-goal-name">' + goal.label + '</div>' +
        '<div class="ppx-goal-desc">' + goal.desc + '</div>' +
        '<div class="ppx-goal-rew">完成奖励 +' + goal.reward + ' 球探点</div>' +
        '<div class="ppx-goal-prog"><i style="width:' + Math.round(ratio * 100) + '%"></i></div>' +
      '</div>' +
      '<div class="ppx-goal-count" style="font-size:11px;font-weight:800;color:' + (done ? '#2e7d32' : '#9a8a76') + ';">' +
        (done ? '✓ ' : '') + fmt(value) + ' / ' + fmt(goal.target) + '</div>' +
    '</div>';
  }

  /* ==================== 季前战术简报 ==================== */
  var _briefing = { open: false, selected: 'balanced', onDone: null };
  function bindBriefingClose(overlay, handler) {
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay || e.target.closest('[data-ppx-close]')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        handler();
      }
    }, true);
  }
  function startBriefingSeason() {
    closePpxOverlay('ppx-brief-modal');
    _briefing.open = false;
    var cb = _briefing.onDone;
    _briefing.onDone = null;
    injectSeasonHUD();
    if (typeof cb === 'function') cb();
  }
  function applyTacticChoice(id) {
    var st = seasonState();
    if (!st) return null;
    st.tactic = tacticById(id).id;
    st.tacticChosen = true;
    st.goals = generateGoals(st.tactic);
    st.settled = false;
    st.result = null;
    // 不在这里写自动存档：主引擎刻意只在赛季结束保存，避免新赛季开始时
    // 覆盖“赛季结束”快照。战术会随赛季结束时的生涯存档一起落盘。
    return st;
  }
  function renderBriefingStep1() {
    var body = '<div class="ppx-hint" style="margin:0 0 10px;">选择一套赛季战术。战术会在比赛期间临时提升对应属性，并影响三类赛季目标。' +
      '被提升的属性不会写回球员面板，赛季结束后自动恢复。</div>' +
      '<div class="ppx-tactic-grid">' + TACTIC_ORDER.map(function (id) {
        return tacticCardHtml(TACTICS[id], id === _briefing.selected);
      }).join('') + '</div>' +
      '<div class="ppx-hint">💡 均衡体系没有属性加成，但目标最稳定；进攻/防守体系会放大对应数据，同时牺牲另一端的部分属性。</div>';
    var foot = '<button class="ppx-btn" id="ppx-brief-confirm">确认战术 · 查看目标</button>';
    var overlay = makeSheet('ppx-brief-modal', '🎯 季前战术简报', '第 ' + seasonNo() + ' 赛季 · ' + teamName((gameState() || {}).careerTeam), body, foot);
    bindBriefingClose(overlay, function () {
      var st = applyTacticChoice(_briefing.selected);
      if (st) renderBriefingStep2(st);
    });
    overlay.querySelectorAll('[data-tactic]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        _briefing.selected = btn.getAttribute('data-tactic');
        overlay.querySelectorAll('[data-tactic]').forEach(function (b) { b.classList.remove('on'); });
        btn.classList.add('on');
      });
    });
    var confirm = $('ppx-brief-confirm');
    if (confirm) confirm.addEventListener('click', function () {
      var st = applyTacticChoice(_briefing.selected);
      if (st) renderBriefingStep2(st);
    });
  }
  function renderBriefingStep2(st) {
    var body = '<div class="ppx-currency"><b>' + tacticById(st.tactic).icon + ' ' + tacticById(st.tactic).name + '</b>' +
      '<span>赛季目标 · 完成全部 3 项额外获得 30 球探点与 1 个免费卡包</span></div>' +
      '<div class="ppx-goal-list">' + st.goals.map(function (g) { return goalHtml(g); }).join('') + '</div>' +
      '<div class="ppx-hint">目标按常规赛数据结算；季后赛目标会在季后赛结束后结算。中途不能更换战术，但可以在赛季结束后重新选择。</div>';
    var foot = '<button class="ppx-btn ghost" id="ppx-brief-back" style="flex:0 0 88px;">重选</button>' +
      '<button class="ppx-btn gold" id="ppx-brief-start">开始本赛季</button>';
    var overlay = makeSheet('ppx-brief-modal', '🎯 赛季目标', '第 ' + seasonNo() + ' 赛季 · 选择已锁定', body, foot);
    bindBriefingClose(overlay, startBriefingSeason);
    var back = $('ppx-brief-back');
    if (back) back.addEventListener('click', function () { renderBriefingStep1(); });
    var start = $('ppx-brief-start');
    if (start) start.addEventListener('click', startBriefingSeason);
  }
  function openBriefing(onDone) {
    if (_briefing.open) { _briefing.onDone = onDone; return; }
    _briefing.open = true;
    _briefing.selected = 'balanced';
    _briefing.onDone = onDone;
    renderBriefingStep1();
  }
  function maybeBriefing(next) {
    var s = gameState();
    if (!s || !s.season) { next(); return; }
    var st = seasonState();
    if (!st) { next(); return; }
    if (st.tacticChosen) {
      if (!st.goals.length) st.goals = generateGoals(st.tactic);
      injectSeasonHUD();
      next();
      return;
    }
    var played = (s.season.schedule || []).some(function (g) { return g.simulated; });
    if (played) {
      st.tactic = st.tactic || 'balanced';
      st.tacticChosen = true;
      if (!st.goals.length) st.goals = generateGoals(st.tactic);
      injectSeasonHUD();
      next();
      return;
    }
    if (IS_AUTOMATION) {
      st.tactic = 'balanced';
      st.tacticChosen = true;
      st.goals = generateGoals('balanced');
      injectSeasonHUD();
      next();
      return;
    }
    openBriefing(function () { next(); });
  }

  /* ==================== 战术实验室 ==================== */
  function openTacticsLab() {
    var st = seasonState();
    var current = st && st.tacticChosen ? tacticById(st.tactic) : null;
    var body = '<div class="ppx-hint" style="margin:0 0 10px;">战术在每赛季开始前的季前简报中选择。' +
      '它们会临时改变比赛中的属性权重，从而影响球队实力、胜率与赛季目标类型。</div>' +
      '<div class="ppx-tactic-grid">' + TACTIC_ORDER.map(function (id) {
        return tacticCardHtml(TACTICS[id], !!(current && current.id === id));
      }).join('') + '</div>';
    if (current && st.goals && st.goals.length) {
      body += '<div style="margin-top:14px;font-family:var(--font-display,sans-serif);font-weight:800;font-size:13px;color:var(--text);">本赛季目标</div>' +
        '<div class="ppx-goal-list">' + st.goals.map(function (g) { return goalHtml(g); }).join('') + '</div>';
    } else {
      body += '<div class="ppx-hint">本赛季还没有选择战术。进入赛季时会自动弹出季前简报。</div>';
    }
    body += '<div class="ppx-hint">🎴 完成赛季目标可以获得球探点，用于在传奇图鉴中抽取历史球星卡。</div>';
    makeSheet('ppx-tactics-modal', '🎯 战术实验室', '把每一场比赛变成有准备的战斗',
      body, '<button class="ppx-btn" data-ppx-close="1">知道了</button>');
    var overlay = $('ppx-tactics-modal');
    if (overlay) overlay.querySelectorAll('[data-tactic]').forEach(function (b) { b.style.cursor = 'default'; });
  }

  /* ==================== 赛季 HUD ==================== */
  function injectSeasonHUD() {
    var screen = $('screen-season');
    if (!screen) return;
    var st = seasonState();
    if (!st || !st.tacticChosen || !st.goals.length) return;
    var hud = $('ppx-season-hud');
    if (!hud) {
      hud = ce('div', 'ppx-season-hud');
      hud.id = 'ppx-season-hud';
      screen.insertBefore(hud, screen.firstChild);
    }
    var t = tacticById(st.tactic);
    hud.innerHTML = '<div class="ppx-hud-top"><span class="ppx-hud-tac">' + t.icon + ' ' + t.short + '战术</span>' +
      '<span style="font-size:10.5px;color:var(--text-muted,#9a8a76);font-weight:600;">赛季目标 ' + st.goals.length + ' 项</span></div>' +
      '<div class="ppx-hud-goals">' + st.goals.map(function (g) {
        return '<span class="ppx-hud-goal" title="' + esc(g.desc) + '">' + g.icon + ' ' + esc(g.label) + '</span>';
      }).join('') + '</div>';
  }
  function removeSeasonHUD() {
    var hud = $('ppx-season-hud');
    if (hud && hud.parentNode) hud.parentNode.removeChild(hud);
  }

  /* ==================== 传奇图鉴 ==================== */
  var _vault = { tab: 'cards', filter: 'all', team: 'ALL' };
  function cardHtml(card) {
    var m = meta();
    var n = num(m.cards[card.id]);
    var owned = n > 0;
    var img = card.photo
      ? '<img loading="lazy" src="' + esc(card.photo) + '" alt="' + esc(card.name) + '" onerror="this.style.display=\'none\'">'
      : '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:28px;background:#26303d;">🏀</div>';
    return '<div class="ppx-card ' + card.rarity + (owned ? '' : ' locked') + '" data-card-id="' + esc(card.id) + '">' +
      img +
      '<div class="ppx-card-shade"></div>' +
      '<div class="ppx-card-rating">' + card.rating + '</div>' +
      (n > 1 ? '<div class="ppx-dup">×' + n + '</div>' : '') +
      '<div class="ppx-card-name">' + esc(card.name) + '</div>' +
      '<div class="ppx-card-meta"><span>' + esc(card.pos) + '</span><span>' + esc(card.era || teamName(card.team)) + '</span></div>' +
    '</div>';
  }
  function filterCards() {
    var m = meta();
    var list = _cards.slice();
    if (_vault.team !== 'ALL') list = list.filter(function (c) { return c.team === _vault.team; });
    if (_vault.filter === 'owned') list = list.filter(function (c) { return num(m.cards[c.id]) > 0; });
    if (_vault.filter === 'missing') list = list.filter(function (c) { return !num(m.cards[c.id]); });
    if (_vault.filter === 'rare') list = list.filter(function (c) { return c.rarity === 'rare' || c.rarity === 'epic' || c.rarity === 'legend'; });
    if (_vault.filter === 'legend') list = list.filter(function (c) { return c.rarity === 'legend'; });
    return list;
  }
  function vaultCardsHtml() {
    var m = meta();
    var owned = ownedCount();
    var total = allCardsCount();
    var pct = total > 0 ? Math.round(owned / total * 100) : 0;
    var teams = Object.keys(_cardsByTeam).sort(function (a, b) { return teamName(a).localeCompare(teamName(b), 'zh-CN'); });
    var html = '<div class="ppx-currency"><b>🔍 ' + m.points + '</b><span>球探点</span>' +
      (m.freePacks > 0 ? '<span style="margin-left:auto;color:#b45309;font-weight:800;">🎁 免费卡包 ×' + m.freePacks + '</span>' : '') + '</div>' +
      '<div style="display:flex;gap:8px;margin-bottom:11px;">' +
        '<button class="ppx-pack-btn" id="ppx-buy-pack"' + (m.points < PACK_COST ? ' disabled' : '') + '>🎴 开启卡包 · ' + PACK_COST + ' 点</button>' +
        '<button class="ppx-pack-btn alt" id="ppx-free-pack"' + (m.freePacks <= 0 ? ' disabled' : '') + '>🎁 免费包 ×' + m.freePacks + '</button>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text-muted,#9a8a76);font-weight:700;margin-bottom:4px;">' +
        '<span>图鉴完成度</span><span>' + owned + ' / ' + total + ' · ' + pct + '%</span></div>' +
      '<div class="ppx-goal-prog" style="margin:0 0 12px;"><i style="width:' + pct + '%"></i></div>' +
      '<div class="ppx-chips">' +
        ['all:全部', 'owned:已拥有', 'missing:未拥有', 'rare:稀有+', 'legend:传说'].map(function (pair) {
          var parts = pair.split(':');
          return '<button class="ppx-chip' + (_vault.filter === parts[0] ? ' on' : '') + '" data-filter="' + parts[0] + '">' + parts[1] + '</button>';
        }).join('') +
      '</div>' +
      '<select id="ppx-team-filter" style="width:100%;margin-bottom:10px;padding:8px 10px;border-radius:10px;border:1.5px solid var(--border,#f0e0cc);' +
        'background:var(--bg-card,#fffaf2);color:var(--text,#2d1f0e);font-size:12px;font-weight:700;">' +
        '<option value="ALL">全部球队（30）</option>' +
        teams.map(function (t) {
          var p = teamOwned(t);
          return '<option value="' + t + '"' + (_vault.team === t ? ' selected' : '') + '>' + teamName(t) + ' · ' + p.owned + '/' + p.total + '</option>';
        }).join('') +
      '</select>';
    var list = filterCards();
    if (!list.length) {
      html += '<div class="ppx-empty"><b>🃏</b>没有符合筛选条件的球星卡<br>换个筛选条件，或者去开一包试试。</div>';
    } else {
      html += '<div class="ppx-card-grid">' + list.map(cardHtml).join('') + '</div>';
    }
    var setDoneN = setDoneCount();
    html += '<details style="margin-top:14px;"><summary style="cursor:pointer;font-family:var(--font-display,sans-serif);font-size:13px;font-weight:800;color:var(--text,#2d1f0e);">' +
      '🏟️ 套卡进度 · ' + setDoneN + ' / ' + teams.length + ' 队完成</summary><div class="ppx-set-grid">' +
      teams.map(function (t) {
        var p = teamOwned(t);
        var done = setDone(t);
        return '<div class="ppx-set' + (done ? ' done' : '') + '"><span class="ppx-set-name">' + teamName(t) + '</span>' +
          '<span class="ppx-set-count">' + p.owned + '/' + p.total + (done ? ' ✓' : '') + '</span></div>';
      }).join('') + '</div>' +
      '<div class="ppx-hint">集齐同一支球队的 5 张历史球星卡，可一次性获得 ' + SET_REWARD + ' 球探点。重复卡会自动返还 ' + DUP_POINTS + ' 点。</div></details>';
    return html;
  }
  function vaultEndingsHtml() {
    var m = meta();
    var got = Object.keys(m.endings).length;
    var html = '<div class="ppx-currency"><b>📖 ' + got + '</b><span>/ ' + ENDINGS.length + ' 个生涯结局</span>' +
      '<span style="margin-left:auto;color:#b45309;font-weight:800;">跨周目永久收集</span></div>' +
      '<div class="ppx-ending-list">' + ENDINGS.map(function (e) {
        var rec = m.endings[e.id];
        return '<div class="ppx-ending ' + e.rarity + (rec ? '' : ' locked') + '">' +
          '<div class="ppx-ending-ic">' + (rec ? e.icon : '🔒') + '</div>' +
          '<div class="ppx-ending-main"><div class="ppx-ending-name">' + (rec ? e.name : '？？？') + '</div>' +
            '<div class="ppx-ending-desc">' + e.desc + '</div>' +
            (rec ? '<div class="ppx-ending-count">已达成 ' + rec.count + ' 次</div>' : '') +
          '</div></div>';
      }).join('') + '</div>' +
      '<div class="ppx-hint">生涯退役时会自动记录结局。所有结局在本机永久保留，可以跨存档反复收集。</div>' +
      '<button class="ppx-btn ghost" id="ppx-open-archive" style="width:100%;margin-top:10px;">🏛️ 打开生涯档案馆 · 查看历代角色排名</button>';
    return html;
  }
  function renderVault() {
    var m = meta();
    var sub = '🔍 ' + m.points + ' 球探点' + (m.freePacks ? ' · 🎁 免费包 ×' + m.freePacks : '');
    var body = '<div class="ppx-chips" style="margin-bottom:12px;">' +
      '<button class="ppx-chip' + (_vault.tab === 'cards' ? ' on' : '') + '" data-vtab="cards">🎴 历史球星卡</button>' +
      '<button class="ppx-chip' + (_vault.tab === 'endings' ? ' on' : '') + '" data-vtab="endings">📖 生涯结局</button>' +
    '</div>';
    if (_vault.tab === 'endings') body += vaultEndingsHtml();
    else if (!_cardsReady && _cardsError) {
      body += '<div class="ppx-empty"><b>📚</b>' + esc(_cardsError) + '<br><br>请确认 assets/data 下的历史球员数据可访问。</div>';
    } else if (!_cardsReady) {
      body += '<div class="ppx-empty"><b>📚</b>正在读取历史球星卡…<br>首次打开需要加载 150 张卡牌数据。</div>';
    } else body += vaultCardsHtml();
    makeSheet('ppx-vault-modal', '🎴 传奇图鉴', sub, body,
      '<button class="ppx-btn ghost" data-ppx-close="1">关闭图鉴</button>');
    var overlay = $('ppx-vault-modal');
    if (!overlay) return;
    overlay.querySelectorAll('[data-vtab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        _vault.tab = btn.getAttribute('data-vtab');
        renderVault();
      });
    });
    overlay.querySelectorAll('[data-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        _vault.filter = btn.getAttribute('data-filter');
        renderVault();
      });
    });
    var teamSel = $('ppx-team-filter');
    if (teamSel) teamSel.addEventListener('change', function () {
      _vault.team = teamSel.value;
      renderVault();
    });
    var buy = $('ppx-buy-pack');
    if (buy) buy.addEventListener('click', function () { buyPack(false); });
    var free = $('ppx-free-pack');
    if (free) free.addEventListener('click', function () { buyPack(true); });
    var grid = overlay.querySelector('.ppx-card-grid');
    if (grid) grid.addEventListener('click', function (e) {
      var el = e.target.closest('[data-card-id]');
      if (el) showCard(el.getAttribute('data-card-id'));
    });
    var archive = $('ppx-open-archive');
    if (archive) archive.addEventListener('click', function () {
      closePpxOverlay('ppx-vault-modal');
      setTimeout(function () {
        try { if (typeof showCareerArchive === 'function') showCareerArchive(); }
        catch (err) { toast('生涯档案馆暂时无法打开'); }
      }, 80);
    });
  }
  function openVault(tab) {
    if (tab) _vault.tab = tab;
    if (_cardsReady) { renderVault(); return; }
    renderVault();
    ensureCards().then(function () {
      if ($('ppx-vault-modal') && _vault.tab === 'cards') renderVault();
    });
  }
  function showCard(id) {
    var card = cardById(id);
    if (!card) return;
    var m = meta();
    var n = num(m.cards[card.id]);
    var ts = teamOwned(card.team);
    var rarity = RARITY[card.rarity] || RARITY.common;
    var img = card.photo
      ? '<img src="' + esc(card.photo) + '" alt="' + esc(card.name) + '" style="width:100%;max-height:260px;object-fit:contain;background:#1f2937;border-radius:14px;">'
      : '<div style="height:200px;display:flex;align-items:center;justify-content:center;font-size:52px;background:#1f2937;border-radius:14px;">🏀</div>';
    var body = '<div style="display:flex;gap:12px;align-items:flex-start;">' +
      '<div style="flex:0 0 44%;">' + img + '</div>' +
      '<div style="flex:1;min-width:0;">' +
        '<div style="font-family:var(--font-display,sans-serif);font-size:20px;font-weight:900;color:var(--text,#2d1f0e);line-height:1.2;">' + esc(card.name) + '</div>' +
        (card.nameEn ? '<div style="font-size:11px;color:var(--text-muted,#9a8a76);margin-top:2px;">' + esc(card.nameEn) + '</div>' : '') +
        '<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">' +
          '<span class="ppx-tactic-tag" style="margin:0;">' + esc(teamName(card.team)) + '</span>' +
          '<span class="ppx-tactic-tag" style="margin:0;">' + esc(card.pos) + '</span>' +
          '<span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:20px;color:#fff;background:' + rarity.color + ';">' + rarity.name + '</span>' +
        '</div>' +
        '<div style="font-size:12px;color:var(--text-muted,#9a8a76);margin-top:8px;line-height:1.5;">' +
          (card.era ? '赛季：' + esc(card.era) + '<br>' : '') +
          '巅峰评分：<b style="color:var(--text,#2d1f0e);">' + card.rating + '</b><br>' +
          (card.tier === 'hall-of-fame' ? '名人堂球星<br>' : '') +
          '拥有：<b style="color:var(--text,#2d1f0e);">' + (n > 0 ? n + ' 张' + (n > 1 ? '（含重复）' : '') : '未收集') + '</b>' +
        '</div>' +
        '<div style="font-size:11px;color:var(--text-muted,#9a8a76);margin-top:7px;">球队套卡：' + ts.owned + ' / ' + ts.total + (setDone(card.team) ? ' ✓ 已完成' : '') + '</div>' +
      '</div>' +
    '</div>';
    if (n <= 0) body += '<div class="ppx-hint" style="text-align:center;margin-top:12px;">这张卡尚未解锁。开启卡包即有机会获得。</div>';
    makeSheet('ppx-card-modal', '🃏 球星卡详情', '', body, '<button class="ppx-btn" data-ppx-close="1">返回图鉴</button>');
  }

  /* ==================== 卡包开包动画 ==================== */
  function packCardHtml(item, index) {
    var card = item.card;
    return '<div class="ppx-pack-card" style="animation-delay:' + (index * 0.1) + 's;">' +
      cardHtml(card) +
      '<div class="ppx-pack-tag">' + (item.duplicate ? '重复 · 返还 ' + DUP_POINTS + ' 点' : 'NEW · 新卡收录') + '</div>' +
    '</div>';
  }
  function showPackModal(res) {
    var setNames = (res.sets || []).map(teamName).join('、');
    var body = '<div class="ppx-pack-stage">' + res.cards.map(packCardHtml).join('') + '</div>' +
      '<div class="ppx-currency" style="margin-top:12px;"><b>+' + (res.refund + res.setBonus) + '</b><span>球探点返还</span>' +
        (res.setBonus ? '<span style="margin-left:auto;font-weight:800;color:#b45309;">🏟️ 套卡奖励 +' + res.setBonus + '</span>' : '') + '</div>' +
      (setNames ? '<div class="ppx-hint" style="color:#b45309;font-weight:700;">🎉 完成套卡：' + esc(setNames) + '</div>' : '') +
      '<div class="ppx-hint">重复卡自动转化为 ' + DUP_POINTS + ' 球探点。集齐一支球队的 5 张卡可再获得 ' + SET_REWARD + ' 点。</div>';
    var m = meta();
    var canAgain = m.points >= PACK_COST || m.freePacks > 0;
    var foot = '<button class="ppx-btn ghost" data-ppx-close="1" style="flex:0 0 96px;">收下</button>' +
      '<button class="ppx-btn gold" id="ppx-pack-again"' + (canAgain ? '' : ' disabled') + '>' +
      (m.freePacks > 0 ? '再开免费包 ×' + m.freePacks : '再开一包 · ' + PACK_COST + ' 点') + '</button>';
    makeSheet('ppx-pack-modal', '🎉 卡包开启', res.freeUsed ? '免费卡包' : '消耗 ' + PACK_COST + ' 球探点', body, foot);
    var again = $('ppx-pack-again');
    if (again) again.addEventListener('click', function () {
      closePpxOverlay('ppx-pack-modal');
      buyPack(meta().freePacks > 0);
    });
    var overlay = $('ppx-pack-modal');
    if (overlay) overlay.addEventListener('click', function (e) {
      if (e.target === overlay || e.target.closest('[data-ppx-close]')) {
        if ($('ppx-vault-modal')) renderVault();
      }
    });
  }

  /* ==================== 赛季结算卡片 ==================== */
  function injectResultsGoals() {
    var c = career();
    var st = c ? seasonState(num(c.seasonCount)) : null;
    if (!st || !st.settled) st = latestSettledState();
    if (!st || !st.settled || !st.result) return;
    var page = document.querySelector('#results-content .sr-page');
    if (!page) return;
    var old = page.querySelector('.ppx-result-goals');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var res = st.result;
    var t = tacticById(st.tactic);
    var sec = ce('div', 'sr-section ppx-result-goals');
    var rows = res.rows.map(function (r) {
      return '<div class="ppx-result-row"><span>' + r.icon + ' ' + esc(r.label) + '</span>' +
        '<span class="' + (r.achieved ? 'ok' : 'no') + '">' + (r.achieved ? '✓ 完成' : '✗ ' + fmt(r.value) + ' / ' + fmt(r.target)) + '</span></div>';
    }).join('');
    sec.innerHTML = '<div class="sr-section-title">🎯 赛季目标 · ' + t.icon + ' ' + t.name + '</div>' + rows +
      '<div class="ppx-result-row" style="margin-top:4px;"><span>获得球探点</span><span class="ok">+' + res.points + '</span></div>' +
      (res.allThree ? '<div class="ppx-hint" style="color:#b45309;font-weight:700;">🎉 三项全部完成 · 额外获得 1 个免费卡包！</div>' : '') +
      '<button class="ppx-btn ghost" id="ppx-result-open-vault" style="width:100%;margin-top:8px;font-size:12px;padding:9px;">🎴 打开传奇图鉴</button>';
    var actions = page.querySelector('.sr-actions');
    if (actions) page.insertBefore(sec, actions); else page.appendChild(sec);
    var btn = sec.querySelector('#ppx-result-open-vault');
    if (btn) btn.addEventListener('click', function () { openVault('cards'); });
  }

  /* ==================== 主菜单入口 ==================== */
  function updateMenuPanel() {
    var panel = $('ppx-home-panel');
    if (!panel) return;
    var m = meta();
    var coin = panel.querySelector('.ppx-home-coin');
    if (coin) coin.textContent = '🔍 ' + m.points + (m.freePacks ? ' · 🎁 ×' + m.freePacks : '');
    var small = panel.querySelector('#ppx-vault-small');
    if (small) {
      small.textContent = _cardsReady
        ? '已收集 ' + ownedCount() + ' / ' + allCardsCount() + ' 张历史球星卡 · ' + endingCount() + ' 个结局'
        : '历史球星卡 · 生涯结局 · 跨周目永久收集';
    }
  }
  function injectMenuPanel() {
    var host = $('menu-save-panel');
    if (!host || !host.parentNode) return;
    if ($('ppx-home-panel')) { updateMenuPanel(); return; }
    var panel = ce('div', 'ppx-home-panel');
    panel.id = 'ppx-home-panel';
    panel.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;padding:0 2px 1px;">' +
        '<span style="font-family:var(--font-display,sans-serif);font-size:12px;font-weight:800;color:var(--text-muted,#9a8a76);letter-spacing:.5px;">我的收藏</span>' +
        '<span class="ppx-home-coin" style="font-size:10.5px;font-weight:800;color:#b45309;">🔍 0</span>' +
      '</div>' +
      '<button class="ppx-home-btn" id="ppx-open-vault-btn">' +
        '<span class="ppx-home-ic">🎴</span>' +
        '<span class="ppx-home-txt"><b>传奇图鉴</b><small id="ppx-vault-small">历史球星卡 · 生涯结局 · 跨周目永久收集</small></span>' +
        '<span class="ppx-home-arrow">›</span>' +
      '</button>' +
      '<button class="ppx-home-btn" id="ppx-open-tactics-btn">' +
        '<span class="ppx-home-ic">🎯</span>' +
        '<span class="ppx-home-txt"><b>战术实验室</b><small>查看战术说明、本赛季目标与球探点获取方式</small></span>' +
        '<span class="ppx-home-arrow">›</span>' +
      '</button>';
    host.parentNode.insertBefore(panel, host.nextSibling);
    var vaultBtn = $('ppx-open-vault-btn');
    if (vaultBtn) vaultBtn.addEventListener('click', function () { openVault('cards'); });
    var tacBtn = $('ppx-open-tactics-btn');
    if (tacBtn) tacBtn.addEventListener('click', function () { openTacticsLab(); });
    updateMenuPanel();
    ensureCards().then(function () { updateMenuPanel(); });
  }

  /* ==================== 主引擎钩子 ==================== */
  var _simDepth = 0;
  var _boost = null;
  function beginTacticBoost() {
    var t = currentTactic();
    if (!t || !t.attr) return false;
    var keys = Object.keys(t.attr);
    if (!keys.length) return false;
    var s = gameState();
    if (!s || !s.season || !s.attrs) return false;
    // 先用未加成的属性把联盟基线算好，避免临时加成污染整季的基准值。
    try { if (typeof getSimulationPowerBaseline === 'function') getSimulationPowerBaseline(); } catch (e) {}
    var saved = {};
    var changed = false;
    keys.forEach(function (k) {
      if (s.attrs[k] == null) return;
      var old = num(s.attrs[k], 50);
      saved[k] = old;
      s.attrs[k] = clamp(old + num(t.attr[k]), 25, 99);
      changed = true;
    });
    if (!changed) return false;
    var oldCache = s._lineupCache;
    var nextCache = {};
    var prefix = String(s.careerTeam || '') + '||';
    Object.keys(oldCache || {}).forEach(function (k) {
      if (k.indexOf(prefix) !== 0) nextCache[k] = oldCache[k];
    });
    s._lineupCache = nextCache;
    _boost = { saved: saved, cache: oldCache };
    return true;
  }
  function endTacticBoost() {
    if (!_boost) return;
    var s = gameState();
    if (s && s.attrs) {
      Object.keys(_boost.saved).forEach(function (k) { s.attrs[k] = _boost.saved[k]; });
    }
    if (s) s._lineupCache = _boost.cache;
    _boost = null;
  }
  function withTacticBoost(fn) {
    var applied = false;
    if (_simDepth === 0) applied = beginTacticBoost();
    _simDepth++;
    try {
      return fn();
    } finally {
      _simDepth--;
      if (applied) endTacticBoost();
    }
  }

  function wrapGlobal(name, factory) {
    var orig = window[name];
    if (typeof orig !== 'function') return false;
    try { window[name] = factory(orig); return true; }
    catch (e) { return false; }
  }

  function installSimulationHooks() {
    wrapGlobal('simulateGameNew', function (orig) {
      return function (teamA, teamB, seedBonus, probMultiplier, home) {
        var s = gameState();
        var t = currentTactic();
        var pm = probMultiplier;
        if (t && t.winBonus && s) {
          var basePm = (pm == null ? 1 : (num(pm, 1) || 1));
          if (teamA === s.careerTeam) pm = basePm * (1 + t.winBonus);
          else if (teamB === s.careerTeam) pm = basePm / (1 + t.winBonus);
        }
        return withTacticBoost(function () {
          return orig.call(window, teamA, teamB, seedBonus, pm, home);
        });
      };
    });
    wrapGlobal('simulateKeyGameNew', function (orig) {
      return function (teamA, teamB, options) {
        var s = gameState();
        var t = currentTactic();
        var opts = options || {};
        if (t && t.winBonus && s) {
          var copy = {};
          Object.keys(opts).forEach(function (k) { copy[k] = opts[k]; });
          var basePm = (copy.probMultiplier == null ? 1 : (num(copy.probMultiplier, 1) || 1));
          if (teamA === s.careerTeam) copy.probMultiplier = basePm * (1 + t.winBonus);
          else if (teamB === s.careerTeam) copy.probMultiplier = basePm / (1 + t.winBonus);
          opts = copy;
        }
        return withTacticBoost(function () { return orig.call(window, teamA, teamB, opts); });
      };
    });
    wrapGlobal('generatePlayerStatsNew', function (orig) {
      return function (attrs, gameResult, isPlayoff) {
        var s = gameState();
        var t = currentTactic();
        var useAttrs = attrs;
        // 赛季模拟单独调用本函数生成球员数据，因此战术加成也要在这里生效一次。
        if (t && attrs && attrs === (s && s.attrs) && _simDepth === 0) {
          useAttrs = {};
          Object.keys(attrs).forEach(function (k) { useAttrs[k] = attrs[k]; });
          Object.keys(t.attr || {}).forEach(function (k) {
            if (useAttrs[k] != null) useAttrs[k] = clamp(num(useAttrs[k], 50) + num(t.attr[k]), 25, 99);
          });
        }
        var stats = orig.call(window, useAttrs, gameResult, isPlayoff);
        try {
          if (s && s.season && stats && (attrs === s.attrs || (attrs && (attrs._ppxHurt || attrs._injurySeverity)))) {
            if (!Array.isArray(s.season._ppxGameStats)) s.season._ppxGameStats = [];
            s.season._ppxGameStats.push({
              pts: num(stats.pts), reb: num(stats.reb), ast: num(stats.ast),
              stl: num(stats.stl), blk: num(stats.blk), threeM: num(stats.threeM),
              tov: num(stats.tov), isPlayoff: !!isPlayoff
            });
            if (s.season._ppxGameStats.length > 160) s.season._ppxGameStats.shift();
          }
        } catch (e) {}
        return stats;
      };
    });
    wrapGlobal('buildHurtAttrs', function (orig) {
      return function (attrs, severity) {
        var out = orig.call(window, attrs, severity);
        if (out && typeof out === 'object') {
          try { Object.defineProperty(out, '_ppxHurt', { value: true, enumerable: false, configurable: true }); }
          catch (e) { out._ppxHurt = true; }
        }
        return out;
      };
    });
  }

  function installLifecycleHooks() {
    wrapGlobal('quickSimAllGames', function (orig) {
      return function () {
        var self = this;
        var args = arguments;
        maybeBriefing(function () { orig.apply(self, args); });
      };
    });
    wrapGlobal('saveCurrentSeasonToCareer', function (orig) {
      return function () {
        var s = gameState();
        var c = career();
        var no = c ? (num(c.seasonCount) + 1) : seasonNo();
        // 与主引擎的保存守卫保持一致：只有在本次调用真的会写入赛季时才结算，
        // 这样 autoSaveGame 写出的快照里已经包含 settled/result，读档后不会错位。
        var willSave = !!(s && s.season && s.season.playerStats && !s._careerSaved &&
          !(s.season.schedule && s.season.schedule.some(function (g) { return !g.simulated; })) &&
          !(s.season.isPlayoffs && !s.season.playoffsDone));
        if (willSave) {
          try { settleSeasonGoals(no); } catch (e) { console.error('[PPX] 赛季目标结算失败：', e); }
        }
        return orig.apply(this, arguments);
      };
    });
    wrapGlobal('showSeasonResults', function (orig) {
      return function () {
        var out = orig.apply(this, arguments);
        try { injectResultsGoals(); } catch (e) {}
        try { removeSeasonHUD(); } catch (e) {}
        return out;
      };
    });
    wrapGlobal('calculateLegacyResult', function (orig) {
      return function () {
        var r = orig.apply(this, arguments);
        try {
          var c = career();
          if (c && c.retired) recordCareerEndings(r);
        } catch (e) {}
        return r;
      };
    });
    wrapGlobal('renderModeSelect', function (orig) {
      return function () {
        var out = orig.apply(this, arguments);
        try { injectMenuPanel(); } catch (e) {}
        return out;
      };
    });
  }

  /* ==================== 初始化 ==================== */
  var _initialized = false;
  function init() {
    if (_initialized) return;
    _initialized = true;
    injectStyle();
    installSimulationHooks();
    installLifecycleHooks();
    ensureCards();
    try { injectMenuPanel(); } catch (e) {}
    document.addEventListener('click', function (e) {
      if (e.target && e.target.id === 'ppx-menu-retry') openVault('cards');
    });
  }

  PPX.version = VERSION;
  PPX.openVault = openVault;
  PPX.openTacticsLab = openTacticsLab;
  PPX.openBriefing = openBriefing;
  PPX.buyPack = buyPack;
  PPX.showCard = showCard;
  PPX.getMeta = function () { return JSON.parse(JSON.stringify(meta())); };
  PPX.getCards = function () { return _cards.slice(); };
  PPX.getSeasonState = function (no) { return seasonState(no); };
  PPX.generateGoals = generateGoals;
  PPX.classifyEndings = classifyEndings;
  PPX.recordCareerEndings = recordCareerEndings;
  PPX.settleSeasonGoals = settleSeasonGoals;
  PPX.injectResultsGoals = injectResultsGoals;
  PPX.injectMenuPanel = injectMenuPanel;
  PPX.refreshMenu = updateMenuPanel;
  PPX.isCardsReady = function () { return _cardsReady; };

  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init);
})();
