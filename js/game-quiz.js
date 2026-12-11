/* ============================================================
   知识问答：完整长段落连续朗读，直到有人猜出文章名与作者
   题库在 js/data.js 的 quiz 数组（含 passage 与 highlights）
   - 完整展示连续长段落，并将标志性名句以高对比高亮标出
   - 可点击高亮开关切换是否标注标志句
   ============================================================ */
(function () {
  var bank = (window.PARTY_DATA && window.PARTY_DATA.quiz) || [];
  var idx = 0;
  var revealed = false;
  var showHighlight = true;
  var els = {};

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

  function init() {
    els.quote = document.getElementById('quiz-quote');
    els.counter = document.getElementById('quiz-counter');
    els.answer = document.getElementById('quiz-answer');
    els.source = document.getElementById('quiz-source');
    els.author = document.getElementById('quiz-author');
    els.revealBtn = document.getElementById('quiz-reveal');
    els.hlBtn = document.getElementById('quiz-toggle-hl');

    document.getElementById('quiz-prev').addEventListener('click', function () { go(-1); });
    document.getElementById('quiz-next').addEventListener('click', function () { go(1); });
    els.revealBtn.addEventListener('click', function () {
      revealed = !revealed;
      playSfx(revealed ? 'reveal' : 'switch');
      render();
    });
    if (els.hlBtn) {
      els.hlBtn.addEventListener('click', function () {
        showHighlight = !showHighlight;
        playSfx('switch');
        render();
      });
    }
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
      els.quote.textContent = '题库为空，请在 js/data.js 的 quiz 中添加题目';
      els.counter.textContent = '';
      els.revealBtn.disabled = true;
      return;
    }
    var q = bank[idx];
    var fullText = q.passage || q.quote || '';
    var hlList = (q.highlights && q.highlights.length) ? q.highlights : (q.quote ? [q.quote] : []);

    els.quote.innerHTML = '<div class="quote-passage">' + buildPassageHtml(fullText, hlList) + '</div>';
    els.quote.scrollTop = 0;
    els.counter.textContent = '第 ' + (idx + 1) + ' / ' + bank.length + ' 题';
    els.source.textContent = '《' + q.source + '》';
    els.author.textContent = '—— ' + q.author;

    if (els.hlBtn) {
      els.hlBtn.textContent = showHighlight ? '标志句高亮：开' : '标志句高亮：关';
      els.hlBtn.classList.toggle('is-on', showHighlight);
    }

    if (revealed) {
      els.answer.hidden = false;
      els.answer.style.animation = 'none';
      void els.answer.offsetWidth;
      els.answer.style.animation = '';
    } else {
      els.answer.hidden = true;
    }
    els.revealBtn.textContent = revealed ? '收起答案' : '揭晓答案';
  }

  window.QuizGame = { init: init };
})();
