/* ============================================================
   知识问答：完整长段落连续朗读，直到有人猜出文章名与作者
   题库在 js/data.js 的 quiz 数组（含 passage 与 highlights）
   - 完整展示连续长段落，并将标志性名句以高对比高亮标出
   - 可点击高亮开关切换是否标注标志句
   ============================================================ */
(function () {
  function create(scopedDocument) {
    var document = scopedDocument || window.document;
  var bank = (window.PARTY_DATA && window.PARTY_DATA.quiz) || [];
  var idx = 0;
  var revealed = false;
  var showHighlight = true;
  var started = false;      /* 初始蒙版：点击后才开始 */
  var paused = false;       /* 暂停逐字呈现 */
  var typed = 0;            /* 已显示的字符数 */
  var timer = null;
  var currentFull = '';
  var currentHl = [];
  var TYPE_SPEED = 60;      /* 逐字速度：每字毫秒数（越大越慢） */
  var SPEED_KEY = 'bday_quiz_speed';
  /* 极慢 / 很慢 / 慢 / 适中 / 快 / 很快 / 极快 —— 档位拉开差距，便于现场分辨 */
  var SPEED_VALUES = [240, 160, 105, 60, 35, 20, 10];
  var LEGACY_SPEED = { 90: 160, 70: 105, 50: 60, 30: 35, 15: 20 };
  var els = {};
  function readSpeed() {
    try {
      var v = parseInt(localStorage.getItem(SPEED_KEY), 10);
      if (SPEED_VALUES.indexOf(v) !== -1) return v;
      if (LEGACY_SPEED[v]) return LEGACY_SPEED[v];
      if (!isNaN(v)) {
        var best = 60, diff = Infinity;
        for (var i = 0; i < SPEED_VALUES.length; i++) {
          var d = Math.abs(SPEED_VALUES[i] - v);
          if (d < diff) { diff = d; best = SPEED_VALUES[i]; }
        }
        return best;
      }
    } catch (e) { /* 忽略 */ }
    return 60;
  }
  function saveSpeed(v) {
    try { localStorage.setItem(SPEED_KEY, String(v)); } catch (e) { /* 忽略 */ }
  }

  function playSfx(kind) {
    if (window.PartyUI && PartyUI.sound) PartyUI.sound.play(kind);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 将长文本中的标志性名句标为 <mark class="quote-mark">（精确无重叠切分） */
  function buildPassageHtml(text, highlights) {
    if (!showHighlight || !highlights || !highlights.length) {
      return esc(text);
    }
    var ranges = [];
    for (var i = 0; i < highlights.length; i++) {
      var h = highlights[i];
      if (!h) continue;
      var pos = text.indexOf(h);
      if (pos !== -1) {
        ranges.push({ start: pos, end: pos + h.length });
      }
    }
    if (!ranges.length) return esc(text);

    ranges.sort(function (a, b) { return a.start - b.start; });
    var merged = [];
    for (var j = 0; j < ranges.length; j++) {
      var cur = ranges[j];
      if (!merged.length || cur.start >= merged[merged.length - 1].end) {
        merged.push(cur);
      } else if (cur.end > merged[merged.length - 1].end) {
        merged[merged.length - 1].end = cur.end;
      }
    }

    var out = '';
    var cursor = 0;
    for (var k = 0; k < merged.length; k++) {
      var r = merged[k];
      if (r.start > cursor) {
        out += esc(text.slice(cursor, r.start));
      }
      out += '<mark class="quote-mark">' + esc(text.slice(r.start, r.end)) + '</mark>';
      cursor = r.end;
    }
    if (cursor < text.length) {
      out += esc(text.slice(cursor));
    }
    return out;
  }

  function stopTimer() {
    if (timer) { clearInterval(timer); timer = null; }
  }
  function paintTyped() {
    if (!els.quote) return;
    var prefix = currentFull.slice(0, typed);
    els.quote.innerHTML = '<div class="quote-passage">' + buildPassageHtml(prefix, currentHl) + '</div>';
  }
  function updatePauseBtn() {
    if (!els.pauseBtn) return;
    els.pauseBtn.textContent = paused ? '▶ 继续' : '⏸ 暂停';
    els.pauseBtn.disabled = !started || !currentFull.length || typed >= currentFull.length;
  }
  function startTyping() {
    stopTimer();
    if (!started || paused) { updatePauseBtn(); return; }
    if (typed >= currentFull.length) { updatePauseBtn(); return; }
    /* 开始一个新题时先显示第一个字，避免点击后长时间空白 */
    if (typed === 0 && currentFull.length) {
      typed = 1;
      paintTyped();
      if (typed >= currentFull.length) { updatePauseBtn(); return; }
    }
    updatePauseBtn();
    timer = setInterval(function () {
      if (!started || paused) return;
      if (typed >= currentFull.length) { stopTimer(); updatePauseBtn(); return; }
      typed++;
      paintTyped();
      if (typed >= currentFull.length) { stopTimer(); updatePauseBtn(); }
    }, TYPE_SPEED);
  }
  function togglePause() {
    if (!started || !currentFull.length || typed >= currentFull.length) return;
    paused = !paused;
    playSfx('switch');
    if (paused) { stopTimer(); updatePauseBtn(); }
    else startTyping();
  }
  function startQuiz() {
    if (started) return;
    started = true;
    paused = false;
    typed = 0;
    playSfx('reveal');
    render(true);
  }

  function init() {
    els.quote = document.getElementById('quiz-quote');
    els.counter = document.getElementById('quiz-counter');
    els.answer = document.getElementById('quiz-answer');
    els.source = document.getElementById('quiz-source');
    els.author = document.getElementById('quiz-author');
    els.revealBtn = document.getElementById('quiz-reveal');
    els.hlBtn = document.getElementById('quiz-toggle-hl');
    els.fontVal = document.getElementById('quiz-font-val');
    els.fontMinus = document.getElementById('quiz-font-minus');
    els.fontPlus = document.getElementById('quiz-font-plus');
    els.precover = document.getElementById('quiz-precover');
    els.pauseBtn = document.getElementById('quiz-pause');
    els.speedSel = document.getElementById('quiz-speed');
    TYPE_SPEED = readSpeed();
    if (els.speedSel) {
      els.speedSel.value = String(TYPE_SPEED);
      var onSpeedChange = function () {
        var v = parseInt(els.speedSel.value, 10);
        if (SPEED_VALUES.indexOf(v) === -1) v = 60;
        if (v === TYPE_SPEED) return; /* 原生 select 的 input + change 会连续触发，忽略重复 */
        TYPE_SPEED = v;
        saveSpeed(v);
        playSfx('switch');
        if (started && !paused) {
          /* 已经完整显示时改速度：重播当前题，方便现场直观看到新速度；显示中则仅按新节奏继续 */
          if (typed >= currentFull.length) { typed = 0; paintTyped(); }
          if (typed < currentFull.length) startTyping();
        }
      };
      els.speedSel.addEventListener('input', onSpeedChange);
      els.speedSel.addEventListener('change', onSpeedChange);
    }

    document.getElementById('quiz-prev').addEventListener('click', function () { go(-1); });
    document.getElementById('quiz-next').addEventListener('click', function () { go(1); });
    if (els.precover) els.precover.addEventListener('click', startQuiz);
    if (els.pauseBtn) els.pauseBtn.addEventListener('click', togglePause);
    els.revealBtn.addEventListener('click', function () {
      if (!started) return;
      revealed = !revealed;
      playSfx(revealed ? 'reveal' : 'switch');
      render(false);
    });
    if (els.hlBtn) {
      els.hlBtn.addEventListener('click', function () {
        showHighlight = !showHighlight;
        playSfx('switch');
        render(false);
      });
    }

    /* 正文字号调节（持久化到 bday_quiz_font） */
    if (els.fontMinus) {
      els.fontMinus.addEventListener('click', function () { applyFont((curSize || 22) - FONT_STEP, true); playSfx('switch'); });
    }
    if (els.fontPlus) {
      els.fontPlus.addEventListener('click', function () { applyFont((curSize || 22) + FONT_STEP, true); playSfx('switch'); });
    }

    render(true);

    /* 初始字号：优先用已保存值，否则读取当前渲染字号作为基准（不写死，自适配不同屏幕） */
    var stored = parseInt(readFont(), 10);
    if (!isNaN(stored)) {
      applyFont(stored, false);
    } else {
      var cs = parseFloat(getComputedStyle(els.quote).fontSize) || 22;
      curSize = Math.round(cs);
      if (els.fontVal) els.fontVal.textContent = curSize;
    }
  }

  var FONT_KEY = 'bday_quiz_font';
  var FONT_STEP = 2;
  var FONT_MIN = 14;
  var FONT_MAX = 40;
  var curSize = null;

  function readFont() {
    try { return localStorage.getItem(FONT_KEY); } catch (e) { return null; }
  }

  function applyFont(px, persist) {
    px = Math.max(FONT_MIN, Math.min(FONT_MAX, Math.round(px)));
    curSize = px;
    if (els.quote) els.quote.style.fontSize = px + 'px';
    if (els.fontVal) els.fontVal.textContent = px;
    if (persist) {
      try { localStorage.setItem(FONT_KEY, String(px)); } catch (e) { /* 忽略 */ }
    }
  }

  function go(d) {
    if (!bank.length) return;
    idx = (idx + d + bank.length) % bank.length;
    revealed = false;
    playSfx('switch');
    render(true);
  }

  function render(resetTyping) {
    stopTimer();
    if (!bank.length) {
      currentFull = '';
      currentHl = [];
      if (els.precover) els.precover.hidden = true;
      if (els.pauseBtn) { els.pauseBtn.disabled = true; els.pauseBtn.textContent = '⏸ 暂停'; }
      els.quote.textContent = '题库为空，请在 js/data.js 的 quiz 中添加题目';
      els.counter.textContent = '';
      els.answer.hidden = true;
      els.revealBtn.disabled = true;
      els.revealBtn.textContent = '揭晓答案';
      return;
    }
    var q = bank[idx];
    currentFull = q.passage || q.quote || '';
    currentHl = (q.highlights && q.highlights.length) ? q.highlights : (q.quote ? [q.quote] : []);

    els.counter.textContent = '第 ' + (idx + 1) + ' / ' + bank.length + ' 题';
    els.source.textContent = '《' + q.source + '》';
    els.author.textContent = '—— ' + q.author;

    if (els.hlBtn) {
      els.hlBtn.textContent = showHighlight ? '标志句高亮：开' : '标志句高亮：关';
      els.hlBtn.classList.toggle('is-on', showHighlight);
    }

    if (!started) {
      els.quote.innerHTML = '';
      if (els.precover) els.precover.hidden = false;
      if (els.pauseBtn) { els.pauseBtn.disabled = true; els.pauseBtn.textContent = '⏸ 暂停'; }
      els.answer.hidden = true;
      els.revealBtn.disabled = true;
      els.revealBtn.textContent = '揭晓答案';
      return;
    }
    if (els.precover) els.precover.hidden = true;
    els.revealBtn.disabled = false;

    if (resetTyping) {
      typed = 0;
      paused = false;
      els.quote.scrollTop = 0;
    }
    if (typed > currentFull.length) typed = currentFull.length;
    paintTyped();

    if (revealed) {
      els.answer.hidden = false;
      els.answer.style.animation = 'none';
      void els.answer.offsetWidth;
      els.answer.style.animation = '';
    } else {
      els.answer.hidden = true;
    }
    els.revealBtn.textContent = revealed ? '收起答案' : '揭晓答案';
    updatePauseBtn();
    if (!paused && typed < currentFull.length) startTyping();
  }

      return { init: init };
  }
  window.QuizGame = create(window.document);
  window.QuizGame.create = create;
})();
