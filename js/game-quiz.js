/* ============================================================
   知识问答：名句猜文章名与作者
   题库在 js/data.js 的 quiz 数组
   ============================================================ */
(function () {
  var bank = (window.PARTY_DATA && window.PARTY_DATA.quiz) || [];
  var idx = 0;
  var revealed = false;
  var els = {};

  function init() {
    els.quote = document.getElementById('quiz-quote');
    els.counter = document.getElementById('quiz-counter');
    els.answer = document.getElementById('quiz-answer');
    els.source = document.getElementById('quiz-source');
    els.author = document.getElementById('quiz-author');
    els.revealBtn = document.getElementById('quiz-reveal');
    document.getElementById('quiz-prev').addEventListener('click', function () { go(-1); });
    document.getElementById('quiz-next').addEventListener('click', function () { go(1); });
    els.revealBtn.addEventListener('click', function () {
      revealed = !revealed;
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
      els.quote.textContent = '题库为空，请在 js/data.js 的 quiz 中添加题目';
      els.counter.textContent = '';
      els.revealBtn.disabled = true;
      return;
    }
    var q = bank[idx];
    els.quote.textContent = '“' + q.quote + '”';
    els.counter.textContent = '第 ' + (idx + 1) + ' / ' + bank.length + ' 题';
    els.source.textContent = '《' + q.source + '》';
    els.author.textContent = '—— ' + q.author;
    els.answer.hidden = !revealed;
    els.revealBtn.textContent = revealed ? '🙈 收起答案' : '✨ 揭晓答案';
  }

  window.QuizGame = { init: init };
})();