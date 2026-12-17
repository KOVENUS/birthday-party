/* ============================================================
   Logo 脑力挑战：哪个是正确的 LOGO（3 选 1）
   题库：js/data-logos.js（从 PPT 自动提取，120 题）
   升级：
   - 顶部题目进度条 + 大号 A/B/C 序号牌 + 复古斜角印章 + 音效联动
   - 「全部 / 推荐」题库范围切换 + 按分类勾选的题目配置（推荐配置由用户自定义）
   独立存储键：bday_logo_cfg = { mode: 'all'|'custom', disabled: [全局索引...] }
   ============================================================ */
(function () {
  function create(scopedDocument) {
    var document = scopedDocument || window.document;
  var allBank = window.LOGO_QUESTIONS || [];
  var CFG_KEY = 'bday_logo_cfg';
  /* 推荐题库默认选中（常见16 + 饮食11 + 奢侈品6 + 汽车1 = 34 题，按 data-logos.js 索引） */
  var DEFAULT_RECOMMENDED = [
    0, 1, 2, 5, 9, 10, 11, 12, 13, 14, 16, 17, 21, 26, 28, 29,
    30, 31, 32, 34, 35, 37, 45, 49, 51, 55, 57,
    60, 62, 63, 65, 66, 84,
    107
  ];
  function defaultDisabled() {
    var on = {};
    DEFAULT_RECOMMENDED.forEach(function (i) { on[i] = true; });
    var out = [];
    for (var i = 0; i < allBank.length; i++) if (!on[i]) out.push(i);
    return out;
  }
  var bank = [];
  var idx = 0;
  var revealed = false;
  var els = {};
  var LETTERS = ['A', 'B', 'C', 'D'];
  var cfgOverlay = null;

  /* 图片预加载缓存：切题前提前加载并解码下一题（不降分辨率也能秒切） */
  var imgCache = {};
  function idle(fn) {
    if (window.requestIdleCallback) { try { requestIdleCallback(fn, { timeout: 1200 }); return; } catch (e) {} }
    setTimeout(fn, 60);
  }
  function preloadQuestion(q) {
    if (!q || !q.options) return;
    q.options.forEach(function (src) {
      if (imgCache[src]) return;
      var im = new Image();
      im.decoding = 'async';
      imgCache[src] = im;
      im.src = src;
      if (im.decode) { try { im.decode().catch(function () {}); } catch (e) {} }
    });
  }

  function playSfx(kind) {
    if (window.PartyUI && PartyUI.sound) PartyUI.sound.play(kind);
  }

  /* ---------- 配置存取 ---------- */
  function loadCfg() {
    var def = { mode: 'all', disabled: defaultDisabled(), order: [], ver: 2 };
    try {
      var raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        var c = JSON.parse(raw);
        if (c && typeof c === 'object') {
          def.mode = (c.mode === 'custom') ? 'custom' : 'all';
          if (Array.isArray(c.disabled)) {
            def.disabled = c.disabled
              .map(function (x) { return parseInt(x, 10); })
              .filter(function (n) { return !isNaN(n) && n >= 0 && n < allBank.length; });
          }
          if (Array.isArray(c.order)) {
            def.order = c.order
              .map(function (x) { return parseInt(x, 10); })
              .filter(function (n) { return !isNaN(n) && n >= 0 && n < allBank.length; });
          }
          var oldVer = parseInt(c.ver, 10) || 0;
          if (oldVer < 2) {
            /* 老配置升级到 v2：采用新版「推荐」默认勾选（后续可自行修改） */
            def.disabled = defaultDisabled();
            def.ver = 2;
            try { localStorage.setItem(CFG_KEY, JSON.stringify(def)); } catch (e2) { /* 忽略 */ }
          } else {
            def.ver = 2;
          }
        }
      } else {
        try { localStorage.setItem(CFG_KEY, JSON.stringify(def)); } catch (e2) { /* 忽略 */ }
      }
    } catch (e) { /* 忽略 */ }
    return def;
  }

  function saveCfg() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { /* 忽略 */ }
  }

  var cfg = loadCfg();

  /* ---------- 题库过滤 ---------- */
  function computeBank() {
    var off = {};
    if (cfg.mode === 'custom' && cfg.disabled.length) {
      cfg.disabled.forEach(function (i) { off[i] = true; });
    }
    var indices = [];
    for (var i = 0; i < allBank.length; i++) if (!off[i]) indices.push(i);
    if (cfg.order && cfg.order.length) {
      var pos = {};
      cfg.order.forEach(function (gi, pi) { pos[gi] = pi; });
      indices.sort(function (a, b) {
        var pa = (pos[a] === undefined) ? 1e9 : pos[a];
        var pb = (pos[b] === undefined) ? 1e9 : pos[b];
        return pa - pb || a - b;
      });
    }
    return indices.map(function (i) { return allBank[i]; });
  }

  function rebuildBank() {
    bank = computeBank();
    idx = 0;
    revealed = false;
    render();
  }

  /* 打乱题目顺序（全局随机排列，刷新后保留；再次点击重新打乱） */
  function shuffleOrder() {
    var ids = [];
    for (var i = 0; i < allBank.length; i++) ids.push(i);
    for (var k = ids.length - 1; k > 0; k--) {
      var j = Math.floor(Math.random() * (k + 1));
      var t = ids[k]; ids[k] = ids[j]; ids[j] = t;
    }
    cfg.order = ids;
    saveCfg();
    playSfx('switch');
    rebuildBank();
  }

  function updateModeButtons() {
    var btns = document.querySelectorAll('.logo-mode-btn');
    for (var i = 0; i < btns.length; i++) {
      var isCur = btns[i].getAttribute('data-logo-mode') === cfg.mode;
      btns[i].classList.toggle('is-active', isCur);
      btns[i].setAttribute('aria-pressed', isCur ? 'true' : 'false');
    }
  }

  /* ---------- 初始化 ---------- */
  function init() {
    els.prompt = document.getElementById('logo-prompt');
    els.options = document.getElementById('logo-options');
    els.counter = document.getElementById('logo-counter');
    els.cat = document.getElementById('logo-cat');
    els.reveal = document.getElementById('logo-reveal');
    els.jump = document.getElementById('logo-jump');
    els.progress = document.getElementById('logo-progress');
    els.prev = document.getElementById('logo-prev');
    els.next = document.getElementById('logo-next');

    els.prev.addEventListener('click', function () { go(-1); });
    els.next.addEventListener('click', function () { go(1); });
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

    /* 范围切换 */
    var modeBtns = document.querySelectorAll('.logo-mode-btn');
    for (var i = 0; i < modeBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var m = btn.getAttribute('data-logo-mode');
          if (m === cfg.mode) return;
          cfg.mode = (m === 'custom') ? 'custom' : 'all';
          saveCfg();
          updateModeButtons();
          playSfx('switch');
          rebuildBank();
        });
      })(modeBtns[i]);
    }

    /* 配置题库 */
    var cfgBtn = document.getElementById('logo-config-btn');
    if (cfgBtn) cfgBtn.addEventListener('click', function () { playSfx('switch'); openConfigModal(); });

    /* 打乱题目顺序 */
    var shuffleBtn = document.getElementById('logo-shuffle');
    if (shuffleBtn) shuffleBtn.addEventListener('click', function () { shuffleOrder(); });

    updateModeButtons();
    rebuildBank();
  }

  function go(d) {
    if (!bank.length) return;
    idx = (idx + d + bank.length) % bank.length;
    revealed = false;
    playSfx('switch');
    render();
  }

  /* ---------- 渲染 ---------- */
  function render() {
    if (!allBank.length) {
      els.prompt.textContent = '题库为空：js/data-logos.js 未加载';
      els.options.innerHTML = '';
      els.counter.textContent = '第 0 / 0 题';
      els.reveal.disabled = true;
      if (els.progress) els.progress.style.width = '0%';
      return;
    }

    if (!bank.length) {
      /* 推荐配置为空时的友好提示 */
      els.prompt.textContent = '暂无可展示的题目';
      els.cat.textContent = '推荐为空';
      els.options.innerHTML = '<div class="logo-empty-tip">当前「推荐」配置没有勾选任何题目。<br>点右上角 <b>⚙ 配置题库</b> 勾选要展示的题目，或切到 <b>全部</b>。</div>';
      els.counter.textContent = '第 0 / 0 题';
      els.reveal.disabled = true;
      if (els.prev) els.prev.disabled = true;
      if (els.next) els.next.disabled = true;
      if (els.jump) { els.jump.value = ''; els.jump.disabled = true; }
      if (els.progress) els.progress.style.width = '0%';
      return;
    }

    if (els.prev) els.prev.disabled = false;
    if (els.next) els.next.disabled = false;
    if (els.jump) els.jump.disabled = false;

    var q = bank[idx];
    els.prompt.innerHTML = '哪个是 <b>' + esc(q.brand) + '</b> 的正确 LOGO？';
    els.counter.textContent = '第 ' + (idx + 1) + ' / ' + bank.length + ' 题';
    els.cat.textContent = q.category || '品牌识别';
    els.jump.value = idx + 1;
    els.jump.max = bank.length;
    els.reveal.disabled = false;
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
        + '<img src="' + src + '" alt="选项 ' + LETTERS[i] + '" decoding="async" loading="eager">'
        + (isAnswer ? '<div class="tile-check"><span class="answer-stamp">✔ 正确答案</span></div>' : '')
        + '</div>'
        + '</div>';
    }).join('');

    /* 只在页面加载完成后、空闲时预取「下一题」，减少首屏额外图片请求（切题仍命中缓存） */
    if (bank.length > 1) {
      var nIdx = (idx + 1) % bank.length;
      var runPreload = function () {
        idle(function () { preloadQuestion(bank[nIdx]); });
      };
      if (document.readyState === 'complete') runPreload();
      else window.addEventListener('load', runPreload, { once: true });
    }
  }

  /* ---------- 配置弹窗（按 PPT 分类勾选题目） ---------- */
  function groupByCategory() {
    var order = [];
    var map = {};
    allBank.forEach(function (q, i) {
      var name = q.category || '未分类';
      if (!map[name]) { map[name] = { name: name, items: [] }; order.push(name); }
      map[name].items.push({ idx: i, q: q });
    });
    return order.map(function (n) { return map[n]; });
  }

  function openConfigModal() {
    if (cfgOverlay) { cfgOverlay.remove(); cfgOverlay = null; }

    var groups = groupByCategory();
    var draft = {};
    cfg.disabled.forEach(function (i) { draft[i] = true; }); /* true = 未勾选（禁用） */

    var ov = document.createElement('div');
    ov.className = 'party-modal-overlay';
    ov.hidden = true;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="party-modal-box logo-cfg-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '<span class="party-modal-ico" data-theme-icon="logo" aria-hidden="true"></span>'
      + '<h3 class="party-modal-title">Logo 题库配置</h3>'
      + '<button type="button" class="party-modal-close js-lg-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body">'
      + '  <div class="logo-cfg-summary">'
      + '    <span>已选 <b id="logo-cfg-count">0</b> / ' + allBank.length + ' 题（已内置推荐默认勾选，可自由调整）</span>'
      + '    <span class="logo-cfg-quick">'
      + '      <button type="button" class="btn btn--ghost btn--sm js-lg-all">全选</button>'
      + '      <button type="button" class="btn btn--ghost btn--sm js-lg-none">全部取消</button>'
      + '    </span>'
      + '  </div>'
      + '  <div class="logo-cfg-cats" id="logo-cfg-cats"></div>'
      + '</div>'
      + '<div class="party-modal-actions">'
      + '  <button type="button" class="btn btn--ghost js-lg-cancel">取消</button>'
      + '  <button type="button" class="btn js-lg-save">保存并应用「推荐」</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(ov);
    cfgOverlay = ov;
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

    var catsEl = ov.querySelector('#logo-cfg-cats');
    var countEl = ov.querySelector('#logo-cfg-count');

    function enabledCount() {
      var total = allBank.length;
      var offCount = 0;
      for (var k in draft) { if (draft[k]) offCount++; }
      return total - offCount;
    }

    function renderCats() {
      var html = '';
      groups.forEach(function (g, gi) {
        var catEnabled = 0;
        g.items.forEach(function (it) { if (!draft[it.idx]) catEnabled++; });
        html += '<div class="logo-cfg-cat" data-gi="' + gi + '">'
          + '<div class="logo-cfg-cat-head">'
          + '<span class="logo-cfg-cat-name">' + esc(g.name) + '</span>'
          + '<span class="logo-cfg-cat-count">' + catEnabled + ' / ' + g.items.length + '</span>'
          + '<span class="logo-cfg-cat-tools">'
          + '<button type="button" data-cat-all="' + gi + '">全选</button>'
          + '<button type="button" data-cat-none="' + gi + '">清空</button>'
          + '</span>'
          + '</div>'
          + '<div class="logo-cfg-items">'
          + g.items.map(function (it) {
            var on = !draft[it.idx];
            return '<button type="button" class="logo-cfg-item' + (on ? ' is-on' : '') + '" data-idx="' + it.idx + '">'
              + '<span class="logo-cfg-check">✓</span>'
              + '<span class="logo-cfg-item-name">' + esc(it.q.brand || ('#' + it.q.no)) + '</span>'
              + '</button>';
          }).join('')
          + '</div>'
          + '</div>';
      });
      catsEl.innerHTML = html;
      countEl.textContent = enabledCount();
    }

    /* 事件委托：单项勾选 / 分类全选清空 */
    catsEl.addEventListener('click', function (e) {
      var item = e.target.closest('.logo-cfg-item');
      if (item && item.dataset.idx != null) {
        var i = Number(item.dataset.idx);
        if (draft[i]) delete draft[i]; else draft[i] = true;
        playSfx('switch');
        renderCats();
        return;
      }
      var allBtn = e.target.closest('[data-cat-all]');
      if (allBtn) {
        var g1 = groups[Number(allBtn.getAttribute('data-cat-all'))];
        g1.items.forEach(function (it) { delete draft[it.idx]; });
        playSfx('switch');
        renderCats();
        return;
      }
      var noneBtn = e.target.closest('[data-cat-none]');
      if (noneBtn) {
        var g2 = groups[Number(noneBtn.getAttribute('data-cat-none'))];
        g2.items.forEach(function (it) { draft[it.idx] = true; });
        playSfx('switch');
        renderCats();
        return;
      }
    });

    ov.querySelector('.js-lg-all').addEventListener('click', function () {
      draft = {};
      playSfx('switch');
      renderCats();
    });
    ov.querySelector('.js-lg-none').addEventListener('click', function () {
      draft = {};
      allBank.forEach(function (q, i) { draft[i] = true; });
      playSfx('switch');
      renderCats();
    });

    function close() {
      ov.classList.remove('is-open');
      setTimeout(function () { ov.hidden = true; if (cfgOverlay === ov) { ov.remove(); cfgOverlay = null; } }, 180);
    }
    ov.querySelector('.js-lg-close').addEventListener('click', function () { playSfx('switch'); close(); });
    ov.querySelector('.js-lg-cancel').addEventListener('click', function () { playSfx('switch'); close(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.addEventListener('keydown', function onEsc(e) {
      if (e.key === 'Escape' && cfgOverlay === ov) { document.removeEventListener('keydown', onEsc); close(); }
    });

    ov.querySelector('.js-lg-save').addEventListener('click', function () {
      var disabled = [];
      for (var k in draft) { if (draft[k]) disabled.push(Number(k)); }
      cfg.disabled = disabled.sort(function (a, b) { return a - b; });
      cfg.mode = 'custom'; /* 保存后直接切到「推荐」展示效果 */
      saveCfg();
      updateModeButtons();
      playSfx('reveal');
      close();
      rebuildBank();
    });

    renderCats();
    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

      return { init: init };
  }
  window.LogoGame = create(window.document);
  window.LogoGame.create = create;
})();