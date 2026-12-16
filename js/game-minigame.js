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

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(s) {
    return esc(s).replace(/\*([^*]+)\*/g, '<strong>$1</strong>').replace(/\r?\n/g, '<br>');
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
    }
  };

  function makeInstance(scopedDocument) {
    var document = scopedDocument || window.document;
    var root = null;
    var instanceId = 'minigame';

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
            + '<textarea class="mg-input mg-cfg-textarea js-mg-idesc" rows="2" placeholder="条项描述（支持 *加粗* 与换行）">' + esc(it.desc) + '</textarea>'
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

    function init() {
      root = document.getElementById('sec-minigame');
      if (!root) return;
      instanceId = root.getAttribute('data-key') || 'minigame';
      var cfgBtn = document.getElementById('mg-config-btn');
      if (cfgBtn) cfgBtn.addEventListener('click', function () { playSfx('switch'); openConfig(); });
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
  window.MiniGame = MiniGame;

  /* 首次进入：预置 4 张小游戏卡片（在 ModuleInstances boot 之前写入实例列表） */
  window.addEventListener('modules-before-boot', function () {
    var seeded = false;
    try { seeded = localStorage.getItem(SEED_KEY) === '1'; } catch (e) { seeded = false; }
    if (seeded) return;
    var all = loadAll();
    Object.keys(SEED).forEach(function (k) {
      if (!all[k]) all[k] = JSON.parse(JSON.stringify(SEED[k]));
    });
    saveAll(all);
    try {
      var list = JSON.parse(localStorage.getItem(INSTANCE_KEY) || '[]');
      if (!Array.isArray(list)) list = [];
      ['minigame__2', 'minigame__3', 'minigame__4'].forEach(function (id) {
        if (list.indexOf(id) === -1) list.push(id);
      });
      localStorage.setItem(INSTANCE_KEY, JSON.stringify(list));
      localStorage.setItem(SEED_KEY, '1');
    } catch (e) { /* 忽略 */ }
  });
})();
