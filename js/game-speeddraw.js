/* ============================================================
   画图速记：词语轮播（每 X 秒闪一个词）→ 随机出题（舞台展示 + 卡牌翻面）
   - 可「隐藏题板」：保留完整题板网格，每张词语卡翻面为符合主题风格的卡背（仅露出序号与神秘纹样）
   - 随机出题：在当前词库内不重复；点「显示答案」时，提词舞台直接大字显示答案（不保留「第几个是什么」提纲），
     同时题板上对应的那一张卡背自动翻转露出词语，直观标记该题已揭晓
   词库在 js/data.js 的 wordBank；支持改词（✎）与词库替换（⇄）
   ============================================================ */
(function () {
  function create(scopedDocument) {
    var document = scopedDocument || window.document;
  var bank = (window.PARTY_DATA && window.PARTY_DATA.wordBank) || [];
  var state = {
    words: [],
    prevWords: [],
    playing: false,
    idx: -1,
    timer: null,
    question: null,    // { pos, shown }
    asked: {},         // 当前轮已抽过的题目索引（保证不重复）
    revealedSet: {},   // 当前轮已在题板上翻开揭晓的题目索引
    gridHidden: false  // 是否盖住题板（翻至卡背）
  };
  var els = {};

  function playSfx(kind) {
    if (window.PartyUI && PartyUI.sound) PartyUI.sound.play(kind);
  }
  function showAlert(msg, opts) {
    if (window.PartyUI && PartyUI.modal) return PartyUI.modal.alert(msg, opts);
    return Promise.resolve(true);
  }
  function showPrompt(msg, defVal, opts) {
    if (window.PartyUI && PartyUI.modal) return PartyUI.modal.prompt(msg, defVal, opts);
    return Promise.resolve(null);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function init() {
    els.count = document.getElementById('sd-count');
    els.interval = document.getElementById('sd-interval');
    els.grid = document.getElementById('sd-grid');
    els.stageWord = document.getElementById('sd-stage-word');
    els.bar = document.getElementById('sd-bar');
    els.start = document.getElementById('sd-start');
    els.pauseBtn = document.getElementById('sd-pause');
    els.resetBtn = document.getElementById('sd-reset');
    els.regen = document.getElementById('sd-regen');
    els.questionBtn = document.getElementById('sd-question');
    els.showAnswer = document.getElementById('sd-show-answer');
    els.toggleGrid = document.getElementById('sd-toggle-grid');

    /* 计分：左右两队玩家可选，选中后 +1/-1；另有全体 +1 */
    els.scoreRoot = document.getElementById('sd-score');
    els.teamL = document.getElementById('sd-teamL-players');
    els.teamR = document.getElementById('sd-teamR-players');
    els.teamLName = document.getElementById('sd-teamL-name');
    els.teamRName = document.getElementById('sd-teamR-name');
    if (els.scoreRoot) {
      els.scoreRoot.addEventListener('click', function (e) {
        var pchip = e.target.closest('.sd-player');
        if (pchip) {
          var side = pchip.getAttribute('data-side');
          var box = side === 'L' ? els.teamL : els.teamR;
          var chips = box ? box.querySelectorAll('.sd-player') : [];
          for (var i = 0; i < chips.length; i++) chips[i].classList.remove('is-sel');
          pchip.classList.add('is-sel');
          playSfx('switch');
          return;
        }
        var d = e.target.closest('.js-sd-delta');
        if (d) { scoreSelected(d.getAttribute('data-side'), parseInt(d.getAttribute('data-delta'), 10) || 1); return; }
        var t = e.target.closest('.js-sd-team');
        if (t) { scoreTeam(parseInt(t.getAttribute('data-team'), 10) || 0, 1); return; }
      });
    }
    renderScorePanels();
    setTimeout(renderScorePanels, 600);

    els.start.addEventListener('click', start);
    els.pauseBtn.addEventListener('click', pause);
    els.resetBtn.addEventListener('click', resetAll);
    els.regen.addEventListener('click', function () { playSfx('switch'); fillGrid(true); });
    els.questionBtn.addEventListener('click', askQuestion);
    els.showAnswer.addEventListener('click', toggleAnswer);
    els.grid.addEventListener('click', onGridClick);
    if (els.toggleGrid) els.toggleGrid.addEventListener('click', toggleGrid);

    fillGrid(false);
  }

  /* ---------- 配置读取 ---------- */
  function getCount() {
    var n = parseInt(els.count.value, 10);
    if (isNaN(n)) n = 16;
    n = Math.max(4, Math.min(24, n));
    els.count.value = n;
    return n;
  }

  function getInterval() {
    var s = parseFloat(els.interval.value);
    if (isNaN(s)) s = 2;
    s = Math.max(0.5, Math.min(10, s));
    els.interval.value = s;
    return s;
  }

  function pickWords(n, exclude) {
    var pool = bank.filter(function (w) { return exclude.indexOf(w) === -1; });
    shuffle(pool);
    return pool.slice(0, Math.min(n, pool.length));
  }

  function stopTimers() {
    if (state.timer) { clearTimeout(state.timer); state.timer = null; }
  }

  /* ---------- 生成 / 清空 ---------- */
  function clearQuestion() {
    state.question = null;
    if (els.showAnswer) els.showAnswer.hidden = true;
  }

  function fillGrid(isRegen) {
    stopTimers();
    var exclude = isRegen ? state.prevWords.concat(state.words) : [];
    var old = state.words.slice();
    state.words = pickWords(getCount(), exclude);
    state.prevWords = old;
    state.playing = false;
    state.idx = -1;
    state.asked = {};
    state.revealedSet = {};
    clearQuestion();
    els.start.textContent = '▶ 开始轮播';
    els.start.disabled = false;
    els.pauseBtn.disabled = true;
    renderGrid();
    setStageIdle('点「开始轮播」逐词闪现');
  }

  function resetAll() {
    stopTimers();
    playSfx('switch');
    state.prevWords = state.words.slice();
    state.words = [];
    state.playing = false;
    state.idx = -1;
    state.asked = {};
    state.revealedSet = {};
    clearQuestion();
    els.start.textContent = '▶ 开始轮播';
    els.start.disabled = false;
    els.pauseBtn.disabled = true;
    renderGrid();
    setStageIdle('格子已清空，点「换一批词」填充');
  }

  /* ---------- 渲染（支持卡背盖住 + 单卡翻开揭晓） ---------- */
  function renderGrid() {
    var n = state.words.length || getCount();
    els.grid.innerHTML = '';
    for (var i = 0; i < n; i++) {
      var word = state.words[i] || '';
      var isCovered = !!(word && state.gridHidden && !state.revealedSet[i]);
      var isRevealed = !!(word && state.revealedSet[i]);
      var isCurrentQ = !!(state.question && state.question.pos === i);

      var cls = 'word-slot'
        + (i === state.idx ? ' active' : '')
        + (word ? '' : ' empty')
        + (isCovered ? ' is-covered' : '')
        + (isRevealed ? ' is-revealed' : '')
        + (isCurrentQ ? ' is-focus-q' : '');

      var slot = document.createElement('div');
      slot.className = cls;
      slot.dataset.i = i;

      var mini = word
        ? '<span class="mini-actions">'
          + '<button class="mini-btn js-edit" title="修改这个词">✎</button>'
          + '<button class="mini-btn js-replace" title="从词库随机替换">⇄</button>'
          + '</span>'
        : '';

      var backHtml = word
        ? '<span class="slot-back" aria-hidden="true">'
          + '<span class="slot-back-num">#' + (i + 1) + '</span>'
          + '<span class="slot-back-mark">?</span>'
          + '</span>'
        : '';

      slot.innerHTML = '<span class="idx">' + (i + 1) + '</span>'
        + '<span class="w">' + (word ? esc(word) : '') + '</span>'
        + mini
        + backHtml;
      els.grid.appendChild(slot);
    }
  }

  function renderActiveSlot() {
    var slots = els.grid.querySelectorAll('.word-slot');
    for (var i = 0; i < slots.length; i++) {
      slots[i].classList.toggle('active', i === state.idx);
    }
  }

  function setStageIdle(text) {
    els.stageWord.textContent = text;
    els.stageWord.classList.add('idle');
    els.stageWord.classList.remove('flash');
    els.stageWord.classList.remove('question');
    els.bar.style.transition = 'none';
    els.bar.style.width = '0%';
  }

  /* ---------- 盖住 / 显示题板（卡背遮盖，不收起网格） ---------- */
  function toggleGrid() {
    state.gridHidden = !state.gridHidden;
    if (state.gridHidden) {
      /* 重新盖住题板时，全部未翻开卡扣回背面；保留当前已展示的那道题可单独翻开 */
      state.revealedSet = {};
      if (state.question && state.question.shown) {
        state.revealedSet[state.question.pos] = true;
      }
    }
    if (els.toggleGrid) els.toggleGrid.textContent = state.gridHidden ? '显示题板' : '隐藏题板';
    renderGrid();
    playSfx('switch');
  }

  /* ---------- 轮播 ---------- */
  function start() {
    if (state.playing) return;
    if (!state.words.length) fillGrid(false);
    if (state.idx >= state.words.length - 1) state.idx = -1;
    clearQuestion();
    state.playing = true;
    els.start.disabled = true;
    els.pauseBtn.disabled = false;
    els.pauseBtn.textContent = '⏸ 暂停';
    renderGrid();
    nextStep();
  }

  function nextStep() {
    if (!state.playing) return;
    state.idx++;
    if (state.idx >= state.words.length) {
      finishRound();
      return;
    }
    var dur = getInterval() * 1000;
    renderActiveSlot();
    playSfx('tick');
    els.stageWord.textContent = state.words[state.idx];
    els.stageWord.classList.remove('idle');
    els.stageWord.classList.remove('question');
    els.stageWord.classList.remove('flash');
    void els.stageWord.offsetWidth;
    els.stageWord.classList.add('flash');
    els.bar.style.transition = 'none';
    els.bar.style.width = '0%';
    void els.bar.offsetWidth;
    els.bar.style.transition = 'width ' + dur + 'ms linear';
    els.bar.style.width = '100%';
    state.timer = setTimeout(nextStep, dur);
  }

  function pause() {
    if (!state.playing) return;
    state.playing = false;
    stopTimers();
    playSfx('switch');
    els.start.disabled = false;
    els.start.textContent = '▶ 继续轮播';
    els.pauseBtn.disabled = true;
  }

  function finishRound() {
    state.playing = false;
    stopTimers();
    playSfx('reveal');
    els.start.disabled = false;
    els.start.textContent = '▶ 重新轮播';
    els.pauseBtn.disabled = true;
    els.bar.style.transition = 'none';
    els.bar.style.width = '100%';
    setTimeout(function () { els.bar.style.width = '0%'; }, 600);
    var slots = els.grid.querySelectorAll('.word-slot');
    for (var i = 0; i < slots.length; i++) slots[i].classList.remove('active');
    state.idx = -1;
    els.stageWord.textContent = '轮播结束，点「随机出题」开始提问';
    els.stageWord.classList.add('idle');
  }

  /* ---------- 出题（舞台上展示，当前词库内不重复） ---------- */
  function askQuestion() {
    if (!state.words.length) {
      showAlert('当前题板还是空的，先点「换一批词」把词填满再出题吧！', { title: '先填充词语', icon: 'speeddraw' });
      return;
    }
    if (state.playing) pause();

    var remaining = [];
    for (var i = 0; i < state.words.length; i++) {
      if (!state.asked[i]) remaining.push(i);
    }
    if (!remaining.length) {
      state.asked = {};
      state.revealedSet = {};
      for (var k = 0; k < state.words.length; k++) remaining.push(k);
    }
    var pos = remaining[Math.floor(Math.random() * remaining.length)];
    state.asked[pos] = true;
    state.question = { pos: pos, shown: false };
    playSfx('switch');
    renderQuestion();
    renderGrid();
  }

  function renderQuestion() {
    var q = state.question;
    if (!q) {
      els.showAnswer.hidden = true;
      return;
    }
    els.stageWord.classList.remove('idle');
    els.stageWord.classList.remove('flash');
    els.stageWord.classList.add('question');
    if (q.shown) {
      /* 展示答案时：直接大字展示答案本身，不再保留「第几个是什么」提纲 */
      els.stageWord.innerHTML = '<span class="q-answer">' + esc(state.words[q.pos]) + '</span>';
    } else {
      els.stageWord.innerHTML = '<span class="q-ask">第 ' + (q.pos + 1) + ' 个是什么？</span>';
    }
    els.showAnswer.hidden = false;
    els.showAnswer.textContent = q.shown ? '隐藏答案' : '显示答案';
    els.bar.style.transition = 'none';
    els.bar.style.width = '0%';
  }

  function toggleAnswer() {
    if (!state.question) return;
    state.question.shown = !state.question.shown;
    if (state.question.shown) {
      /* 揭晓答案：把对应题目的背板翻开露出词语，标记已出答案 */
      state.revealedSet[state.question.pos] = true;
    } else {
      delete state.revealedSet[state.question.pos];
    }
    playSfx(state.question.shown ? 'reveal' : 'switch');
    renderQuestion();
    renderGrid();
    /* 给刚翻开的卡片触发一次翻牌动画 */
    if (state.question.shown) {
      var flipped = els.grid.querySelector('.word-slot[data-i="' + state.question.pos + '"]');
      if (flipped) {
        flipped.classList.add('just-flipped');
        setTimeout(function () { flipped.classList.remove('just-flipped'); }, 450);
      }
    }
  }

  /* ---------- 改词 / 替换 ---------- */
  function onGridClick(e) {
    var slot = e.target.closest('.word-slot');
    if (!slot || !state.words.length) return;
    if (slot.classList.contains('is-covered')) return; /* 盖住状态不允许误点编辑 */
    var i = Number(slot.dataset.i);
    if (isNaN(i) || i >= state.words.length) return;

    if (e.target.closest('.js-edit')) {
      var cur = state.words[i];
      showPrompt('请输入第 ' + (i + 1) + ' 个词的新内容：', cur, {
        title: '修改速记词',
        placeholder: '输入词语',
        maxLength: 12,
        okText: '确认修改',
        icon: 'speeddraw'
      }).then(function (nw) {
        if (nw === null) return;
        nw = nw.trim();
        if (!nw) return;
        if (nw !== cur && state.words.indexOf(nw) !== -1) {
          showAlert('「' + nw + '」已经在当前这一轮里啦，请换一个词。', { title: '词语重复', icon: 'speeddraw' });
          return;
        }
        state.words[i] = nw;
        state.asked = {};
        state.revealedSet = {};
        renderGrid();
        renderActiveSlot();
      });
    } else if (e.target.closest('.js-replace')) {
      var pool = bank.filter(function (w) { return state.words.indexOf(w) === -1; });
      if (!pool.length) return;
      state.words[i] = pool[Math.floor(Math.random() * pool.length)];
      state.asked = {};
      state.revealedSet = {};
      playSfx('switch');
      renderGrid();
      renderActiveSlot();
    }
  }

  /* ---------- 计分：给单人 ±1 / 给整队全体 +1 ---------- */
  function renderScorePanels() {
    if (!els.teamL || !els.teamR) return;
    var teams = (window.Players && Players.getTeams && Players.getTeams()) || [];
    function chipsHtml(ti) {
      var t = teams[ti] || {};
      var arr = t.players || [];
      if (!arr.length) return '<span class="sd-empty">暂无玩家</span>';
      return arr.map(function (p) {
        return '<button type="button" class="sd-player" data-side="' + (ti === 0 ? 'L' : 'R') + '" data-pid="' + esc(p.id) + '">' +
          '<span class="sd-pname">' + esc(p.name) + '</span></button>';
      }).join('');
    }
    els.teamL.innerHTML = chipsHtml(0);
    els.teamR.innerHTML = chipsHtml(1);
    if (els.teamLName) els.teamLName.textContent = (teams[0] && teams[0].name) ? teams[0].name : '队伍一';
    if (els.teamRName) els.teamRName.textContent = (teams[1] && teams[1].name) ? teams[1].name : '队伍二';
  }
  function spawnChipPop(chip, delta) {
    if (!chip) return;
    var el = document.createElement('span');
    el.className = 'sd-pop' + (delta < 0 ? ' is-neg' : '');
    el.textContent = (delta >= 0 ? '+' : '') + delta;
    chip.appendChild(el);
    setTimeout(function () { el.remove(); }, 900);
  }
  function scoreSelected(side, delta) {
    var box = side === 'L' ? els.teamL : els.teamR;
    var sel = box ? box.querySelector('.sd-player.is-sel') : null;
    if (!sel) { showAlert('请先点选一名玩家，再点 +1 / -1。', { title: '未选择玩家', icon: 'speeddraw' }); return; }
    var pid = sel.getAttribute('data-pid');
    if (window.Players && Players.addScore) {
      Players.addScore(pid, delta);
      playSfx(delta >= 0 ? 'plus' : 'minus');
    }
    spawnChipPop(sel, delta);
  }
  function scoreTeam(ti, delta) {
    var teams = (window.Players && Players.getTeams && Players.getTeams()) || [];
    var t = teams[ti];
    if (!t || !t.players || !t.players.length) { showAlert('该队伍还没有玩家。', { title: '空队伍', icon: 'speeddraw' }); return; }
    t.players.forEach(function (p) { if (window.Players && Players.addScore) Players.addScore(p.id, delta); });
    playSfx('plus');
    var box = ti === 0 ? els.teamL : els.teamR;
    if (box) {
      var chips = box.querySelectorAll('.sd-player');
      for (var i = 0; i < chips.length; i++) spawnChipPop(chips[i], delta);
    }
  }

      return { init: init };
  }
  window.SpeedDrawGame = create(window.document);
  window.SpeedDrawGame.create = create;
})();
