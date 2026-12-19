/* ============================================================
   主题换肤引擎 / 聚焦与全览模式 / 吸顶派对中控条 / Web Audio 现场音效
   新增独立 localStorage key：
     - bday_ui_theme : 'pop' | 'neon' | 'bakery'
     - bday_ui_sound : 'on' | 'off'
     - bday_ui_mode  : 'all' | 'focus'
     - bday_ui_active: 当前聚焦模块 key
   ============================================================ */
(function () {
  var THEME_KEY = 'bday_ui_theme';
  var SOUND_KEY = 'bday_ui_sound';
  var MODE_KEY = 'bday_ui_mode';
  var ACTIVE_KEY = 'bday_ui_active';
  var HIDDEN_KEY = 'bday_ui_hidden';

  var VALID_THEMES = ['pop', 'neon', 'bakery'];
  var MODULE_KEYS = ['logo', 'flowtitle', 'quiz', 'celeb', 'speeddraw', 'korean', 'puzzle', 'minigame', 'players', 'leaderboard'];

  /* 模块在「模块管理」里的中文名 */
  var MODULE_LABELS = {
    logo: '真假Logo',
    flowtitle: '当前流程',
    quiz: '知识问答',
    celeb: '人物 QUIZ',
    speeddraw: '画图速记',
    korean: '韩语跟读',
    puzzle: '拼图猜皇族',
    minigame: '小游戏',
    players: '队伍与计分',
    leaderboard: '排行榜'
  };

  /* ---------- 模块多副本（同一游戏在瀑布流里出现多次，各自独立状态） ---------- */
  var INSTANCE_KEY = 'bday_instances_v1';
  var REPEATABLE = { logo: true, flowtitle: true, quiz: true, speeddraw: true, korean: true, celeb: true, minigame: true };
  var FACTORY_GLOBAL = { logo: 'LogoGame', flowtitle: 'FlowTitle', quiz: 'QuizGame', speeddraw: 'SpeedDrawGame', korean: 'KoreanGame', celeb: 'CelebrityGame', minigame: 'MiniGame' };
  var pristineSections = {};
  var instanceList = [];

  function baseKeyOf(k) { return String(k || '').split('__')[0]; }
  function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isInstanceKey(k) { return /__\d+$/.test(String(k || '')); }
  function isKnownKey(k) { return MODULE_KEYS.indexOf(k) !== -1 || isInstanceKey(k); }
  function instSuffix(id) { return String(id).slice(baseKeyOf(id).length); }
  function moduleLabel(k) {
    var custom = (window.SpyPanel && SpyPanel.getCustomTitles && SpyPanel.getCustomTitles().modules) || {};
    return custom[k] || MODULE_LABELS[k] || k;
  }
  function readInstances() {
    try {
      var v = JSON.parse(localStorage.getItem(INSTANCE_KEY) || '[]');
      return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && isInstanceKey(x); }) : [];
    } catch (e) { return []; }
  }
  function saveInstances() {
    try { localStorage.setItem(INSTANCE_KEY, JSON.stringify(instanceList)); } catch (e) { /* 忽略 */ }
  }
  function cssEsc(s) {
    if (window.CSS && CSS.escape) return CSS.escape(String(s));
    return String(s).replace(/([^a-zA-Z0-9_-])/g, '\\$1');
  }
  /* 副本的“作用域 document”：让单例写的模块代码天然绑定到自己的副本卡片 */
  function makeScopedDoc(root, suffix) {
    if (!window.Proxy) return document;
    function byId(id) {
      var mapped = String(id) + suffix;
      if (root.id === mapped) return root;
      return root.querySelector('#' + cssEsc(mapped));
    }
    return new Proxy(document, {
      get: function (t, prop) {
        if (prop === 'getElementById') return byId;
        if (prop === 'querySelector') return function (sel) { return root.querySelector(sel); };
        if (prop === 'querySelectorAll') return function (sel) { return root.querySelectorAll(sel); };
        var v = t[prop];
        return (typeof v === 'function') ? v.bind(t) : v;
      }
    });
  }
  function rewriteCloneIds(root, suffix) {
    root.id = root.id + suffix;
    var all = root.querySelectorAll('[id]');
    for (var i = 0; i < all.length; i++) all[i].id = all[i].id + suffix;
    var refAttrs = ['for', 'aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns'];
    for (var a = 0; a < refAttrs.length; a++) {
      var els = root.querySelectorAll('[' + refAttrs[a] + ']');
      for (var j = 0; j < els.length; j++) {
        var val = els[j].getAttribute(refAttrs[a]);
        if (!val) continue;
        els[j].setAttribute(refAttrs[a], val.split(/\s+/).map(function (x) { return x + suffix; }).join(' '));
      }
    }
    var links = root.querySelectorAll('a[href^="#"]');
    for (var l = 0; l < links.length; l++) {
      var h = links[l].getAttribute('href');
      if (h && h.length > 1) links[l].setAttribute('href', '#' + h.slice(1) + suffix);
    }
  }
  function cloneSection(baseKey, id) {
    var tpl = pristineSections[baseKey];
    if (!tpl) return null;
    var wrap = document.createElement('div');
    wrap.innerHTML = tpl;
    var sec = wrap.firstElementChild;
    if (!sec) return null;
    rewriteCloneIds(sec, instSuffix(id));
    sec.setAttribute('data-key', id);
    sec.setAttribute('data-base-key', baseKey);
    sec.removeAttribute('data-inst-inited');
    var h2 = sec.querySelector('.card-head h2');
    if (h2) h2.textContent = moduleLabel(baseKey);
    return sec;
  }
  function nextInstanceId(baseKey) {
    var n = 2, used = {};
    var secs = document.querySelectorAll('#main-sections > section.card');
    for (var i = 0; i < secs.length; i++) used[secs[i].getAttribute('data-key')] = true;
    while (used[baseKey + '__' + n]) n++;
    return baseKey + '__' + n;
  }
  function initClones() {
    var secs = document.querySelectorAll('#main-sections > section.card[data-base-key]');
    for (var i = 0; i < secs.length; i++) {
      var sec = secs[i];
      if (sec.getAttribute('data-inst-inited') === '1') continue;
      var baseKey = sec.getAttribute('data-base-key');
      var gname = FACTORY_GLOBAL[baseKey];
      var mod = gname ? window[gname] : null;
      if (mod && typeof mod.create === 'function') {
        try {
          var inst = mod.create(makeScopedDoc(sec, instSuffix(sec.getAttribute('data-key'))));
          if (inst && inst.init) inst.init();
          sec.setAttribute('data-inst-inited', '1');
        } catch (e) { /* 忽略单个副本初始化异常 */ }
      }
    }
  }
  /* 让副本也有自己的导航胶囊，并按 DOM 顺序排列（不写回排序存档） */
  function syncNav() {
    var nav = document.querySelector('.bar-nav');
    if (!nav) return;
    var secs = document.querySelectorAll('#main-sections > section.card');
    var pills = nav.querySelectorAll('.nav-pill');
    for (var p = 0; p < pills.length; p++) {
      var t = pills[p].getAttribute('data-target');
      if (isInstanceKey(t) && !document.querySelector('#main-sections section.card[data-key="' + t + '"]')) pills[p].remove();
    }
    for (var i = 0; i < secs.length; i++) {
      var key = secs[i].getAttribute('data-key');
      if (!key || !isInstanceKey(key)) continue;
      if (nav.querySelector('.nav-pill[data-target="' + key + '"]')) continue;
      var baseKey = baseKeyOf(key);
      var basePill = nav.querySelector('.nav-pill[data-target="' + baseKey + '"]');
      if (!basePill) continue;
      var pill = basePill.cloneNode(true);
      pill.setAttribute('data-target', key);
      pill.classList.remove('is-active');
      var spans = pill.querySelectorAll('span');
      var pillLabel = moduleLabel(baseKey) + ' ' + instSuffix(key).replace('__', '·');
      if (window.MiniGame && typeof MiniGame.getTitle === 'function') {
        var mt = MiniGame.getTitle(key);
        if (mt) pillLabel = mt;
      }
      if (spans.length >= 2) spans[spans.length - 1].textContent = pillLabel;
      nav.insertBefore(pill, basePill.nextSibling);
    }
    /* 胶囊顺序跟随卡片顺序 */
    var map = {};
    var allPills = nav.querySelectorAll('.nav-pill');
    for (var q = 0; q < allPills.length; q++) map[allPills[q].getAttribute('data-target')] = allPills[q];
    for (var s = 0; s < secs.length; s++) {
      var k = secs[s].getAttribute('data-key');
      if (k && map[k]) nav.appendChild(map[k]);
    }
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();
  }
  function bootInstances() {
    MODULE_KEYS.forEach(function (k) {
      var sec = document.getElementById('sec-' + k);
      if (sec) pristineSections[k] = sec.outerHTML;
    });
    /* 允许模块在实例列表读取前预置副本（如小游戏模块首次进入预置 4 张卡片） */
    try { window.dispatchEvent(new Event('modules-before-boot')); } catch (e) { /* 忽略 */ }
    instanceList = readInstances();
    var main = document.getElementById('main-sections');
    instanceList.forEach(function (id) {
      var baseKey = baseKeyOf(id);
      if (MODULE_KEYS.indexOf(baseKey) === -1 || !pristineSections[baseKey]) return;
      if (document.querySelector('#main-sections section.card[data-key="' + id + '"]')) return;
      var sec = cloneSection(baseKey, id);
      if (!sec || !main) return;
      /* 副本插在同类模块最后一节后面，默认保持相邻 */
      var anchor = null;
      var cards = main.querySelectorAll('section.card');
      for (var ci = 0; ci < cards.length; ci++) {
        if (baseKeyOf(cards[ci].getAttribute('data-key')) === baseKey) anchor = cards[ci];
      }
      if (anchor) anchor.parentNode.insertBefore(sec, anchor.nextSibling); else main.appendChild(sec);
    });
    syncNav();
  }
  function addInstance(baseKey) {
    if (!REPEATABLE[baseKey] || !pristineSections[baseKey]) return null;
    var gname = FACTORY_GLOBAL[baseKey];
    var mod = gname ? window[gname] : null;
    if (!mod || typeof mod.create !== 'function') return null;
    var id = nextInstanceId(baseKey);
    var sec = cloneSection(baseKey, id);
    if (!sec) return null;
    var main = document.getElementById('main-sections');
    var secs = document.querySelectorAll('#main-sections > section.card');
    var anchor = null;
    for (var i = 0; i < secs.length; i++) {
      if (baseKeyOf(secs[i].getAttribute('data-key')) === baseKey) anchor = secs[i];
    }
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(sec, anchor.nextSibling);
    else if (main) main.appendChild(sec);
    instanceList.push(id);
    saveInstances();
    syncNav();
    initClones();
    persistModuleOrder();
    if (window.App && typeof App.rebindSort === 'function') App.rebindSort();
    if (typeof refreshScrollSpy === 'function') refreshScrollSpy();
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();
    return id;
  }
  function removeInstance(id) {
    if (!isInstanceKey(id)) return false;
    var sec = document.querySelector('#main-sections section.card[data-key="' + id + '"]');
    if (sec) sec.remove();
    instanceList = instanceList.filter(function (x) { return x !== id; });
    saveInstances();
    if (window.SpyPanel && SpyPanel.clearModuleInstanceName) SpyPanel.clearModuleInstanceName(id);
    var hi = hiddenModules ? hiddenModules.indexOf(id) : -1;
    if (hi !== -1) { hiddenModules.splice(hi, 1); saveHidden(); }
    if (activeModule === id) { var vis = firstVisibleKey(); if (vis) applyFocusModule(vis, false); }
    syncNav();
    persistModuleOrder();
    if (typeof refreshScrollSpy === 'function') refreshScrollSpy();
    return true;
  }
  window.ModuleInstances = {
    boot: bootInstances,
    initClones: initClones,
    add: addInstance,
    remove: removeInstance,
    syncNav: syncNav,
    baseKeyOf: baseKeyOf,
    isInstanceKey: isInstanceKey,
    isKnownKey: isKnownKey,
    isRepeatable: function (k) { return !!REPEATABLE[k]; }
  };

  /* 各主题纸屑配色板 */
  var PALETTES = {
    pop: ['#FF4D5A', '#FFD13B', '#2D8CFF', '#1EC9A8', '#8B5CF6', '#FFFFFF'],
    neon: ['#FF3D8B', '#FFD166', '#00E5FF', '#2EE59D', '#9D6BFF', '#FFFFFF'],
    bakery: ['#E86F88', '#EAB308', '#5B9BD5', '#5BB98C', '#9B7EDE', '#F9C5D1']
  };

  /* 主题专属背景漂浮装饰映射 */
  var DECO_SLOTS = ['balloon', 'popper', 'gift', 'star', 'cake', 'ticket'];
  var NEON_DECO_SLOTS = ['star', 'popper', 'gift', 'mic', 'cake', 'ticket'];

  var currentTheme = readStorage(THEME_KEY, 'pop');
  if (VALID_THEMES.indexOf(currentTheme) === -1) currentTheme = 'pop';

  var soundEnabled = readStorage(SOUND_KEY, 'on') !== 'off';
  var currentMode = readStorage(MODE_KEY, 'all') === 'focus' ? 'focus' : 'all';
  var activeModule = readStorage(ACTIVE_KEY, 'logo');
  if (!isKnownKey(activeModule)) activeModule = 'logo';

  /* ---------- 存储工具 ---------- */
  function readStorage(k, fallback) {
    try {
      var v = localStorage.getItem(k);
      return v == null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }
  function writeStorage(k, v) {
    try { localStorage.setItem(k, v); } catch (e) { /* 忽略 */ }
  }

  /* ---------- Web Audio API 现场短音效引擎 ---------- */
  var audioCtx = null;

  function ensureAudio() {
    if (!soundEnabled) return null;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      try { audioCtx = new Ctx(); } catch (e) { return null; }
    }
    if (audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) { /* 忽略 */ }
    }
    return audioCtx;
  }

  function tone(ctx, freq, startOffset, duration, type, gainPeak, endFreq) {
    var now = ctx.currentTime + startOffset;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak || 0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  var Sound = {
    isEnabled: function () { return soundEnabled; },
    setEnabled: function (on) {
      soundEnabled = !!on;
      writeStorage(SOUND_KEY, soundEnabled ? 'on' : 'off');
      updateSoundButton();
      if (soundEnabled) Sound.play('switch');
    },
    play: function (kind) {
      var ctx = ensureAudio();
      if (!ctx) return;
      try {
        switch (kind) {
          case 'plus':
            tone(ctx, 587.33, 0, 0.12, 'triangle', 0.15);
            tone(ctx, 880.00, 0.07, 0.18, 'sine', 0.15);
            break;
          case 'minus':
            tone(ctx, 440.00, 0, 0.12, 'triangle', 0.12);
            tone(ctx, 311.13, 0.08, 0.18, 'sine', 0.12);
            break;
          case 'reveal':
            tone(ctx, 523.25, 0, 0.24, 'triangle', 0.13);
            tone(ctx, 659.25, 0.06, 0.26, 'triangle', 0.13);
            tone(ctx, 783.99, 0.12, 0.30, 'sine', 0.14);
            tone(ctx, 1046.50, 0.18, 0.34, 'sine', 0.12);
            break;
          case 'tick':
            tone(ctx, 740, 0, 0.06, 'sine', 0.09, 520);
            break;
          case 'gacha':
            for (var i = 0; i < 6; i++) {
              tone(ctx, 320 + i * 75 + (i % 2) * 40, i * 0.14, 0.09, 'triangle', 0.11);
            }
            tone(ctx, 987.77, 0.95, 0.22, 'sine', 0.14);
            break;
          case 'snap':
            tone(ctx, 420, 0, 0.06, 'square', 0.08, 780);
            tone(ctx, 880, 0.045, 0.12, 'triangle', 0.12);
            break;
          case 'cheer':
            [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach(function (f, idx) {
              tone(ctx, f, idx * 0.09, 0.26, idx % 2 === 0 ? 'triangle' : 'sine', 0.14);
            });
            break;
          case 'switch':
          default:
            tone(ctx, 660, 0, 0.07, 'sine', 0.08, 820);
            break;
        }
      } catch (e) { /* 忽略音频播放异常 */ }
    }
  };

  /* ---------- 主题图标同步（优先内联本地 SVG 支持 CSS currentColor，离线 file:// 自动用内置路径兜底） ---------- */
  var svgCache = {};

  /* 常用控制图标与 neon/bakery 核心图标内联路径，确保即使用户双击 index.html (file://) 本地打开也能随主题变色，无任何黑色隐身问题 */
  var FALLBACK_UI_SVGS = {
    'volume-on': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298zM16 9a5 5 0 0 1 0 6m3.364 3.364a9 9 0 0 0 0-12.728"/></svg>',
    'volume-off': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298zm5.5 9.798l5-5m-5 0l5 5"/></svg>',
    'focus': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M3 7V5a2 2 0 0 1 2-2h2m10 0h2a2 2 0 0 1 2 2v2m0 10v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/></g></svg>',
    'grid': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></g></svg>',
    'grip': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/></g></svg>'
  };

  var FALLBACK_NEON_SVGS = {
    'cake': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1s2.5 2 4 2s2.5-2 4-2s2.5 2 4 2s2-1 2-1M2 21h20M7 8v3m5-3v3m5-3v3M7 4h.01M12 4h.01M17 4h.01"/></g></svg>',
    'logo': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></g></svg>',
    'quiz': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 5v16m8.001-2A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2a5 5 0 0 1 4-2z"/></svg>',
    'puzzle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.39 4.39a1 1 0 0 0 1.68-.474a2.5 2.5 0 1 1 3.014 3.015a1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474a2.5 2.5 0 1 0-3.014 3.015a1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474a2.5 2.5 0 1 1-3.014-3.015a1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474a2.5 2.5 0 1 0 3.014-3.015a1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z"/></svg>',
    'speeddraw': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4"/></svg>',
    'players': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.128a4 4 0 0 1 0 7.744M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/></g></svg>',
    'leaderboard': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M10 14.66V17a1 1 0 0 1-1 1a2 2 0 0 0-2 2v2m7-7.34V17a1 1 0 0 0 1 1a2 2 0 0 1 2 2v2m.916-12H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3"/></g></svg>',
    'crown': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294zM5 21h14"/></svg>',
    'popper': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 2.015a3 3 0 0 1 .836 3.216m3.694 3.618c0-.798.37-1.596 1.755-1.596c1.126 0 1.855-.515 1.855-1.684C18.153 2.948 20.6 2 22 2m-7 0h.01M21 16h.01m.99-4.236a3 3 0 0 0-4.246.247M22 7h.01M3.828 15.828L8.13 20.13m-2.67-8.668l7.001 7M6 3h.01m.581 5.465a1 1 0 0 1 1.585-.249l7.595 7.454a1 1 0 0 1-.341 1.646l-12.134 4.68A1 1 0 0 1 2 20.713L6.54 8.579z"/></svg>',
    'star': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594zM20 2v4m2-2h-4"/><circle cx="4" cy="20" r="2"/></g></svg>',
    'gift': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M12 7v14m8-10v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8m3.5-4a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5a1 1 0 0 1 0 5"/><rect width="18" height="4" x="3" y="7" rx="1"/></g></svg>',
    'mic': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M12 19v3m7-12v2a7 7 0 0 1-14 0v-2"/><rect width="6" height="13" x="9" y="2" rx="3"/></g></svg>',
    'ticket': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Zm11-4v2m0 10v2m0-8v2"/></svg>'
  };

  var FALLBACK_BAKERY_SVGS = {
    'cake': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M104 48c0-24 24-40 24-40s24 16 24 40a24 24 0 0 1-48 0m104 48H48a16 16 0 0 0-16 16v23.33c0 17.44 13.67 32.18 31.1 32.66A32 32 0 0 0 96 136a32 32 0 0 0 64 0a32 32 0 0 0 32.9 32c17.43-.48 31.1-15.22 31.1-32.66V112a16 16 0 0 0-16-16" opacity=".25"/><path d="M232 112a24 24 0 0 0-24-24h-72v-9a32.06 32.06 0 0 0 24-31c0-28-26.44-45.91-27.56-46.66a8 8 0 0 0-8.88 0C122.44 2.09 96 20 96 48a32.06 32.06 0 0 0 24 31v9H48a24 24 0 0 0-24 24v23.33a40.84 40.84 0 0 0 8 24.24V200a24 24 0 0 0 24 24h144a24 24 0 0 0 24-24v-40.43a40.84 40.84 0 0 0 8-24.24ZM112 48c0-13.57 10-24.46 16-29.79c6 5.33 16 16.22 16 29.79a16 16 0 0 1-32 0m-72 64a8 8 0 0 1 8-8h160a8 8 0 0 1 8 8v23.33c0 13.25-10.46 24.31-23.32 24.66A24 24 0 0 1 168 136a8 8 0 0 0-16 0a24 24 0 0 1-48 0a8 8 0 0 0-16 0a24 24 0 0 1-24.68 24C50.46 159.64 40 148.58 40 135.33Zm160 96H56a8 8 0 0 1-8-8v-27.44A38.8 38.8 0 0 0 62.88 176a39.7 39.7 0 0 0 29-11.31A40.4 40.4 0 0 0 96 160a40 40 0 0 0 64 0a40.4 40.4 0 0 0 4.13 4.67A39.67 39.67 0 0 0 192 176h1.14a38.8 38.8 0 0 0 14.86-3.44V200a8 8 0 0 1-8 8"/></g></svg>',
    'logo': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M176 128a48 48 0 1 1-48-48a48 48 0 0 1 48 48" opacity=".25"/><path d="M221.87 83.16A104.1 104.1 0 1 1 195.67 49l22.67-22.68a8 8 0 0 1 11.32 11.32l-96 96a8 8 0 0 1-11.32-11.32l27.72-27.72a40 40 0 1 0 17.87 31.09a8 8 0 1 1 16-.9a56 56 0 1 1-22.38-41.65l22.75-22.75a87.88 87.88 0 1 0 23.13 29.67a8 8 0 0 1 14.44-6.9"/></g></svg>',
    'quiz': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M232 56v144h-72a32 32 0 0 0-32 32V88a32 32 0 0 1 32-32Z" opacity=".25"/><path d="M232 48h-72a40 40 0 0 0-32 16a40 40 0 0 0-32-16H24a8 8 0 0 0-8 8v144a8 8 0 0 0 8 8h72a24 24 0 0 1 24 24a8 8 0 0 0 16 0a24 24 0 0 1 24-24h72a8 8 0 0 0 8-8V56a8 8 0 0 0-8-8M96 192H32V64h64a24 24 0 0 1 24 24v112a39.8 39.8 0 0 0-24-8m128 0h-64a39.8 39.8 0 0 0-24 8V88a24 24 0 0 1 24-24h64ZM160 88h40a8 8 0 0 1 0 16h-40a8 8 0 0 1 0-16m48 40a8 8 0 0 1-8 8h-40a8 8 0 0 1 0-16h40a8 8 0 0 1 8 8m0 32a8 8 0 0 1-8 8h-40a8 8 0 0 1 0-16h40a8 8 0 0 1 8 8"/></g></svg>',
    'puzzle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M204 168a28 28 0 0 0 12-2.69V208a8 8 0 0 1-8 8H64a8 8 0 0 1-8-8v-42.69a28 28 0 1 1 0-50.62V72a8 8 0 0 1 8-8h46.69a28 28 0 1 1 50.61 0H208a8 8 0 0 1 8 8v42.69A28 28 0 1 0 204 168" opacity=".25"/><path d="M220.27 158.54a8 8 0 0 0-7.7-.46a20 20 0 1 1 0-36.16a8 8 0 0 0 11.43-7.23V72a16 16 0 0 0-16-16h-36.22a35 35 0 0 0 .22-4a36.15 36.15 0 0 0-11.36-26.25a36 36 0 0 0-60.55 23.63a36.6 36.6 0 0 0 .14 6.62H64a16 16 0 0 0-16 16v32.22a35 35 0 0 0-4-.22a36.12 36.12 0 0 0-26.24 11.36a35.7 35.7 0 0 0-9.69 27a36.08 36.08 0 0 0 33.31 33.6a36.6 36.6 0 0 0 6.62-.14V208a16 16 0 0 0 16 16h144a16 16 0 0 0 16-16v-42.69a8 8 0 0 0-3.73-6.77M208 208H64v-42.69a8 8 0 0 0-11.43-7.23a20 20 0 1 1 0-36.16A8 8 0 0 0 64 114.69V72h46.69a8 8 0 0 0 7.23-11.43a20 20 0 1 1 36.16 0A8 8 0 0 0 161.31 72H208v32.23a35.7 35.7 0 0 0-6.62-.14A36 36 0 0 0 204 176a35 35 0 0 0 4-.22Z"/></g></svg>',
    'speeddraw': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M224 127.17a96.5 96.5 0 0 1-2.39 22.18a24 24 0 0 1-23.4 18.65H152a24 24 0 0 0-24 24a24 24 0 0 1-32 22.61c-37.27-13.17-64-44.8-64-86.61a96 96 0 0 1 95-96c52.84-.53 96.55 42.35 97 95.17" opacity=".25"/><path d="M200.77 53.89A103.27 103.27 0 0 0 128 24h-1.07A104 104 0 0 0 24 128c0 43 26.58 79.06 69.36 94.17A32 32 0 0 0 136 192a16 16 0 0 1 16-16h46.21a31.81 31.81 0 0 0 31.2-24.88a104.4 104.4 0 0 0 2.59-24a103.28 103.28 0 0 0-31.23-73.23m13 93.71a15.89 15.89 0 0 1-15.56 12.4H152a32 32 0 0 0-32 32a16 16 0 0 1-21.31 15.07C62.49 194.3 40 164 40 128a88 88 0 0 1 87.09-88h.9a88.35 88.35 0 0 1 88 87.25a89 89 0 0 1-2.18 20.35ZM140 76a12 12 0 1 1-12-12a12 12 0 0 1 12 12m-44 24a12 12 0 1 1-12-12a12 12 0 0 1 12 12m0 56a12 12 0 1 1-12-12a12 12 0 0 1 12 12m88-56a12 12 0 1 1-12-12a12 12 0 0 1 12 12"/></g></svg>',
    'players': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M168 144a40 40 0 1 1-40-40a40 40 0 0 1 40 40M64 56a32 32 0 1 0 32 32a32 32 0 0 0-32-32m128 0a32 32 0 1 0 32 32a32 32 0 0 0-32-32" opacity=".25"/><path d="M244.8 150.4a8 8 0 0 1-11.2-1.6A51.6 51.6 0 0 0 192 128a8 8 0 0 1 0-16a24 24 0 1 0-23.24-30a8 8 0 1 1-15.5-4A40 40 0 1 1 219 117.51a67.94 67.94 0 0 1 27.43 21.68a8 8 0 0 1-1.63 11.21M190.92 212a8 8 0 1 1-13.85 8a57 57 0 0 0-98.15 0a8 8 0 1 1-13.84-8a72.06 72.06 0 0 1 33.74-29.92a48 48 0 1 1 58.36 0A72.06 72.06 0 0 1 190.92 212M128 176a32 32 0 1 0-32-32a32 32 0 0 0 32 32m-56-56a8 8 0 0 0-8-8a24 24 0 1 1 23.24-30a8 8 0 1 0 15.5-4A40 40 0 1 0 37 117.51a67.94 67.94 0 0 0-27.4 21.68a8 8 0 1 0 12.8 9.61A51.6 51.6 0 0 1 64 128a8 8 0 0 0 8-8"/></g></svg>',
    'leaderboard': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M200 48v63.1c0 39.7-31.75 72.6-71.45 72.9A72 72 0 0 1 56 112V48Z" opacity=".25"/><path d="M232 64h-24V48a8 8 0 0 0-8-8H56a8 8 0 0 0-8 8v16H24A16 16 0 0 0 8 80v16a40 40 0 0 0 40 40h3.65A80.13 80.13 0 0 0 120 191.61V216H96a8 8 0 0 0 0 16h64a8 8 0 0 0 0-16h-24v-24.42c31.94-3.23 58.44-25.64 68.08-55.58H208a40 40 0 0 0 40-40V80a16 16 0 0 0-16-16M48 120a24 24 0 0 1-24-24V80h24v32q0 4 .39 8Zm144-8.9c0 35.52-29 64.64-64 64.9a64 64 0 0 1-64-64V56h128ZM232 96a24 24 0 0 1-24 24h-.5a82 82 0 0 0 .5-8.9V80h24Z"/></g></svg>',
    'crown': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="m231.87 89.42l-22.7 104a8 8 0 0 1-7.88 6.61H54.71a8 8 0 0 1-7.88-6.61l-22.7-104A8 8 0 0 1 38 82.76L80 128l40.74-91.35a8 8 0 0 1 14.52 0L176 128l42-45.24a8 8 0 0 1 13.87 6.66" opacity=".25"/><path d="M230.9 73.6a15.85 15.85 0 0 0-18.9 3.79l-33.67 36.29l-35.8-80.29a1 1 0 0 1 0-.1a16 16 0 0 0-29.06 0a1 1 0 0 1 0 .1l-35.8 80.29L44 77.39a16 16 0 0 0-27.75 13.42c0 .11 0 .21.07.32L39 195a16 16 0 0 0 15.72 13h146.57A16 16 0 0 0 217 195l22.68-103.87c0-.11 0-.21.07-.32a15.85 15.85 0 0 0-8.85-17.21m-29.55 118.08l-.06.32H54.71l-.06-.32L32 88l.14.16l42 45.24a8 8 0 0 0 13.18-2.18L128 40l40.69 91.25a8 8 0 0 0 13.18 2.18l42-45.24l.13-.19Z"/></g></svg>',
    'popper': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="m58.89 154.89l42.22 42.22l-50.63 18.4a7.79 7.79 0 0 1-10-10Zm138.82-4.72l-91.88-91.88A7.79 7.79 0 0 0 93 61.14l-14.9 41l75.82 75.82l41-14.9a7.79 7.79 0 0 0 2.79-12.89" opacity=".25"/><path d="M111.49 52.63a15.8 15.8 0 0 0-26 5.77L33 202.78A15.83 15.83 0 0 0 47.76 224a16 16 0 0 0 5.46-1l144.37-52.5a15.8 15.8 0 0 0 5.78-26Zm-8.33 135.21l-35-35l13.16-36.21l58.05 58.05Zm-55 20l14-38.41l24.45 24.45ZM156 168.64L87.36 100l13-35.87l91.43 91.43ZM160 72a37.8 37.8 0 0 1 3.84-15.58C169.14 45.83 179.14 40 192 40c6.7 0 11-2.29 13.65-7.21a22 22 0 0 0 2.35-8.85a8 8 0 0 1 16 .06c0 12.86-8.52 32-32 32c-6.7 0-11 2.29-13.65 7.21a22 22 0 0 0-2.35 8.85a8 8 0 0 1-16-.06m-24-32V16a8 8 0 0 1 16 0v24a8 8 0 0 1-16 0m101.66 82.34a8 8 0 1 1-11.32 11.31l-16-16a8 8 0 0 1 11.32-11.32Zm4.87-42.75l-24 8a8 8 0 0 1-5.06-15.18l24-8a8 8 0 0 1 5.06 15.18"/></g></svg>',
    'star': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="m194.82 151.43l-55.09 20.3l-20.3 55.09a7.92 7.92 0 0 1-14.86 0l-20.3-55.09l-55.09-20.3a7.92 7.92 0 0 1 0-14.86l55.09-20.3l20.3-55.09a7.92 7.92 0 0 1 14.86 0l20.3 55.09l55.09 20.3a7.92 7.92 0 0 1 0 14.86" opacity=".25"/><path d="M197.58 129.06L146 110l-19-51.62a15.92 15.92 0 0 0-29.88 0L78 110l-51.62 19a15.92 15.92 0 0 0 0 29.88L78 178l19 51.62a15.92 15.92 0 0 0 29.88 0L146 178l51.62-19a15.92 15.92 0 0 0 0-29.88ZM137 164.22a8 8 0 0 0-4.74 4.74L112 223.85L91.78 169a8 8 0 0 0-4.78-4.78L32.15 144L87 123.78a8 8 0 0 0 4.78-4.78L112 64.15L132.22 119a8 8 0 0 0 4.74 4.74L191.85 144ZM144 40a8 8 0 0 1 8-8h16V16a8 8 0 0 1 16 0v16h16a8 8 0 0 1 0 16h-16v16a8 8 0 0 1-16 0V48h-16a8 8 0 0 1-8-8m104 48a8 8 0 0 1-8 8h-8v8a8 8 0 0 1-16 0v-8h-8a8 8 0 0 1 0-16h8v-8a8 8 0 0 1 16 0v8h8a8 8 0 0 1 8 8"/></g></svg>',
    'gift': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M208 128v72a8 8 0 0 1-8 8H56a8 8 0 0 1-8-8v-72Z" opacity=".25"/><path d="M216 72h-35.08c.39-.33.79-.65 1.17-1A29.53 29.53 0 0 0 192 49.57A32.62 32.62 0 0 0 158.44 16A29.53 29.53 0 0 0 137 25.91a55 55 0 0 0-9 14.48a55 55 0 0 0-9-14.48A29.53 29.53 0 0 0 97.56 16A32.62 32.62 0 0 0 64 49.57A29.53 29.53 0 0 0 73.91 71c.38.33.78.65 1.17 1H40a16 16 0 0 0-16 16v32a16 16 0 0 0 16 16v64a16 16 0 0 0 16 16h144a16 16 0 0 0 16-16v-64a16 16 0 0 0 16-16V88a16 16 0 0 0-16-16m-67-35.49a13.7 13.7 0 0 1 10-4.5h.49A16.62 16.62 0 0 1 176 49.08a13.7 13.7 0 0 1-4.5 10c-9.49 8.4-25.24 11.36-35 12.4c1.2-10.59 4.5-25.98 12.5-34.97m-64.09.36A16.63 16.63 0 0 1 96.59 32h.49a13.7 13.7 0 0 1 10 4.5c8.39 9.48 11.35 25.2 12.39 34.92c-9.72-1-25.44-4-34.92-12.39a13.7 13.7 0 0 1-4.5-10a16.6 16.6 0 0 1 4.82-12.16ZM40 88h80v32H40Zm16 48h64v64H56Zm144 64h-64v-64h64Zm16-80h-80V88h80z"/></g></svg>',
    'balloon': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M137.89 199.13L152 232h-48l14.09-32.87C78.59 192.18 48 144.83 48 104a80 80 0 0 1 160 0c0 40.83-30.59 88.18-70.11 95.13" opacity=".25"/><path d="M128 16a88.1 88.1 0 0 0-88 88c0 23.43 9.4 49.42 25.13 69.5c12.08 15.41 26.5 26 41.91 31.09l-10.39 24.26A8 8 0 0 0 104 240h48a8 8 0 0 0 7.35-11.15L149 204.59c15.4-5.07 29.83-15.68 41.91-31.09C206.6 153.42 216 127.43 216 104a88.1 88.1 0 0 0-88-88m11.87 208h-23.74l6.94-16.19c1.64.12 3.28.19 4.93.19s3.29-.07 4.93-.19Zm38.4-60.37C163.94 181.93 146.09 192 128 192s-35.94-10.07-50.27-28.37C64.12 146.27 56 124 56 104a72 72 0 0 1 144 0c0 20-8.12 42.27-21.73 59.63m-1-59.74a8.5 8.5 0 0 1-1.27.11a8 8 0 0 1-7.88-6.68a41.29 41.29 0 0 0-33.43-33.43a8 8 0 1 1 2.64-15.78a57.5 57.5 0 0 1 46.57 46.57a8 8 0 0 1-6.58 9.21Z"/></g></svg>',
    'ticket': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M200 128a32 32 0 0 0 32 32v32a8 8 0 0 1-8 8H96V56h128a8 8 0 0 1 8 8v32a32 32 0 0 0-32 32" opacity=".25"/><path d="M232 104a8 8 0 0 0 8-8V64a16 16 0 0 0-16-16H32a16 16 0 0 0-16 16v32a8 8 0 0 0 8 8a24 24 0 0 1 0 48a8 8 0 0 0-8 8v32a16 16 0 0 0 16 16h192a16 16 0 0 0 16-16v-32a8 8 0 0 0-8-8a24 24 0 0 1 0-48M32 167.2a40 40 0 0 0 0-78.4V64h56v128H32Zm192 0V192H104V64h120v24.8a40 40 0 0 0 0 78.4"/></g></svg>'
  };

  function fetchLocalSvg(path, cb) {
    if (svgCache[path]) { cb(svgCache[path]); return; }
    if (window.fetch && window.location && window.location.protocol !== 'file:') {
      fetch(path).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (txt) {
        if (txt && txt.indexOf('<svg') !== -1) {
          svgCache[path] = txt;
          cb(txt);
        } else {
          cb(null);
        }
      }).catch(function () { cb(null); });
    } else {
      cb(null);
    }
  }

  function applyIconEl(el, theme, name) {
    var path = 'assets/icons/' + theme + '/' + name + '.svg';
    if (theme === 'pop') {
      el.innerHTML = '<img src="' + path + '" alt="" aria-hidden="true">';
      return;
    }
    fetchLocalSvg(path, function (svg) {
      if (svg) {
        el.innerHTML = svg;
      } else if (theme === 'bakery' && FALLBACK_BAKERY_SVGS[name]) {
        el.innerHTML = FALLBACK_BAKERY_SVGS[name];
      } else if (theme === 'neon' && FALLBACK_NEON_SVGS[name]) {
        el.innerHTML = FALLBACK_NEON_SVGS[name];
      } else {
        el.innerHTML = '<img src="' + path + '" alt="" aria-hidden="true">';
      }
    });
  }

  function applyUiIconEl(node, uName) {
    var uPath = 'assets/icons/ui/' + uName + '.svg';
    fetchLocalSvg(uPath, function (svg) {
      if (svg) node.innerHTML = svg;
      else if (FALLBACK_UI_SVGS[uName]) node.innerHTML = FALLBACK_UI_SVGS[uName];
      else node.innerHTML = '<img src="' + uPath + '" alt="" aria-hidden="true">';
    });
  }

  function syncThemeIcons(theme) {
    var nodes = document.querySelectorAll('[data-theme-icon]');
    for (var i = 0; i < nodes.length; i++) {
      var name = nodes[i].getAttribute('data-theme-icon');
      applyIconEl(nodes[i], theme, name);
    }

    var decos = document.querySelectorAll('.deco-layer .deco');
    var list = theme === 'neon' ? NEON_DECO_SLOTS : DECO_SLOTS;
    for (var j = 0; j < decos.length; j++) {
      var iconName = list[j % list.length];
      applyIconEl(decos[j], theme, iconName);
    }

    var uiNodes = document.querySelectorAll('[data-ui-icon]');
    for (var k = 0; k < uiNodes.length; k++) {
      applyUiIconEl(uiNodes[k], uiNodes[k].getAttribute('data-ui-icon'));
    }
  }

  /* ---------- 主题切换 ---------- */
  function setTheme(theme, silent) {
    if (VALID_THEMES.indexOf(theme) === -1) theme = 'pop';
    currentTheme = theme;
    var root = document.documentElement;
    if (!silent) {
      root.classList.add('theme-switching');
      setTimeout(function () { root.classList.remove('theme-switching'); }, 280);
    }
    root.setAttribute('data-theme', theme);
    writeStorage(THEME_KEY, theme);

    var btns = document.querySelectorAll('.theme-btn');
    for (var i = 0; i < btns.length; i++) {
      var isCur = btns[i].getAttribute('data-theme-pick') === theme;
      btns[i].classList.toggle('is-active', isCur);
      btns[i].setAttribute('aria-pressed', isCur ? 'true' : 'false');
    }

    syncThemeIcons(theme);
    window.dispatchEvent(new CustomEvent('theme-changed', { detail: { theme: theme } }));
    if (!silent) Sound.play('switch');
  }

  /* ---------- 聚焦模式 / 全览模式 ---------- */
  function setMode(mode, silent) {
    currentMode = mode === 'focus' ? 'focus' : 'all';
    document.documentElement.setAttribute('data-mode', currentMode);
    writeStorage(MODE_KEY, currentMode);
    updateModeButton();
    applyFocusModule(activeModule, false);
    if (!silent) Sound.play('switch');
    window.dispatchEvent(new CustomEvent('mode-changed'));
  }

  function applyFocusModule(key, shouldScroll) {
    if (!isKnownKey(key)) key = 'logo';
    if (isHidden(key)) { var vis = firstVisibleKey(); if (vis) key = vis; }
    activeModule = key;
    writeStorage(ACTIVE_KEY, key);

    var secs = document.querySelectorAll('#main-sections > section.card');
    for (var i = 0; i < secs.length; i++) {
      secs[i].classList.toggle('focus-active', secs[i].getAttribute('data-key') === key);
    }
    updateNavActive(key);

    if (shouldScroll) {
      if (currentMode === 'focus') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        var target = document.querySelector('section.card[data-key="' + key + '"]');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    try { window.dispatchEvent(new CustomEvent('module-changed', { detail: { key: key } })); } catch (e) { /* 忽略 */ }
  }

  /* ---------- 模块显示 / 隐藏（添加与删除模块） ---------- */
  var hiddenModules = readHidden();

  function readHidden() {
    try {
      var v = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]');
      return Array.isArray(v) ? v.filter(function (k) { return isKnownKey(k); }) : [];
    } catch (e) { return []; }
  }
  function saveHidden() {
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(hiddenModules)); } catch (e) { /* 忽略 */ }
  }
  /* 模块排序：与拖拽排序共用 ldlnd-order-v1 存档，并同步导航胶囊顺序 */
  function persistModuleOrder() {
    var mainEl = document.getElementById('main-sections');
    if (!mainEl) return;
    var keys = [].slice.call(mainEl.querySelectorAll('section.sortable')).map(function (s) { return s.getAttribute('data-key'); });
    try { localStorage.setItem('ldlnd-order-v1', JSON.stringify(keys)); } catch (e) { /* 忽略 */ }
    var nav = document.querySelector('.bar-nav');
    if (nav) { keys.forEach(function (k) { var pill = nav.querySelector('.nav-pill[data-target="' + k + '"]'); if (pill) nav.appendChild(pill); }); }
  }
  function moveModule(key, dir) {
    var mainEl = document.getElementById('main-sections');
    if (!mainEl) return;
    var sec = mainEl.querySelector('section[data-key="' + key + '"]');
    if (!sec) return;
    function isCard(el) { return el && el.tagName === 'SECTION' && el.classList && el.classList.contains('card'); }
    var sib = dir < 0 ? sec.previousElementSibling : sec.nextElementSibling;
    while (sib && !isCard(sib)) sib = dir < 0 ? sib.previousElementSibling : sib.nextElementSibling;
    if (!sib) return;
    if (dir < 0) mainEl.insertBefore(sec, sib);
    else mainEl.insertBefore(sec, sib.nextSibling);
    persistModuleOrder();
  }
  function isHidden(k) { return hiddenModules.indexOf(k) !== -1; }
  function firstVisibleKey() {
    var secs = document.querySelectorAll('#main-sections > section.card');
    for (var i = 0; i < secs.length; i++) {
      var k = secs[i].getAttribute('data-key');
      if (k && !isHidden(k)) return k;
    }
    return null;
  }
  function visibleCount() {
    var secs = document.querySelectorAll('#main-sections > section.card');
    var n = 0;
    for (var i = 0; i < secs.length; i++) { var k = secs[i].getAttribute('data-key'); if (k && !isHidden(k)) n++; }
    return n;
  }
  function applyHidden() {
    var secs = document.querySelectorAll('#main-sections > section.card');
    for (var i = 0; i < secs.length; i++) {
      secs[i].classList.toggle('module-hidden', isHidden(secs[i].getAttribute('data-key')));
    }
    var pills = document.querySelectorAll('.nav-pill');
    for (var j = 0; j < pills.length; j++) {
      pills[j].classList.toggle('pill-hidden', isHidden(pills[j].getAttribute('data-target')));
    }
    if (isHidden(activeModule)) {
      var vis = firstVisibleKey();
      if (vis) applyFocusModule(vis, false);
    }
  }
  function setModuleHidden(key, hide) {
    var idx = hiddenModules.indexOf(key);
    if (hide) {
      if (visibleCount() <= 1 && idx === -1) return false; /* 至少保留一个模块 */
      if (idx === -1) hiddenModules.push(key);
    } else if (idx !== -1) {
      hiddenModules.splice(idx, 1);
    }
    saveHidden();
    applyHidden();
    return true;
  }

  function openModuleManager() {
    var existing = document.getElementById('module-manager-overlay');
    if (existing) existing.remove();
    var ov = document.createElement('div');
    ov.id = 'module-manager-overlay';
    ov.className = 'party-modal-overlay';
    ov.hidden = true;
    ov.innerHTML =
      '<div class="party-modal-box module-mgr-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '<span class="party-modal-ico" data-theme-icon="star" aria-hidden="true"></span>'
      + '<h3 class="party-modal-title">模块管理</h3>'
      + '<button type="button" class="party-modal-close js-mgr-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body">'
      + '<p class="module-mgr-tip">拖动左侧三横条调整顺序；带「＋」的模块可无限次添加独立副本；删除不玩的模块不影响数据存档，需要时可加回。</p>'
      + '<div class="module-mgr-list" id="module-mgr-list"></div>'
      + '</div>'
      + '<div class="party-modal-actions">'
      + '<button type="button" class="btn js-mgr-done">完成</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(ov);
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

    var listEl = ov.querySelector('#module-mgr-list');

    function renderList() {
      var secs = document.querySelectorAll('#main-sections > section.card');
      var html = '';
      for (var i = 0; i < secs.length; i++) {
        var k = secs[i].getAttribute('data-key');
        if (!k) continue;
        var baseKey = baseKeyOf(k);
        var isDup = isInstanceKey(k);
        var nameVal = moduleLabel(baseKey);
        if (baseKey === 'minigame' && window.MiniGame && typeof MiniGame.getTitle === 'function') {
          var mgTitle = MiniGame.getTitle(k);
          if (mgTitle) nameVal = mgTitle;
        } else if (window.SpyPanel && SpyPanel.getModuleInstanceName) {
          var ownName = SpyPanel.getModuleInstanceName(k);
          if (ownName) nameVal = ownName;
        }
        var hidden = isHidden(k);
        var canDup = REPEATABLE[baseKey] && !!window[FACTORY_GLOBAL[baseKey]] && typeof window[FACTORY_GLOBAL[baseKey]].create === 'function';
        html += '<div class="module-mgr-row' + (hidden ? ' is-off' : '') + '" data-key="' + k + '" data-base-key="' + baseKey + '">'
          + '<span class="module-mgr-handle" title="拖动调整顺序" aria-label="拖动调整顺序">'
          + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'
          + '</span>'
          + '<input class="module-mgr-name js-mgr-name" data-key="' + baseKey + '" data-instance="' + k + '" maxlength="18" value="' + escHtml(nameVal) + '" title="点击修改模块名称" aria-label="模块名称">'
          + (isDup && baseKey !== 'minigame' ? '<span class="module-mgr-clone-tag">副本 ' + instSuffix(k).replace('__', '') + '</span>' : '')
          + (canDup ? '<button type="button" class="module-mgr-dup js-mgr-dup" data-key="' + baseKey + '" title="点一次加一份独立副本" aria-label="添加一份副本">＋</button>' : '')
          + (isDup ? '<button type="button" class="module-mgr-rm js-mgr-rm" data-key="' + k + '" title="移除这个副本" aria-label="移除副本">✕</button>' : '')
          + '<button type="button" class="module-mgr-toggle js-mgr-toggle" data-key="' + k + '" title="' + (hidden ? '加回模块' : '删除模块') + '" aria-label="' + (hidden ? '加回模块' : '删除模块') + '">'
          + (hidden ? '＋' : '🗑') + '</button>'
          + '</div>';
      }
      listEl.innerHTML = html;
    }

    listEl.addEventListener('click', function (e) {
      var mv = e.target.closest('.js-mgr-mv');
      if (mv) {
        moveModule(mv.getAttribute('data-key'), Number(mv.getAttribute('data-dir')));
        Sound.play('switch');
        renderList();
        return;
      }
      var dup = e.target.closest('.js-mgr-dup');
      if (dup) {
        var did = addInstance(dup.getAttribute('data-key'));
        if (did) { Sound.play('switch'); renderList(); }
        return;
      }
      var rm = e.target.closest('.js-mgr-rm');
      if (rm) {
        removeInstance(rm.getAttribute('data-key'));
        Sound.play('switch');
        renderList();
        return;
      }
      var btn = e.target.closest('.js-mgr-toggle');
      if (!btn) return;
      var k = btn.getAttribute('data-key');
      var hiding = !isHidden(k);
      var ok = setModuleHidden(k, hiding);
      if (!ok) { if (window.PartyUI && PartyUI.modal) PartyUI.modal.alert('至少需要保留一个模块。', { title: '无法删除' }); return; }
      Sound.play('switch');
      renderList();
    });

    listEl.addEventListener('change', function (e) {
      var input = e.target.closest('.js-mgr-name');
      if (!input) return;
      var baseKey = input.getAttribute('data-key');
      var instanceKey = input.getAttribute('data-instance');
      var v = String(input.value || '').trim().slice(0, 18);
      var newName = '';
      if (baseKey === 'minigame' && window.MiniGame && typeof MiniGame.setTitle === 'function') {
        newName = MiniGame.setTitle(instanceKey, v);
      } else if (window.SpyPanel && SpyPanel.setModuleInstanceName) {
        newName = SpyPanel.setModuleInstanceName(instanceKey, v);
      }
      if (newName !== undefined) {
        Sound.play('switch');
        renderList();
      }
    });
    listEl.addEventListener('keydown', function (e) {
      if (!e.target.closest('.js-mgr-name')) return;
      if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
      else if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); }
    });

    /* 拖动三横条调整模块顺序 */
    function startRowDrag(row, e) {
      var scroller = listEl.closest('.party-modal-body');
      row.classList.add('is-dragging');
      document.body.classList.add('is-sorting-modules');
      function onMove(ev) {
        var rows = [].slice.call(listEl.children).filter(function (r) { return r !== row; });
        var before = null;
        for (var i = 0; i < rows.length; i++) {
          var rc = rows[i].getBoundingClientRect();
          if (ev.clientY < rc.top + rc.height / 2) { before = rows[i]; break; }
        }
        if (before) listEl.insertBefore(row, before); else listEl.appendChild(row);
        if (scroller) {
          var sr = scroller.getBoundingClientRect();
          if (ev.clientY < sr.top + 36) scroller.scrollTop = Math.max(0, scroller.scrollTop - 16);
          else if (ev.clientY > sr.bottom - 36) scroller.scrollTop += 16;
        }
      }
      function finish() {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', finish, true);
        window.removeEventListener('pointercancel', finish, true);
        row.classList.remove('is-dragging');
        document.body.classList.remove('is-sorting-modules');
        /* 按弹窗中的行顺序重排真实模块 */
        var mainEl = document.getElementById('main-sections');
        var keys = [].slice.call(listEl.querySelectorAll('.module-mgr-row')).map(function (r) { return r.getAttribute('data-key'); });
        if (mainEl) {
          keys.forEach(function (k) {
            var sec = mainEl.querySelector('section[data-key="' + k + '"]');
            if (sec) mainEl.appendChild(sec);
          });
        }
        persistModuleOrder();
        Sound.play('switch');
      }
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', finish, true);
      window.addEventListener('pointercancel', finish, true);
    }
    listEl.addEventListener('pointerdown', function (e) {
      var handle = e.target.closest('.module-mgr-handle');
      if (!handle) return;
      var row = handle.closest('.module-mgr-row');
      if (!row) return;
      e.preventDefault();
      startRowDrag(row, e);
    });

    function close() {
      ov.classList.remove('is-open');
      setTimeout(function () { ov.hidden = true; ov.remove(); }, 180);
    }
    ov.querySelector('.js-mgr-close').addEventListener('click', close);
    ov.querySelector('.js-mgr-done').addEventListener('click', close);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });

    renderList();
    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  function updateNavActive(key) {
    var pills = document.querySelectorAll('.nav-pill');
    for (var i = 0; i < pills.length; i++) {
      var isCur = pills[i].getAttribute('data-target') === key;
      pills[i].classList.toggle('is-active', isCur);
      pills[i].setAttribute('aria-current', isCur ? 'true' : 'false');
      if (isCur) scrollPillIntoView(pills[i]);
    }
  }

  /* 导航超宽时切换渐隐提示类 */
  function updateNavOverflow() {
    var nav = document.querySelector('.bar-nav');
    if (!nav) return;
    nav.classList.toggle('is-overflow', nav.scrollWidth > nav.clientWidth + 1);
  }

  /* 单行可滚动导航：把当前激活胶囊滚动到可视范围内 */
  function scrollPillIntoView(pill) {
    var nav = pill.parentNode;
    if (!nav || nav.scrollWidth <= nav.clientWidth + 1) return;
    var pl = pill.offsetLeft;
    var pr = pl + pill.offsetWidth;
    var pad = 12;
    if (pl - pad < nav.scrollLeft) {
      nav.scrollLeft = Math.max(0, pl - pad);
    } else if (pr + pad > nav.scrollLeft + nav.clientWidth) {
      nav.scrollLeft = pr + pad - nav.clientWidth;
    }
  }

  /* ---------- 全览模式左右箭头：按当前 DOM 顺序切换上一个 / 下一个游戏 ---------- */
  function getModuleOrder() {
    var secs = document.querySelectorAll('#main-sections > section.card');
    var keys = [];
    for (var i = 0; i < secs.length; i++) {
      var k = secs[i].getAttribute('data-key');
      if (k && !isHidden(k)) keys.push(k);
    }
    return keys;
  }

  function goModuleBy(dir) {
    var keys = getModuleOrder();
    if (!keys.length) return;
    var cur = keys.indexOf(activeModule);
    if (cur === -1) cur = 0;
    var next = (cur + dir + keys.length) % keys.length;
    applyFocusModule(keys[next], true);
    Sound.play('switch');
  }

  function updateModeButton() {
    var btn = document.getElementById('ui-mode-toggle');
    if (!btn) return;
    var isFocus = currentMode === 'focus';
    btn.classList.toggle('is-on', isFocus);
    btn.setAttribute('aria-pressed', isFocus ? 'true' : 'false');
    var label = btn.querySelector('.ctrl-label');
    if (label) label.textContent = isFocus ? '聚焦模式' : '全览模式';
    var ico = btn.querySelector('.ui-ico');
    if (ico) {
      var uName = isFocus ? 'focus' : 'grid';
      ico.setAttribute('data-ui-icon', uName);
      applyUiIconEl(ico, uName);
    }
  }

  function updateSoundButton() {
    var btn = document.getElementById('ui-sound-toggle');
    if (!btn) return;
    btn.classList.toggle('is-on', soundEnabled);
    btn.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
    var label = btn.querySelector('.ctrl-label');
    if (label) label.textContent = soundEnabled ? '音效开' : '已静音';
    var ico = btn.querySelector('.ui-ico');
    if (ico) {
      var uName = soundEnabled ? 'volume-on' : 'volume-off';
      ico.setAttribute('data-ui-icon', uName);
      applyUiIconEl(ico, uName);
    }
  }

  /* ---------- 全览模式滚动高亮当前导航胶囊 ---------- */
  var scrollObserver = null;
  function refreshScrollSpy() { initScrollSpy(); }
  function initScrollSpy() {
    if (!('IntersectionObserver' in window)) return;
    if (scrollObserver) { scrollObserver.disconnect(); scrollObserver = null; }
    var secs = document.querySelectorAll('#main-sections > section.card');
    var observer = new IntersectionObserver(function (entries) {
      if (currentMode !== 'all') return;
      var best = null;
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          if (!best || entry.intersectionRatio > best.intersectionRatio) best = entry;
        }
      });
      if (best) {
        var key = best.target.getAttribute('data-key');
        if (key) {
          activeModule = key;
          updateNavActive(key);
        }
      }
    }, { rootMargin: '-18% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] });
    scrollObserver = observer;

    for (var i = 0; i < secs.length; i++) observer.observe(secs[i]);
  }

  /* ---------- 底部迷你红蓝队伍总分条同步 ---------- */
  function updateMiniScorebar() {
    var bar = document.getElementById('mini-scorebar');
    if (!bar || !window.Players || !Players.getTeams) return;
    var ts = Players.getTeams();
    if (!ts || ts.length < 2) return;
    var sum0 = ts[0].players.reduce(function (a, p) { return a + p.score; }, 0);
    var sum1 = ts[1].players.reduce(function (a, p) { return a + p.score; }, 0);
    var n0 = document.getElementById('mini-team0-name');
    var s0 = document.getElementById('mini-team0-score');
    var n1 = document.getElementById('mini-team1-name');
    var s1 = document.getElementById('mini-team1-score');
    if (n0) n0.textContent = ts[0].name || 'A 队';
    if (s0) s0.textContent = sum0;
    if (n1) n1.textContent = ts[1].name || 'B 队';
    if (s1) s1.textContent = sum1;
  }

  /* ---------- 主题化居中弹窗系统（彻底替代浏览器原生 alert/confirm/prompt） ---------- */
  var modalState = {
    overlay: null,
    resolver: null,
    mode: 'alert'
  };

  function ensureModalDom() {
    if (modalState.overlay) return modalState.overlay;
    var overlay = document.createElement('div');
    overlay.id = 'party-modal-overlay';
    overlay.className = 'party-modal-overlay';
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML =
      '<div class="party-modal-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '<span class="party-modal-ico" data-theme-icon="star" aria-hidden="true"></span>'
      + '<h3 class="party-modal-title" id="party-modal-title">派对提示</h3>'
      + '<button type="button" class="party-modal-close js-modal-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body">'
      + '<p class="party-modal-msg" id="party-modal-msg"></p>'
      + '<input type="text" class="party-modal-input" id="party-modal-input" hidden>'
      + '</div>'
      + '<div class="party-modal-actions" id="party-modal-actions">'
      + '<button type="button" class="btn btn--ghost js-modal-cancel">取消</button>'
      + '<button type="button" class="btn js-modal-ok">确定</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(overlay);

    var okBtn = overlay.querySelector('.js-modal-ok');
    var cancelBtn = overlay.querySelector('.js-modal-cancel');
    var closeBtn = overlay.querySelector('.js-modal-close');
    var inputEl = overlay.querySelector('#party-modal-input');

    function finish(confirmed) {
      if (!modalState.resolver) return;
      var cb = modalState.resolver;
      var mode = modalState.mode;
      modalState.resolver = null;
      overlay.classList.remove('is-open');
      setTimeout(function () {
        if (!modalState.resolver) overlay.hidden = true;
      }, 180);
      if (mode === 'prompt') {
        cb(confirmed ? inputEl.value : null);
      } else if (mode === 'confirm') {
        cb(!!confirmed);
      } else {
        cb(true);
      }
    }

    okBtn.addEventListener('click', function () {
      Sound.play('switch');
      finish(true);
    });
    cancelBtn.addEventListener('click', function () {
      Sound.play('switch');
      finish(false);
    });
    closeBtn.addEventListener('click', function () {
      Sound.play('switch');
      finish(false);
    });
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) finish(false);
    });
    inputEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        Sound.play('switch');
        finish(true);
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modalState.resolver) {
        e.preventDefault();
        finish(false);
      }
    });

    modalState.overlay = overlay;
    var icoEl = overlay.querySelector('.party-modal-ico');
    if (icoEl) applyIconEl(icoEl, currentTheme, 'star');
    return overlay;
  }

  function openModal(opts) {
    var overlay = ensureModalDom();
    if (modalState.resolver) {
      var prev = modalState.resolver;
      modalState.resolver = null;
      prev(modalState.mode === 'prompt' ? null : false);
    }

    var mode = opts.mode || 'alert';
    modalState.mode = mode;

    var titleEl = overlay.querySelector('#party-modal-title');
    var msgEl = overlay.querySelector('#party-modal-msg');
    var inputEl = overlay.querySelector('#party-modal-input');
    var okBtn = overlay.querySelector('.js-modal-ok');
    var cancelBtn = overlay.querySelector('.js-modal-cancel');
    var icoEl = overlay.querySelector('.party-modal-ico');

    titleEl.textContent = opts.title || (mode === 'confirm' ? '请确认' : (mode === 'prompt' ? '编辑内容' : '温馨提示'));
    msgEl.textContent = opts.message || '';
    okBtn.textContent = opts.okText || (mode === 'alert' ? '知道了' : '确定');
    cancelBtn.textContent = opts.cancelText || '取消';
    cancelBtn.hidden = (mode === 'alert');

    if (opts.danger) {
      okBtn.classList.add('btn--danger');
    } else {
      okBtn.classList.remove('btn--danger');
    }

    if (icoEl) {
      var iconName = opts.icon || (mode === 'confirm' ? 'popper' : 'star');
      icoEl.setAttribute('data-theme-icon', iconName);
      applyIconEl(icoEl, currentTheme, iconName);
    }

    if (mode === 'prompt') {
      inputEl.hidden = false;
      inputEl.type = opts.password ? 'password' : 'text';
      inputEl.setAttribute('autocomplete', 'off');
      inputEl.value = opts.defaultValue != null ? String(opts.defaultValue) : '';
      inputEl.placeholder = opts.placeholder || '';
      if (opts.maxLength) inputEl.setAttribute('maxlength', String(opts.maxLength));
      else inputEl.removeAttribute('maxlength');
    } else {
      inputEl.hidden = true;
      inputEl.type = 'text';
    }

    overlay.hidden = false;
    void overlay.offsetWidth;
    overlay.classList.add('is-open');

    setTimeout(function () {
      if (mode === 'prompt') {
        inputEl.focus();
        inputEl.select();
      } else {
        okBtn.focus();
      }
    }, 30);

    return new Promise(function (resolve) {
      modalState.resolver = resolve;
    });
  }

  var Modal = {
    alert: function (message, opts) {
      opts = opts || {};
      return openModal({
        mode: 'alert',
        title: opts.title || '派对提示',
        message: message,
        okText: opts.okText || '知道了',
        icon: opts.icon || 'star'
      });
    },
    confirm: function (message, opts) {
      opts = opts || {};
      return openModal({
        mode: 'confirm',
        title: opts.title || '操作确认',
        message: message,
        okText: opts.okText || '确定',
        cancelText: opts.cancelText || '取消',
        danger: !!opts.danger,
        icon: opts.icon || 'popper'
      });
    },
    prompt: function (message, defaultValue, opts) {
      opts = opts || {};
      return openModal({
        mode: 'prompt',
        title: opts.title || '编辑内容',
        message: message,
        defaultValue: defaultValue,
        placeholder: opts.placeholder || '',
        maxLength: opts.maxLength || 0,
        password: !!opts.password,
        okText: opts.okText || '保存',
        cancelText: opts.cancelText || '取消',
        icon: opts.icon || 'speeddraw'
      });
    }
  };

  /* ---------- 初始化 ---------- */
  function init() {
    /* 绑定主题按钮 */
    var themeBtns = document.querySelectorAll('.theme-btn');
    for (var i = 0; i < themeBtns.length; i++) {
      themeBtns[i].addEventListener('click', function () {
        setTheme(this.getAttribute('data-theme-pick'), false);
      });
    }

    /* 绑定 6 个模块导航胶囊 */
    var pills = document.querySelectorAll('.nav-pill');
    for (var j = 0; j < pills.length; j++) {
      pills[j].addEventListener('click', function () {
        var target = this.getAttribute('data-target');
        applyFocusModule(target, true);
        Sound.play('switch');
      });
    }

    /* 导航区横向滚动：鼠标滚轮转为左右滚动（模块变多时不换行也能找到） */
    var barNav = document.querySelector('.bar-nav');
    if (barNav && !barNav.dataset.wheelBound) {
      barNav.dataset.wheelBound = '1';
      barNav.addEventListener('wheel', function (e) {
        if (barNav.scrollWidth <= barNav.clientWidth + 1) return;
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
        barNav.scrollLeft += e.deltaY;
        e.preventDefault();
      }, { passive: false });
    }
    updateNavOverflow();
    window.addEventListener('resize', updateNavOverflow);

    /* 绑定聚焦/全览开关 */
    var modeBtn = document.getElementById('ui-mode-toggle');
    if (modeBtn) {
      modeBtn.addEventListener('click', function () {
        setMode(currentMode === 'focus' ? 'all' : 'focus', false);
      });
    }

    /* 绑定音效开关 */
    var soundBtn = document.getElementById('ui-sound-toggle');
    if (soundBtn) {
      soundBtn.addEventListener('click', function () {
        Sound.setEnabled(!soundEnabled);
      });
    }

    /* 键盘 ← → 切换聚焦模块（避开输入框/弹窗） */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (currentMode !== 'focus') return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('.party-modal-overlay.is-open, .wheel-overlay.is-open, .flow-sheet-overlay.is-open, .crop-overlay')) return;
      e.preventDefault();
      goModuleBy(e.key === 'ArrowLeft' ? -1 : 1);
    });

    /* 底部迷你条快捷跳转计分板 */
    var quickBtn = document.getElementById('mini-goto-players');
    if (quickBtn) {
      quickBtn.addEventListener('click', function () {
        applyFocusModule('players', true);
        Sound.play('switch');
      });
    }

    /* 绑定模块管理 */
    var mgrBtn = document.getElementById('ui-module-manager');
    if (mgrBtn) {
      mgrBtn.addEventListener('click', function () { Sound.play('switch'); openModuleManager(); });
    }

    /* 全览模式左右切换游戏箭头 */
    var prevArrow = document.getElementById('nav-arrow-prev');
    if (prevArrow) prevArrow.addEventListener('click', function () { goModuleBy(-1); });
    var nextArrow = document.getElementById('nav-arrow-next');
    if (nextArrow) nextArrow.addEventListener('click', function () { goModuleBy(1); });

    window.addEventListener('teams-changed', updateMiniScorebar);
    window.addEventListener('scores-changed', updateMiniScorebar);

    /* 应用初始状态 */
    setTheme(currentTheme, true);
    applyHidden();
    setMode(currentMode, true);
    updateSoundButton();
    updateMiniScorebar();
    initScrollSpy();
    initModuleFont();
  }

  /* ---------- 每个模块右侧的字体 +/- （整体缩放模块内容） ---------- */
  function initModuleFont() {
    /* 全局字体缩放：右侧浮动 A+ / A−，缩放 #main-sections（不覆盖模块内容） */
    var KEY = 'bday_font_global';
    var scale = 1;
    try { var r = localStorage.getItem(KEY); if (r) { var v = parseFloat(r); if (!isNaN(v)) scale = v; } } catch (e) { }
    var main = document.getElementById('main-sections');
    function apply() {
      if (main) main.style.zoom = scale;
      try { window.dispatchEvent(new Event('font-resize')); } catch (e) { }
    }
    apply();
    if (document.getElementById('font-ctrl')) return;
    var ctrl = document.createElement('div');
    ctrl.id = 'font-ctrl';
    ctrl.className = 'font-ctrl';
    ctrl.innerHTML = '<button type="button" class="font-ctrl-btn" data-d="1" title="放大全局字体">A+</button>'
      + '<button type="button" class="font-ctrl-btn" data-d="-1" title="缩小全局字体">A−</button>'
      + '<button type="button" class="font-ctrl-btn font-ctrl-jump" id="font-ctrl-jump-puzzle" data-jump="puzzle" title="跳转到拼图模块">拼图</button>'
      + '<button type="button" class="font-ctrl-btn font-ctrl-jump" id="font-ctrl-jump-players" data-jump="players" title="跳转到队伍与计分模块">分数</button>'
      + '<button type="button" class="font-ctrl-btn font-ctrl-return" id="font-ctrl-back" hidden title="返回到跳转前的模块">↩ 返回</button>';
    document.body.appendChild(ctrl);

    /* 贴靠游戏模块右侧（与左侧「管理台」浮标镜像定位），随滚动/缩放/模式变化重新贴靠 */
    function placeFontCtrl() {
      if (!ctrl || !main) return;
      if (window.innerWidth <= 600) {
        ctrl.style.left = ''; ctrl.style.top = ''; ctrl.style.right = ''; ctrl.style.transform = '';
        ctrl.classList.remove('is-positioned');
        return;
      }
      var cards = main.querySelectorAll('section.card:not(.module-hidden)');
      var anchor = null;
      for (var i = 0; i < cards.length; i++) {
        var r = cards[i].getBoundingClientRect();
        if (r.width > 0 && r.height > 0) { anchor = r; break; }
      }
      var refRect = anchor || main.getBoundingClientRect();
      var bar = document.querySelector('.party-bar');
      var barBottom = bar ? bar.getBoundingClientRect().bottom : 64;
      var ctrlW = ctrl.offsetWidth || 42;
      var gap = 14;
      var left = Math.round(refRect.right + gap);
      var maxLeft = window.innerWidth - ctrlW - 10;
      if (left > maxLeft) left = maxLeft;
      ctrl.style.left = left + 'px';
      ctrl.style.right = 'auto';
      ctrl.style.transform = 'none';
      var minTop = Math.round(barBottom + 20);
      var desiredTop = Math.round(refRect.top + 16);
      var maxTop = Math.max(minTop, window.innerHeight - (ctrl.offsetHeight || 190) - 16);
      var top = Math.max(minTop, Math.min(maxTop, desiredTop));
      ctrl.style.top = top + 'px';
      ctrl.classList.add('is-positioned');
    }
    window.addEventListener('resize', placeFontCtrl);
    window.addEventListener('scroll', placeFontCtrl, { passive: true });
    window.addEventListener('font-resize', placeFontCtrl);
    window.addEventListener('mode-changed', function () { setTimeout(placeFontCtrl, 30); });
    window.addEventListener('theme-changed', function () { setTimeout(placeFontCtrl, 30); });
    placeFontCtrl();
    setTimeout(placeFontCtrl, 80);
    setTimeout(placeFontCtrl, 350);

    var jumpBackKey = null;
    var jumpInProgress = false;
    var backBtn = ctrl.querySelector('.font-ctrl-return');
    function updateJumpBack() {
      if (!backBtn) return;
      if (jumpBackKey) {
        backBtn.hidden = false;
        backBtn.title = '返回到「' + (moduleLabel(jumpBackKey) || jumpBackKey) + '」';
      } else {
        backBtn.hidden = true;
      }
    }
    window.addEventListener('module-changed', function () {
      if (jumpInProgress) return;
      if (jumpBackKey) { jumpBackKey = null; updateJumpBack(); }
    });
    ctrl.addEventListener('click', function (e) {
      var back = e.target.closest('.font-ctrl-return');
      if (back) {
        if (!jumpBackKey) return;
        var dest = jumpBackKey;
        jumpBackKey = null;
        jumpInProgress = true;
        applyFocusModule(dest, true);
        jumpInProgress = false;
        updateJumpBack();
        if (window.PartyUI && PartyUI.sound) PartyUI.sound.play('switch');
        return;
      }
      var jump = e.target.closest('.font-ctrl-jump');
      if (jump) {
        var target = jump.getAttribute('data-jump');
        if (target && target !== activeModule) {
          jumpBackKey = activeModule;
          jumpInProgress = true;
          applyFocusModule(target, true);
          jumpInProgress = false;
          updateJumpBack();
        }
        if (window.PartyUI && PartyUI.sound) PartyUI.sound.play('switch');
        return;
      }
      var b = e.target.closest('.font-ctrl-btn');
      if (!b) return;
      var d = Number(b.getAttribute('data-d')) || 1;
      scale = Math.round((scale + d * 0.1) * 10) / 10;
      scale = Math.max(0.8, Math.min(1.5, scale));
      try { localStorage.setItem(KEY, String(scale)); } catch (e2) { }
      apply();
      if (window.PartyUI && PartyUI.sound) PartyUI.sound.play('switch');
    });
  }

  window.PartyUI = {
    init: init,
    setTheme: setTheme,
    getTheme: function () { return currentTheme; },
    getPalette: function () { return PALETTES[currentTheme] || PALETTES.pop; },
    setMode: setMode,
    getMode: function () { return currentMode; },
    focusModule: applyFocusModule,
    updateMiniScorebar: updateMiniScorebar,
    sound: Sound,
    modal: Modal,
    refreshIcons: function () { syncThemeIcons(currentTheme); }
  };

  /* 尽早在脚本加载时设置 data-theme / data-mode，避免首屏闪烁 */
  document.documentElement.setAttribute('data-theme', currentTheme);
  document.documentElement.setAttribute('data-mode', currentMode);
})();
