/* ============================================================
   应用入口：模块初始化 / 卡片拖动排序 / 主题联动彩色纸屑礼花
   保留原有 localStorage 键名 ldlnd-order-v1
   ============================================================ */
(function () {
  var ORDER_KEY = 'ldlnd-order-v1';
  var DEFAULT_ORDER_VER_KEY = 'bday_ui_order_ver';
  var CURRENT_ORDER_VER = '3';
  var main = document.getElementById('main-sections');
  var reorderSec = null;

  /* ---------- 拖动排序（全览模式下按住卡片左上角把手，指针驱动） ---------- */
  function initSort() {
    var sections = Array.prototype.slice.call(main.querySelectorAll('section.sortable'));

    /* 恢复上次保存的顺序；新增/删除模块时保留已有模块顺序，新增模块按默认位置插入 */
    try {
      var saved = JSON.parse(localStorage.getItem(ORDER_KEY) || 'null');
      var currentKeys = sections.map(function (s) { return s.dataset.key; });
      if (Array.isArray(saved) && saved.length) {
        var seen = {};
        var ordered = [];
        saved.forEach(function (k) {
          if (currentKeys.indexOf(k) !== -1 && !seen[k]) { seen[k] = true; ordered.push(k); }
        });
        currentKeys.forEach(function (k, idx) {
          if (seen[k]) return;
          var insertAfter = null, insertBefore = null;
          for (var j = idx - 1; j >= 0; j--) if (seen[currentKeys[j]]) { insertAfter = currentKeys[j]; break; }
          if (insertAfter) ordered.splice(ordered.indexOf(insertAfter) + 1, 0, k);
          else {
            for (var j2 = idx + 1; j2 < currentKeys.length; j2++) if (seen[currentKeys[j2]]) { insertBefore = currentKeys[j2]; break; }
            if (insertBefore) ordered.splice(ordered.indexOf(insertBefore), 0, k);
            else ordered.push(k);
          }
          seen[k] = true;
        });
        ordered.forEach(function (key) {
          var sec = main.querySelector('section[data-key="' + key + '"]');
          if (sec) main.appendChild(sec);
        });
        saveOrder();
      } else {
        localStorage.setItem(DEFAULT_ORDER_VER_KEY, CURRENT_ORDER_VER);
      }
    } catch (e) { /* 忽略 */ }

    bindSortHandles();
  }

  /* 为尚未绑定的卡片把手绑定拖拽（新加的模块副本会走这里补绑） */
  function bindSortHandles() {
    var sections = Array.prototype.slice.call(main.querySelectorAll('section.sortable'));
    sections.forEach(function (sec) {
      if (sec.dataset.sortBound === '1') return;
      var handle = sec.querySelector('.drag-handle');
      if (!handle) return;
      sec.dataset.sortBound = '1';
      handle.addEventListener('pointerdown', function (e) {
        if (window.PartyUI && PartyUI.getMode && PartyUI.getMode() === 'focus') return;
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        startReorder(sec, handle, e);
      });
    });
  }

  function isSortable(el) {
    return el && el.classList && el.classList.contains('sortable');
  }
  function prevSortable(el) {
    var p = el.previousElementSibling;
    while (p && !isSortable(p)) p = p.previousElementSibling;
    return p;
  }
  function nextSortable(el) {
    var n = el.nextElementSibling;
    while (n && !isSortable(n)) n = n.nextElementSibling;
    return n;
  }

  /* 拖拽：抬起真实卡片跟随指针，原位留下「虚空占位」，松手后卡片落入占位处。
     占位按「指针移动距离」逐格换位（约 SWAP_DIST 像素换一格）：卡片很高也只需轻推即可挪动，
     且不受卡片高度影响、不会来回抖动。 */
  var SWAP_DIST = 72;        /* 每推动约 72px，虚空占位跨过相邻卡片换一格 */
  var dragGhost = null;
  var dragPlaceholder = null;

  function startReorder(sec, handle, e) {
    if (dragGhost) return;
    var rect = sec.getBoundingClientRect();
    var grabX = e.clientX - rect.left;
    var grabY = e.clientY - rect.top;
    var cardW = rect.width;
    var cardH = rect.height;

    document.body.classList.add('is-sorting');
    handle.classList.add('is-grabbing');
    reorderSec = sec;

    /* 虚空占位：先占住卡片原来的位置与高度 */
    var ph = document.createElement('div');
    ph.className = 'card-placeholder';
    ph.style.height = cardH + 'px';
    ph.innerHTML = '<span class="card-placeholder-label">放到这里</span>';
    main.insertBefore(ph, sec);
    dragPlaceholder = ph;

    /* 把真实卡片抬到 body，fixed 跟随指针 */
    document.body.appendChild(sec);
    sec.classList.add('reordering');
    sec.style.position = 'fixed';
    sec.style.width = cardW + 'px';
    sec.style.left = rect.left + 'px';
    sec.style.top = rect.top + 'px';
    sec.style.margin = '0';
    sec.style.zIndex = '1500';
    sec.style.boxSizing = 'border-box';
    dragGhost = sec;

    var finished = false;
    var lastY = null;
    var accum = 0;

    function movePhUp() {
      var prev = prevSortable(ph);
      if (prev) { main.insertBefore(ph, prev); return true; }
      return false;
    }
    function movePhDown() {
      var next = nextSortable(ph);
      if (next) { main.insertBefore(next, ph); return true; }
      return false;
    }

    function autoScroll(y) {
      var edge = 90;
      var speed = 0;
      if (y < edge) speed = -Math.round((edge - y) / 6);
      else if (y > window.innerHeight - edge) speed = Math.round((y - (window.innerHeight - edge)) / 6);
      if (speed) window.scrollBy(0, speed);
    }

    function onMove(ev) {
      if (finished) return;
      sec.style.left = (ev.clientX - grabX) + 'px';
      sec.style.top = (ev.clientY - grabY) + 'px';

      /* 按指针移动距离逐格推动虚空占位（稳定、与卡片高度无关） */
      if (lastY === null) {
        lastY = ev.clientY;
      } else {
        accum += ev.clientY - lastY;
        lastY = ev.clientY;
        var guard = 0;
        while (accum <= -SWAP_DIST && guard++ < 40) {
          if (movePhUp()) accum += SWAP_DIST; else { accum = 0; break; }
        }
        guard = 0;
        while (accum >= SWAP_DIST && guard++ < 40) {
          if (movePhDown()) accum -= SWAP_DIST; else { accum = 0; break; }
        }
      }
      autoScroll(ev.clientY);
    }

    function finish() {
      finished = true;
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', finish, true);
      document.body.classList.remove('is-sorting');
      handle.classList.remove('is-grabbing');
      sec.classList.remove('reordering');
      sec.style.position = '';
      sec.style.width = '';
      sec.style.left = '';
      sec.style.top = '';
      sec.style.margin = '';
      sec.style.zIndex = '';
      sec.style.boxSizing = '';
      /* 落入占位处 */
      if (ph.parentNode) main.insertBefore(sec, ph); else main.appendChild(sec);
      if (ph.parentNode) ph.parentNode.removeChild(ph);
      dragGhost = null;
      dragPlaceholder = null;
      reorderSec = null;
      saveOrder();
    }

    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', finish, true);
  }

  function saveOrder() {
    var order = Array.prototype.map.call(
      main.querySelectorAll('section.sortable'),
      function (s) { return s.dataset.key; }
    );
    try {
      localStorage.setItem(ORDER_KEY, JSON.stringify(order));
      localStorage.setItem(DEFAULT_ORDER_VER_KEY, CURRENT_ORDER_VER);
    } catch (e) { /* 忽略 */ }
    /* 导航胶囊顺序跟随卡片顺序（含拖拽后的即时同步） */
    if (window.ModuleInstances && ModuleInstances.syncNav) ModuleInstances.syncNav();
  }

  /* ---------- 全屏彩色纸屑礼花（颜色随当前主题调色板变化） ---------- */
  function confetti(n) {
    n = n || 80;
    var palette = (window.PartyUI && PartyUI.getPalette && PartyUI.getPalette())
      || ['#FF4D5A', '#FFD13B', '#2D8CFF', '#1EC9A8', '#8B5CF6'];
    for (var i = 0; i < n; i++) {
      (function () {
        var piece = document.createElement('span');
        var isCircle = Math.random() < 0.28;
        var w = isCircle ? (8 + Math.random() * 6) : (7 + Math.random() * 8);
        var h = isCircle ? w : (11 + Math.random() * 12);
        var drift = ((Math.random() - 0.5) * 180).toFixed(0) + 'px';
        piece.className = 'confetti' + (isCircle ? ' is-circle' : '');
        piece.style.left = (Math.random() * 100) + 'vw';
        piece.style.width = w + 'px';
        piece.style.height = h + 'px';
        piece.style.backgroundColor = palette[Math.floor(Math.random() * palette.length)];
        piece.style.setProperty('--drift', drift);
        piece.style.animationDuration = (1.7 + Math.random() * 1.9) + 's';
        piece.style.animationDelay = (Math.random() * 0.45) + 's';
        document.body.appendChild(piece);
        setTimeout(function () { piece.remove(); }, 4300);
      })();
    }
  }

  window.App = { confetti: confetti, rebindSort: bindSortHandles };

  /* ---------- 启动 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    if (window.ModuleInstances && ModuleInstances.boot) ModuleInstances.boot();
    if (window.PartyUI && PartyUI.init) PartyUI.init();
    Players.init();
    LogoGame.init();
    if (window.FlowTitle && FlowTitle.init) FlowTitle.init();
    QuizGame.init();
    PuzzleGame.init();
    SpeedDrawGame.init();
    if (window.KoreanGame && KoreanGame.init) KoreanGame.init();
    if (window.MiniGame && MiniGame.init) MiniGame.init();
    if (window.CelebrityGame && CelebrityGame.init) CelebrityGame.init();
    if (window.ModuleInstances && ModuleInstances.initClones) ModuleInstances.initClones();
    if (window.SpyPanel && SpyPanel.init) SpyPanel.init();
    initSort();
    if (window.PartyUI && PartyUI.updateMiniScorebar) PartyUI.updateMiniScorebar();
  });
})();
