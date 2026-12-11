/* ============================================================
   应用入口：模块初始化 / 卡片拖动排序 / 主题联动彩色纸屑礼花
   保留原有 localStorage 键名 ldlnd-order-v1
   ============================================================ */
(function () {
  var ORDER_KEY = 'ldlnd-order-v1';
  var DEFAULT_ORDER_VER_KEY = 'bday_ui_order_ver';
  var CURRENT_ORDER_VER = '3';
  var main = document.getElementById('main-sections');
  var draggingSec = null;

  /* ---------- 拖动排序（全览模式下按住卡片左上角把手） ---------- */
  function initSort() {
    var sections = Array.prototype.slice.call(main.querySelectorAll('section.sortable'));

    /* 恢复上次保存的顺序；若上次保存的是旧版默认顺序，则平滑迁移到新版默认（队伍与计分在排行榜上方） */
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

      handle.addEventListener('mousedown', function (e) {
        if (window.PartyUI && PartyUI.getMode && PartyUI.getMode() === 'focus') return;
        e.preventDefault();
        sec.setAttribute('draggable', 'true');
      });
      handle.addEventListener('mouseup', function () {
        if (!draggingSec) sec.removeAttribute('draggable');
      });
      sec.addEventListener('dragstart', function (e) {
        draggingSec = sec;
        sec.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', sec.dataset.key); } catch (err) { /* IE 兼容 */ }
      });
      sec.addEventListener('dragend', function () {
        sec.removeAttribute('draggable');
        sec.classList.remove('dragging');
        draggingSec = null;
        saveOrder();
      });
    });

    main.addEventListener('dragover', function (e) {
      if (!draggingSec) return;
      e.preventDefault();
      var target = e.target.closest ? e.target.closest('section.sortable') : null;
      if (!target || target === draggingSec) return;
      var rect = target.getBoundingClientRect();
      var after = (e.clientY - rect.top) > rect.height / 2;
      main.insertBefore(draggingSec, after ? target.nextSibling : target);
    });
    main.addEventListener('drop', function (e) { e.preventDefault(); });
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
