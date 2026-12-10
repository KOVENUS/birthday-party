/* ============================================================
   Logo 脑力挑战：哪个是正确的 LOGO（3 选 1）
   题库：js/data-logos.js（从 PPT 自动提取，120 题）
   揭晓：正确选项盖绿勾 + 高亮
   ============================================================ */
(function () {
  var bank = window.LOGO_QUESTIONS || [];
  var idx = 0;
  var revealed = false;
  var els = {};
  var LETTERS = ['A', 'B', 'C', 'D'];

  function init() {
    els.prompt = document.getElementById('logo-prompt');
    els.options = document.getElementById('logo-options');
    els.counter = document.getElementById('logo-counter');
    els.cat = document.getElementById('logo-cat');
    els.reveal = document.getElementById('logo-reveal');
    els.jump = document.getElementById('logo-jump');

    document.getElementById('logo-prev').addEventListener('click', function () { go(-1); });
    document.getElementById('logo-next').addEventListener('click', function () { go(1); });
    els.reveal.addEventListener('click', function () {
      revealed = !revealed;
      render();
    });
    els.jump.addEventListener('change', function () {
      var n = parseInt(els.jump.value, 10);
      if (isNaN(n)) return;
      idx = Math.max(0, Math.min(bank.length - 1, n - 1));
      revealed = false;
      render();
    });

    render();
  }

  function go(d) {
    if (!bank.length) return;
    idx = (idx + d + bank.length) % bank.length;
    revealed = false;
    render();
  }

  function render() {
    if (!bank.length) {
      els.prompt.textContent = '题库为空：js/data-logos.js 未加载';
      els.options.innerHTML = '';
      els.counter.textContent = '第 0 / 0 题';
      els.reveal.disabled = true;
      return;
    }
    var q = bank[idx];
    els.prompt.innerHTML = '哪个是 <b>' + esc(q.brand) + '</b> 的正确 LOGO？';
    els.counter.textContent = '第 ' + (idx + 1) + ' / ' + bank.length + ' 题';
    els.cat.textContent = q.category || '';
    els.jump.value = idx + 1;
    els.reveal.textContent = revealed ? '🙈 收起答案' : '✨ 揭晓答案';

    els.options.innerHTML = q.options.map(function (src, i) {
      var isAnswer = revealed && i === q.answer;
      var cls = 'logo-option' + (isAnswer ? ' correct' : '') + (revealed && !isAnswer ? ' dim' : '');
      return '<div class="' + cls + '">'
        + '<div class="logo-tile">'
        + '<img src="' + src + '" alt="选项 ' + LETTERS[i] + '">'
        + (isAnswer ? '<div class="tile-check"><img src="assets/logos/check.png" alt="正确"></div>' : '')
        + '</div>'
        + '<span class="tile-letter">' + LETTERS[i] + '</span>'
        + '</div>';
    }).join('');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  window.LogoGame = { init: init };
})();