/* ============================================================
   扩展模块：人物 QUIZ（看脸猜明星）+ 卧底身份管理台
   - 人物 QUIZ：题目（图片 + 答案）存本地，可上传、编辑答案、勾选保留、排序
   - 卧底管理：从「队伍与计分」的玩家中点选每队卧底，可在大屏显示/隐藏标记
   ============================================================ */
(function () {

  /* ---------- 通用：图片压缩为 dataURL ---------- */
  function compressImage(file, cb) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var max = 760;
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      var scale = Math.min(1, max / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale));
      var ch = Math.max(1, Math.round(h * scale));
      var c = document.createElement('canvas');
      c.width = cw; c.height = ch;
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      URL.revokeObjectURL(url);
      try { cb(c.toDataURL('image/jpeg', 0.82)); } catch (e) { cb(null); }
    };
    img.onerror = function () { URL.revokeObjectURL(url); cb(null); };
    img.src = url;
  }

  function showAlert(msg, opts) {
    if (window.PartyUI && PartyUI.modal) return PartyUI.modal.alert(msg, opts);
    return Promise.resolve(true);
  }
  function showPrompt(msg, defVal, opts) {
    if (window.PartyUI && PartyUI.modal) return PartyUI.modal.prompt(msg, defVal, opts);
    return Promise.resolve(null);
  }
  function showConfirm(msg, opts) {
    if (window.PartyUI && PartyUI.modal) return PartyUI.modal.confirm(msg, opts);
    return Promise.resolve(false);
  }
  function playSfx(kind) {
    if (window.PartyUI && PartyUI.sound) PartyUI.sound.play(kind);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ============================================================
     人物 QUIZ
     ============================================================ */
  function createCelebGame(scopedDocument) {
    var document = scopedDocument || window.document;
  var CELEB_KEY = 'bday_celeb_items';
  var cEls = {};
  var cItems = [];
  var cIdx = 0;
  var cRevealed = false;
  var cOverlay = null;
  var cFileInput = null;

  function loadCeleb() {
    try {
      var raw = localStorage.getItem(CELEB_KEY);
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          return arr.filter(function (it) { return it && typeof it === 'object'; }).map(function (it) {
            return {
              id: String(it.id || ('c' + Math.random().toString(36).slice(2, 8))),
              img: String(it.img || ''),
              sprite: (it.sprite !== undefined && it.sprite !== null && !isNaN(parseInt(it.sprite, 10))) ? parseInt(it.sprite, 10) : null,
              answer: String(it.answer || ''),
              hint: String(it.hint || ''),
              on: it.on !== false
            };
          });
        }
      }
    } catch (e) { /* 忽略 */ }
    return [];
  }
  function saveCeleb() {
    try { localStorage.setItem(CELEB_KEY, JSON.stringify(cItems)); return true; }
    catch (e) { return false; }
  }
  /* 首次进入（从未保存过题库）时，用内置种子题目填充；旧版文字线索种子自动升级为图片题库 */
  var CELEB_VER_KEY = 'bday_celeb_seed_ver';
  var CELEB_VER = 'hires-v4';
  function seedCelebIfNeeded() {
    var seed = window.CELEB_SEED;
    if (!Array.isArray(seed) || !seed.length) return;
    var exists = false, oldVer = null;
    try {
      exists = localStorage.getItem(CELEB_KEY) != null;
      oldVer = localStorage.getItem(CELEB_VER_KEY);
    } catch (e) { exists = false; }
    if (exists && oldVer === CELEB_VER) return;
    var seedItems = seed.map(function (s, i) {
      return {
        id: 'seed' + i,
        img: String(s.img || ''),
        sprite: (typeof s.sprite === 'number') ? s.sprite : null,
        answer: String(s.answer || ''),
        hint: '',
        on: true
      };
    });
    if (exists) {
      /* 移除旧版内置种子题目（文字版/单图版），保留用户自己上传的题目 */
      cItems = cItems.filter(function (it) { return String(it.id || '').indexOf('seed') !== 0; });
      cItems = seedItems.concat(cItems);
    } else {
      cItems = seedItems;
    }
    saveCeleb();
    try { localStorage.setItem(CELEB_VER_KEY, CELEB_VER); } catch (e) { /* 忽略 */ }
  }
  function activeCeleb() {
    return cItems.filter(function (it) { return it.on && it.answer && (it.img || (it.sprite !== null && it.sprite !== undefined)); });
  }

  function celebSpriteCss(idx) {
    var SP = window.CELEB_SPRITE || { url: 'assets/celeb/sprite.webp', cols: 7, rows: 6, tile: 300 };
    var cols = SP.cols || 7, rows = SP.rows || 6;
    var col = idx % cols, row = Math.floor(idx / cols);
    var px = cols > 1 ? (col / (cols - 1)) * 100 : 0;
    var py = rows > 1 ? (row / (rows - 1)) * 100 : 0;
    return "background-image:url('" + SP.url + "');background-size:" + (cols * 100) + "% " + (rows * 100) + "%;background-position:" + px.toFixed(2) + '% ' + py.toFixed(2) + '%;';
  }
  function celebRender() {
    var act = activeCeleb();
    if (cEls.counter) cEls.counter.textContent = (act.length ? (Math.min(cIdx, act.length - 1) + 1) : 0) + ' / ' + act.length;
    if (!act.length) {
      cEls.frame.innerHTML = '<div class="celeb-empty">还没有题目<br><span>点右上角「⚙ 配置题目」上传明星图片并填写答案</span></div>';
      cEls.answer.hidden = true;
      if (cEls.reveal) { cEls.reveal.disabled = true; cEls.reveal.textContent = '揭晓名字'; }
      if (cEls.coverToggle) cEls.coverToggle.disabled = true;
      cRevealed = false;
      return;
    }
    if (cIdx >= act.length) cIdx = 0;
    if (cIdx < 0) cIdx = act.length - 1;
    if (cCovered) {
      cEls.frame.innerHTML = '<div class="celeb-cover celeb-precover" role="button" tabindex="0" aria-label="点击蒙版开始答题">'
        + '<span class="celeb-cover-ico">🙈</span>'
        + '<b>点击开始</b>'
        + '<span>题目已盖上蒙版 · 点击揭开本题</span>'
        + '</div>';
      if (cEls.answer) { cEls.answer.hidden = true; cEls.answer.textContent = ''; }
      if (cEls.reveal) { cEls.reveal.disabled = true; cEls.reveal.textContent = '揭晓名字'; }
      if (cTimerEls.start) cTimerEls.start.disabled = true;
      if (cTimerEls.pause) cTimerEls.pause.disabled = true;
      if (cEls.coverToggle) cEls.coverToggle.disabled = true;
      cRevealed = false;
      return;
    }
    var it = act[cIdx];
    var frameHtml;
    if (it.img) {
      frameHtml = '<img class="celeb-img" src="' + it.img + '" alt="猜猜TA是谁">';
    } else if (it.sprite !== null && it.sprite !== undefined) {
      frameHtml = '<div class="celeb-img celeb-sprite" aria-label="猜猜TA是谁" style="' + celebSpriteCss(it.sprite) + '"></div>';
    } else {
      frameHtml = '<div class="celeb-empty">这道题缺少图片<br><span>点右上角「⚙ 配置题目」上传人物图片</span></div>';
    }
    if (cTimeUp) {
      frameHtml += '<div class="celeb-cover" aria-live="polite"><span class="celeb-cover-ico">⏰</span><b>时间到</b><span>本题已蒙版 · 点「下一题」继续</span></div>';
    }
    cEls.frame.innerHTML = frameHtml;
    if (cEls.counter) cEls.counter.textContent = (cIdx + 1) + ' / ' + act.length;
    if (cRevealed) {
      cEls.answer.hidden = false;
      cEls.answer.textContent = it.answer;
      cEls.reveal.textContent = '收起名字';
    } else {
      cEls.answer.hidden = true;
      cEls.reveal.textContent = '揭晓名字';
    }
    if (cEls.reveal) cEls.reveal.disabled = false;
    if (cTimerEls.start) cTimerEls.start.disabled = false;
    if (cEls.coverToggle) cEls.coverToggle.disabled = false;
  }

  function celebStart() {
    if (!cCovered) return;
    cRevealed = false;
    cTimeUp = false;
    cTimerReset();
    cCovered = false;
    playSfx('reveal');
    celebRender();
    cTimerStart();
  }
  /* 重新盖住当前题目（停止计时，点击蒙版后重新开始计时） */
  function celebCover() {
    if (cCovered) return;
    cCovered = true;
    cRevealed = false;
    cTimeUp = false;
    cTimerStop();
    cTimerReset();
    playSfx('switch');
    celebRender();
  }

  function celebGo(d) {
    var act = activeCeleb();
    if (!act.length) return;
    cIdx = (cIdx + d + act.length) % act.length;
    cRevealed = false;
    playSfx('switch');
    cTimerReset();
    celebRender();
    if (!cCovered) cTimerStart();
  }
  function celebRandom() {
    var act = activeCeleb();
    if (!act.length) return;
    if (act.length === 1) { cIdx = 0; }
    else {
      var n;
      do { n = Math.floor(Math.random() * act.length); } while (n === cIdx);
      cIdx = n;
    }
    cRevealed = false;
    playSfx('switch');
    cTimerReset();
    celebRender();
    if (!cCovered) cTimerStart();
  }
  function celebReveal() {
    if (!activeCeleb().length || cCovered) return;
    cRevealed = !cRevealed;
    if (cRevealed) { cTimerStop(); cTimeUp = false; }
    playSfx(cRevealed ? 'reveal' : 'switch');
    celebRender();
  }

  /* ---------- 猜人计时（类似画图速记：可设限时秒数，开始/暂停/重置 + 倒计时条） ---------- */
  var cTimer = { total: 3, left: 3, running: false, handle: null, endAt: 0 };
  var cTimeUp = false;
  var cCovered = true; /* 未开始游戏前盖住题目 */
  var cTimerEls = {};
  function cTimerStop() {
    if (cTimer.handle) { clearInterval(cTimer.handle); cTimer.handle = null; }
    cTimer.running = false;
  }
  function cTimerPaint() {
    var pct = cTimer.total > 0 ? Math.max(0, Math.min(100, (cTimer.left / cTimer.total) * 100)) : 100;
    if (cTimerEls.fill) cTimerEls.fill.style.width = pct + '%';
    if (cTimerEls.text) {
      cTimerEls.text.textContent = cTimer.running ? (Math.ceil(cTimer.left) + ' 秒') : (cTimer.left > 0 && cTimer.left < cTimer.total ? (Math.ceil(cTimer.left) + ' 秒') : (cTimer.total + ' 秒'));
    }
    if (cTimerEls.pause) cTimerEls.pause.disabled = !cTimer.running;
  }
  function cTimerReadLimit() {
    var sec = cTimerEls.limit ? parseInt(cTimerEls.limit.value, 10) : 3;
    if (isNaN(sec) || sec < 1) sec = 1;
    return sec;
  }
  function cTimerStart() {
    if (cCovered) return;
    var sec = cTimerReadLimit();
    if (sec !== cTimer.total) { cTimerStop(); cTimer.total = sec; cTimer.left = sec; }
    if (cTimer.left <= 0) cTimer.left = cTimer.total;
    cTimer.running = true;
    cTimer.endAt = Date.now() + cTimer.left * 1000;
    if (cTimer.handle) clearInterval(cTimer.handle);
    cTimer.handle = setInterval(function () {
      var left = (cTimer.endAt - Date.now()) / 1000;
      if (left <= 0) {
        cTimer.left = 0;
        cTimerStop();
        cTimerPaint();
        if (cTimerEls.text) cTimerEls.text.textContent = '⏰ 时间到';
        cTimeUp = true;
        cRevealed = false;
        celebRender();
        playSfx('reveal');
        return;
      }
      cTimer.left = left;
      cTimerPaint();
    }, 100);
    cTimerPaint();
  }
  function cTimerPause() {
    if (!cTimer.running) return;
    cTimer.left = Math.max(0, (cTimer.endAt - Date.now()) / 1000);
    cTimerStop();
    cTimerPaint();
  }
  function cTimerReset() {
    cTimerStop();
    cTimeUp = false;
    var sec = cTimerReadLimit();
    cTimer.total = sec;
    cTimer.left = sec;
    cTimerPaint();
    if (cEls.frame && cEls.frame.querySelector('.celeb-cover')) celebRender();
  }

  function celebShuffle() {
    if (cItems.length < 2) return;
    for (var i = cItems.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = cItems[i]; cItems[i] = cItems[j]; cItems[j] = t;
    }
    saveCeleb();
    cIdx = 0; cRevealed = false;
    cTimerReset();
    playSfx('switch');
    celebRender();
    if (!cCovered) cTimerStart();
  }

  function celebEnsureFileInput(onPick) {
    if (!cFileInput) {
      cFileInput = document.createElement('input');
      cFileInput.type = 'file';
      cFileInput.accept = 'image/*';
      cFileInput.style.display = 'none';
      document.body.appendChild(cFileInput);
    }
    cFileInput.onchange = function () {
      var f = cFileInput.files && cFileInput.files[0];
      if (f) onPick(f);
      cFileInput.value = '';
    };
    cFileInput.click();
  }

  function celebOpenConfig() {
    if (cOverlay) { cOverlay.remove(); cOverlay = null; }
    var ov = document.createElement('div');
    ov.className = 'party-modal-overlay';
    ov.hidden = true;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="party-modal-box celeb-cfg-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '<span class="party-modal-ico" data-theme-icon="star" aria-hidden="true"></span>'
      + '<h3 class="party-modal-title">人物 QUIZ · 题目配置</h3>'
      + '<button type="button" class="party-modal-close js-ce-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body">'
      + '  <div class="celeb-cfg-top">'
      + '    <span>共 <b id="celeb-cfg-total">0</b> 题</span>'
      + '    <button type="button" class="btn btn--ghost btn--sm js-ce-all">全选</button>'
      + '    <button type="button" class="btn btn--ghost btn--sm js-ce-none">全不选</button>'
      + '    <button type="button" class="btn btn--sm js-ce-add">＋ 上传图片新增题目</button>'
      + '  </div>'
      + '  <div class="celeb-cfg-list" id="celeb-cfg-list"></div>'
      + '</div>'
      + '<div class="party-modal-actions">'
      + '  <button type="button" class="btn js-ce-done">完成</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(ov);
    cOverlay = ov;
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

    var listEl = ov.querySelector('#celeb-cfg-list');
    var totalEl = ov.querySelector('#celeb-cfg-total');

    function renderList() {
      totalEl.textContent = cItems.length;
      if (!cItems.length) {
        listEl.innerHTML = '<div class="celeb-cfg-empty">还没有题目，点上方「上传图片新增题目」添加。</div>';
        return;
      }
      listEl.innerHTML = cItems.map(function (it, i) {
        var thumb = it.img
          ? '<img src="' + it.img + '" alt="">'
          : (it.sprite !== null && it.sprite !== undefined)
            ? '<div class="celeb-cfg-thumb-sprite" style="' + celebSpriteCss(it.sprite) + '"></div>'
            : '<span class="celeb-cfg-thumb-q" aria-hidden="true">?</span>';
        return '<div class="celeb-cfg-row' + (it.on ? '' : ' is-off') + '" data-i="' + i + '">'
          + '<div class="celeb-cfg-thumb">' + thumb + '</div>'
          + '<div class="celeb-cfg-meta">'
          + '  <button type="button" class="celeb-cfg-ans js-ce-ans" title="点击修改答案">' + (esc(it.answer) || '（未填写答案）') + '</button>'
          + '  <span class="celeb-cfg-idx">第 ' + (i + 1) + ' 题</span>'
          + '</div>'
          + '<div class="celeb-cfg-ops">'
          + '  <label class="celeb-cfg-on"><input type="checkbox" class="js-ce-on"' + (it.on ? ' checked' : '') + '> 保留</label>'
          + '  <button type="button" class="mini-btn js-ce-up" title="上移"' + (i === 0 ? ' disabled' : '') + '>↑</button>'
          + '  <button type="button" class="mini-btn js-ce-down" title="下移"' + (i === cItems.length - 1 ? ' disabled' : '') + '>↓</button>'
          + '  <button type="button" class="mini-btn js-ce-del" title="删除">✕</button>'
          + '</div>'
          + '</div>';
      }).join('');
    }

    listEl.addEventListener('click', function (e) {
      var row = e.target.closest('.celeb-cfg-row');
      if (!row) return;
      var i = Number(row.dataset.i);
      if (e.target.closest('.js-ce-ans')) {
        showPrompt('填写/修改这道题的答案：', cItems[i].answer, {
          title: '人物答案', placeholder: '例如：周杰伦', maxLength: 30, okText: '保存', icon: 'star'
        }).then(function (v) {
          if (v == null) return;
          cItems[i].answer = String(v).trim();
          saveCeleb(); renderList(); celebRender();
        });
      } else if (e.target.closest('.js-ce-up')) {
        if (i > 0) { var t = cItems[i - 1]; cItems[i - 1] = cItems[i]; cItems[i] = t; saveCeleb(); renderList(); celebRender(); }
      } else if (e.target.closest('.js-ce-down')) {
        if (i < cItems.length - 1) { var t2 = cItems[i + 1]; cItems[i + 1] = cItems[i]; cItems[i] = t2; saveCeleb(); renderList(); celebRender(); }
      } else if (e.target.closest('.js-ce-del')) {
        showConfirm('确定删除「第 ' + (i + 1) + ' 题」吗？', { title: '删除题目', okText: '删除', danger: true }).then(function (ok) {
          if (!ok) return;
          cItems.splice(i, 1);
          saveCeleb(); renderList(); celebRender();
        });
      }
    });
    listEl.addEventListener('change', function (e) {
      if (e.target.classList.contains('js-ce-on')) {
        var row = e.target.closest('.celeb-cfg-row');
        cItems[Number(row.dataset.i)].on = e.target.checked;
        saveCeleb();
        row.classList.toggle('is-off', !e.target.checked);
        celebRender();
      }
    });

    function setAllOn(on) {
      for (var ci = 0; ci < cItems.length; ci++) cItems[ci].on = on;
      saveCeleb(); renderList(); celebRender();
    }
    ov.querySelector('.js-ce-all').addEventListener('click', function () { setAllOn(true); playSfx('switch'); });
    ov.querySelector('.js-ce-none').addEventListener('click', function () { setAllOn(false); playSfx('switch'); });

    ov.querySelector('.js-ce-add').addEventListener('click', function () {
      celebEnsureFileInput(function (file) {
        compressImage(file, function (dataUrl) {
          if (!dataUrl) { showAlert('图片读取失败，请换一张常见格式的图片。', { title: '上传失败' }); return; }
          showPrompt('这道题的人物答案：', '', {
            title: '新增题目', placeholder: '例如：周杰伦', maxLength: 30, okText: '保存',
            icon: 'star'
          }).then(function (ans) {
            if (ans == null || !String(ans).trim()) return;
            cItems.push({ id: 'c' + Date.now().toString(36), img: dataUrl, answer: String(ans).trim(), hint: '', on: true });
            var ok = saveCeleb();
            renderList(); celebRender();
            if (!ok) showAlert('本地存储空间不足，图片可能无法保存，建议减少题目数量或换更小的图片。', { title: '存储空间不足' });
          });
        });
      });
    });

    function closeCfg() {
      ov.classList.remove('is-open');
      setTimeout(function () { ov.hidden = true; if (cOverlay === ov) { ov.remove(); cOverlay = null; } }, 180);
    }
    ov.querySelector('.js-ce-close').addEventListener('click', closeCfg);
    ov.querySelector('.js-ce-done').addEventListener('click', function () { playSfx('switch'); closeCfg(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) closeCfg(); });

    renderList();
    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  var CelebrityGame = {
    init: function () {
      cEls.frame = document.getElementById('celeb-frame');
    if (cEls.frame) {
      cEls.frame.addEventListener('click', function () { if (cCovered) { playSfx('switch'); celebStart(); } });
      cEls.frame.addEventListener('keydown', function (e) {
        if (!cCovered) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); playSfx('switch'); celebStart(); }
      });
    }
      cEls.counter = document.getElementById('celeb-counter');
      cEls.answer = document.getElementById('celeb-answer');
      cEls.reveal = document.getElementById('celeb-reveal');
      if (!cEls.frame) return;
      cItems = loadCeleb();
      seedCelebIfNeeded();
      cIdx = 0; cRevealed = false;
      cEls.prev = document.getElementById('celeb-prev');
      cEls.next = document.getElementById('celeb-next');
      cEls.random = document.getElementById('celeb-random');
      cEls.config = document.getElementById('celeb-config-btn');
      if (cEls.prev) cEls.prev.addEventListener('click', function () { celebGo(-1); });
      if (cEls.next) cEls.next.addEventListener('click', function () { celebGo(1); });
      if (cEls.random) cEls.random.addEventListener('click', celebRandom);
      if (cEls.reveal) cEls.reveal.addEventListener('click', celebReveal);
      if (cEls.config) cEls.config.addEventListener('click', function () { playSfx('switch'); celebOpenConfig(); });
      var shuffleBtn = document.getElementById('celeb-shuffle');
      if (shuffleBtn) shuffleBtn.addEventListener('click', celebShuffle);
      cEls.coverToggle = document.getElementById('celeb-cover-toggle');
      if (cEls.coverToggle) cEls.coverToggle.addEventListener('click', celebCover);
      /* 猜人计时器 */
      cTimerEls.limit = document.getElementById('celeb-limit');
      cTimerEls.fill = document.getElementById('celeb-bar-fill');
      cTimerEls.text = document.getElementById('celeb-time-text');
      cTimerEls.start = document.getElementById('celeb-timer-start');
      cTimerEls.pause = document.getElementById('celeb-timer-pause');
      cTimerEls.reset = document.getElementById('celeb-timer-reset');
      if (cTimerEls.start) cTimerEls.start.addEventListener('click', function () { playSfx('switch'); cTimerStart(); });
      if (cTimerEls.pause) cTimerEls.pause.addEventListener('click', function () { playSfx('switch'); cTimerPause(); });
      if (cTimerEls.reset) cTimerEls.reset.addEventListener('click', function () { playSfx('switch'); cTimerReset(); });
      if (cTimerEls.limit) cTimerEls.limit.addEventListener('change', function () { cTimerReset(); });
      cTimerReset();
      celebRender();
      /* 后台预加载全部题目图片（各副本共享浏览器缓存，加载一次后切换瞬时） */
      setTimeout(function () {
        for (var pi = 0; pi < cItems.length; pi++) {
          if (cItems[pi] && cItems[pi].img) { var pre = new Image(); pre.src = cItems[pi].img; }
        }
      }, 0);
    }
  };

  return CelebrityGame;
  }
  var CelebrityGame = createCelebGame(window.document);
  CelebrityGame.create = createCelebGame;

  /* ============================================================
     管理台：站点标题/模块名称自定义 + 卧底身份配置
     - 独立悬浮在游戏模块左侧（留合理间距，不紧贴无缝、不占中央模块区）
     - 进入需输入密码 yysyy，弹出页面中央管理台弹窗
     - 第一块：修改页面主标题 & 各游戏模块名称（同步更新卡片标题、顶部导航、网页标题）
     - 第二块：设定每队卧底身份与人数（可自由设定 0~N 人、手动点选/随机指派/清空）
     ============================================================ */
  var SPY_KEY = 'bday_spy';
  var TITLES_KEY = 'bday_custom_titles';
  var MODULE_NAMES_KEY = 'bday_module_names_v1';
  var SPY_PASSWORD = 'yysyy';

  var DEFAULT_TITLES = {
    siteTitle: '老哆老泥诞辰日',
    siteSub: 'HAPPY BIRTHDAY · 团建派对游戏秀',
    modules: {
      logo: '真假Logo',
      flowtitle: '当前流程',
      quiz: '知识问答',
      celeb: '人物 QUIZ',
      speeddraw: '画图速记',
      korean: '韩语跟读',
      puzzle: '拼图猜皇族',
      players: '队伍与计分',
      leaderboard: '排行榜'
    }
  };
  var MODULE_ORDER_FOR_TITLES = ['logo', 'flowtitle', 'quiz', 'celeb', 'speeddraw', 'korean', 'puzzle', 'players', 'leaderboard'];

  var spyState = loadSpy();
  var customTitles = loadTitles();
  var spyOverlay = null;

  function loadTitles() {
    var def = {
      siteTitle: DEFAULT_TITLES.siteTitle,
      siteSub: DEFAULT_TITLES.siteSub,
      modules: {}
    };
    MODULE_ORDER_FOR_TITLES.forEach(function (k) { def.modules[k] = DEFAULT_TITLES.modules[k]; });
    try {
      var raw = localStorage.getItem(TITLES_KEY);
      if (raw) {
        var t = JSON.parse(raw);
        if (t && typeof t === 'object') {
          if (typeof t.siteTitle === 'string' && t.siteTitle.trim()) def.siteTitle = t.siteTitle.trim();
          if (typeof t.siteSub === 'string' && t.siteSub.trim()) def.siteSub = t.siteSub.trim();
          if (t.modules && typeof t.modules === 'object') {
            MODULE_ORDER_FOR_TITLES.forEach(function (k) {
              if (typeof t.modules[k] === 'string' && t.modules[k].trim()) {
                def.modules[k] = t.modules[k].trim();
              }
            });
          }
        }
      }
    } catch (e) { /* 忽略 */ }
    /* 旧默认名迁移：把历史遗留默认名视为未改名，更新为最新默认名 */
    if (def.modules.logo === 'Logo 脑力挑战' || def.modules.logo === 'Logo 挑战') def.modules.logo = '真假Logo';
    if (def.modules.puzzle === '拼图猜卧底' || def.modules.puzzle === '拼图卧底' || def.modules.puzzle === '可恶的皇族💢') {
      def.modules.puzzle = '拼图猜皇族';
    }
    return def;
  }

  function saveTitles() {
    try { localStorage.setItem(TITLES_KEY, JSON.stringify(customTitles)); } catch (e) { /* 忽略 */ }
  }

  function loadModuleNames() {
    try {
      var raw = localStorage.getItem(MODULE_NAMES_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object' && !Array.isArray(o)) return o;
      }
    } catch (e) { /* 忽略 */ }
    return {};
  }
  function saveModuleNames(o) {
    try { localStorage.setItem(MODULE_NAMES_KEY, JSON.stringify(o)); } catch (e) { /* 忽略 */ }
  }
  function getModuleNameOverride(instanceKey) {
    var o = loadModuleNames();
    return (o && typeof o[instanceKey] === 'string') ? o[instanceKey] : '';
  }
  function setModuleInstanceName(instanceKey, name) {
    if (!instanceKey) return '';
    var o = loadModuleNames();
    var v = String(name == null ? '' : name).replace(/^\s+|\s+$/g, '').slice(0, 18);
    if (v) o[instanceKey] = v; else delete o[instanceKey];
    saveModuleNames(o);
    applyTitlesToDom();
    return v;
  }
  function clearModuleInstanceName(instanceKey) {
    var o = loadModuleNames();
    if (Object.prototype.hasOwnProperty.call(o, instanceKey)) {
      delete o[instanceKey];
      saveModuleNames(o);
    }
  }

  function setModuleTitle(key, name) {
    if (MODULE_ORDER_FOR_TITLES.indexOf(key) === -1) return '';
    var v = String(name == null ? '' : name).replace(/^\s+|\s+$/g, '').slice(0, 18);
    customTitles.modules[key] = v || DEFAULT_TITLES.modules[key];
    saveTitles();
    applyTitlesToDom();
    return customTitles.modules[key];
  }

  function applyTitlesToDom() {
    var h1 = document.querySelector('.site-header h1');
    if (h1) h1.textContent = customTitles.siteTitle;
    var sub = document.querySelector('.site-header .subtitle');
    if (sub) sub.textContent = customTitles.siteSub;
    document.title = customTitles.siteTitle + ' · 团建派对游戏秀';

    MODULE_ORDER_FOR_TITLES.forEach(function (k) {
      var name = customTitles.modules[k] || DEFAULT_TITLES.modules[k];
      var secs = document.querySelectorAll('section.card');
      for (var si = 0; si < secs.length; si++) {
        var dk = secs[si].getAttribute('data-key') || '';
        var base = (window.ModuleInstances && ModuleInstances.baseKeyOf) ? ModuleInstances.baseKeyOf(dk) : dk;
        if (base !== k) continue;
        var secH2 = secs[si].querySelector('.card-head h2');
        if (secH2) secH2.textContent = getModuleNameOverride(dk) || name;
      }
      var pills = document.querySelectorAll('.nav-pill');
      for (var pi = 0; pi < pills.length; pi++) {
        var dt = pills[pi].getAttribute('data-target') || '';
        var pb = (window.ModuleInstances && ModuleInstances.baseKeyOf) ? ModuleInstances.baseKeyOf(dt) : dt;
        if (pb !== k) continue;
        var isDup = /__\d+$/.test(dt);
        var spans = pills[pi].querySelectorAll('span');
        if (spans.length >= 2) {
          var ownName = getModuleNameOverride(dt);
          spans[spans.length - 1].textContent = ownName || (name + (isDup ? ' ' + dt.slice(k.length).replace('__', '·') : ''));
        }
      }
    });
    window.dispatchEvent(new CustomEvent('titles-changed', { detail: customTitles }));
  }

  function parseCount(val, fallback) {
    var n = parseInt(val, 10);
    return isNaN(n) ? fallback : Math.max(0, Math.min(20, n));
  }

  function loadSpy() {
    var def = { sel: { 0: [], 1: [] }, targetCount: { 0: 1, 1: 1 }, rules: defaultRules() };
    try {
      var raw = localStorage.getItem(SPY_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          if (s.sel && typeof s.sel === 'object') {
            def.sel[0] = Array.isArray(s.sel[0]) ? s.sel[0].map(String) : [];
            def.sel[1] = Array.isArray(s.sel[1]) ? s.sel[1].map(String) : [];
          } else if (s.m) {
            /* 兼容旧版单卧底结构 */
            def.sel[0] = s.m[0] ? [String(s.m[0])] : [];
            def.sel[1] = s.m[1] ? [String(s.m[1])] : [];
          }
          if (s.targetCount && typeof s.targetCount === 'object') {
            def.targetCount[0] = parseCount(s.targetCount[0], 1);
            def.targetCount[1] = parseCount(s.targetCount[1], 1);
          }
          if (s.rules && typeof s.rules === 'object') {
            def.rules.noRepeat = s.rules.noRepeat !== false;
            var legacyNo = Array.isArray(s.rules.noDraw) ? s.rules.noDraw.map(String) : [];
            def.rules.noDraw = legacyNo;
            def.rules.noDrawLove = Array.isArray(s.rules.noDrawLove) ? s.rules.noDrawLove.map(String) : legacyNo.slice();
            def.rules.noDrawRoyal = Array.isArray(s.rules.noDrawRoyal) ? s.rules.noDrawRoyal.map(String) : legacyNo.slice();
            def.rules.drawn = Array.isArray(s.rules.drawn) ? s.rules.drawn.map(String) : [];
            def.rules.drawnShown = Array.isArray(s.rules.drawnShown) ? s.rules.drawnShown.map(String) : def.rules.drawn.slice();
            def.rules.spyCount = clampSpyCount(s.rules.spyCount);
            if (Array.isArray(s.rules.rounds)) {
              def.rules.rounds = s.rules.rounds.map(function (r) {
                var tp = (r && r.type === 'royal') ? 'royal' : 'love';
                return { win: parseInt(r && r.win, 10) || 1, show: parseInt(r && r.show, 10) || 1, type: tp };
              });
            }
            if (s.rules.drawnType && typeof s.rules.drawnType === 'object') {
              var dt = {};
              Object.keys(s.rules.drawnType).forEach(function (k) { dt[String(k)] = s.rules.drawnType[k] === 'royal' ? 'royal' : 'love'; });
              def.rules.drawnType = dt;
            }
            if (s.rules.drawnShownType && typeof s.rules.drawnShownType === 'object') {
              var dst = {};
              Object.keys(s.rules.drawnShownType).forEach(function (k) { dst[String(k)] = s.rules.drawnShownType[k] === 'royal' ? 'royal' : 'love'; });
              def.rules.drawnShownType = dst;
            }
            if (s.rules.caught && typeof s.rules.caught === 'object') {
              var ct = {};
              Object.keys(s.rules.caught).forEach(function (k) { if (s.rules.caught[k]) ct[String(k)] = true; });
              def.rules.caught = ct;
            }
            def.rules.roundIdx = parseInt(s.rules.roundIdx, 10) || 0;
            if (s.rules.numbers && typeof s.rules.numbers === 'object') {
              var nm = {};
              Object.keys(s.rules.numbers).forEach(function (k) { nm[String(k)] = parseInt(s.rules.numbers[k], 10) || 0; });
              def.rules.numbers = nm;
            }
            if (Array.isArray(s.rules.pairs)) {
              def.rules.pairs = s.rules.pairs
                .filter(function (p) { return Array.isArray(p) && p.length === 2 && p[0] && p[1] && String(p[0]) !== String(p[1]); })
                .map(function (p) { return [String(p[0]), String(p[1])]; });
            }
          }
        }
      }
    } catch (e) { /* 忽略 */ }
    ensureRounds(def.rules); /* 卧底人数由各轮中奖人数之和推导 */
    return def;
  }
  function defaultRules() {
    return {
      noRepeat: true, noDraw: [], noDrawLove: [], noDrawRoyal: [], drawn: [], drawnShown: [], drawnType: {}, drawnShownType: {}, caught: {}, pairs: [], numbers: {}, roundIdx: 0,
      rounds: [{ win: 1, show: 1, type: 'love' }, { win: 1, show: 1, type: 'love' }, { win: 1, show: 1, type: 'royal' }],
      spyCount: 3
    };
  }
  function clampSpyCount(n) {
    n = parseInt(n, 10);
    if (isNaN(n)) return 3;
    if (n < 1) return 1;
    if (n > 60) return 60;
    return n;
  }
  /* 抽奖轮次由用户增删；卧底人数 = 各轮「中奖人数」之和（自动计算） */
  function ensureRounds(rules) {
    if (!Array.isArray(rules.rounds) || !rules.rounds.length) {
      rules.rounds = [{ win: 1, show: 1, type: 'love' }, { win: 1, show: 1, type: 'love' }, { win: 1, show: 1, type: 'royal' }];
    }
    rules.rounds.forEach(function (r) {
      var w = parseInt(r.win, 10); if (isNaN(w) || w < 1) w = 1;
      var s = parseInt(r.show, 10); if (isNaN(s) || s < 1) s = 1;
      if (s > w) s = w;
      r.win = w; r.show = s;
      if (r.type !== 'royal' && r.type !== 'love' && r.type !== 'sea') r.type = 'love';
    });
    var total = 0;
    rules.rounds.forEach(function (r) { total += r.win; });
    rules.spyCount = total;
    if (typeof rules.roundIdx !== 'number') rules.roundIdx = 0;
    return rules.rounds;
  }
  function saveSpy() {
    try { localStorage.setItem(SPY_KEY, JSON.stringify(spyState)); } catch (e) { /* 忽略 */ }
  }
  function isSpy(ti, pid) { return spyState.sel[ti].indexOf(pid) !== -1; }

  function placeSpyTab() {
    var tab = document.getElementById('spy-manage-tab');
    var m = document.getElementById('main-sections');
    if (!tab || !m) return;
    var cards = m.querySelectorAll('section.card:not(.module-hidden)');
    var anchor = null;
    for (var i = 0; i < cards.length; i++) {
      var r = cards[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0) { anchor = r; break; }
    }
    var refRect = anchor || m.getBoundingClientRect();
    var bar = document.querySelector('.party-bar');
    var barBottom = bar ? bar.getBoundingClientRect().bottom : 64;
    var tabW = tab.offsetWidth || 46;

    /* 独立悬浮在游戏模块左侧，留 14px 精致呼吸间距（不紧贴无缝，也不漂到最左边缘） */
    var gap = 14;
    var left = Math.round(refRect.left - tabW - gap);
    if (left < 10) left = 10;
    tab.style.left = left + 'px';

    /* 竖直方向随首张卡片顶部对齐，滚屏后柔和吸附在吸顶中控条下方 */
    var minTop = Math.round(barBottom + 20);
    var desiredTop = Math.round(refRect.top + 16);
    var maxTop = Math.max(minTop, window.innerHeight - 280);
    var top = Math.max(minTop, Math.min(maxTop, desiredTop));
    tab.style.top = top + 'px';
    tab.classList.add('is-positioned');

    /* 浮标顺序：管理台 → 流程单 → 卧底任务 → 抽卧底（自上而下） */
    var gap = 10;
    var baseTop = parseFloat(tab.style.top) || top;
    var nextTop = baseTop + (tab.offsetHeight || 64) + gap;
    var ftab = document.getElementById('party-flow-tab');
    if (ftab) {
      ftab.style.left = tab.style.left;
      ftab.style.top = nextTop + 'px';
      ftab.classList.add('is-positioned');
      nextTop += (ftab.offsetHeight || 64) + gap;
    }
    var mtab = document.getElementById('spy-mission-tab');
    if (mtab) {
      mtab.style.left = tab.style.left;
      mtab.style.top = nextTop + 'px';
      mtab.classList.add('is-positioned');
      nextTop += (mtab.offsetHeight || 64) + gap;
    }
    var wtab = document.getElementById('spy-wheel-tab');
    if (wtab && !wtab.hidden) {
      wtab.style.left = tab.style.left;
      wtab.style.top = nextTop + 'px';
      wtab.classList.add('is-positioned');
      nextTop += (wtab.offsetHeight || 64) + gap;
    }
    var rwtab = document.getElementById('spy-role-wheel-tab');
    if (rwtab) {
      rwtab.style.left = tab.style.left;
      rwtab.style.top = nextTop + 'px';
      rwtab.classList.add('is-positioned');
      nextTop += (rwtab.offsetHeight || 64) + gap;
    }
    var rctab = document.getElementById('spy-role-card-tab');
    if (rctab) {
      rctab.style.left = tab.style.left;
      rctab.style.top = nextTop + 'px';
      rctab.classList.add('is-positioned');
      nextTop += (rctab.offsetHeight || 64) + gap;
    }
    var stab = document.getElementById('party-score-tab');
    if (stab) {
      stab.style.left = tab.style.left;
      stab.style.top = nextTop + 'px';
      stab.classList.add('is-positioned');
    }
  }

  function buildSpyTeamsHtml() {
    var teams = (window.Players && Players.getTeams && Players.getTeams()) || [];
    if (!teams || teams.length < 2) return '<p class="spy-empty">还没有队伍</p>';

    var changed = false;
    var html = '<div class="spy-teams">';
    [0, 1].forEach(function (ti) {
      var team = teams[ti];
      var cls = ti === 0 ? 'a' : 'b';
      var players = team.players || [];
      var validIds = players.map(function (p) { return p.id; });
      var cleaned = spyState.sel[ti].filter(function (id) { return validIds.indexOf(id) !== -1; });
      if (cleaned.length !== spyState.sel[ti].length) {
        spyState.sel[ti] = cleaned;
        changed = true;
      }
      var count = spyState.sel[ti].length;
      var target = parseCount(spyState.targetCount && spyState.targetCount[ti], 1);
      var maxTarget = players.length > 0 ? players.length : 10;
      if (players.length > 0 && target > players.length) {
        target = players.length;
        spyState.targetCount[ti] = target;
        changed = true;
      }
      if (spyState.sel[ti].length > target && target > 0) {
        spyState.sel[ti] = spyState.sel[ti].slice(0, target);
        count = spyState.sel[ti].length;
        changed = true;
      } else if (target === 0 && spyState.sel[ti].length > 0) {
        spyState.sel[ti] = [];
        count = 0;
        changed = true;
      }

      var statusCls = (target > 0 && count === target) ? ' is-done' : '';
      html += '<div class="spy-team spy-team--' + cls + '">'
        + '<div class="spy-team-head">'
        + '<span class="spy-dot"></span>'
        + '<span class="spy-team-title">' + esc(team.name || (ti === 0 ? 'A 队' : 'B 队')) + '</span>'
        + '<span class="spy-team-count' + statusCls + '">已选 ' + count + ' / ' + target + ' 人</span>'
        + '</div>'
        + '<div class="spy-cfg-row">'
        + '<label class="spy-cfg-label">卧底人数'
        + '<input type="number" class="num-input spy-count-input" data-ti="' + ti + '" min="0" max="' + maxTarget + '" value="' + target + '">'
        + '</label>'
        + '<button type="button" class="btn btn--ghost btn--sm js-spy-rand" data-ti="' + ti + '" title="按设定人数随机抽取本队卧底">🎲 随机指派</button>'
        + '<button type="button" class="btn btn--ghost btn--sm js-spy-clear" data-ti="' + ti + '" title="清空本队已选卧底">清空</button>'
        + '</div>';
      if (!players.length) {
        html += '<p class="spy-empty">该队还没有玩家，先去「队伍与计分」添加</p>';
      } else {
        html += '<div class="spy-chips">';
        players.forEach(function (p) {
          var on = isSpy(ti, p.id);
          html += '<button type="button" class="spy-chip' + (on ? ' is-spy' : '') + '" data-ti="' + ti + '" data-pid="' + p.id + '">'
            + '<span class="spy-chip-avatar" style="background:' + (p.avatar ? '#fff' : (p.bg || '#FFE3ED')) + '">'
            + (p.avatar ? '<img src="' + p.avatar + '" alt="">' : esc(p.emoji || '🙂'))
            + '</span>'
            + '<span class="spy-chip-name">' + esc(p.name) + '</span>'
            + (on ? '<span class="spy-badge">卧底</span>' : '')
            + '</button>';
        });
        html += '</div>';
      }
      html += '</div>';
    });
    html += '</div>'
      + '<p class="hint">可自由设定每队卧底人数（允许设为 0 表示无卧底）；点选玩家即可设为/取消卧底，或点「随机指派」一键抽取。所有卧底身份仅在本密码管理台内可见。</p>';
    if (changed) saveSpy();
    return html;
  }

  /* ---------- 抽卧底规则（仅管理台可见） ---------- */
  function allPlayersFlat() {
    var teams = (window.Players && Players.getTeams && Players.getTeams()) || [];
    var out = [];
    [0, 1].forEach(function (ti) {
      var team = teams[ti] || {};
      (team.players || []).forEach(function (p) {
        out.push({ id: p.id, name: p.name, team: ti, teamName: team.name });
      });
    });
    return out;
  }
  /* 角色玩法用的全员列表：已分队玩家 + 待分队玩家（角色抽取不要求先分队） */
  function rolePlayersFlat() {
    var out = allPlayersFlat();
    var pending = (window.Players && Players.getPending && Players.getPending()) || [];
    pending.forEach(function (p) {
      if (p) out.push({ id: p.id, name: p.name || '玩家', team: -1, teamName: '待分队' });
    });
    return out;
  }
  function playerNameById(id) {
    var flat = allPlayersFlat();
    for (var i = 0; i < flat.length; i++) if (flat[i].id === id) return flat[i].name;
    return '(已删除)';
  }
  function buildWheelRulesHtml() {
    var rules = spyState.rules || defaultRules();
    var flat = allPlayersFlat();
    if (!flat.length) return '<p class="spy-empty">还没有玩家，先去「队伍与计分」添加</p>';

    if (!Array.isArray(rules.noDrawLove)) rules.noDrawLove = [];
    if (!Array.isArray(rules.noDrawRoyal)) rules.noDrawRoyal = [];
    function chipsFor(kind, arr) {
      return flat.map(function (p) {
        var off = arr.indexOf(p.id) !== -1;
        return '<button type="button" class="wr-chip' + (off ? ' is-off' : '') + '" data-id="' + p.id + '" data-kind="' + kind + '">'
          + esc(p.name) + '</button>';
      }).join('');
    }
    var chipLoveHtml = chipsFor('love', rules.noDrawLove);
    var chipRoyalHtml = chipsFor('royal', rules.noDrawRoyal);

    var optA = '<option value="">选择 A</option>' + flat.map(function (p) {
      return '<option value="' + p.id + '">' + esc((p.team === 0 ? 'A·' : 'B·') + p.name) + '</option>';
    }).join('');
    var optB = '<option value="">选择 B</option>' + flat.map(function (p) {
      return '<option value="' + p.id + '">' + esc((p.team === 0 ? 'A·' : 'B·') + p.name) + '</option>';
    }).join('');

    var pairsHtml = (rules.pairs || []).length
      ? (rules.pairs || []).map(function (pair, i) {
          return '<span class="wr-pair">' + esc(playerNameById(pair[0])) + ' ⇎ ' + esc(playerNameById(pair[1]))
            + '<button type="button" class="wr-pair-del js-wr-delpair" data-i="' + i + '" title="删除">✕</button></span>';
        }).join('')
      : '<span class="wr-empty">还没有互斥关系</span>';

    var byId = {};
    var numbers = ensureNumberMap(flat);
    flat.forEach(function (p) { byId[p.id] = { name: p.name, num: numbers[p.id] || 0 }; });
    var mapItems = flat.map(function (p) { return { n: numbers[p.id] || 0, name: p.name }; })
      .sort(function (a, b) { return a.n - b.n; })
      .map(function (it) { return '<span class="wr-num-item"><b>' + it.n + '</b>' + esc(it.name) + '</span>'; }).join('');
    var drawnValid = (rules.drawn || []).filter(function (id) { return byId[id]; });
    var drawnHtml = drawnValid.map(function (id) {
      var tp = (rules.drawnType && rules.drawnType[id]) || 'love';
      var badge = tp === 'royal' ? '👑 皇族' : '💗 恋爱咖';
      var caughtBtn = '';
      if (tp === 'love') {
        var isCaught = rules.caught && rules.caught[id];
        caughtBtn = ' <button type="button" class="mini-btn js-wr-caught" data-id="' + id + '"' + (isCaught ? ' disabled' : '') + ' title="恋爱咖被抓：扣5分">' + (isCaught ? '已扣5分' : '被抓-5') + '</button>';
      }
      return '<span class="wr-drawn-item">第 ' + byId[id].num + ' 号 · ' + esc(byId[id].name)
        + ' <span class="wr-type-badge wr-type--' + tp + '">' + badge + '</span>' + caughtBtn + '</span>';
    }).join('');
    var rounds = ensureRounds(rules);
    var totalPlayers = flat.length;
    var spyNeed = rules.spyCount; /* = 各轮中奖人数之和 */
    var roundsHtml = rounds.map(function (r, i) {
      var sel = r.type === 'royal' ? 'royal' : 'love';
      return '<div class="wr-round" data-i="' + i + '">'
        + '<span class="wr-round-no">第 ' + (i + 1) + ' 个卧底</span>'
        + '<label class="wr-round-field">中奖<input type="number" class="js-wr-win num-input" min="1" max="' + totalPlayers + '" step="1" value="' + r.win + '"></label>'
        + '<label class="wr-round-field">展示<input type="number" class="js-wr-show num-input" min="1" max="' + totalPlayers + '" step="1" value="' + r.show + '"></label>'
        + '<label class="wr-round-field">类型<select class="js-wr-type num-input">'
        + '<option value="love"' + (sel === 'love' ? ' selected' : '') + '>💗 恋爱咖</option>'
        + '<option value="royal"' + (sel === 'royal' ? ' selected' : '') + '>👑 皇族</option>'
        + '</select></label>'
        + '<button type="button" class="mini-btn js-wr-delround" title="删除这一轮">✕</button>'
        + '</div>';
    }).join('');

    return ''
      + '<div class="wr-block">'
      + '  <div class="wr-block-title">抽奖设定 <span>（每轮：实际中奖 / 转盘展示人数；水下逻辑，展示可少于中奖）</span></div>'
      + '  <div class="wr-rounds">' + roundsHtml + '</div>'
      + '  <button type="button" class="btn btn--ghost btn--sm js-wr-addround">＋ 添加一轮</button>'
      + '</div>'
      + '<div class="wr-block">'
      + '  <div class="wr-block-title">卧底人数 <span>（= 各轮中奖人数之和，自动计算）</span></div>'
      + '  <div class="wr-count"><b class="wr-count-num">' + spyNeed + '</b> 人 <span class="wr-count-hint">当前玩家 ' + totalPlayers + ' 人' + (spyNeed > totalPlayers ? '（超过玩家数，请调整）' : '') + '</span></div>'
      + '</div>'
      + '<label class="wr-toggle"><input type="checkbox" class="js-wr-norepeat"' + (rules.noRepeat ? ' checked' : '') + '> 不重复抽取（同一个人本轮只被抽中一次）</label>'
      + '<div class="wr-block">'
      + '  <div class="wr-block-head">'
      + '    <div class="wr-block-title">匿名号码对照 <span>（号码与玩家随机打乱对应；转盘只显示号码，此对照仅管理台可见，务必保密）</span></div>'
      + '    <button type="button" class="btn btn--ghost btn--sm js-wr-reshuffle" title="重新随机打乱号码，并清空已抽卧底记录">重置</button>'
      + '  </div>'
      + '  <div class="wr-num-map">' + mapItems + '</div>'
      + '</div>'
      + '<div class="wr-block">'
      + '  <div class="wr-block-title">禁抽名单 · 💗 恋爱咖 <span>（点选后此人不会被抽为恋爱咖）</span></div>'
      + '  <div class="wr-chips">' + chipLoveHtml + '</div>'
      + '</div>'
      + '<div class="wr-block">'
      + '  <div class="wr-block-title">禁抽名单 · 👑 皇族 <span>（点选后此人不会被抽为皇族）</span></div>'
      + '  <div class="wr-chips">' + chipRoyalHtml + '</div>'
      + '</div>'
      + '<div class="wr-block">'
      + '  <div class="wr-block-title">互斥关系 <span>（抽中其一，则另一个本轮不可再被抽中）</span></div>'
      + '  <div class="wr-pair-add">'
      + '    <select class="js-wr-a num-input">' + optA + '</select>'
      + '    <span class="wr-x">互斥</span>'
      + '    <select class="js-wr-b num-input">' + optB + '</select>'
      + '    <button type="button" class="btn btn--ghost btn--sm js-wr-addpair">＋ 添加</button>'
      + '  </div>'
      + '  <div class="wr-pairs">' + pairsHtml + '</div>'
      + '</div>'
      + '<div class="wr-drawn">已抽卧底：<b>' + drawnValid.length + ' / ' + spyNeed + '</b> 人'
      + '  <button type="button" class="btn btn--ghost btn--sm js-wr-reset">重置已抽</button></div>'
      + (drawnHtml ? '<div class="wr-drawn-list">' + drawnHtml + '</div>' : '<div class="wr-empty">还没有抽出卧底</div>');
  }

  /* ---------- 角色抽卡（新）：角色卡数据 / 新卧底规则 / 抽卡记录 ---------- */
  var ROLE_CARDS_KEY = 'bday_role_cards_v1';
  var ROLE_RULES_KEY = 'bday_role_rules_v1';
  var ROLE_DRAW_KEY = 'bday_role_draw_v1';
  var ROLE_CARDS_REPAIR_KEY = 'bday_role_cards_repair_v1';

  var ROLE_CARD_SEED = [
    { id: 'A', code: 'A', text: '恭喜你，你是练习生里的队长。统筹排练、安排分工，带领团队配合舞台，把控整体节奏。' },
    { id: 'B', code: 'B', text: '恭喜你，你是练习生里的主舞。舞蹈功底扎实，动作标准有力，负责带领大家抠舞蹈细节。' },
    { id: 'C', code: 'C', text: '恭喜你，你是练习生里的主 Rap。说唱气场强，咬字清晰，舞台上负责输出 rap 段落。' },
    { id: 'D', code: 'D', text: '恭喜你，你是练习生里的主唱。音色突出、高音稳定，是整首歌最核心的人声。' },
    { id: 'E', code: 'E', text: '恭喜你，你是练习生里的领唱。音色柔和适配和声，衔接段落，丰富歌曲层次。' },
    { id: 'F', code: 'F', text: '恭喜你，你是练习生里的门面。镜头感出众，外形亮眼，面对镜头表现力抓人。' },
    { id: 'G', code: 'G', text: '恭喜你，你是练习生里的氛围担当。活泼放得开，带动现场气氛，综艺感很强。' },
    { id: 'H', code: 'H', text: '恭喜你，你是练习生里的全能 ACE。唱跳都稳定均衡，哪里缺人就可以补哪里。' },
    { id: 'I', code: 'I', text: '恭喜你，你是练习生里的演技表情担当。表情管理细腻，擅长用神态传递舞台情绪。' },
    { id: 'J', code: 'J', text: '恭喜你，你是刚入社不久的新人，暂时还没有固定定位。还在摸索适合自己的风格，一直在努力学习各个板块，持续成长。' }
  ];
  function defaultRoleCards() {
    return ROLE_CARD_SEED.map(function (r) { return { id: r.id, code: r.code, text: r.text }; });
  }
  /* 一次性修复：老版本/误删导致本地角色表缺少默认 A–J 时，把缺失的默认角色补回来（只执行一次，之后仍可正常删除） */
  function mergeDefaultRolesOnce(cards) {
    var repaired = false;
    try { repaired = localStorage.getItem(ROLE_CARDS_REPAIR_KEY) === '1'; } catch (e) { return cards; }
    if (repaired) return cards;
    var byId = {};
    cards.forEach(function (c) { byId[c.id] = c; });
    var defs = defaultRoleCards();
    var out = [];
    var added = false;
    defs.forEach(function (d) {
      if (byId[d.id]) { out.push(byId[d.id]); delete byId[d.id]; }
      else { out.push(d); added = true; }
    });
    cards.forEach(function (c) { if (byId[c.id]) { out.push(c); delete byId[c.id]; } });
    try { localStorage.setItem(ROLE_CARDS_REPAIR_KEY, '1'); } catch (e) { /* 忽略 */ }
    if (added) saveRoleCards(out);
    return out;
  }
  function loadRoleCards() {
    try {
      var raw = localStorage.getItem(ROLE_CARDS_KEY);
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length) {
          var out = [], used = {};
          arr.forEach(function (r, i) {
            if (!r || typeof r !== 'object') return;
            var id = String(r.id || ('role-' + i));
            if (used[id]) id = id + '-' + i;
            used[id] = true;
            out.push({ id: id, code: String(r.code || id), text: String(r.text == null ? '' : r.text) });
          });
          if (out.length) return mergeDefaultRolesOnce(out);
        }
      }
    } catch (e) { /* 忽略 */ }
    try { localStorage.setItem(ROLE_CARDS_REPAIR_KEY, '1'); } catch (e) { /* 忽略 */ }
    return defaultRoleCards();
  }
  function saveRoleCards(list) {
    try { localStorage.setItem(ROLE_CARDS_KEY, JSON.stringify(list)); } catch (e) { /* 忽略 */ }
  }
  function defaultRoleRules() {
    return { rounds: [
      { count: 1, type: 'love', roles: [] },
      { count: 1, type: 'love', roles: [] },
      { count: 1, type: 'royal', roles: [] }
    ] };
  }
  function ensureRoleRounds(rules) {
    if (!rules || typeof rules !== 'object') rules = defaultRoleRules();
    if (!Array.isArray(rules.rounds) || !rules.rounds.length) rules.rounds = defaultRoleRules().rounds;
    for (var i = 0; i < rules.rounds.length; i++) {
      var r = rules.rounds[i];
      if (!r || typeof r !== 'object') { r = {}; rules.rounds[i] = r; }
      var c = parseInt(r.count, 10);
      if (isNaN(c) || c < 1) c = 1;
      if (c > 20) c = 20;
      r.count = c;
      if (r.type !== 'royal' && r.type !== 'love' && r.type !== 'sea') r.type = 'love';
      r.roles = Array.isArray(r.roles) ? r.roles.map(String) : [];
    }
    return rules;
  }
  function loadRoleRules() {
    var rules = null;
    try {
      var raw = localStorage.getItem(ROLE_RULES_KEY);
      if (raw) rules = JSON.parse(raw);
    } catch (e) { rules = null; }
    rules = ensureRoleRounds(rules || defaultRoleRules());
    /* 禁抽名单（被选中的玩家不会抽到卧底角色）；旧版按类型拆分/互斥之前的禁抽记录自动合并迁移 */
    if (!Array.isArray(rules.noDraw)) {
      var legacy = [];
      try {
        var spyRaw = localStorage.getItem(SPY_KEY);
        var sp = spyRaw ? JSON.parse(spyRaw) : null;
        var sr = sp && sp.rules ? sp.rules : null;
        if (sr) {
          var baseNo = Array.isArray(sr.noDraw) ? sr.noDraw : [];
          var loveNo = Array.isArray(sr.noDrawLove) ? sr.noDrawLove : baseNo;
          var royalNo = Array.isArray(sr.noDrawRoyal) ? sr.noDrawRoyal : baseNo;
          [loveNo, royalNo].forEach(function (arr) {
            arr.forEach(function (id) {
              id = String(id);
              if (legacy.indexOf(id) === -1) legacy.push(id);
            });
          });
        }
      } catch (e) { legacy = []; }
      rules.noDraw = legacy;
      try { localStorage.setItem(ROLE_RULES_KEY, JSON.stringify(ensureRoleRounds(rules))); } catch (e2) { /* 忽略 */ }
    } else {
      rules.noDraw = rules.noDraw.map(String);
    }
    var cards = loadRoleCards();
    var ids = {};
    cards.forEach(function (c) { ids[c.id] = true; });
    var used = {};
    rules.rounds.forEach(function (r) {
      r.roles = r.roles.filter(function (id) {
        if (!ids[id] || used[id]) return false;
        used[id] = true;
        return true;
      });
      if (r.roles.length > r.count) r.count = r.roles.length;
    });
    return rules;
  }
  function saveRoleRules(rules) {
    try { localStorage.setItem(ROLE_RULES_KEY, JSON.stringify(ensureRoleRounds(rules))); } catch (e) { /* 忽略 */ }
  }
  function loadRoleDraw() {
    var st = { assignments: {} };
    try {
      var raw = localStorage.getItem(ROLE_DRAW_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object' && o.assignments && typeof o.assignments === 'object') st.assignments = o.assignments;
      }
    } catch (e) { /* 忽略 */ }
    return st;
  }
  function saveRoleDraw(st) {
    try { localStorage.setItem(ROLE_DRAW_KEY, JSON.stringify(st)); } catch (e) { /* 忽略 */ }
  }
  function roleUndercoverMap() {
    var rules = loadRoleRules();
    var map = {};
    rules.rounds.forEach(function (r) {
      r.roles.forEach(function (id) { if (!map[id]) map[id] = (r.type === 'royal') ? 'royal' : (r.type === 'sea' ? 'sea' : 'love'); });
    });
    return map;
  }
  /* 按「规则设定」里每轮所选卧底角色的先后顺序，得到卧底角色列表（对应卧底 A/B/C 槽位） */
  function orderedUndercoverRoles() {
    var rules = loadRoleRules();
    var under = roleUndercoverMap();
    var cards = loadRoleCards();
    var valid = {};
    cards.forEach(function (c) { valid[c.id] = true; });
    var out = [], seen = {};
    rules.rounds.forEach(function (r) {
      r.roles.forEach(function (id) {
        if (under[id] && valid[id] && !seen[id]) { seen[id] = true; out.push({ id: id, type: under[id] }); }
      });
    });
    return out;
  }

  function buildRoleConfigHtml() {
    var cards = loadRoleCards();
    var rows = cards.map(function (r) {
      return '<div class="rc-row" data-id="' + esc(r.id) + '">'
        + '<input type="text" class="rc-code js-role-code" maxlength="3" value="' + esc(r.code) + '" aria-label="角色代号">'
        + '<textarea class="rc-text js-role-text" rows="2" placeholder="角色卡片文案（支持 *重点*、==底色==、__下划线__、~~删除线~~、`标签` 高亮）">' + esc(r.text) + '</textarea>'
        + '<button type="button" class="mini-btn js-role-del" title="删除这个角色">✕</button>'
        + '</div>';
    }).join('');
    return '<div class="rc-list">' + rows + '</div>'
      + '<div class="rc-btns">'
      + '  <button type="button" class="btn btn--ghost btn--sm js-role-add">＋ 添加角色</button>'
      + '  <button type="button" class="btn btn--ghost btn--sm js-role-defaults">恢复默认角色 A–J</button>'
      + '</div>'
      + '<p class="rc-hint">共 ' + cards.length + ' 个角色 · 抽角色转盘按剩余角色抽取；角色代号与文案都可修改。</p>';
  }

  function buildRoleRulesHtml() {
    var rules = loadRoleRules();
    var cards = loadRoleCards();
    var flat = rolePlayersFlat();
    var cardById = {};
    cards.forEach(function (c) { cardById[c.id] = c; });
    var map = roleUndercoverMap();
    var draws = loadRoleDraw();

    function usedInOtherRound(roleId, roundIdx) {
      for (var i = 0; i < rules.rounds.length; i++) {
        if (i !== roundIdx && rules.rounds[i].roles.indexOf(roleId) !== -1) return i + 1;
      }
      return 0;
    }
    var roundsHtml = rules.rounds.map(function (r, i) {
      var picked = r.roles.filter(function (id) { return cardById[id]; });
      var chips = cards.map(function (c) {
        var on = picked.indexOf(c.id) !== -1;
        var other = on ? 0 : usedInOtherRound(c.id, i);
        return '<button type="button" class="rr-role-chip' + (on ? ' is-on' : '') + (other ? ' is-used' : '') + '" data-role="' + esc(c.id) + '" title="'
          + (other ? ('该角色已配置在第 ' + other + ' 个卧底') : ('选择角色 ' + esc(c.code || c.id))) + '">' + esc(c.code || c.id) + '</button>';
      }).join('');
      var miss = Math.max(0, r.count - picked.length);
      return '<div class="rr-round" data-i="' + i + '">'
        + '<div class="rr-round-head">'
        + '  <span class="wr-round-no">第 ' + (i + 1) + ' 个卧底</span>'
        + '  <label class="wr-round-field">卧底数量<input type="number" class="js-rr-count num-input" min="1" max="' + cards.length + '" step="1" value="' + r.count + '"></label>'
        + '  <label class="wr-round-field">卧底类型<select class="js-rr-type num-input">'
        + '    <option value="love"' + (r.type === 'love' ? ' selected' : '') + '>💗 恋爱咖</option>'
        + '    <option value="royal"' + (r.type === 'royal' ? ' selected' : '') + '>👑 皇族</option>'
        + '    <option value="sea"' + (r.type === 'sea' ? ' selected' : '') + '>🌊 海王</option>'
        + '  </select></label>'
        + '  <span class="rr-picked">已选 ' + picked.length + ' / ' + r.count + '</span>'
        + '  <button type="button" class="mini-btn js-rr-del" title="删除这个卧底">✕</button>'
        + '</div>'
        + '<div class="rr-roles">' + chips + '</div>'
        + (miss ? '<div class="rr-warn">还需要勾选 ' + miss + ' 个卧底角色</div>' : '')
        + '</div>';
    }).join('');

    var loveRoles = [], royalRoles = [], seaRoles = [];
    cards.forEach(function (c) {
      if (map[c.id] === 'love') loveRoles.push(c.code || c.id);
      else if (map[c.id] === 'royal') royalRoles.push(c.code || c.id);
      else if (map[c.id] === 'sea') seaRoles.push(c.code || c.id);
    });
    var drawnValid = flat.filter(function (p) { return draws.assignments[p.id]; });
    var drawnHtml = drawnValid.map(function (p) {
      var a = draws.assignments[p.id];
      var role = cardById[a.roleId];
      var badge = !role ? '（角色已删除）' : (map[role.id] === 'royal' ? ' 👑 皇族' : (map[role.id] === 'sea' ? ' 🌊 海王' : (map[role.id] === 'love' ? ' 💗 恋爱咖' : '')));
      return '<span class="wr-drawn-item">' + esc(p.name) + ' → ' + (role ? esc(role.code || role.id) : '?') + badge + '</span>';
    }).join('');
    var targetDraws = Math.min(cards.length, flat.length || cards.length);

    return ''
      + '<div class="wr-block rr-block">'
      + '  <div class="wr-block-title">角色抽取 · 卧底设定 <span>（每个卧底配置：数量、类型（恋爱咖 / 皇族 / 海王）、对应哪些卧底角色 A–J）</span></div>'
      + '  <div class="rr-rounds">' + roundsHtml + '</div>'
      + '  <button type="button" class="btn btn--ghost btn--sm js-rr-addround">＋ 添加一个卧底</button>'
      + '</div>'
      + '<div class="wr-block rr-block">'
      + '  <div class="wr-block-title">禁抽名单 <span>（点击选中后，该玩家不会抽到卧底角色——恋爱咖、皇族、海王都排除）</span></div>'
      + (flat.length
          ? '<div class="rr-ban-chips">' + flat.map(function (p) {
              var on = rules.noDraw.indexOf(p.id) !== -1;
              return '<button type="button" class="rr-ban-chip' + (on ? ' is-on' : '') + '" data-pid="' + esc(p.id) + '" title="' + (on ? '点击取消禁抽' : '点击设为禁抽（不会抽到卧底角色）') + '">' + (on ? '🚫 ' : '') + esc(p.name) + '</button>';
            }).join('') + '</div>'
          : '<div class="wr-empty">还没有玩家</div>')
      + '  <p class="rc-hint">已选 ' + flat.filter(function (p) { return rules.noDraw.indexOf(p.id) !== -1; }).length + ' 人；禁抽只排除卧底角色，普通角色仍可正常抽到。互斥关系不再使用。</p>'
      + '</div>'
      + '<div class="wr-block">'
      + '  <div class="wr-block-title">卧底汇总 <span>（根据上面所选角色自动汇总）</span></div>'
      + '  <div class="rr-summary">'
      + '    <div class="rr-sum-item"><b>共 ' + rules.rounds.length + ' 个卧底</b> · 合计卧底 <b>' + (loveRoles.length + royalRoles.length + seaRoles.length) + '</b> 人</div>'
      + '    <div class="rr-sum-item">💗 恋爱咖角色：' + (loveRoles.length ? loveRoles.join('、') : '<span class="wr-empty">未配置</span>') + '</div>'
      + '    <div class="rr-sum-item">👑 皇族角色：' + (royalRoles.length ? royalRoles.join('、') : '<span class="wr-empty">未配置</span>') + '</div>'
      + '    <div class="rr-sum-item">🌊 海王角色：' + (seaRoles.length ? seaRoles.join('、') : '<span class="wr-empty">未配置</span>') + '</div>'
      + '  </div>'
      + '</div>'
      + '<div class="wr-drawn">已抽角色：<b>' + drawnValid.length + ' / ' + targetDraws + '</b> 人'
      + '  <button type="button" class="btn btn--ghost btn--sm js-rr-reset-draw">重置已抽角色</button></div>'
      + (drawnHtml ? '<div class="wr-drawn-list">' + drawnHtml + '</div>' : '<div class="wr-empty">还没有玩家抽角色</div>');
  }

  function buildTitlesSectionHtml() {
    var modRows = MODULE_ORDER_FOR_TITLES.map(function (k) {
      return '<label class="mgr-title-field">'
        + '<span class="mgr-title-tag">' + esc(DEFAULT_TITLES.modules[k]) + '</span>'
        + '<input type="text" class="mgr-title-input js-mod-title" data-key="' + k + '" maxlength="18" value="' + esc(customTitles.modules[k] || DEFAULT_TITLES.modules[k]) + '">'
        + '</label>';
    }).join('');

    return '<div class="mgr-section">'
      + '<div class="mgr-section-head">'
      + '<span class="mgr-section-num">1</span>'
      + '<h4 class="mgr-section-title">修改题目与模块名称</h4>'
      + '<button type="button" class="btn btn--ghost btn--sm js-titles-reset">恢复默认名称</button>'
      + '</div>'
      + '<div class="mgr-site-row">'
      + '<label class="mgr-title-field mgr-title-field--wide">'
      + '<span class="mgr-title-tag">活动主标题</span>'
      + '<input type="text" class="mgr-title-input js-site-title" maxlength="20" value="' + esc(customTitles.siteTitle) + '">'
      + '</label>'
      + '<label class="mgr-title-field mgr-title-field--wide">'
      + '<span class="mgr-title-tag">副标题</span>'
      + '<input type="text" class="mgr-title-input js-site-sub" maxlength="36" value="' + esc(customTitles.siteSub) + '">'
      + '</label>'
      + '</div>'
      + '<div class="mgr-titles-grid">' + modRows + '</div>'
      + '</div>';
  }

  function openSpyManager() {
    if (spyOverlay) { spyOverlay.remove(); spyOverlay = null; }
    var ov = document.createElement('div');
    ov.className = 'party-modal-overlay';
    ov.hidden = true;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="party-modal-box spy-mgr-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '<span class="party-modal-ico" data-theme-icon="players" aria-hidden="true"></span>'
      + '<h3 class="party-modal-title">管理台</h3>'
      + '<button type="button" class="party-modal-close js-spy-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body">'
      + buildTitlesSectionHtml()
      + '<div class="mgr-section">'
      + '  <div class="mgr-section-head">'
      + '    <span class="mgr-section-num">2</span>'
      + '    <h4 class="mgr-section-title">规则设定</h4>'
      + '    <span class="mgr-section-sub">进入即可查看与修改（实时保存）</span>'
      + '    <span class="mgr-section-tip" id="spy-inline-tip" hidden></span>'
      + '  </div>'
      + '  <div id="spy-rules-body" hidden></div>'
      + '  <div id="spy-role-rules-body"></div>'
      + '</div>'
      + '<div class="mgr-section">'
      + '  <div class="mgr-section-head">'
      + '    <span class="mgr-section-num">3</span>'
      + '    <h4 class="mgr-section-title">角色信息配置</h4>'
      + '    <span class="mgr-section-sub">玩家抽到的角色卡文案（默认 A–J，可增删改）</span>'
      + '  </div>'
      + '  <div id="spy-role-cfg-body"></div>'
      + '</div>'
      + '</div>'
      + '<div class="party-modal-actions"><button type="button" class="btn js-spy-done">保存并关闭</button></div>'
      + '</div>';
    document.body.appendChild(ov);
    spyOverlay = ov;
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

    var spyBody = ov.querySelector('#spy-mgr-body');
    var tipEl = ov.querySelector('#spy-inline-tip');
    var tipTimer = null;

    function flashTip(text) {
      if (!tipEl) return;
      tipEl.textContent = text;
      tipEl.hidden = false;
      if (tipTimer) clearTimeout(tipTimer);
      tipTimer = setTimeout(function () { tipEl.hidden = true; }, 2200);
    }

    function refreshSpyBody() {
      if (!spyBody) return;
      spyBody.innerHTML = buildSpyTeamsHtml();
    }
    refreshSpyBody();

    /* 规则设定默认收起：点击才展开（避免玩家看到抽卧底规则） */
    var rulesGate = ov.querySelector('#spy-rules-gate');
    var revealRulesBtn = ov.querySelector('.js-reveal-rules');
    if (revealRulesBtn) {
      revealRulesBtn.addEventListener('click', function () {
        if (roleRulesBody) roleRulesBody.hidden = false;
        if (rulesGate) rulesGate.style.display = 'none';
        refreshRoleRulesBody();
        playSfx('switch');
      });
    }

    /* 抽卧底规则渲染 + 绑定 */
    var rulesBody = ov.querySelector('#spy-rules-body');
    function refreshRulesBody() {
      if (!rulesBody) return;
      rulesBody.innerHTML = buildWheelRulesHtml();
    }
    if (rulesBody && !rulesBody.hidden) refreshRulesBody();
    if (rulesBody) {
      rulesBody.addEventListener('change', function (e) {
        if (!spyState.rules) spyState.rules = defaultRules();
        if (e.target.classList.contains('js-wr-win') || e.target.classList.contains('js-wr-show')) {
          var row = e.target.closest('.wr-round');
          var ri = Number(row.getAttribute('data-i'));
          var rounds = ensureRounds(spyState.rules);
          var r = rounds[ri]; if (!r) return;
          var pc2 = allPlayersFlat().length || 1;
          var val = parseInt(e.target.value, 10); if (isNaN(val) || val < 1) val = 1;
          if (val > pc2) val = pc2;
          if (e.target.classList.contains('js-wr-win')) {
            r.win = val;
            if (r.show > r.win) r.show = r.win;
          } else {
            r.show = val;
            if (r.show > r.win) r.show = r.win;
          }
          saveSpy();
          playSfx('switch');
          refreshRulesBody();
          return;
        }
        if (e.target.classList.contains('js-wr-type')) {
          var rowT = e.target.closest('.wr-round');
          var rt = Number(rowT.getAttribute('data-i'));
          var roundsT = ensureRounds(spyState.rules);
          if (roundsT[rt]) { roundsT[rt].type = e.target.value === 'royal' ? 'royal' : 'love'; }
          saveSpy();
          playSfx('switch');
          refreshRulesBody();
          return;
        }
        if (!e.target.classList.contains('js-wr-norepeat')) return;
        spyState.rules.noRepeat = e.target.checked;
        saveSpy();
        playSfx('switch');
      });
      rulesBody.addEventListener('click', function (e) {
        if (!spyState.rules) spyState.rules = defaultRules();
        if (e.target.closest('.js-wr-addround')) {
          ensureRounds(spyState.rules);
          spyState.rules.rounds.push({ win: 1, show: 1 });
          ensureRounds(spyState.rules);
          saveSpy(); playSfx('switch'); refreshRulesBody();
          return;
        }
        var delRound = e.target.closest('.js-wr-delround');
        if (delRound) {
          ensureRounds(spyState.rules);
          if (spyState.rules.rounds.length > 1) {
            var dri = Number(delRound.closest('.wr-round').getAttribute('data-i'));
            spyState.rules.rounds.splice(dri, 1);
            ensureRounds(spyState.rules);
          } else {
            flashTip('至少保留一轮');
          }
          saveSpy(); playSfx('switch'); refreshRulesBody();
          return;
        }
        if (e.target.closest('.js-wr-reshuffle')) {
          reshuffleNumberMap();
          spyState.rules.roundIdx = 0;
          saveSpy();
          playSfx('switch');
          refreshRulesBody();
          flashTip('号码已重新打乱，已抽卧底记录已清空');
          return;
        }
        var chip = e.target.closest('.wr-chip');
        if (chip) {
          var id = chip.dataset.id;
          var kind = chip.dataset.kind === 'royal' ? 'royal' : 'love';
          var key = kind === 'royal' ? 'noDrawRoyal' : 'noDrawLove';
          if (!Array.isArray(spyState.rules[key])) spyState.rules[key] = [];
          var arr = spyState.rules[key];
          var idx = arr.indexOf(id);
          if (idx === -1) arr.push(id); else arr.splice(idx, 1);
          saveSpy(); playSfx('switch'); refreshRulesBody();
          return;
        }
        if (e.target.closest('.js-wr-addpair')) {
          var selA = rulesBody.querySelector('.js-wr-a');
          var selB = rulesBody.querySelector('.js-wr-b');
          var a = selA && selA.value, b = selB && selB.value;
          if (!a || !b) { flashTip('请先选择两个玩家'); return; }
          if (a === b) { flashTip('不能选择同一个人'); return; }
          var dup = spyState.rules.pairs.some(function (p) {
            return (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a);
          });
          if (dup) { flashTip('这对互斥关系已存在'); return; }
          spyState.rules.pairs.push([a, b]);
          saveSpy(); playSfx('switch'); refreshRulesBody();
          return;
        }
        var delBtn = e.target.closest('.js-wr-delpair');
        if (delBtn) {
          var pi = Number(delBtn.dataset.i);
          spyState.rules.pairs.splice(pi, 1);
          saveSpy(); playSfx('switch'); refreshRulesBody();
          return;
        }
        var caughtBtn = e.target.closest('.js-wr-caught');
        if (caughtBtn && !caughtBtn.disabled) {
          var cpid = caughtBtn.getAttribute('data-id');
          if (!spyState.rules.caught) spyState.rules.caught = {};
          if (!spyState.rules.caught[cpid]) {
            spyState.rules.caught[cpid] = true;
            if (window.Players && Players.addScore) Players.addScore(cpid, -5);
            saveSpy(); playSfx('minus'); refreshRulesBody();
            flashTip('恋爱咖被抓出谈恋爱，已扣 5 分');
          }
          return;
        }
        if (e.target.closest('.js-wr-reset')) {
          spyState.rules.drawn = [];
          spyState.rules.drawnShown = [];
          spyState.rules.drawnType = {};
          spyState.rules.drawnShownType = {};
          spyState.rules.caught = {};
          spyState.rules.roundIdx = 0;
          saveSpy(); playSfx('switch'); refreshRulesBody(); flashTip('已重置抽卧底记录');
          return;
        }
      });
    }

    /* ---- 新：角色抽取规则（旧抽奖规则保留但已下线，只在代码里保留） ---- */
    var roleRulesBody = ov.querySelector('#spy-role-rules-body');
    function refreshRoleRulesBody() {
      if (!roleRulesBody) return;
      roleRulesBody.innerHTML = buildRoleRulesHtml();
    }
    if (roleRulesBody && !roleRulesBody.hidden) refreshRoleRulesBody();
    if (roleRulesBody) {
      roleRulesBody.addEventListener('change', function (e) {
        var rules = loadRoleRules();
        if (e.target.classList.contains('js-rr-count')) {
          var row = e.target.closest('.rr-round'); if (!row) return;
          var ri = Number(row.getAttribute('data-i'));
          var r = rules.rounds[ri]; if (!r) return;
          var cards = loadRoleCards();
          var v = parseInt(e.target.value, 10);
          if (isNaN(v) || v < 1) v = 1;
          if (v > cards.length) v = cards.length;
          if (v < 1) v = 1;
          r.count = v;
          if (r.roles.length > v) r.roles = r.roles.slice(0, v);
          saveRoleRules(rules); playSfx('switch'); refreshRoleRulesBody();
          return;
        }
        if (e.target.classList.contains('js-rr-type')) {
          var rowT = e.target.closest('.rr-round'); if (!rowT) return;
          var rix = Number(rowT.getAttribute('data-i'));
          var rt = rules.rounds[rix]; if (!rt) return;
          rt.type = e.target.value === 'royal' ? 'royal' : (e.target.value === 'sea' ? 'sea' : 'love');
          saveRoleRules(rules); playSfx('switch'); refreshRoleRulesBody();
          return;
        }
      });
      roleRulesBody.addEventListener('click', function (e) {
        var rules = loadRoleRules();
        var banChip = e.target.closest('.rr-ban-chip');
        if (banChip) {
          var banPid = banChip.getAttribute('data-pid');
          var banName = '';
          rolePlayersFlat().forEach(function (p) { if (p.id === banPid) banName = p.name; });
          if (!Array.isArray(rules.noDraw)) rules.noDraw = [];
          var banIdx = rules.noDraw.indexOf(banPid);
          if (banIdx === -1) {
            rules.noDraw.push(banPid);
            /* 若该玩家已经抽到卧底角色，撤销这次抽取，恢复待抽状态并返回角色池 */
            var drawSt = loadRoleDraw();
            var curA = drawSt.assignments[banPid];
            var underMap2 = roleUndercoverMap();
            if (curA && curA.roleId && underMap2[curA.roleId]) {
              delete drawSt.assignments[banPid];
              saveRoleDraw(drawSt);
              flashTip((banName || '该玩家') + ' 已设为禁抽，并撤销了已抽到的卧底角色，请重新抽');
            } else {
              flashTip((banName || '该玩家') + ' 已设为禁抽卧底');
            }
          } else {
            rules.noDraw.splice(banIdx, 1);
            flashTip((banName || '该玩家') + ' 已取消禁抽');
          }
          saveRoleRules(rules);
          playSfx('switch');
          refreshRoleRulesBody();
          if (roleWheelRefresh) roleWheelRefresh();
          return;
        }
        if (e.target.closest('.js-rr-addround')) {
          rules.rounds.push({ count: 1, type: 'love', roles: [] });
          saveRoleRules(rules); playSfx('switch'); refreshRoleRulesBody();
          return;
        }
        var delRound = e.target.closest('.js-rr-del');
        if (delRound) {
          if (rules.rounds.length > 1) {
            var dri = Number(delRound.closest('.rr-round').getAttribute('data-i'));
            rules.rounds.splice(dri, 1);
          } else {
            flashTip('至少保留一个卧底');
          }
          saveRoleRules(rules); playSfx('switch'); refreshRoleRulesBody();
          return;
        }
        var chip = e.target.closest('.rr-role-chip');
        if (chip) {
          var rowC = chip.closest('.rr-round'); if (!rowC) return;
          var ci = Number(rowC.getAttribute('data-i'));
          var rc = rules.rounds[ci]; if (!rc) return;
          var rid = chip.getAttribute('data-role');
          var pos = rc.roles.indexOf(rid);
          if (pos !== -1) {
            rc.roles.splice(pos, 1);
          } else {
            var other = 0;
            for (var oi = 0; oi < rules.rounds.length; oi++) {
              if (oi !== ci && rules.rounds[oi].roles.indexOf(rid) !== -1) { other = oi + 1; break; }
            }
            if (other) { flashTip('该角色已配置在第 ' + other + ' 个卧底'); return; }
            if (rc.roles.length >= rc.count) { flashTip('当前卧底数量为 ' + rc.count + '，请先调整数量再选择更多角色'); return; }
            rc.roles.push(rid);
          }
          saveRoleRules(rules); playSfx('switch'); refreshRoleRulesBody();
          return;
        }
        if (e.target.closest('.js-rr-reset-draw')) {
          saveRoleDraw({ assignments: {} });
          playSfx('switch'); refreshRoleRulesBody(); flashTip('已重置所有已抽角色');
          if (roleWheelRefresh) roleWheelRefresh();
          return;
        }
      });
    }

    /* ---- 新：角色信息配置（可增删改） ---- */
    var roleCfgBody = ov.querySelector('#spy-role-cfg-body');
    function refreshRoleCfgBody() {
      if (!roleCfgBody) return;
      roleCfgBody.innerHTML = buildRoleConfigHtml();
    }
    refreshRoleCfgBody();
    if (roleCfgBody) {
      roleCfgBody.addEventListener('input', function (e) {
        var row = e.target.closest('.rc-row'); if (!row) return;
        var id = row.getAttribute('data-id');
        var cards = loadRoleCards();
        var card = null;
        for (var i = 0; i < cards.length; i++) if (cards[i].id === id) { card = cards[i]; break; }
        if (!card) return;
        if (e.target.classList.contains('js-role-text')) card.text = e.target.value;
        else if (e.target.classList.contains('js-role-code')) card.code = e.target.value;
        saveRoleCards(cards);
      });
      roleCfgBody.addEventListener('change', function (e) {
        if (e.target.classList.contains('js-role-code') && roleRulesBody && !roleRulesBody.hidden) refreshRoleRulesBody();
      });
      roleCfgBody.addEventListener('click', function (e) {
        if (e.target.closest('.js-role-add')) {
          var cards = loadRoleCards();
          var codes = {};
          cards.forEach(function (c) { codes[String(c.code || '').toUpperCase()] = true; });
          var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
          var code = '';
          for (var ai = 0; ai < alphabet.length; ai++) if (!codes[alphabet[ai]]) { code = alphabet[ai]; break; }
          if (!code) code = '角' + (cards.length + 1);
          var newId = 'role-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1000);
          cards.push({ id: newId, code: code, text: '' });
          saveRoleCards(cards);
          playSfx('switch');
          refreshRoleCfgBody();
          if (roleRulesBody && !roleRulesBody.hidden) refreshRoleRulesBody();
          return;
        }
        if (e.target.closest('.js-role-defaults')) {
          var defs = defaultRoleCards();
          saveRoleCards(defs);
          var validIds = {};
          defs.forEach(function (c) { validIds[c.id] = true; });
          var rules3 = loadRoleRules();
          rules3.rounds.forEach(function (r) {
            r.roles = r.roles.filter(function (rid) { return validIds[rid]; });
            if (r.count > defs.length) r.count = defs.length;
            if (r.count < 1) r.count = 1;
          });
          saveRoleRules(rules3);
          var st3 = loadRoleDraw();
          Object.keys(st3.assignments).forEach(function (pid) {
            if (!st3.assignments[pid] || !validIds[st3.assignments[pid].roleId]) delete st3.assignments[pid];
          });
          saveRoleDraw(st3);
          playSfx('switch');
          refreshRoleCfgBody();
          if (roleRulesBody && !roleRulesBody.hidden) refreshRoleRulesBody();
          flashTip('已恢复默认角色 A–J');
          return;
        }
        var delBtn = e.target.closest('.js-role-del');
        if (delBtn) {
          var row = delBtn.closest('.rc-row'); if (!row) return;
          var idDel = row.getAttribute('data-id');
          var cards2 = loadRoleCards();
          var next = cards2.filter(function (c) { return c.id !== idDel; });
          if (!next.length) { flashTip('至少保留一个角色'); return; }
          saveRoleCards(next);
          var rules2 = loadRoleRules();
          rules2.rounds.forEach(function (r) {
            r.roles = r.roles.filter(function (rid) { return rid !== idDel; });
            if (r.count > next.length) r.count = next.length;
            if (r.count < 1) r.count = 1;
          });
          saveRoleRules(rules2);
          var st = loadRoleDraw();
          Object.keys(st.assignments).forEach(function (pid) {
            if (st.assignments[pid] && st.assignments[pid].roleId === idDel) delete st.assignments[pid];
          });
          saveRoleDraw(st);
          playSfx('switch');
          refreshRoleCfgBody();
          if (roleRulesBody && !roleRulesBody.hidden) refreshRoleRulesBody();
          return;
        }
      });
    }

    /* 实时保存修改的主标题与各模块名称 */
    function readTitlesFromInputs() {
      var stInput = ov.querySelector('.js-site-title');
      var subInput = ov.querySelector('.js-site-sub');
      if (stInput && stInput.value.trim()) customTitles.siteTitle = stInput.value.trim();
      if (subInput && subInput.value.trim()) customTitles.siteSub = subInput.value.trim();
      var modInputs = ov.querySelectorAll('.js-mod-title');
      for (var i = 0; i < modInputs.length; i++) {
        var k = modInputs[i].dataset.key;
        var val = modInputs[i].value.trim();
        if (k && val) customTitles.modules[k] = val;
      }
      saveTitles();
      applyTitlesToDom();
    }

    ov.addEventListener('input', function (e) {
      if (e.target.classList.contains('mgr-title-input')) {
        readTitlesFromInputs();
      }
    });

    var resetTitlesBtn = ov.querySelector('.js-titles-reset');
    if (resetTitlesBtn) {
      resetTitlesBtn.addEventListener('click', function () {
        customTitles.siteTitle = DEFAULT_TITLES.siteTitle;
        customTitles.siteSub = DEFAULT_TITLES.siteSub;
        MODULE_ORDER_FOR_TITLES.forEach(function (k) { customTitles.modules[k] = DEFAULT_TITLES.modules[k]; });
        saveTitles();
        applyTitlesToDom();
        var stInput = ov.querySelector('.js-site-title');
        var subInput = ov.querySelector('.js-site-sub');
        if (stInput) stInput.value = customTitles.siteTitle;
        if (subInput) subInput.value = customTitles.siteSub;
        var modInputs = ov.querySelectorAll('.js-mod-title');
        for (var i = 0; i < modInputs.length; i++) {
          var k = modInputs[i].dataset.key;
          if (k) modInputs[i].value = customTitles.modules[k];
        }
        playSfx('switch');
        flashTip('已恢复全部默认名称');
      });
    }

    /* 卧底人数设定 + 随机指派 + 清空 + 点选玩家（手动块已移除，保留兼容守卫） */
    if (spyBody) spyBody.addEventListener('click', function (e) {
      var randBtn = e.target.closest('.js-spy-rand');
      if (randBtn) {
        var rti = Number(randBtn.dataset.ti);
        var teams = (window.Players && Players.getTeams && Players.getTeams()) || [];
        var list = (teams[rti] && teams[rti].players) ? teams[rti].players.slice() : [];
        if (!list.length) {
          playSfx('minus');
          flashTip('该队还没有玩家，请先去「队伍与计分」添加');
          return;
        }
        var n = Math.min(list.length, parseCount(spyState.targetCount && spyState.targetCount[rti], 1));
        if (n === 0) {
          spyState.sel[rti] = [];
          saveSpy();
          playSfx('switch');
          refreshSpyBody();
          flashTip('当前设定为 0 人，已清空该队卧底');
          return;
        }
        for (var k = list.length - 1; k > 0; k--) {
          var j = Math.floor(Math.random() * (k + 1));
          var tmp = list[k]; list[k] = list[j]; list[j] = tmp;
        }
        spyState.sel[rti] = list.slice(0, n).map(function (p) { return p.id; });
        saveSpy();
        playSfx('reveal');
        refreshSpyBody();
        flashTip('已随机指派 ' + n + ' 名卧底');
        return;
      }

      var clearBtn = e.target.closest('.js-spy-clear');
      if (clearBtn) {
        var cti = Number(clearBtn.dataset.ti);
        spyState.sel[cti] = [];
        saveSpy();
        playSfx('switch');
        refreshSpyBody();
        flashTip('已清空该队卧底');
        return;
      }

      var chip = e.target.closest('.spy-chip');
      if (!chip) return;
      var ti = Number(chip.dataset.ti);
      var pid = chip.dataset.pid;
      var arr = spyState.sel[ti];
      var idx = arr.indexOf(pid);
      var target = parseCount(spyState.targetCount && spyState.targetCount[ti], 1);

      if (idx === -1) {
        /* 若已达到设定人数上限，给出明确提示而非莫名其妙改掉用户设定的人数 */
        if (target === 0) {
          playSfx('minus');
          flashTip('本队卧底人数为 0，请先把人数调为 1 以上');
          return;
        }
        if (arr.length >= target) {
          playSfx('minus');
          flashTip('已选满 ' + target + ' 人（想多选请先调高「卧底人数」或取消已选）');
          return;
        }
        arr.push(pid);
      } else {
        arr.splice(idx, 1);
      }
      saveSpy();
      playSfx('switch');
      refreshSpyBody();
    });

    /* 输入过程中即同步人数设定（手动块已移除，保留兼容守卫） */
    if (spyBody) spyBody.addEventListener('input', function (e) {
      if (!e.target.classList.contains('spy-count-input')) return;
      var ti = Number(e.target.dataset.ti);
      var max = parseInt(e.target.max, 10);
      if (isNaN(max)) max = 10;
      var v = parseCount(e.target.value, 0);
      if (v > max) v = max;
      if (!spyState.targetCount) spyState.targetCount = { 0: 1, 1: 1 };
      spyState.targetCount[ti] = v;
      saveSpy();
    });

    if (spyBody) spyBody.addEventListener('change', function (e) {
      if (!e.target.classList.contains('spy-count-input')) return;
      var ti = Number(e.target.dataset.ti);
      var max = parseInt(e.target.max, 10);
      if (isNaN(max)) max = 10;
      var v = parseCount(e.target.value, 0);
      if (v > max) v = max;
      if (!spyState.targetCount) spyState.targetCount = { 0: 1, 1: 1 };
      spyState.targetCount[ti] = v;
      if (spyState.sel[ti].length > v) {
        spyState.sel[ti] = spyState.sel[ti].slice(0, v);
      }
      saveSpy();
      playSfx('switch');
      refreshSpyBody();
    });

    /* 玩家增减/改名时，若管理台开着则同步刷新，避免出现已删除玩家的幽灵卧底 */
    function onTeamDataChange() { if (spyOverlay === ov) refreshSpyBody(); }
    window.addEventListener('teams-changed', onTeamDataChange);
    window.addEventListener('scores-changed', onTeamDataChange);

    function close() {
      readTitlesFromInputs();
      window.removeEventListener('teams-changed', onTeamDataChange);
      window.removeEventListener('scores-changed', onTeamDataChange);
      ov.classList.remove('is-open');
      setTimeout(function () { ov.hidden = true; if (spyOverlay === ov) { ov.remove(); spyOverlay = null; } }, 180);
    }
    ov.querySelector('.js-spy-close').addEventListener('click', close);
    ov.querySelector('.js-spy-done').addEventListener('click', function () { playSfx('switch'); close(); });

    /* 卧底任务卡片：一键复制全部卧底链接（每条一行） */
    var allCardsBtn = ov.querySelector('.js-mgr-cards-all');
    if (allCardsBtn) {
      allCardsBtn.addEventListener('click', function () {
        var need = Math.min(clampSpyCount((spyState.rules || {}).spyCount), 3);
        var lines = [];
        for (var s = 0; s < need; s++) {
          var nm = slotPlayerName(s);
          lines.push('卧底' + slotLetter(s) + (nm ? '（' + nm + '）' : '') + '：' + buildSpyCardUrl(s));
        }
        copyText(lines.join('\n'));
        playSfx('switch');
        if (window.PartyUI && PartyUI.modal) PartyUI.modal.alert('已复制卧底卡片链接（每条一行，含卧底标签）。分别发给对应卧底即可，手机打开只看到自己的任务。', { title: '已复制全部链接', icon: 'players' });
      });
    }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });

    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  function requestSpyManager() {
    if (!window.PartyUI || !PartyUI.modal) { openSpyManager(); return; }
    PartyUI.modal.prompt('请输入管理台密码：', '', {
      title: '管理台 · 身份验证', password: true, placeholder: '输入密码', okText: '进入', cancelText: '取消', icon: 'players'
    }).then(function (pw) {
      if (pw === null) return;
      if (String(pw).trim() === SPY_PASSWORD) {
        openSpyManager();
      } else {
        PartyUI.modal.alert('密码不正确，无法进入管理台。', { title: '密码错误', icon: 'players' });
      }
    });
  }

  /* ============================================================
     抽卧底大转盘（默认隐藏，展示需密码；遵循管理台规则）
     ============================================================ */
  var wheelOverlay = null;
  var wheelRotation = 0;
  var wheelBusy = false;

  function partnersOf(id) {
    var out = [];
    (spyState.rules && spyState.rules.pairs || []).forEach(function (p) {
      if (p[0] === id) out.push(p[1]);
      else if (p[1] === id) out.push(p[0]);
    });
    return out;
  }
  function currentRoundType(rules) {
    ensureRounds(rules);
    var r = rules.rounds[rules.roundIdx || 0];
    return (r && r.type === 'royal') ? 'royal' : 'love';
  }
  function wheelEligible() {
    var rules = spyState.rules || defaultRules();
    var drawn = rules.drawn || [];
    /* 抽满设定的轮次后不再允许抽取 */
    ensureRounds(rules);
    if ((rules.roundIdx || 0) >= clampSpyCount(rules.spyCount)) return [];
    var curType = currentRoundType(rules);
    var blocked = curType === 'royal' ? (rules.noDrawRoyal || []) : (rules.noDrawLove || []);
    return allPlayersFlat().filter(function (p) {
      if (blocked.indexOf(p.id) !== -1) return false;
      if (rules.noRepeat && drawn.indexOf(p.id) !== -1) return false;
      var partners = partnersOf(p.id);
      for (var i = 0; i < partners.length; i++) {
        if (drawn.indexOf(partners[i]) !== -1) return false;
      }
      return true;
    });
  }

  /* 号码↔玩家：完全随机打乱并持久化，转盘与后台共用同一套映射 */
  function ensureNumberMap(all) {
    if (!spyState.rules) spyState.rules = defaultRules();
    var r = spyState.rules;
    if (!r.numbers || typeof r.numbers !== 'object') r.numbers = {};
    var ids = all.map(function (p) { return p.id; });
    var keys = Object.keys(r.numbers);
    var ok = (keys.length === ids.length) && ids.every(function (id) { return r.numbers[id] >= 1; });
    /* 校验：号码必须恰好是 1..N 的一个排列 */
    if (ok) {
      var seen = {}, dup = false, maxN = ids.length;
      ids.forEach(function (id) { var v = r.numbers[id]; if (v < 1 || v > maxN || seen[v]) dup = true; seen[v] = true; });
      if (dup) ok = false;
    }
    if (!ok) {
      var nums = [];
      for (var i = 1; i <= ids.length; i++) nums.push(i);
      for (var k = nums.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)); var t = nums[k]; nums[k] = nums[j]; nums[j] = t; }
      var obj = {};
      ids.forEach(function (id, idx) { obj[id] = nums[idx]; });
      r.numbers = obj;
      saveSpy();
    }
    return r.numbers;
  }

  /* 管理台「重新打乱并重置」：重排号码映射 + 清空已抽卧底 */
  function reshuffleNumberMap() {
    var all = allPlayersFlat();
    var ids = all.map(function (p) { return p.id; });
    var nums = [];
    for (var i = 1; i <= ids.length; i++) nums.push(i);
    for (var k = nums.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)); var t = nums[k]; nums[k] = nums[j]; nums[j] = t; }
    var obj = {};
    ids.forEach(function (id, idx) { obj[id] = nums[idx]; });
    if (!spyState.rules) spyState.rules = defaultRules();
    spyState.rules.numbers = obj;
    spyState.rules.drawn = [];
    spyState.rules.drawnShown = [];
    spyState.rules.drawnType = {};
    spyState.rules.drawnShownType = {};
    spyState.rules.caught = {};
    spyState.rules.roundIdx = 0;
    saveSpy();
  }

  /* 明快彩虹配色（初始扇区颜色恢复原样） */
  var WHEEL_COLORS = ['#FF4D5A', '#FF9F1C', '#FFD13B', '#7BD389', '#1EC9A8', '#00C2D1', '#2D8CFF', '#8B5CF6', '#F04E98', '#C86BFF', '#4DD2FF', '#FF7A59'];

  /* 神秘卧底剪影（兜帽 + 幽光眼），替代 emoji logo */
  var SPY_HOOD_SVG = '<svg class="spy-hood" viewBox="0 0 64 64" aria-hidden="true">'
    + '<defs><radialGradient id="spyHoodGrad" cx="50%" cy="40%" r="62%">'
    + '<stop offset="0" stop-color="#4A3480"/><stop offset="1" stop-color="#08040F"/></radialGradient></defs>'
    + '<path d="M32 4C17 4 7 16 7 33v5c0 9 7 17 25 21 18-4 25-12 25-21v-5C57 16 47 4 32 4Z" fill="url(#spyHoodGrad)" stroke="#8B5CF6" stroke-width="1.4"/>'
    + '<path d="M9 35c7-4 15-4 23 0 8-4 16-4 23 0-5 11-15 16-23 18-8-2-18-7-23-18Z" fill="#070310"/>'
    + '<ellipse cx="23.5" cy="35" rx="3.4" ry="2.1" fill="#7CFFE0"/><ellipse cx="40.5" cy="35" rx="3.4" ry="2.1" fill="#7CFFE0"/>'
    + '</svg>';

  function SpyWheelIsOpen() { return !!wheelOverlay && !wheelOverlay.hidden; }

  function SpyWheelClose() {
    if (!wheelOverlay) return;
    var ov = wheelOverlay;
    ov.classList.remove('is-open');
    setTimeout(function () { ov.hidden = true; if (wheelOverlay === ov) { ov.remove(); wheelOverlay = null; } }, 180);
  }

  function SpyWheelOpen() {
    if (wheelOverlay) { wheelOverlay.remove(); wheelOverlay = null; }
    wheelRotation = 0; wheelBusy = false;

    var ov = document.createElement('div');
    ov.className = 'wheel-overlay';
    ov.hidden = true;
    ov.innerHTML =
      '<div class="wheel-card">'
      + '<button type="button" class="wheel-close js-wheel-close" aria-label="隐藏转盘">✕ 隐藏</button>'
      + '<h3 class="wheel-title">🎭 抽卧底 · 命运之轮</h3>'
      + '<div class="wheel-stage" id="wheel-stage">'
      + '  <div class="wheel-glow" aria-hidden="true"></div>'
      + '  <div class="wheel-pointer" aria-hidden="true"></div>'
      + '  <div class="wheel-disc" id="wheel-disc"></div>'
      + '  <div class="wheel-hub" aria-hidden="true"><span>命运</span></div>'
      + '</div>'
      + '<div class="wheel-result" id="wheel-result"></div>'
      + '<div class="wheel-controls">'
      + '  <button type="button" class="btn btn--lottery wheel-spin" id="wheel-spin">🎲 转动命运之轮</button>'
      + '</div>'
      + '<p class="wheel-note">全员匿名编号，没人知道号码归属……</p>'
      + '</div>';
    document.body.appendChild(ov);
    wheelOverlay = ov;

    var disc = ov.querySelector('#wheel-disc');
    var stage = ov.querySelector('#wheel-stage');
    var resultEl = ov.querySelector('#wheel-result');
    var spinBtn = ov.querySelector('#wheel-spin');

    var SPY_COLOR = '#0B0716';
    var ROYAL_COLOR = '#F5B301';
    var LOVE_COLOR = '#FF5C93';

    /* 转盘：所有人匿名，显示「打乱后的号码」1..N；已抽中那块按类型变色（皇族金/恋爱咖粉） */
    function paintWheel() {
      var all = allPlayersFlat();
      var rules = spyState.rules || defaultRules();
      var drawn = rules.drawn || [];
      var drawnShown = rules.drawnShown || drawn; /* 转盘只显示“已展示”的卧底，隐藏中奖者不露兜帽 */
      var shownType = rules.drawnShownType || {};
      var n = all.length;
      if (!n) {
        disc.innerHTML = '<div class="wheel-empty">还没有可分队的玩家<br><span>请先在「队伍与计分」把玩家分到队伍</span></div>';
        disc.style.background = 'var(--surface-alt)';
        spinBtn.disabled = true;
        return null;
      }
      var numbers = ensureNumberMap(all);
      var curType = currentRoundType(rules);
      var noteEl = ov.querySelector('.wheel-note');
      if (noteEl) {
        noteEl.textContent = '当前第 ' + ((rules.roundIdx || 0) + 1) + ' 轮 · ' + (curType === 'royal' ? '👑 皇族' : '💗 恋爱咖')
          + ' · 全员匿名编号，没人知道号码归属……';
      }
      var eligible = wheelEligible();
      spinBtn.disabled = eligible.length === 0;
      if (eligible.length === 0) {
        var needFull = clampSpyCount(rules.spyCount);
        if ((rules.roundIdx || 0) >= needFull) {
          resultEl.className = 'wheel-result is-win';
          resultEl.innerHTML = '<span class="wr-win-tip">已抽满设定的抽奖轮次（' + needFull + ' 轮）。如需重抽，请到管理台「规则设定」重置。</span>';
        }
      }
      var seg = 360 / n;
      var stops = [];
      for (var i = 0; i < n; i++) {
        var isSpy = drawnShown.indexOf(all[i].id) !== -1;
        var stp = shownType[all[i].id];
        var c = isSpy ? (stp === 'royal' ? ROYAL_COLOR : LOVE_COLOR) : WHEEL_COLORS[i % WHEEL_COLORS.length];
        var e0 = i * seg, e1 = (i + 1) * seg;
        stops.push(c + ' ' + e0 + 'deg ' + e1 + 'deg');
        /* 扇区分隔线，增强区分度 */
        stops.push('rgba(15,10,30,0.55) ' + e1 + 'deg ' + (e1 + 0.7) + 'deg');
      }
      disc.style.background = 'conic-gradient(from 0deg, ' + stops.join(', ') + ')';

      var labelsHtml = '';
      var radiusPx = Math.max(66, Math.round((disc.offsetWidth || 360) * 0.32));
      all.forEach(function (p, i) {
        var isSpy = drawnShown.indexOf(p.id) !== -1;
        var stp = shownType[p.id];
        var angle = i * seg + seg / 2;
        var num = numbers[p.id] || (i + 1);
        var icon = stp === 'royal' ? '👑' : '💗';
        var inner = isSpy
          ? '<span class="wl-type wl-type--' + (stp === 'royal' ? 'royal' : 'love') + '">' + icon + '</span><b class="wl-num">' + num + '</b>'
          : '<b class="wl-num">' + num + '</b><i class="wl-dot">号</i>';
        labelsHtml += '<span class="wheel-label' + (isSpy ? ' is-spy' : '') + (stp === 'royal' ? ' is-royal' : (isSpy ? ' is-love' : '')) + '" style="transform:translate(-50%,-50%) rotate(' + angle + 'deg) translateY(-' + radiusPx + 'px) rotate(' + (-angle) + 'deg)">'
          + inner + '</span>';
      });
      var labelWrap = document.createElement('div');
      labelWrap.className = 'wheel-labels';
      labelWrap.innerHTML = labelsHtml;
      var oldL = disc.querySelector('.wheel-labels');
      if (oldL) oldL.remove();
      disc.appendChild(labelWrap);
      return { seg: seg, n: n, all: all, numbers: numbers };
    }

    function doSpin() {
      if (wheelBusy) return;
      var eligible = wheelEligible();
      if (!eligible.length) {
        var rrx = spyState.rules || defaultRules();
        var need = clampSpyCount(rrx.spyCount);
        resultEl.className = 'wheel-result is-win';
        if ((rrx.roundIdx || 0) >= need) {
          resultEl.innerHTML = '<span class="wr-win-tip">已抽满设定的抽奖轮次（' + need + ' 轮）。如要重抽，请到管理台「规则设定」重置。</span>';
        } else {
          resultEl.innerHTML = '<span class="wr-win-tip">暂无可抽取的候选人，请到管理台重置 / 调整禁抽名单</span>';
        }
        return;
      }
      var rules = spyState.rules || (spyState.rules = defaultRules());
      ensureRounds(rules);
      var round = rules.rounds[rules.roundIdx || 0] || { win: 1, show: 1 };
      var winN = Math.max(1, Math.min(round.win, eligible.length));
      var showN = Math.max(1, Math.min(round.show, winN));
      var curType = round.type === 'royal' ? 'royal' : 'love';

      /* 洗牌后按不重复/互斥规则顺序挑选 winN 名（水下：可能多于展示数） */
      var pool = eligible.slice();
      for (var si = pool.length - 1; si > 0; si--) { var j = Math.floor(Math.random() * (si + 1)); var tt = pool[si]; pool[si] = pool[j]; pool[j] = tt; }
      var chosen = [];
      var blocked = {};
      (rules.drawn || []).forEach(function (id) { blocked[id] = true; partnersOf(id).forEach(function (pid) { blocked[pid] = true; }); });
      for (var k = 0; k < pool.length && chosen.length < winN; k++) {
        var cand = pool[k];
        if (blocked[cand.id]) continue;
        chosen.push(cand);
        blocked[cand.id] = true;
        partnersOf(cand.id).forEach(function (pid) { blocked[pid] = true; });
      }
      if (!chosen.length) chosen = [pool[0]];
      var displayWinner = chosen[0];

      var meta = paintWheel();
      if (!meta) return;
      var winnerIdx = meta.all.findIndex(function (p) { return p.id === displayWinner.id; });
      if (winnerIdx < 0) winnerIdx = 0;
      wheelBusy = true;
      spinBtn.disabled = true;
      resultEl.textContent = '';
      resultEl.className = 'wheel-result is-turning';
      stage.classList.add('is-spinning');

      var seg = meta.seg;
      var center = winnerIdx * seg + seg / 2;
      var jitter = (Math.random() - 0.5) * seg * 0.6;
      var targetMod = (360 - center + jitter) % 360;
      if (targetMod < 0) targetMod += 360;
      var base = wheelRotation;
      var turns = 8;
      var finalRot = base - (base % 360) + turns * 360 + targetMod;
      wheelRotation = finalRot;
      disc.style.transition = 'transform 5.4s cubic-bezier(.1,.62,.08,1)';
      disc.style.transform = 'rotate(' + finalRot + 'deg)';
      playSfx('tick');
      var tk = 0;
      var tickTimer = setInterval(function () { tk++; if (tk % 3 === 0) playSfx('tick'); }, 260);

      setTimeout(function () {
        clearInterval(tickTimer);
        stage.classList.remove('is-spinning');
        wheelBusy = false;
        if (!spyState.rules) spyState.rules = defaultRules();
        chosen.forEach(function (w) {
          if (spyState.rules.drawn.indexOf(w.id) === -1) spyState.rules.drawn.push(w.id);
          if (spyState.sel[w.team] && spyState.sel[w.team].indexOf(w.id) === -1) spyState.sel[w.team].push(w.id);
        });
        if (!spyState.rules.drawnType) spyState.rules.drawnType = {};
        chosen.forEach(function (w) { spyState.rules.drawnType[w.id] = curType; });
        /* 只有被“展示”的赢家才在转盘上露标识/变色；隐藏中奖者仅记录 */
        if (!Array.isArray(spyState.rules.drawnShown)) spyState.rules.drawnShown = [];
        if (!spyState.rules.drawnShownType) spyState.rules.drawnShownType = {};
        chosen.slice(0, showN).forEach(function (w) {
          if (spyState.rules.drawnShown.indexOf(w.id) === -1) spyState.rules.drawnShown.push(w.id);
          spyState.rules.drawnShownType[w.id] = curType;
        });
        spyState.rules.roundIdx = (spyState.rules.roundIdx || 0) + 1;
        saveSpy();
        paintWheel();
        spinBtn.disabled = wheelEligible().length === 0;
        var nums = chosen.slice(0, showN).map(function (w) {
          return (meta.numbers && meta.numbers[w.id]) || (meta.all.indexOf(w) + 1);
        });
        var isRoyal = curType === 'royal';
        var icon = isRoyal ? '👑' : '💗';
        var roleName = isRoyal ? '皇族' : '恋爱咖';
        resultEl.className = 'wheel-result is-win is-mystic ' + (isRoyal ? 'is-royal' : 'is-love');
        resultEl.innerHTML =
          '<span class="wr-win-label">' + (isRoyal ? '皇族已现身' : '缘分已定') + ' ——</span>'
          + '<span class="wr-win-secret"><b>第 ' + nums.join('、') + ' 号</b> 是本回合的 ' + icon + roleName + '</span>'
          + '<span class="wr-win-tip">' + (isRoyal ? '悄悄收好你的皇族身份，别被发现' : '悄悄收好你的秘密，别被发现') + '</span>';
        playSfx('reveal');
        if (window.App && App.confetti) { try { App.confetti(); } catch (e) {} }
      }, 5600);
    }

    paintWheel();

    spinBtn.addEventListener('click', doSpin);
    ov.querySelector('.js-wheel-close').addEventListener('click', function () { playSfx('switch'); SpyWheelClose(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) SpyWheelClose(); });

    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  /* 展示/隐藏转盘：抽奖环节公开，直接打开；默认隐藏（不点不出现） */
  function toggleSpyWheel() {
    if (SpyWheelIsOpen()) { SpyWheelClose(); return; }
    SpyWheelOpen();
  }

  /* ============================================================
     抽角色大转盘（新逻辑：每位玩家单独抽一张角色卡，共 10 次）
     ============================================================ */
  var roleWheelOverlay = null;
  var roleWheelRotation = 0;
  var roleWheelBusy = false;
  var roleWheelRefresh = null;

  function RoleWheelIsOpen() { return !!roleWheelOverlay && !roleWheelOverlay.hidden; }

  function RoleWheelClose() {
    if (!roleWheelOverlay) return;
    var ov = roleWheelOverlay;
    roleWheelRefresh = null;
    ov.classList.remove('is-open');
    setTimeout(function () {
      ov.hidden = true;
      if (roleWheelOverlay === ov) { roleWheelOverlay = null; ov.remove(); }
    }, 180);
  }

  function RoleWheelOpen() {
    if (roleWheelOverlay) { roleWheelOverlay.remove(); roleWheelOverlay = null; }
    roleWheelRotation = 0; roleWheelBusy = false;

    var ov = document.createElement('div');
    ov.className = 'wheel-overlay';
    ov.hidden = true;
    ov.innerHTML =
      '<div class="wheel-card rw-card">'
      + '<button type="button" class="wheel-close js-rw-close" aria-label="隐藏转盘">✕ 隐藏</button>'
      + '<h3 class="wheel-title">🎭 抽角色 · 命运之轮</h3>'
      + '<div class="rw-player-row">'
      + '  <label class="rw-player-label">本轮抽取玩家 <select class="rw-player-select js-rw-player" id="rw-player"></select></label>'
      + '  <button type="button" class="btn btn--ghost btn--sm rw-all-btn" id="rw-all">🎲 全量抽取</button>'
      + '  <span class="rw-progress" id="rw-progress"></span>'
      + '</div>'
      + '<div class="wheel-stage" id="rw-stage">'
      + '  <div class="wheel-glow" aria-hidden="true"></div>'
      + '  <div class="wheel-pointer" aria-hidden="true"></div>'
      + '  <div class="wheel-disc" id="rw-disc"></div>'
      + '  <div class="wheel-hub" aria-hidden="true"><span>角色</span></div>'
      + '</div>'
      + '<div class="wheel-result" id="rw-result"></div>'
      + '<div class="wheel-controls">'
      + '  <button type="button" class="btn btn--lottery wheel-spin" id="rw-spin">🎲 转动命运之轮</button>'
      + '</div>'
      + '<p class="wheel-note">每位玩家单独抽取一次；抽过的角色不会重复出现，角色卡直接发给对应玩家。禁抽名单中的玩家不会抽到卧底角色。</p>'
      + '</div>';
    document.body.appendChild(ov);
    roleWheelOverlay = ov;

    var disc = ov.querySelector('#rw-disc');
    var stage = ov.querySelector('#rw-stage');
    var resultEl = ov.querySelector('#rw-result');
    var spinBtn = ov.querySelector('#rw-spin');
    var playerSel = ov.querySelector('#rw-player');
    var allBtn = ov.querySelector('#rw-all');
    var progressEl = ov.querySelector('#rw-progress');

    function roleBanMap() {
      var rules = loadRoleRules();
      var map = {};
      (rules.noDraw || []).forEach(function (pid) { map[pid] = true; });
      return map;
    }

    function updatePlayerOptions() {
      var flat = rolePlayersFlat();
      var st = loadRoleDraw();
      var prev = playerSel.value;
      var pending = flat.filter(function (p) { return !st.assignments[p.id]; });
      playerSel.innerHTML = pending.length
        ? pending.map(function (p) {
            /* 抽角色下拉只显示玩家姓名，不暴露禁抽等水下规则 */
            return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>';
          }).join('')
        : '<option value="">（所有玩家都已抽完）</option>';
      if (prev) {
        for (var i = 0; i < playerSel.options.length; i++) {
          if (playerSel.options[i].value === prev) { playerSel.value = prev; break; }
        }
      }
      playerSel.disabled = pending.length === 0 || roleWheelBusy;
      if (allBtn) allBtn.disabled = pending.length === 0 || roleWheelBusy;
      return pending;
    }

    function paintWheel() {
      var roleList = loadRoleCards();
      var st = loadRoleDraw();
      var flat = rolePlayersFlat();
      var flatById = {};
      flat.forEach(function (p) { flatById[p.id] = p; });
      /* 已抽走的角色 → 抽走它的玩家名字 */
      var takenBy = {};
      Object.keys(st.assignments).forEach(function (pid) {
        var a = st.assignments[pid];
        if (a && a.roleId) {
          var p = flatById[pid];
          takenBy[a.roleId] = p ? p.name : '已抽';
        }
      });
      var remaining = roleList.filter(function (r) { return !takenBy[r.id]; });
      var pending = flat.filter(function (p) { return !st.assignments[p.id]; });
      var target = Math.min(roleList.length, flat.length || roleList.length);
      var drawnCount = flat.filter(function (p) { return st.assignments[p.id]; }).length;
      if (progressEl) progressEl.textContent = '已抽 ' + drawnCount + ' / ' + target;

      if (!roleList.length) {
        disc.innerHTML = '<div class="wheel-empty">还没有配置角色<br><span>请到管理台「角色信息配置」添加角色</span></div>';
        disc.style.background = 'var(--surface-alt)';
        spinBtn.disabled = true;
        if (allBtn) allBtn.disabled = true;
        return null;
      }
      if (!flat.length) {
        disc.innerHTML = '<div class="wheel-empty">还没有玩家<br><span>请先到「队伍与计分」添加玩家（待分队玩家也可以抽）</span></div>';
        disc.style.background = 'var(--surface-alt)';
        spinBtn.disabled = true;
        if (allBtn) allBtn.disabled = true;
        if (progressEl) progressEl.textContent = '';
        return null;
      }

      /* 转盘始终展示全部角色：已抽走的扇区覆盖深色底 + 玩家名字 + "已抽" 标记 */
      var n = roleList.length;
      var seg = 360 / n;
      var stops = [];
      for (var i = 0; i < n; i++) {
        var r = roleList[i];
        var taken = !!takenBy[r.id];
        var c = taken ? 'rgba(23, 18, 44, 0.88)' : WHEEL_COLORS[i % WHEEL_COLORS.length];
        var e0 = i * seg, e1 = (i + 1) * seg;
        stops.push(c + ' ' + e0 + 'deg ' + e1 + 'deg');
        stops.push('rgba(15,10,30,0.55) ' + e1 + 'deg ' + (e1 + 0.7) + 'deg');
      }
      disc.style.background = 'conic-gradient(from 0deg, ' + stops.join(', ') + ')';

      var labelsHtml = '';
      var radiusPx = Math.max(66, Math.round((disc.offsetWidth || 360) * 0.32));
      var indexById = {};
      roleList.forEach(function (r, i) {
        indexById[r.id] = i;
        var angle = i * seg + seg / 2;
        var takenName = takenBy[r.id];
        var inner = takenName
          ? '<span class="rw-taken-pill"><b>' + esc(takenName) + '</b><i>已抽</i></span>'
          : '<b class="wl-num rw-code">' + esc(r.code || r.id) + '</b>';
        labelsHtml += '<span class="wheel-label rw-role-label' + (takenName ? ' is-taken' : '') + '" style="transform:translate(-50%,-50%) rotate(' + angle + 'deg) translateY(-' + radiusPx + 'px) rotate(' + (-angle) + 'deg)">'
          + inner + '</span>';
      });
      var labelWrap = document.createElement('div');
      labelWrap.className = 'wheel-labels';
      labelWrap.innerHTML = labelsHtml;
      var oldL = disc.querySelector('.wheel-labels');
      if (oldL) oldL.remove();
      disc.appendChild(labelWrap);

      var noMore = remaining.length === 0;
      var noPending = pending.length === 0;
      spinBtn.disabled = roleWheelBusy || noMore || noPending;
      if (allBtn) allBtn.disabled = roleWheelBusy || noMore || noPending;
      if (noMore && noPending) {
        resultEl.className = 'wheel-result is-win';
        resultEl.innerHTML = '<span class="wr-win-tip">全部角色都抽完啦 🎉<span class="rw-note-sub">如需重抽，请到管理台「规则设定 → 重置已抽角色」</span></span>';
      } else if (noMore) {
        resultEl.className = 'wheel-result is-win';
        resultEl.innerHTML = '<span class="wr-win-tip">角色卡已全部抽完，但还有 ' + pending.length + ' 位玩家没有角色：<b>' + esc(pending.map(function (p) { return p.name; }).join('、')) + '</b><span class="rw-note-sub">请到管理台「角色信息配置」新增角色卡后，再为剩下的玩家抽取（受禁抽名单限制时，禁抽玩家只能抽普通角色）</span></span>';
      } else if (noPending) {
        resultEl.className = 'wheel-result is-win';
        resultEl.innerHTML = '<span class="wr-win-tip">所有玩家都抽过角色啦 🎉<span class="rw-note-sub">如需重抽，请到管理台「规则设定 → 重置已抽角色」</span></span>';
      }
      return { seg: seg, n: n, remaining: remaining, flat: flat, pending: pending, roleList: roleList, indexById: indexById };
    }

    function renderRoleCard(player, role, under) {
      var badge = '';
      if (under === 'royal') badge = '<div class="rw-card-secret rw-card-secret--royal">👑 你的隐藏身份：皇族</div>';
      else if (under === 'sea') badge = '<div class="rw-card-secret rw-card-secret--sea">🌊 你的隐藏身份：海王</div>';
      else if (under === 'love') badge = '<div class="rw-card-secret rw-card-secret--love">💗 你的隐藏身份：恋爱咖</div>';
      resultEl.className = 'wheel-result is-win rw-role-result';
      resultEl.innerHTML = '<div class="rw-role-card">'
        + '<div class="rw-role-card-top"><span class="rw-role-card-label">角色卡片</span><span class="rw-role-card-to">致 <b>' + esc(player.name) + '</b></span></div>'
        + '<div class="rw-role-card-text">' + esc(role.text || '') + '</div>'
        + badge
        + (badge ? '<div class="rw-role-card-hint">请悄悄收好你的身份，别被发现</div>' : '')
        + '<div class="rw-role-card-actions"><button type="button" class="btn btn--ghost btn--sm js-rw-copy" title="复制该玩家的角色卡片链接">🔗 复制卡片链接</button></div>'
        + '</div>';
      var copyBtn = resultEl.querySelector('.js-rw-copy');
      if (copyBtn) copyBtn.addEventListener('click', function () {
        var link = buildRoleCardUrl(player, role);
        if (under) {
          var spyArr = drawnSpyList();
          for (var si = 0; si < spyArr.length; si++) {
            if (spyArr[si] && spyArr[si].id === player.id && si < MAX_SPY_SLOTS) {
              link = buildSpyCardUrl(si, role);
              break;
            }
          }
        }
        var ok = copyText(link);
        playSfx('switch');
        copyBtn.textContent = ok ? '✅ 已复制链接' : '复制失败';
        setTimeout(function () { if (copyBtn) copyBtn.textContent = '🔗 复制卡片链接'; }, 1400);
      });
    }

    function doSpin() {
      if (roleWheelBusy) return;
      var meta = paintWheel();
      if (!meta) return;
      var playerId = playerSel.value;
      var player = null;
      for (var pi = 0; pi < meta.flat.length; pi++) {
        if (meta.flat[pi].id === playerId) { player = meta.flat[pi]; break; }
      }
      if (!player) {
        resultEl.className = 'wheel-result is-win';
        resultEl.innerHTML = '<span class="wr-win-tip">请先选择要抽取的玩家</span>';
        return;
      }
      var eligible = meta.remaining;
      if (roleBanMap()[player.id]) {
        var underMap = roleUndercoverMap();
        eligible = eligible.filter(function (r) { return !underMap[r.id]; });
        if (!eligible.length) {
          resultEl.className = 'wheel-result is-win';
          resultEl.innerHTML = '<span class="wr-win-tip">该玩家在禁抽名单中，但剩余角色都是卧底角色，无法抽取<span class="rw-note-sub">请到管理台调整禁抽名单，或重置已抽角色后再试</span></span>';
          return;
        }
      }
      var winner = eligible[Math.floor(Math.random() * eligible.length)];
      var winnerIdx = meta.indexById[winner.id];
      if (winnerIdx == null) winnerIdx = 0;

      roleWheelBusy = true;
      spinBtn.disabled = true;
      playerSel.disabled = true;
      resultEl.textContent = '';
      resultEl.className = 'wheel-result is-turning';
      stage.classList.add('is-spinning');

      var seg = meta.seg;
      var center = winnerIdx * seg + seg / 2;
      var jitter = (Math.random() - 0.5) * seg * 0.6;
      var targetMod = (360 - center + jitter) % 360;
      if (targetMod < 0) targetMod += 360;
      var base = roleWheelRotation;
      var turns = 8;
      var finalRot = base - (base % 360) + turns * 360 + targetMod;
      roleWheelRotation = finalRot;
      disc.style.transition = 'transform 5.4s cubic-bezier(.1,.62,.08,1)';
      disc.style.transform = 'rotate(' + finalRot + 'deg)';
      playSfx('tick');
      var tk = 0;
      var tickTimer = setInterval(function () { tk++; if (tk % 3 === 0) playSfx('tick'); }, 260);

      setTimeout(function () {
        clearInterval(tickTimer);
        stage.classList.remove('is-spinning');
        roleWheelBusy = false;
        var st = loadRoleDraw();
        st.assignments[player.id] = { roleId: winner.id, at: Date.now() };
        saveRoleDraw(st);
        updatePlayerOptions();
        paintWheel();
        var under = roleUndercoverMap()[winner.id];
        renderRoleCard(player, winner, under);
        playSfx('reveal');
        if (window.App && App.confetti) { try { App.confetti(); } catch (e) {} }
      }, 5600);
    }

    function doDrawAll() {
      if (roleWheelBusy) return;
      var roleList = loadRoleCards();
      var st = loadRoleDraw();
      var flat = rolePlayersFlat();
      var used = {};
      Object.keys(st.assignments).forEach(function (pid) {
        var a = st.assignments[pid];
        if (a && a.roleId) used[a.roleId] = true;
      });
      var remaining = roleList.filter(function (r) { return !used[r.id]; });
      var pending = flat.filter(function (p) { return !st.assignments[p.id]; });
      if (!pending.length || !remaining.length) return;
      var banMap = roleBanMap();
      var underMap = roleUndercoverMap();
      function shuffleArr(arr) {
        for (var si = arr.length - 1; si > 0; si--) {
          var sj = Math.floor(Math.random() * (si + 1));
          var stmp = arr[si]; arr[si] = arr[sj]; arr[sj] = stmp;
        }
        return arr;
      }
      /* 禁抽玩家优先从普通角色里分配，避免被普通玩家拿光普通角色；其余玩家再从剩余角色中随机 */
      var bannedPending = shuffleArr(pending.filter(function (p) { return !!banMap[p.id]; }));
      var normalPending = shuffleArr(pending.filter(function (p) { return !banMap[p.id]; }));
      var normalRoles = shuffleArr(remaining.filter(function (r) { return !underMap[r.id]; }));
      var underRoles = shuffleArr(remaining.filter(function (r) { return !!underMap[r.id]; }));
      var count = 0;
      bannedPending.forEach(function (p) {
        var role = normalRoles.pop();
        if (!role) return;
        st.assignments[p.id] = { roleId: role.id, at: Date.now() + count };
        count++;
      });
      var restRoles = shuffleArr(normalRoles.concat(underRoles));
      normalPending.forEach(function (p) {
        var role = restRoles.pop();
        if (!role) return;
        st.assignments[p.id] = { roleId: role.id, at: Date.now() + count };
        count++;
      });
      saveRoleDraw(st);
      updatePlayerOptions();
      paintWheel();
      var leftout = pending.length - count;
      var leftNames = pending.filter(function (p) { return !st.assignments[p.id]; }).map(function (p) { return p.name; });
      if (resultEl) {
        resultEl.className = 'wheel-result is-win';
        resultEl.innerHTML = '<span class="wr-win-tip">已为 ' + count + ' 位玩家抽取角色卡 🎉'
          + (leftout ? '<span class="rw-note-sub">还有 ' + leftout + ' 位玩家未抽到角色：' + esc(leftNames.join('、')) + '。可用角色数量不足或受禁抽名单限制，请到管理台「角色信息配置」新增角色卡后再抽</span>' : '')
          + '<span class="rw-note-sub">可在左侧「角色卡片」复制全部链接；如需重抽请到管理台「规则设定 → 重置已抽角色」</span></span>';
      }
      playSfx('reveal');
      if (window.App && App.confetti) { try { App.confetti(); } catch (e) {} }
    }

    /* 供「管理台 → 重置已抽角色」等操作实时刷新已打开的转盘 */
    roleWheelRefresh = function () {
      updatePlayerOptions();
      if (resultEl) { resultEl.className = 'wheel-result'; resultEl.innerHTML = ''; }
      paintWheel();
    };

    updatePlayerOptions();
    paintWheel();
    spinBtn.addEventListener('click', doSpin);
    if (allBtn) allBtn.addEventListener('click', doDrawAll);
    playerSel.addEventListener('change', function () {
      /* 换人抽选时，清掉下方上一位玩家的角色卡片 */
      if (resultEl) { resultEl.className = 'wheel-result'; resultEl.innerHTML = ''; }
    });
    ov.querySelector('.js-rw-close').addEventListener('click', function () { playSfx('switch'); RoleWheelClose(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) RoleWheelClose(); });

    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  /* 展示/隐藏抽角色转盘 */
  function toggleRoleWheel() {
    if (RoleWheelIsOpen()) { RoleWheelClose(); return; }
    RoleWheelOpen();
  }

  /* ============================================================
     聚会流程单 · 首页弹窗（内嵌 party-flow.html，可切换风格/配置）
     ============================================================ */
  var flowOverlay = null;
  function flowEscClose(e) { if (e.key === 'Escape') flowSheetClose(); }
  function flowSheetOpen() {
    if (flowOverlay) return;
    var ov = document.createElement('div');
    ov.className = 'flow-sheet-overlay';
    ov.hidden = true;
    ov.innerHTML =
      '<div class="flow-sheet-card">'
      + '<button type="button" class="flow-sheet-close js-flow-close" aria-label="关闭流程单">✕ 关闭</button>'
      + '<iframe class="flow-sheet-frame" src="party-flow.html?v=20261213d" title="聚会流程单"></iframe>'
      + '</div>';
    document.body.appendChild(ov);
    flowOverlay = ov;
    ov.querySelector('.js-flow-close').addEventListener('click', flowSheetClose);
    ov.addEventListener('click', function (e) { if (e.target === ov) flowSheetClose(); });
    document.addEventListener('keydown', flowEscClose);
    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }
  function flowSheetClose() {
    if (!flowOverlay) return;
    var ov = flowOverlay;
    flowOverlay = null;
    document.removeEventListener('keydown', flowEscClose);
    ov.classList.remove('is-open');
    setTimeout(function () { ov.remove(); }, 200);
  }
  function flowSheetToggle() {
    if (flowOverlay) flowSheetClose(); else flowSheetOpen();
  }

  /* ============================================================
   卧底任务 · 配置台（仅主持人）：任务清单 + 指派卧底 + 完成加分 + 生成卧底卡片链接
   ============================================================ */
  var MISSION_KEY = 'bday_spy_mission';
  var DEFAULT_INTRO = '以下是你需要秘密完成的任务。请低调行事、别被发现；每完成一项，即有相应加分。被抓包或被举报，奖励可能归举报者哦。';
  /* 预置任务文案（分享链接压缩：与默认文案一致时只存引用，不再整段塞进链接） */
  var DEFAULT_MISSION_TEXTS = {
    '偷偷拼颗心': '*卧底A* 与 *卧底B* 各持有一半爱心，寻找不被注意的时机把它拼成一个完整爱心，并藏到客厅视野不容易被察觉的地方。若能一直坚持到活动结束都没人发现，两位卧底各 +1 分；中途若被发现，举报者 +1 分。',
    '你盖我，我盖你': '*卧底A* 需在自己手腕上盖下 *卧底B* 的印章，*卧底B* 需在自己手腕上盖上 *卧底A* 的印章，两人各自完成即可各 +1 分（需悄悄配合，别被发现）。',
    '左拥右抱': '*卧底A* 要在合照时站在 *卧底B* 和 *卧底C* 的中间，完成任务 +1 分',
    /* 旧默认名的别名：兼容之前生成的卡片链接 */
    '拼爱心': '*卧底A* 与 *卧底B* 各持有一半爱心，寻找不被注意的时机把它拼成一个完整爱心，并藏到客厅视野不容易被察觉的地方。若能一直坚持到活动结束都没人发现，两位卧底各 +1 分；中途若被发现，举报者 +1 分。',
    '印章': '*卧底A* 需在自己手腕上盖下 *卧底B* 的印章，*卧底B* 需在自己手腕上盖上 *卧底A* 的印章，两人各自完成即可各 +1 分（需悄悄配合，别被发现）。'
  };
  var missionOverlay = null;
  var missionState = loadMission();

  function defaultMissions() {
    return [
      {
        id: 'seed-love',
        title: '偷偷拼颗心',
        desc: '*卧底A* 与 *卧底B* 各持有一半爱心，寻找不被注意的时机把它拼成一个完整爱心，并藏到客厅视野不容易被察觉的地方。若能一直坚持到活动结束都没人发现，两位卧底各 +1 分；中途若被发现，举报者 +1 分。',
        points: 1, spies: [0, 1], done: false, scored: false
      },
      {
        id: 'seed-stamp',
        title: '你盖我，我盖你',
        desc: '*卧底A* 需在自己手腕上盖下 *卧底B* 的印章，*卧底B* 需在自己手腕上盖上 *卧底A* 的印章，两人各自完成即可各 +1 分（需悄悄配合，别被发现）。',
        points: 1, spies: [0, 1], done: false, scored: false
      },
      {
        id: 'seed-embrace',
        title: '左拥右抱',
        desc: '*卧底A* 要在合照时站在 *卧底B* 和 *卧底C* 的中间，完成任务 +1 分',
        points: 1, spies: [0], done: false, scored: false
      }
    ];
  }
  function defaultMission() { return { slots: { 0: '', 1: '', 2: '' }, missions: defaultMissions(), seeded: true, seedVer: 4, intro: DEFAULT_INTRO }; }
  function normMission(m) {
    return {
      id: String(m.id || ('m' + Math.random().toString(36).slice(2, 8))),
      title: String(m.title || ''),
      desc: String(m.desc || ''),
      points: parseInt(m.points, 10) || 0,
      spies: Array.isArray(m.spies) ? m.spies.map(Number) : [],
      done: !!m.done,
      scored: !!m.scored
    };
  }
  function loadMission() {
    var d = defaultMission();
    try {
      var raw = localStorage.getItem(MISSION_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          if (s.slots) { d.slots[0] = String(s.slots[0] || ''); d.slots[1] = String(s.slots[1] || ''); d.slots[2] = String(s.slots[2] || ''); }
          if (Array.isArray(s.missions)) d.missions = s.missions.map(normMission);
          d.seeded = !!s.seeded;
          d.seedVer = parseInt(s.seedVer, 10) || 0;
          if (typeof s.intro === 'string' && s.intro.trim()) d.intro = s.intro;
        }
        /* 迁移：老存档缺预置任务 / 旧预置文案（无 *卧底X* 占位）时，补齐并升级为最新默认文案；之后删除不再复活 */
        if (!d.seeded || d.seedVer < 4) {
          var oldVer = parseInt(d.seedVer, 10) || 0;
          var defs = defaultMissions();
          var OLD_TITLES = {
            'seed-love': ['拼爱心'],
            'seed-stamp': ['印章']
          };
          defs.forEach(function (dm) {
            var found = -1;
            for (var i = 0; i < d.missions.length; i++) if (d.missions[i].id === dm.id) { found = i; break; }
            if (oldVer < 2) {
              /* 2 版之前的旧存档：补齐所有默认任务并升级旧默认文案 */
              if (found === -1) d.missions.push(normMission(dm));
              else { d.missions[found].title = dm.title; d.missions[found].desc = dm.desc; }
            } else {
              if (dm.id === 'seed-embrace' && found === -1) {
                /* 2 → 3：只追加新增的默认任务「左拥右抱」，不复活已删除的旧任务 */
                d.missions.push(normMission(dm));
              }
              /* 2/3 → 4：旧默认名升级为新名字（只改仍是旧默认名的，保留自定义标题） */
              if (found !== -1) {
                var olds = OLD_TITLES[dm.id] || [];
                if (olds.indexOf(d.missions[found].title) !== -1) d.missions[found].title = dm.title;
              }
            }
          });
          d.seeded = true;
          d.seedVer = 4;
          try { localStorage.setItem(MISSION_KEY, JSON.stringify(d)); } catch (e2) { /* 忽略 */ }
        }
      }
    } catch (e) { /* 忽略 */ }
    return d;
  }
  function saveMission() { try { localStorage.setItem(MISSION_KEY, JSON.stringify(missionState)); } catch (e) { /* 忽略 */ } }
  /* 卧底 A/B/C 由「抽卧底」转盘抽出的顺序自动决定（A=第1个、B=第2个、C=第3个） */
  /* 新角色版：卧底 = 抽到被配置为卧底角色的玩家；顺序按规则里所选卧底角色的先后 */
  function drawnSpyList() {
    var flat = rolePlayersFlat();
    var map = {};
    flat.forEach(function (p) { map[p.id] = p; });
    var draw = loadRoleDraw();
    var byRole = {};
    Object.keys(draw.assignments).forEach(function (pid) {
      var a = draw.assignments[pid];
      if (a && a.roleId && map[pid] && !byRole[a.roleId]) byRole[a.roleId] = map[pid];
    });
    /* 槽位按管理台配置的卧底角色顺序固定；未抽到的角色保留空位，避免已配置字母与任务错位 */
    return orderedUndercoverRoles().map(function (u) { return byRole[u.id] || null; });
  }
  function slotPlayer(slot) { var arr = drawnSpyList(); return arr[slot] || null; }
  function slotPlayerName(slot) { var p = slotPlayer(slot); return p ? p.name : ''; }
  function slotPlayerId(slot) { var p = slotPlayer(slot); return p ? p.id : ''; }
  /* 任务配置里「第几个卧底」对应的角色字母（来自管理台配置的角色代号；固定槽位 A/B/C 仅作内部占位符） */
  var MAX_SPY_SLOTS = 26;
  function spyBaseLetter(i) { return i >= 0 && i < 26 ? String.fromCharCode(65 + i) : ''; }
  function missionSlotMeta() {
    var ordered = orderedUndercoverRoles();
    var cards = loadRoleCards();
    var byId = {};
    cards.forEach(function (c) { byId[c.id] = c; });
    var count = ordered.length ? Math.min(ordered.length, MAX_SPY_SLOTS) : 3;
    var out = [];
    for (var i = 0; i < count; i++) {
      var u = ordered[i];
      var c = u ? byId[u.id] : null;
      var base = spyBaseLetter(i);
      var letter = c ? String(c.code || c.id || base).replace(/^\s+|\s+$/g, '') : base;
      out.push({ slot: i, base: base, letter: letter, type: u ? u.type : '', roleId: u ? u.id : '' });
    }
    return out;
  }
  function slotLetter(slot) {
    var meta = missionSlotMeta();
    return (meta[slot] && meta[slot].letter) || spyBaseLetter(slot);
  }
  /* 任务文案中的字母：内部始终存 A/B/C（卡片按槽位替换成玩家名）；配置台按管理台角色字母显示 */
  function decodeMissionPlaceholders(text) {
    var meta = missionSlotMeta();
    var byCode = {};
    meta.forEach(function (m) { if (m.letter) byCode[m.letter] = m.base; });
    return String(text == null ? '' : text).replace(/\*\s*卧底\s*([^*]+?)\s*\*/g, function (m, inner) {
      var raw = String(inner).replace(/^\s+|\s+$/g, '');
      if (byCode[raw]) return '*卧底' + byCode[raw] + '*';
      if (/^[A-Z]$/.test(raw)) return '*卧底' + raw + '*';
      return m;
    });
  }
  function encodeMissionPlaceholders(text) {
    var meta = missionSlotMeta();
    var byBase = {};
    meta.forEach(function (m) { byBase[m.base] = m.letter; });
    return String(text == null ? '' : text).replace(/\*\s*卧底\s*([A-Z])\s*\*/g, function (m, inner) {
      return '*卧底' + (byBase[inner] || inner) + '*';
    });
  }
  function b64e(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  /* 默认卧底任务：按 id 引用标题/默认文案，压缩链接 */
  var MISSION_REF_BY_TITLE = { '偷偷拼颗心': 1, '你盖我，我盖你': 2, '左拥右抱': 3 };
  function makeTextPatch(base, cur) {
    base = String(base == null ? '' : base);
    cur = String(cur == null ? '' : cur);
    var pfx = 0;
    while (pfx < base.length && pfx < cur.length && base.charAt(pfx) === cur.charAt(pfx)) pfx++;
    var sfx = 0;
    while (sfx < base.length - pfx && sfx < cur.length - pfx && base.charAt(base.length - 1 - sfx) === cur.charAt(cur.length - 1 - sfx)) sfx++;
    return [pfx, base.length - pfx - sfx, cur.slice(pfx, cur.length - sfx)];
  }
  function makeMissionDescRef(title, desc) {
    var base = DEFAULT_MISSION_TEXTS[title];
    if (typeof base !== 'string') return desc;
    var cur = String(desc == null ? '' : desc);
    if (cur === base) return 1;
    /* 与默认文案做前缀后缀差分；只改动少数字词时用短补丁，避免整段塞进链接 */
    var pfx = 0;
    while (pfx < base.length && pfx < cur.length && base.charAt(pfx) === cur.charAt(pfx)) pfx++;
    var sfx = 0;
    while (sfx < base.length - pfx && sfx < cur.length - pfx && base.charAt(base.length - 1 - sfx) === cur.charAt(cur.length - 1 - sfx)) sfx++;
    var patch = [pfx, base.length - pfx - sfx, cur.slice(pfx, cur.length - sfx)];
    var patchLen = JSON.stringify(patch).length;
    var fullLen = JSON.stringify(cur).length;
    return (patchLen + 6 < fullLen) ? patch : cur;
  }

  /* 角色卡链接压缩：默认角色文案只存角色 id；正文说明兼容历史默认；LZString 压缩后接在 #L 后 */
  function compactRoleForUrl(role) {
    if (!role) return '';
    var def = null;
    for (var i = 0; i < ROLE_CARD_SEED.length; i++) {
      if (ROLE_CARD_SEED[i].id === role.id) { def = ROLE_CARD_SEED[i]; break; }
    }
    var code = String(role.code || role.id || '');
    var text = String(role.text || '');
    if (def) {
      if (def.text === text && def.code === role.code) return role.id;
      if (def.text === text) return ['@', role.id, code]; /* 只改了角色代号：文案继续引用默认 */
      var patch = makeTextPatch(def.text, text);
      if (JSON.stringify(patch).length + 18 < JSON.stringify(text).length) return ['@', role.id, code, patch];
    }
    return [code, text];
  }
  function isDefaultIntroForUrl(text) {
    if (!text) return true;
    text = String(text).replace(/^\s+|\s+$/g, '');
    return text === DEFAULT_INTRO;
  }
  /* 顶部说明：默认=1；只改了个别字词时存差分，既保留修改又缩短链接 */
  function makeIntroRef(text) {
    if (isDefaultIntroForUrl(text)) return 1;
    var cur = String(text == null ? '' : text);
    if (cur === DEFAULT_INTRO) return 1;
    var patch = makeTextPatch(DEFAULT_INTRO, cur);
    return (JSON.stringify(patch).length + 6 < JSON.stringify(cur).length) ? patch : cur;
  }
  function cardBaseUrl() {
    try {
      /* 线上走站点根路径，配合 index.html 的短链转发；本地 file:// 仍用 c.html */
      if (/^https?:$/i.test(location.protocol)) return new URL('./', location.href).href;
      return new URL('c.html', location.href).href;
    } catch (e) { return 'c.html'; }
  }
  function packCardData(data) {
    if (window.CardPack && CardPack.encodeDeep) {
      try { data = CardPack.encodeDeep(data); } catch (e) { /* 忽略，按原文打包 */ }
    }
    var json = JSON.stringify(data);
    var plain = b64e(json);
    try {
      if (window.LZString && LZString.compressToBase64) {
        var lz = 'L' + LZString.compressToBase64(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        if (lz.length < plain.length) return lz;
      }
    } catch (e) { /* 忽略，退回 base64 */ }
    return plain;
  }

  function buildSpyCardUrl(slot, role) {
    /* 紧凑打包：只放必要信息；默认文案用引用（1），改动用差分补丁，尽量缩短链接 */
    var spyArrNow = drawnSpyList();
    var allNames = [];
    for (var ani = 0; ani < MAX_SPY_SLOTS; ani++) allNames.push(spyArrNow[ani] ? spyArrNow[ani].name : '');
    var included = missionState.missions.filter(function (m) { return m.spies.indexOf(slot) !== -1; });
    var needed = {};
    needed[slot] = true;
    included.forEach(function (m) {
      [m.title, decodeMissionPlaceholders(m.desc || '')].forEach(function (txt) {
        String(txt || '').replace(/\*{1,2}\s*卧底\s*([A-Z])\s*\*{1,2}/g, function (mt, L) {
          needed[L.charCodeAt(0) - 65] = true;
          return mt;
        });
      });
    });
    var maxNeeded = 0;
    Object.keys(needed).forEach(function (n) { if (Number(n) > maxNeeded) maxNeeded = Number(n); });
    var names = [];
    for (var ni = 0; ni <= maxNeeded; ni++) names.push(needed[ni] ? allNames[ni] : '');
    var introCompact = makeIntroRef(missionState.intro);
    var missions = included.map(function (m) {
      var mid = MISSION_REF_BY_TITLE[m.title];
      var canonDesc = decodeMissionPlaceholders(m.desc || '');
      var isDef = (DEFAULT_MISSION_TEXTS[m.title] !== undefined && DEFAULT_MISSION_TEXTS[m.title] === canonDesc);
      var pts = parseInt(m.points, 10) || 0;
      if (mid) {
        var dref = isDef ? 1 : makeMissionDescRef(m.title, canonDesc);
        if (dref === 1 && pts === 1) return [mid];
        if (pts === 1) return [mid, dref];
        if (dref === 1) return [mid, 1, pts];
        return [mid, dref, pts];
      }
      /* 自定义任务：1 分可省略分数下标；0 分等非默认分仍保留 */
      if (pts === 1) return [m.title, canonDesc];
      return [m.title, canonDesc, pts];
    });
    /* 卧底卡 owner 用槽位下标，卡片页从 names 里取，避免重复存一次姓名 */
    var inner = [slot, names, introCompact, missions, compactRoleForUrl(role)];
    return cardBaseUrl() + '#' + packCardData(inner);
  }
  /* 普通角色卡链接：只包含玩家名 + 角色（默认角色只存 id，自定义才存文案） */
  function buildRoleCardUrl(player, role) {
    var owner = player ? player.name : '';
    var cr = compactRoleForUrl(role);
    /* 普通角色卡用最短格式：R + base64url(玩家名 \x1f 默认角色 id) */
    if (typeof cr === 'string' && owner.indexOf('\u001f') === -1) {
      return cardBaseUrl() + '#' + 'R' + b64e(owner + '\u001f' + cr);
    }
    var inner = ['r', owner, cr];
    return cardBaseUrl() + '#' + packCardData(inner);
  }
  function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* 忽略 */ }
    try {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); return true;
    } catch (e) { return false; }
  }
  /* 复制所有玩家的角色卡片链接（一条一行；卧底 = 角色被配置为卧底的角色，沿用卧底任务卡内容并附带角色信息） */
  function copyAllRoleCardLinks() {
    var cards = loadRoleCards();
    var byId = {};
    cards.forEach(function (c) { byId[c.id] = c; });
    var players = rolePlayersFlat();
    var draw = loadRoleDraw();
    var underMap = roleUndercoverMap();
    /* 卧底槽位与实际已抽卧底顺序一致（未抽的卧底角色不会占位，避免卡片错位） */
    var spyArr = drawnSpyList();
    var slotByPlayer = {};
    spyArr.forEach(function (sp, i) { if (sp) slotByPlayer[sp.id] = i; });
    var lines = [];
    var skipped = 0;
    var skippedNames = [];
    players.forEach(function (p) {
      var a = draw.assignments[p.id];
      var role = a && byId[a.roleId];
      if (!role) {
        skipped++;
        skippedNames.push(p.name + (!a ? '' : '（原角色已删除）'));
        return;
      }
      var under = underMap[role.id];
      var url;
      if (under) {
        var slotIdx = slotByPlayer[p.id];
        if (slotIdx !== undefined && slotIdx >= 0 && slotIdx < MAX_SPY_SLOTS) url = buildSpyCardUrl(slotIdx, role);
        else url = buildRoleCardUrl(p, role);
      } else {
        url = buildRoleCardUrl(p, role);
      }
      lines.push(p.name + '：' + url);
    });
    if (!lines.length) {
      showAlert('还没有玩家抽取角色，请先打开「抽角色」转盘让每位玩家抽取角色卡。', { title: '暂无角色卡片', icon: 'players' });
      return;
    }
    var ok = copyText(lines.join('\n'));
    playSfx('switch');
    var msg = '已复制 ' + lines.length + ' 位玩家的角色卡片链接（每条一行）。分别发给对应玩家即可';
    if (skipped) msg += '；还有 ' + skipped + ' 位玩家尚未抽到角色：' + skippedNames.join('、') + '，已跳过';
    msg += '。';
    showAlert(ok ? msg : ('复制失败，请手动复制：\n' + lines.join('\n')), { title: ok ? '角色卡片链接已复制' : '复制失败', icon: 'players' });
  }

  function spawnMissionFloat(x, y, text) {
    var el = document.createElement('span');
    el.className = 'sm-float';
    el.textContent = text;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 1100);
  }

  function openSpyMission() {
    if (missionOverlay) { missionOverlay.remove(); missionOverlay = null; }
    var ov = document.createElement('div');
    ov.className = 'party-modal-overlay';
    ov.hidden = true;
    var slotHintLetter = missionSlotMeta()[0].letter;
    ov.innerHTML =
      '<div class="party-modal-box sm-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '<span class="party-modal-ico" data-theme-icon="players" aria-hidden="true"></span>'
      + '<h3 class="party-modal-title">卧底任务 · 配置台</h3>'
      + '<button type="button" class="party-modal-close js-sm-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body">'
      + '  <div class="sm-sec">'
      + '    <div class="sm-sec-title">① 卧底身份</div>'
      + '    <div class="sm-reveal" id="sm-id-gate"><button type="button" class="btn btn--ghost btn--sm js-reveal-id">显示卧底身份</button></div>'
      + '    <div class="sm-slots" id="sm-slots" hidden></div>'
      + '  </div>'
      + '  <div class="sm-sec">'
      + '    <div class="sm-sec-title">② 任务清单 <span>（勾选完成即给该任务指派的卧底加分，实时同步到积分/排行榜）</span></div>'
      + '    <p class="sm-empty" style="text-align:left;padding:2px 0 6px;">高亮：*重点*（或 **重点**）· ==底色== · __下划线__ · ~~删除线~~ · `标签`；*卧底' + slotHintLetter + '* 等自动替换为玩家名。</p>'
      + '    <div class="sm-list" id="sm-list"></div>'
      + '    <button type="button" class="btn btn--ghost btn--sm js-sm-add">＋ 新增任务</button>'
    + '    <p class="sm-empty" style="text-align:left;padding:6px 0 0;">修改任务/顶部说明后请点「完成」保存；已发出的旧卡片链接是快照，需到左侧「角色卡片」重新复制才会显示新内容。</p>'
      + '  </div>'
      + '  <div class="sm-sec">'
      + '    <div class="sm-sec-title">③ 卡片顶部说明</div>'
      + '    <label class="sm-intro-label">每张卧底卡片都会显示这段说明，可修改</label>'
      + '    <textarea class="sm-desc js-sm-intro" rows="2" placeholder="卡片顶部说明（支持 *重点*、==底色== 等高亮）">' + esc(missionState.intro || DEFAULT_INTRO) + '</textarea>'
      + '    <p class="sm-empty" style="text-align:left;padding:6px 0 0;">修改会在点击「完成」时保存；<b>已发出的旧卡片链接是生成时的快照，不会自动更新</b>，改完请点左侧「角色卡片」重新复制链接发给对应玩家。</p>'
      + '  </div>'
      + '</div>'
      + '<div class="party-modal-actions"><button type="button" class="btn js-sm-done">完成</button></div>'
      + '</div>';
    document.body.appendChild(ov);
    missionOverlay = ov;
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

    var slotsEl = ov.querySelector('#sm-slots');
    var listEl = ov.querySelector('#sm-list');

    /* 文本域随内容自适应高度（去掉手动拖动把手） */
    function autoGrow(el) {
      if (!el || el.tagName !== 'TEXTAREA') return;
      el.style.height = 'auto';
      el.style.height = (el.scrollHeight + 2) + 'px';
    }
    function autoGrowAll() {
      var tas = ov.querySelectorAll('textarea.sm-desc, textarea.js-sm-intro');
      for (var i = 0; i < tas.length; i++) autoGrow(tas[i]);
    }

    function spyN() { var n = orderedUndercoverRoles().length; return n > 0 ? Math.min(MAX_SPY_SLOTS, Math.max(1, n)) : 3; }
    function slotIdx() { var a = []; var cnt = Math.min(spyN(), MAX_SPY_SLOTS); for (var s = 0; s < cnt; s++) a.push(s); return a; }
    function renderSlots() {
      var arr = drawnSpyList();
      var meta = missionSlotMeta();
      slotsEl.innerHTML = slotIdx().map(function (s) {
        var p = arr[s];
        return '<span class="sm-map' + (p ? '' : ' is-empty') + '">'
          + '<b>卧底' + (meta[s] ? meta[s].letter : spyBaseLetter(s)) + '</b>'
          + (p ? esc(p.name) : '未抽取')
          + '</span>';
      }).join('');
    }
    function spiesChecks(m) {
      var meta = missionSlotMeta();
      return slotIdx().map(function (s) {
        var on = m.spies.indexOf(s) !== -1;
        return '<label class="sm-spy-toggle' + (on ? ' is-on' : '') + '"><input type="checkbox" class="js-sm-spy" data-slot="' + s + '"' + (on ? ' checked' : '') + '>卧底' + (meta[s] ? meta[s].letter : spyBaseLetter(s)) + '</label>';
      }).join('');
    }
    function renderList() {
      if (!missionState.missions.length) { listEl.innerHTML = '<p class="sm-empty">还没有任务，点下方「新增任务」添加。</p>'; return; }
      listEl.innerHTML = missionState.missions.map(function (m, i) {
        return '<div class="sm-row' + (m.done ? ' is-done' : '') + '" data-i="' + i + '">'
          + '<label class="sm-check"><input type="checkbox" class="js-sm-done"' + (m.done ? ' checked' : '') + '></label>'
          + '<div class="sm-main">'
          + '  <input class="sm-title js-sm-title" value="' + esc(encodeMissionPlaceholders(decodeMissionPlaceholders(m.title))) + '" placeholder="任务名（如：拼爱心）">'
          + '  <textarea class="sm-desc js-sm-desc" rows="3" placeholder="任务说明（*卧底' + missionSlotMeta()[0].letter + '* 等自动换名；高亮：*重点* ==底色== __下划线__ ~~删除线~~ `标签`）">' + esc(encodeMissionPlaceholders(decodeMissionPlaceholders(m.desc))) + '</textarea>'
          + '  <div class="sm-meta">'
          + '    <label class="sm-pts">加分 <input type="number" class="sm-points js-sm-points" min="0" max="20" value="' + (m.points || 0) + '"></label>'
          + '    <span class="sm-spies">' + spiesChecks(m) + '</span>'
          + '    <button type="button" class="mini-btn js-sm-del" title="删除任务">✕</button>'
          + '  </div>'
          + '</div>'
          + '</div>';
      }).join('');
      autoGrowAll();
    }
    function syncFromDom() {
      var rows = [].slice.call(listEl.querySelectorAll('.sm-row'));
      rows.forEach(function (row) {
        var i = Number(row.getAttribute('data-i'));
        var m = missionState.missions[i];
        if (!m) return;
        m.title = decodeMissionPlaceholders(row.querySelector('.js-sm-title').value.trim());
        m.desc = decodeMissionPlaceholders(row.querySelector('.js-sm-desc').value.trim());
        m.points = parseInt(row.querySelector('.js-sm-points').value, 10) || 0;
        var spies = [];
        [].slice.call(row.querySelectorAll('.js-sm-spy')).forEach(function (ck) {
          if (ck.checked) spies.push(Number(ck.getAttribute('data-slot')));
        });
        m.spies = spies;
      });
      var introEl2 = ov.querySelector('.js-sm-intro');
      if (introEl2) missionState.intro = introEl2.value.trim() || DEFAULT_INTRO;
    }

    function applyScore(m, rowEl) {
      var pts = m.points || 0;
      if (pts <= 0 || !m.spies.length) return;
      var rect = rowEl ? rowEl.getBoundingClientRect() : { left: window.innerWidth / 2, top: 120, width: 0 };
      m.spies.forEach(function (slot, k) {
        var pid = slotPlayerId(slot);
        if (!pid) { showAlert('卧底' + slotLetter(slot) + ' 还没抽出（未抽取）。请先在「抽角色」转盘让对应卧底角色被抽出后再加分。', { title: '卧底未抽取', icon: 'players' }); return; }
        if (window.Players && Players.addScore) Players.addScore(pid, pts);
        playSfx('plus');
        spawnMissionFloat(rect.left + 40 + k * 46, rect.top + 8, '+' + pts);
      });
      if (window.App && App.confetti) { try { App.confetti(); } catch (e) {} }
    }

    /* 事件 */
    listEl.addEventListener('input', function () { syncFromDom(); saveMission(); });
    listEl.addEventListener('change', function (e) {
      syncFromDom();
      if (e.target.classList.contains('js-sm-spy')) {
        var lab = e.target.closest('.sm-spy-toggle');
        if (lab) lab.classList.toggle('is-on', e.target.checked);
        saveMission();
        return;
      }
      if (e.target.classList.contains('js-sm-done')) {
        var row = e.target.closest('.sm-row');
        var i = Number(row.getAttribute('data-i'));
        var m = missionState.missions[i];
        m.done = e.target.checked;
        if (m.done && !m.scored) { applyScore(m, row); m.scored = true; }
        else if (!m.done && m.scored) {
          /* 取消完成：回退分数（并给出 -N 反馈） */
          var pts = m.points || 0;
          var rc = row.getBoundingClientRect();
          m.spies.forEach(function (slot, k) {
            var pid = slotPlayerId(slot);
            if (pid && window.Players && Players.addScore) {
              Players.addScore(pid, -pts);
              playSfx('minus');
              spawnMissionFloat(rc.left + 40 + k * 46, rc.top + 8, '-' + pts);
            }
          });
          m.scored = false;
        }
        row.classList.toggle('is-done', m.done);
        saveMission();
      }
    });
    listEl.addEventListener('click', function (e) {
      if (!e.target.closest('.js-sm-del')) return;
      var row = e.target.closest('.sm-row'); var i = Number(row.getAttribute('data-i'));
      syncFromDom(); missionState.missions.splice(i, 1); saveMission(); renderList(); playSfx('switch');
    });
    ov.addEventListener('input', function (e) {
      if (e.target && e.target.classList && e.target.classList.contains('js-sm-intro')) {
        missionState.intro = e.target.value;
      }
      if (e.target && e.target.tagName === 'TEXTAREA') autoGrow(e.target);
    });
    ov.querySelector('.js-sm-add').addEventListener('click', function () {
      syncFromDom();
      missionState.missions.push({ id: 'm' + Date.now().toString(36), title: '新任务', desc: '', points: 1, spies: [], done: false, scored: false });
      saveMission(); renderList(); playSfx('switch');
    });
    /* 卧底身份默认隐藏，点开才显示 */
    var idGate = ov.querySelector('#sm-id-gate');
    var revealIdBtn = ov.querySelector('.js-reveal-id');
    if (revealIdBtn) {
      revealIdBtn.addEventListener('click', function () {
        var willShow = slotsEl ? slotsEl.hidden : false; /* 当前隐藏则显示，否则隐藏 */
        if (slotsEl) slotsEl.hidden = !willShow;
        revealIdBtn.textContent = willShow ? '隐藏卧底身份' : '显示卧底身份';
        if (willShow) renderSlots();
        playSfx('switch');
      });
    }

    function close() {
      syncFromDom(); saveMission();
      ov.classList.remove('is-open');
      setTimeout(function () { ov.hidden = true; if (missionOverlay === ov) { ov.remove(); missionOverlay = null; } }, 180);
    }
    ov.querySelector('.js-sm-close').addEventListener('click', close);
    ov.querySelector('.js-sm-done').addEventListener('click', function () { playSfx('switch'); close(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });

    renderSlots(); renderList();
    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
    /* 弹窗显示后再按真实宽度重算文本域高度（隐藏时 scrollHeight 为 0） */
    autoGrowAll();
    if (window.requestAnimationFrame) requestAnimationFrame(autoGrowAll);
    setTimeout(autoGrowAll, 60);
  }

  function requestSpyMission() {
    var modal = window.PartyUI && window.PartyUI.modal;
    if (!modal) { openSpyMission(); return; }
    modal.prompt('卧底任务属于水下配置，请输入密码：', '', {
      title: '卧底任务 · 验证', password: true, placeholder: '输入密码', okText: '进入', cancelText: '取消', icon: 'players'
    }).then(function (pw) {
      if (pw === null) return;
      if (String(pw).trim() === SPY_PASSWORD) openSpyMission();
      else modal.alert('密码不正确，无法打开卧底任务。', { title: '密码错误', icon: 'players' });
    });
  }

  /* ============================================================
   积分快调：弹出队伍总分对比 + 全队 ±1（不跳转模块，无玩家管理）
   ============================================================ */
  var scoreOverlay = null;
  var scoreMoved = null;
  function openScoreModal() {
    if (scoreOverlay) return;
    var bar = document.getElementById('team-pk-bar');
    var teamsEl = document.getElementById('teams-container');
    if (!bar || !teamsEl) return;

    var ov = document.createElement('div');
    ov.className = 'party-modal-overlay';
    ov.hidden = true;
    ov.innerHTML =
      '<div class="party-modal-box score-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '<span class="party-modal-ico" data-theme-icon="players" aria-hidden="true"></span>'
      + '<h3 class="party-modal-title">积分快调</h3>'
      + '<button type="button" class="party-modal-close js-score-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body score-embed" id="score-body"></div>'
      + '<div class="party-modal-actions"><button type="button" class="btn js-score-done">完成</button></div>'
      + '</div>';
    document.body.appendChild(ov);
    scoreOverlay = ov;
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

    /* 把真实「队伍总分条 + 队伍列」搬进弹窗（事件与逻辑原样保留），待分队玩家不搬 */
    scoreMoved = {
      parent: bar.parentNode,
      anchor: document.getElementById('pending-container') || null,
      bar: bar,
      teams: teamsEl
    };
    var body = ov.querySelector('#score-body');
    body.appendChild(bar);
    body.appendChild(teamsEl);

    function restore() {
      if (!scoreMoved) return;
      var m = scoreMoved;
      var parent = m.parent || document.getElementById('sec-players').querySelector('.card-body');
      var anchor = m.anchor && m.anchor.parentNode === parent ? m.anchor : null;
      if (anchor) { parent.insertBefore(m.bar, anchor); parent.insertBefore(m.teams, anchor); }
      else { parent.appendChild(m.bar); parent.appendChild(m.teams); }
      scoreMoved = null;
    }
    function close() {
      restore();
      ov.classList.remove('is-open');
      setTimeout(function () { ov.hidden = true; if (scoreOverlay === ov) { ov.remove(); scoreOverlay = null; } }, 180);
    }
    ov.querySelector('.js-score-close').addEventListener('click', close);
    ov.querySelector('.js-score-done').addEventListener('click', close);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });

    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  var SpyPanel = {
    init: function () {
      applyTitlesToDom();
      var tab = document.getElementById('spy-manage-tab');
      if (tab && !tab.dataset.bound) {
        tab.dataset.bound = '1';
        tab.addEventListener('click', function () { playSfx('switch'); requestSpyManager(); });
      }
      var wtab = document.getElementById('spy-wheel-tab');
      if (wtab && !wtab.dataset.bound) {
        wtab.dataset.bound = '1';
        wtab.addEventListener('click', function () { playSfx('switch'); toggleSpyWheel(); });
      }
      var rwtab = document.getElementById('spy-role-wheel-tab');
      if (rwtab && !rwtab.dataset.bound) {
        rwtab.dataset.bound = '1';
        rwtab.addEventListener('click', function () { playSfx('switch'); toggleRoleWheel(); });
      }
      var rctab = document.getElementById('spy-role-card-tab');
      if (rctab && !rctab.dataset.bound) {
        rctab.dataset.bound = '1';
        rctab.addEventListener('click', function () { playSfx('switch'); copyAllRoleCardLinks(); });
      }
      var mtab = document.getElementById('spy-mission-tab');
      if (mtab && !mtab.dataset.bound) {
        mtab.dataset.bound = '1';
        mtab.addEventListener('click', function () { playSfx('switch'); requestSpyMission(); });
      }
      var stab = document.getElementById('party-score-tab');
      if (stab && !stab.dataset.bound) {
        stab.dataset.bound = '1';
        stab.addEventListener('click', function () { playSfx('switch'); openScoreModal(); });
      }
      var ftab = document.getElementById('party-flow-tab');
      if (ftab && !ftab.dataset.bound) {
        ftab.dataset.bound = '1';
        ftab.addEventListener('click', function () { playSfx('switch'); flowSheetToggle(); });
      }
      placeSpyTab();
      window.addEventListener('resize', placeSpyTab);
      window.addEventListener('scroll', placeSpyTab, { passive: true });
      window.addEventListener('mode-changed', function () { setTimeout(placeSpyTab, 30); });
      window.addEventListener('theme-changed', function () { setTimeout(placeSpyTab, 30); });
      window.addEventListener('font-resize', function () { placeSpyTab(); setTimeout(placeSpyTab, 30); });
      setTimeout(placeSpyTab, 80);
      setTimeout(placeSpyTab, 350);
    },
    getCustomTitles: function () { return customTitles; },
    setModuleTitle: setModuleTitle,
    getModuleInstanceName: getModuleNameOverride,
    setModuleInstanceName: setModuleInstanceName,
    clearModuleInstanceName: clearModuleInstanceName
  };

  window.CelebrityGame = CelebrityGame;
  window.SpyPanel = SpyPanel;
})();




