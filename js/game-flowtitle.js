/* ============================================================
   当前流程 · 大标题卡片
   卡片中间显示一段可配置的大字（可换行），支持多副本（每位副本独立保存）
   localStorage: bday_flowtitle_v1 = { [instanceId]: { text, showTitle } }
   ============================================================ */
(function () {
  var KEY = 'bday_flowtitle_v1';
  var DEFAULT_TEXT = 'Y2O公司企划';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function playSfx(kind) {
    if (window.PartyUI && PartyUI.sound) PartyUI.sound.play(kind);
  }
  function loadAll() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object' && !Array.isArray(o)) return o;
      }
    } catch (e) { /* 忽略 */ }
    return {};
  }
  function saveAll(o) {
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* 忽略 */ }
  }
  function normalize(v) {
    if (typeof v === 'string') return { text: v, showTitle: false };
    if (v && typeof v === 'object') {
      return {
        text: (typeof v.text === 'string') ? v.text : DEFAULT_TEXT,
        showTitle: !!v.showTitle
      };
    }
    return { text: DEFAULT_TEXT, showTitle: false };
  }

  function create(scopedDocument) {
    var document = scopedDocument || window.document;
    var root = null;
    var instanceId = 'flowtitle';
    var overlay = null;

    function getCfg() {
      var all = loadAll();
      return normalize(all[instanceId]);
    }
    function setCfg(cfg) {
      var all = loadAll();
      all[instanceId] = { text: cfg.text, showTitle: !!cfg.showTitle };
      saveAll(all);
    }
    function render() {
      if (!root) return;
      var cfg = getCfg();
      var el = root.querySelector('.ft-text');
      var text = (cfg.text && cfg.text.trim()) ? cfg.text : DEFAULT_TEXT;
      if (el) el.textContent = text;
      root.classList.toggle('ft-no-title', !cfg.showTitle);
    }
    function closeEditor() {
      var ov = overlay;
      if (!ov) return;
      overlay = null;
      ov.classList.remove('is-open');
      setTimeout(function () { if (ov.parentNode) ov.remove(); }, 180);
    }
    function openEditor() {
      if (overlay) return;
      var cfg = getCfg();
      var ov = document.createElement('div');
      ov.className = 'party-modal-overlay';
      ov.hidden = true;
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.innerHTML =
        '<div class="party-modal-box ft-cfg-box">'
        + '<span class="party-modal-washi" aria-hidden="true"></span>'
        + '<div class="party-modal-head">'
        + '<span class="party-modal-ico" data-theme-icon="star" aria-hidden="true"></span>'
        + '<h3 class="party-modal-title">编辑当前流程大字</h3>'
        + '<button type="button" class="party-modal-close js-ft-x" aria-label="关闭">✕</button>'
        + '</div>'
        + '<div class="party-modal-body">'
        + '<label class="ft-cfg-label" for="ft-cfg-input">卡片中央显示的内容（可换行）</label>'
        + '<textarea class="ft-cfg-textarea js-ft-input" id="ft-cfg-input" rows="3" maxlength="120" placeholder="例如：Y2O公司企划">' + esc(cfg.text || DEFAULT_TEXT) + '</textarea>'
        + '<label class="ft-cfg-check"><input type="checkbox" class="js-ft-showtitle"' + (cfg.showTitle ? ' checked' : '') + '> 显示左上角小标题（可在管理台修改标题文字）</label>'
        + '<p class="ft-cfg-hint">不勾选时隐藏左上角的标题条，让卡片更像一张纯大标题页。</p>'
        + '</div>'
        + '<div class="party-modal-actions">'
        + '<button type="button" class="btn btn--ghost js-ft-cancel">取消</button>'
        + '<button type="button" class="btn js-ft-save">保存</button>'
        + '</div>'
        + '</div>';
      document.body.appendChild(ov);
      overlay = ov;
      if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();
      var input = ov.querySelector('.js-ft-input');
      var showTitleBox = ov.querySelector('.js-ft-showtitle');
      var initial = getCfg();
      function saveDraft() {
        var v = String(input.value || '').replace(/^\s+|\s+$/g, '');
        var next = getCfg();
        next.text = v || DEFAULT_TEXT;
        next.showTitle = !!(showTitleBox && showTitleBox.checked);
        setCfg(next);
        render();
      }
      /* 输入即保存，避免刷新/误关弹窗时丢失已改好的文字 */
      input.addEventListener('input', saveDraft);
      if (showTitleBox) showTitleBox.addEventListener('change', saveDraft);
      ov.querySelector('.js-ft-x').addEventListener('click', closeEditor);
      ov.querySelector('.js-ft-cancel').addEventListener('click', function () {
        setCfg(initial);
        render();
        closeEditor();
      });
      ov.addEventListener('click', function (e) { if (e.target === ov) closeEditor(); });
      ov.querySelector('.js-ft-save').addEventListener('click', function () {
        saveDraft();
        playSfx('reveal');
        closeEditor();
      });
      ov.hidden = false;
      void ov.offsetWidth;
      ov.classList.add('is-open');
      setTimeout(function () {
        if (input) { try { input.focus(); } catch (e) { /* 忽略 */ } }
      }, 60);
    }

    function init() {
      root = document.getElementById('sec-flowtitle');
      if (!root) return;
      instanceId = root.getAttribute('data-key') || 'flowtitle';
      var btn = document.getElementById('flowtitle-config-btn');
      if (btn) btn.addEventListener('click', function () { playSfx('switch'); openEditor(); });
      render();
    }
    return { init: init };
  }

  window.FlowTitle = create(window.document);
  window.FlowTitle.create = create;
})();
