/* ============================================================
   Logo 脑力挑战：哪个是正确的 LOGO（3 选 1）
   题库：js/data-logos.js（从 PPT 自动提取，120 题）
   升级：顶部题目进度条 + 大号 A/B/C 序号牌 + 复古斜角印章 + 音效联动
   ============================================================ */
(function () {
  var bank = window.LOGO_QUESTIONS || [];
  var idx = 0;
  var revealed = false;
  var els = {};
  var LETTERS = ['A', 'B', 'C', 'D'];

  function playSfx(kind) {
    if (window.PartyUI && PartyUI.sound) PartyUI.sound.play(kind);
  }

  function init() {
    els.prompt = document.getElementById('logo-prompt');
    els.options = document.getElementById('logo-options');
    els.counter = document.getElementById('logo-counter');
    els.cat = document.getElementById('logo-cat');
    els.reveal = document.getElementById('logo-reveal');
    els.jump = document.getElementById('logo-jump');
    els.progress = document.getElementById('logo-progress');

    document.getElementById('logo-prev').addEventListener('click', function () { go(-1); });
    document.getElementById('logo-next').addEventListener('click', function () { go(1); });
    els.reveal.addEventListener('click', function () {
      revealed = !revealed;
      playSfx(revealed ? 'reveal' : 'switch');
      render();
    });
    els.jump.addEventListener('change', function () {
      var n = parseInt(els.jump.value, 10);
      if (isNaN(n)) return;
      idx = Math.max(0, Math.min(bank.length - 1, n - 1));
      revealed = false;
      playSfx('switch');
      render();
    });

    render();
  }

  function go(d) {
    if (!bank.length) return;
    idx = (idx + d + bank.length) % bank.length;
    revealed = false;
    playSfx('switch');
    render();
  }

  function render() {
    if (!bank.length) {
      els.prompt.textContent = '题库为空：js/data-logos.js 未加载';
      els.options.innerHTML = '';
      els.counter.textContent = '第 0 / 0 题';
      els.reveal.disabled = true;
      if (els.progress) els.progress.style.width = '0%';
      return;
    }
    var q = bank[idx];
    els.prompt.innerHTML = '哪个是 <b>' + esc(q.brand) + '</b> 的正确 LOGO？';
    els.counter.textContent = '第 ' + (idx + 1) + ' / ' + bank.length + ' 题';
    els.cat.textContent = q.category || '品牌识别';
    els.jump.value = idx + 1;
    els.jump.max = bank.length;
    els.reveal.textContent = revealed ? '收起答案' : '揭晓答案';

    if (els.progress) {
      var pct = Math.round(((idx + 1) / bank.length) * 1000) / 10;
      els.progress.style.width = pct + '%';
    }

    els.options.innerHTML = q.options.map(function (src, i) {
      var isAnswer = revealed && i === q.answer;
      var cls = 'logo-option' + (isAnswer ? ' correct' : '') + (revealed && !isAnswer ? ' dim' : '');
      return '<div class="' + cls + '">'
        + '<span class="tile-letter">' + LETTERS[i] + '</span>'
        + '<div class="logo-tile">'
        + '<img src="' + src + '" alt="选项 ' + LETTERS[i] + '">'
        + (isAnswer ? '<div class="tile-check"><span class="answer-stamp">✔ 正确答案</span></div>' : '')
        + '</div>'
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
