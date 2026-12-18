/* ============================================================
   小游戏模块（数据驱动 · 支持多份副本）
   - 每张卡片的题目、类型（团队战/个人战）、题干条项都来自 localStorage：bday_minigame_data_v1
   - 题干条项可增删，每项 = 条项标题 + 描述（描述支持 *加粗* 与换行）
   - 首次进入自动预置 4 张小游戏卡片：字马接力 / 点钞游戏 / 倒霉蛋游戏 / 豆包锐评
   - 与其它模块一样，可在「模块」里复制、排序、删除；配置入口在卡片右上角
   ============================================================ */
(function () {
  var DATA_KEY = 'bday_minigame_data_v1';
  var SEED_KEY = 'bday_minigame_seed_v1';
  var INSTANCE_KEY = 'bday_instances_v1';
  var FONT_KEY = 'bday_minigame_font_v1';
  var FONT_DEFAULT = 18;
  var FONT_STEP = 2;
  var FONT_MIN = 12;
  var FONT_MAX = 40;
  function loadFonts() {
    try {
      var raw = localStorage.getItem(FONT_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object' && !Array.isArray(o)) return o;
      }
    } catch (e) { /* 忽略 */ }
    return {};
  }
  function saveFonts(o) {
    try { localStorage.setItem(FONT_KEY, JSON.stringify(o)); } catch (e) { /* 忽略 */ }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(s) {
    var t = esc(s);
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong class="mg-hl">$1</strong>');
    t = t.replace(/\*([^*]+)\*/g, '<strong class="mg-hl">$1</strong>');
    t = t.replace(/==([^=]+)==/g, '<mark class="mg-hl-bg">$1</mark>');
    t = t.replace(/__([^_]+)__/g, '<u class="mg-hl-line">$1</u>');
    t = t.replace(/~~([^~]+)~~/g, '<del class="mg-hl-del">$1</del>');
    t = t.replace(/`([^`]+)`/g, '<code class="mg-hl-tag">$1</code>');
    return t.replace(/\r?\n/g, '<br>');
  }
  function loadAll() {
    try {
      var raw = localStorage.getItem(DATA_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object' && !Array.isArray(o)) return o;
      }
    } catch (e) { /* 忽略 */ }
    return {};
  }
  function saveAll(o) {
    try { localStorage.setItem(DATA_KEY, JSON.stringify(o)); } catch (e) { /* 忽略 */ }
  }
  function blankData() {
    return { title: '小游戏', type: 'team', items: [{ title: '游戏规则', desc: '' }] };
  }
  function playSfx(kind) {
    if (window.PartyUI && PartyUI.sound) PartyUI.sound.play(kind);
  }

  var SEED = {
    'minigame': {
      title: '字马接力',
      type: 'team',
      items: [
        { title: '组队条件', desc: '未定' },
        { title: '游戏规则', desc: '四人组队，共三组，赢的队伍每人各 *加2分* + *🉐🕵️🧩*（得卧底碎片），输的头上夹子。' }
      ]
    },
    'minigame__2': {
      title: '点钞游戏',
      type: 'team',
      items: [{ title: '游戏规则', desc: '' }]
    },
    'minigame__3': {
      title: '倒霉蛋游戏',
      type: 'team',
      items: [{ title: '游戏规则', desc: '' }]
    },
    'minigame__4': {
      title: '豆包锐评',
      type: 'solo',
      items: [{ title: '游戏规则', desc: '判断谁最有出道潜力（准备好提示词，从几个方面进行评价，给每个人锐评）' }]
    },
    'minigame__5': {
      title: '猜食物总价',
      type: 'solo',
      items: [
        { title: '游戏规则', desc: '主持人展示一份食物（或一桌菜），真实总价先保密。各位选手在限定时间内把「猜的总价」写在纸上交给主持人。公布真实总价后，*最接近真实总价的人加2分*，*第二接近的人加1分*；若出现并列，并列者同时获得对应名次的分值。' }
      ]
    }
  };

  function makeInstance(scopedDocument) {
    var document = scopedDocument || window.document;
    var root = null;
    var instanceId = 'minigame';
    var curFont = FONT_DEFAULT;

    function getData() {
      var all = loadAll();
      if (!all[instanceId]) {
        all[instanceId] = blankData();
        saveAll(all);
      }
      var d = all[instanceId];
      if (!d.title) d.title = '小游戏';
      if (d.type !== 'solo' && d.type !== 'team') d.type = 'team';
      if (!Array.isArray(d.items)) d.items = [];
      return d;
    }
    function setData(d) {
      var all = loadAll();
      all[instanceId] = d;
      saveAll(all);
    }

    function updateTitle(d) {
      if (root) {
        var h = root.querySelector('.card-head h2');
        if (h) h.textContent = d.title || '小游戏';
        var tip = root.querySelector('.head-tip');
        if (tip) tip.textContent = d.type === 'solo' ? '🧍 个人战' : '👥 团队战';
      }
      var pill = window.document.querySelector('.nav-pill[data-target="' + instanceId + '"]');
      if (pill) {
        var spans = pill.querySelectorAll('span');
        if (spans.length >= 2) spans[spans.length - 1].textContent = d.title || '小游戏';
      }
    }

    function render() {
      if (!root) return;
      var d = getData();
      updateTitle(d);
      var list = root.querySelector('.mg-list');
      if (!list) return;
      if (!d.items.length) {
        list.innerHTML = '<div class="mg-item mg-item--empty">还没有题干条项，点右上角「⚙ 配置小游戏」添加吧。</div>';
        return;
      }
      list.innerHTML = d.items.map(function (it) {
        return '<div class="mg-item">'
          + (it.title ? '<div class="mg-item-title">' + fmt(it.title) + '</div>' : '')
          + '<div class="mg-item-desc">' + (it.desc ? fmt(it.desc) : '<span class="mg-empty">待补充</span>') + '</div>'
          + '</div>';
      }).join('');
    }

    function openConfig() {
      var d = getData();
      var draft = {
        title: d.title || '小游戏',
        type: d.type === 'solo' ? 'solo' : 'team',
        items: (d.items || []).map(function (it) { return { title: String(it.title || ''), desc: String(it.desc || '') }; })
      };
      if (!draft.items.length) draft.items.push({ title: '游戏规则', desc: '' });

      var ov = document.createElement('div');
      ov.className = 'party-modal-overlay';
      ov.hidden = true;
      ov.innerHTML =
        '<div class="party-modal-box mg-cfg-box">'
        + '<span class="party-modal-washi" aria-hidden="true"></span>'
        + '<div class="party-modal-head">'
        + '<span class="party-modal-ico" data-theme-icon="ticket" aria-hidden="true"></span>'
        + '<h3 class="party-modal-title">配置小游戏</h3>'
        + '<button type="button" class="party-modal-close js-mg-x" aria-label="关闭">✕</button>'
        + '</div>'
        + '<div class="party-modal-body">'
        + '  <div class="mg-cfg-field"><label>题目</label><input type="text" class="mg-input js-mg-title" maxlength="40" value="' + esc(draft.title) + '" placeholder="例如：字马接力"></div>'
        + '  <div class="mg-cfg-field"><label>类型</label><select class="mg-input js-mg-type">'
        + '    <option value="team"' + (draft.type === 'team' ? ' selected' : '') + '>👥 团队战</option>'
        + '    <option value="solo"' + (draft.type === 'solo' ? ' selected' : '') + '>🧍 个人战</option>'
        + '  </select></div>'
        + '  <div class="mg-cfg-field"><label>题干描述条项（可增删）</label><div class="mg-cfg-items js-mg-items"></div>'
        + '    <p class="mg-cfg-hint">高亮语法：<strong class="mg-hl">*红字重点*</strong> 或 <strong class="mg-hl">**红字重点**</strong> · <mark class="mg-hl-bg">==黄底高亮==</mark> · <u class="mg-hl-line">__蓝字下划线__</u> · <del class="mg-hl-del">~~删除线~~</del> · <code class="mg-hl-tag">`胶囊标签`</code></p>'
        + '    <button type="button" class="btn btn--ghost btn--sm js-mg-add">＋ 添加条项</button></div>'
        + '</div>'
        + '<div class="party-modal-actions">'
        + '  <button type="button" class="btn btn--ghost js-mg-cancel">取消</button>'
        + '  <button type="button" class="btn js-mg-save">保存</button>'
        + '</div>'
        + '</div>';
      document.body.appendChild(ov);
      if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

      var itemsEl = ov.querySelector('.js-mg-items');
      function renderItems() {
        itemsEl.innerHTML = draft.items.map(function (it, i) {
          return '<div class="mg-cfg-item" data-i="' + i + '">'
            + '<div class="mg-cfg-row">'
            + '  <input type="text" class="mg-input js-mg-ititle" maxlength="20" value="' + esc(it.title) + '" placeholder="条项标题，如：游戏规则">'
            + '  <button type="button" class="mini-btn js-mg-idel" title="删除该条项">✕</button>'
            + '</div>'
            + '<textarea class="mg-input mg-cfg-textarea js-mg-idesc" rows="2" placeholder="条项描述（支持 *红字重点* / **红字重点**、==黄底==、__下划线__、~~删除线~~、`标签` 与换行）">' + esc(it.desc) + '</textarea>'
            + '</div>';
        }).join('');
      }
      function close() {
        ov.classList.remove('is-open');
        setTimeout(function () { ov.hidden = true; ov.remove(); }, 180);
      }

      itemsEl.addEventListener('input', function (e) {
        var row = e.target.closest('.mg-cfg-item');
        if (!row) return;
        var i = Number(row.getAttribute('data-i'));
        if (!draft.items[i]) return;
        if (e.target.classList.contains('js-mg-ititle')) draft.items[i].title = e.target.value;
        else if (e.target.classList.contains('js-mg-idesc')) draft.items[i].desc = e.target.value;
      });
      itemsEl.addEventListener('click', function (e) {
        var del = e.target.closest('.js-mg-idel');
        if (!del) return;
        var row = del.closest('.mg-cfg-item');
        if (!row) return;
        draft.items.splice(Number(row.getAttribute('data-i')), 1);
        renderItems();
      });
      ov.querySelector('.js-mg-add').addEventListener('click', function () {
        draft.items.push({ title: '新条项', desc: '' });
        renderItems();
        playSfx('switch');
      });
      ov.querySelector('.js-mg-title').addEventListener('input', function (e) { draft.title = e.target.value; });
      ov.querySelector('.js-mg-type').addEventListener('change', function (e) { draft.type = e.target.value === 'solo' ? 'solo' : 'team'; });
      ov.querySelector('.js-mg-x').addEventListener('click', close);
      ov.querySelector('.js-mg-cancel').addEventListener('click', close);
      ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
      ov.querySelector('.js-mg-save').addEventListener('click', function () {
        draft.title = String(draft.title || '').trim() || '小游戏';
        draft.items = draft.items.map(function (it) {
          return { title: String(it.title || '').trim(), desc: String(it.desc || '') };
        }).filter(function (it) { return it.title || it.desc; });
        setData(draft);
        render();
        playSfx('reveal');
        close();
      });

      renderItems();
      ov.hidden = false;
      void ov.offsetWidth;
      ov.classList.add('is-open');
    }

    function applyFont(px, persist) {
      px = Math.max(FONT_MIN, Math.min(FONT_MAX, Math.round(px)));
      curFont = px;
      if (root) root.style.setProperty('--mg-fs', px + 'px');
      var val = document.getElementById('mg-font-val');
      if (val) val.textContent = String(px);
      if (persist) {
        var all = loadFonts();
        all[instanceId] = px;
        saveFonts(all);
      }
    }

    function init() {
      root = document.getElementById('sec-minigame');
      if (!root) return;
      instanceId = root.getAttribute('data-key') || 'minigame';
      var cfgBtn = document.getElementById('mg-config-btn');
      if (cfgBtn) cfgBtn.addEventListener('click', function () { playSfx('switch'); openConfig(); });
      var storedFont = loadFonts()[instanceId];
      curFont = (typeof storedFont === 'number' && !isNaN(storedFont)) ? storedFont : FONT_DEFAULT;
      applyFont(curFont, false);
      var fMinus = document.getElementById('mg-font-minus');
      var fPlus = document.getElementById('mg-font-plus');
      if (fMinus) fMinus.addEventListener('click', function () { applyFont(curFont - FONT_STEP, true); playSfx('switch'); });
      if (fPlus) fPlus.addEventListener('click', function () { applyFont(curFont + FONT_STEP, true); playSfx('switch'); });
      render();
    }

    return { init: init };
  }

  var MiniGame = makeInstance(window.document);
  MiniGame.create = makeInstance;
  MiniGame.getTitle = function (id) {
    var all = loadAll();
    var d = all[id];
    return (d && d.title) ? d.title : '小游戏';
  };
  MiniGame.setTitle = function (id, title) {
    var all = loadAll();
    var d = all[id] || blankData();
    d.title = String(title == null ? '' : title).replace(/^\s+|\s+$/g, '').slice(0, 20) || '小游戏';
    all[id] = d;
    saveAll(all);
    var sec = window.document.getElementById('sec-' + id);
    if (sec) {
      var h = sec.querySelector('.card-head h2');
      if (h) h.textContent = d.title;
      var tip = sec.querySelector('.head-tip');
      if (tip) tip.textContent = d.type === 'solo' ? '🧍 个人战' : '👥 团队战';
    }
    var pill = window.document.querySelector('.nav-pill[data-target="' + id + '"]');
    if (pill) {
      var spans = pill.querySelectorAll('span');
      if (spans.length >= 2) spans[spans.length - 1].textContent = d.title;
    }
    return d.title;
  };
  window.MiniGame = MiniGame;

  /* 预置小游戏卡片（在 ModuleInstances boot 之前写入实例列表）
     seed 版本：1 = 最初 4 张；2 = 追加「猜食物总价」 */
  window.addEventListener('modules-before-boot', function () {
    var flag = null;
    try { flag = localStorage.getItem(SEED_KEY); } catch (e) { flag = null; }
    if (flag === '2') return;
    var all = loadAll();
    var list = [];
    try {
      list = JSON.parse(localStorage.getItem(INSTANCE_KEY) || '[]');
      if (!Array.isArray(list)) list = [];
    } catch (e) { list = []; }
    function addGame(id, data) {
      if (!all[id]) all[id] = JSON.parse(JSON.stringify(data));
      if (id !== 'minigame' && list.indexOf(id) === -1) list.push(id);
    }
    if (flag !== '1' && flag !== '2') {
      addGame('minigame', SEED.minigame);
      addGame('minigame__2', SEED['minigame__2']);
      addGame('minigame__3', SEED['minigame__3']);
      addGame('minigame__4', SEED['minigame__4']);
    }
    if (flag !== '2') {
      var n = 5, id5 = 'minigame__' + n;
      while ((all[id5] || list.indexOf(id5) !== -1) && n < 50) { n++; id5 = 'minigame__' + n; }
      addGame(id5, SEED['minigame__5']);
    }
    saveAll(all);
    try {
      localStorage.setItem(INSTANCE_KEY, JSON.stringify(list));
      localStorage.setItem(SEED_KEY, '2');
    } catch (e) { /* 忽略 */ }
  });
})();
