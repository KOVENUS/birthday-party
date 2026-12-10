/* ============================================================
   应用入口：模块初始化 / 卡片拖动排序 / 彩带庆祝
   ============================================================ */
(function () {
  var ORDER_KEY = 'ldlnd-order-v1';
  var main = document.getElementById('main-sections');
  var draggingSec = null;

  /* ---------- 拖动排序（按住卡片左上角 ⠿） ---------- */
  function initSort() {
    var sections = Array.prototype.slice.call(main.querySelectorAll('section.sortable'));

    /* 恢复上次保存的顺序 */
    try {
      var saved = JSON.parse(localStorage.getItem(ORDER_KEY) || 'null');
      if (saved && saved.length) {
        saved.forEach(function (key) {
          var sec = main.querySelector('section[data-key="' + key + '"]');
          if (sec) main.appendChild(sec);
        });
      }
    } catch (e) { /* 忽略 */ }

    sections.forEach(function (sec) {
      var handle = sec.querySelector('.drag-handle');
      if (!handle) return;

      handle.addEventListener('mousedown', function (e) {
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

  /* ---------- 彩带庆祝 ---------- */
  function confetti(n) {
    n = n || 60;
    var emojis = ['🎉', '🎊', '✨', '🎈', '⭐', '🎂', '💖'];
    for (var i = 0; i < n; i++) {
      (function () {
        var s = document.createElement('span');
        s.className = 'confetti';
        s.textContent = emojis[Math.floor(Math.random() * emojis.length)];
        s.style.left = (Math.random() * 100) + 'vw';
        s.style.fontSize = (16 + Math.random() * 26) + 'px';
        s.style.animationDuration = (1.8 + Math.random() * 1.8) + 's';
        s.style.animationDelay = (Math.random() * 0.4) + 's';
        document.body.appendChild(s);
        setTimeout(function () { s.remove(); }, 4200);
      })();
    }
  }

  window.App = { confetti: confetti };

  /* ---------- 启动 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    Players.init();
    LogoGame.init();
    QuizGame.init();
    PuzzleGame.init();
    SpeedDrawGame.init();
    initSort();
  });
})();