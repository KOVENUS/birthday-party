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

    /* 恢复上次保存的顺序；若上次保存的是旧版默认顺序，则平滑迁移到新版默认 */
    try {
      var saved = JSON.parse(localStorage.getItem(ORDER_KEY) || 'null');
      var orderVer = localStorage.getItem(DEFAULT_ORDER_VER_KEY);
      var legacyDefaults = [
        'logo,quiz,puzzle,speeddraw,players,leaderboard',
        'logo,quiz,speeddraw,players,puzzle,leaderboard'
      ];
      if (saved && saved.length) {
        if (orderVer !== CURRENT_ORDER_VER && legacyDefaults.indexOf(saved.join(',')) !== -1) {
          localStorage.removeItem(ORDER_KEY);
          localStorage.setItem(DEFAULT_ORDER_VER_KEY, CURRENT_ORDER_VER);
        } else {
          saved.forEach(function (key) {
            var sec = main.querySelector('section[data-key="' + key + '"]');
            if (sec) main.appendChild(sec);
          });
        }
      } else {
        localStorage.setItem(DEFAULT_ORDER_VER_KEY, CURRENT_ORDER_VER);
      }
    } catch (e) { /* 忽略 */ }

    sections.forEach(function (sec) {
      var handle = sec.querySelector('.drag-handle');
      if (!handle) return;
      handle.addEventListener('pointerdown', function (e) {
        if (window.PartyUI && PartyUI.getMode && PartyUI.getMode() === 'focus') return;
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        startReorder(sec, handle);
      });
    });
  }

  function getSortableSections() {
    return Array.prototype.slice.call(main.querySelectorAll('section.sortable'));
  }

  function isSortable(el) {
    return el && el.classList && el.classList.contains('sortable');
  }

  /* 与上一块交换（把卡片挪上一格） */
  function swapPrev(sec) {
    var p = sec.previousElementSibling;
    while (p && !isSortable(p)) p = p.previousElementSibling;
    if (p) { main.insertBefore(sec, p); return true; }
    return false;
  }

  /* 与下一块交换（把卡片挪下一格） */
  function swapNext(sec) {
    var n = sec.nextElementSibling;
    while (n && !isSortable(n)) n = n.nextElementSibling;
    if (n) { main.insertBefore(n, sec); return true; }
    return false;
  }

  /* 以「指针移动距离」为单位逐格换位：拖动很少即可换一格，反馈明显，且不受卡片高度影响 */
  var SWAP_DIST = 46;        /* 每移动约 46px 换一格（卡片很高也只需轻推） */

  function pulseCard(sec) {
    sec.classList.remove('reorder-pulse');
    void sec.offsetWidth;
    sec.classList.add('reorder-pulse');
    setTimeout(function () { sec.classList.remove('reorder-pulse'); }, 240);
  }

  function startReorder(sec, handle) {
    reorderSec = sec;
    document.body.classList.add('is-sorting');
    sec.classList.add('reordering');
    handle.classList.add('is-grabbing');

    var startY = null;
    var accum = 0;
    var finished = false;

    function onMove(ev) {
      if (finished) return;
      if (startY === null) { startY = ev.clientY; return; }
      var dy = ev.clientY - startY;
      startY = ev.clientY;
      accum += dy;

      var moved = false;
      var guard = 0;
      while (accum <= -SWAP_DIST && guard++ < 40) {
        if (swapPrev(sec)) { accum += SWAP_DIST; moved = true; }
        else { accum = 0; break; }
      }
      guard = 0;
      while (accum >= SWAP_DIST && guard++ < 40) {
        if (swapNext(sec)) { accum -= SWAP_DIST; moved = true; }
        else { accum = 0; break; }
      }
      if (moved) pulseCard(sec);
      autoScroll(ev.clientY);
    }

    function autoScroll(y) {
      var edge = 90;
      var speed = 0;
      if (y < edge) speed = -Math.round((edge - y) / 6);
      else if (y > window.innerHeight - edge) speed = Math.round((y - (window.innerHeight - edge)) / 6);
      if (speed) window.scrollBy(0, speed);
    }

    function finish() {
      finished = true;
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', finish, true);
      document.body.classList.remove('is-sorting');
      sec.classList.remove('reordering');
      sec.classList.remove('reorder-pulse');
      handle.classList.remove('is-grabbing');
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
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(order)); } catch (e) { /* 忽略 */ }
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

  window.App = { confetti: confetti };

  /* ---------- 启动 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    if (window.PartyUI && PartyUI.init) PartyUI.init();
    Players.init();
    LogoGame.init();
    QuizGame.init();
    PuzzleGame.init();
    SpeedDrawGame.init();
    initSort();
    if (window.PartyUI && PartyUI.updateMiniScorebar) PartyUI.updateMiniScorebar();
  });
})();
