/* ============================================================
   自定义下拉框：全局增强原生 <select>
   - 原生 select 留在原位（提供布局、取值、change 事件），仅隐藏系统箭头并套用当前主题外观
   - 点击后在页面顶层弹出与主题（波普 / 霓虹 / 烘焙）适配的自定义选项面板
   - 支持键盘（↑↓ / Enter / Space / Esc）、动态新增或更新选项的下拉框
   ============================================================ */
(function () {
  if (window.__customSelectLoaded) return;
  window.__customSelectLoaded = true;

  var menu = null;
  var activeSelect = null;
  var activeIndex = -1;
  var menuOptions = [];
  var lastMouseSel = null;
  var lastMouseAt = 0;

  function ensureMenu() {
    if (menu && document.body.contains(menu)) return menu;
    menu = document.createElement('div');
    menu.className = 'cs-menu';
    menu.setAttribute('role', 'listbox');
    document.body.appendChild(menu);
    menu.addEventListener('mousedown', function (e) { e.preventDefault(); });
    menu.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.cs-option') : null;
      if (!btn || btn.disabled) return;
      var idx = parseInt(btn.getAttribute('data-i'), 10);
      if (!isNaN(idx)) choose(idx);
    });
    menu.addEventListener('mousemove', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.cs-option') : null;
      if (!btn || btn.disabled) return;
      var idx = parseInt(btn.getAttribute('data-i'), 10);
      if (!isNaN(idx) && idx !== activeIndex) setActive(idx, false);
    });
    return menu;
  }

  function closeMenu() {
    if (activeSelect) {
      activeSelect.classList.remove('cs-open');
      activeSelect.setAttribute('aria-expanded', 'false');
    }
    activeSelect = null;
    activeIndex = -1;
    menuOptions = [];
    lastMouseSel = null;
    lastMouseAt = 0;
    if (menu) {
      menu.classList.remove('is-open');
      menu.innerHTML = '';
    }
  }

  function choose(i) {
    var sel = activeSelect;
    if (!sel) return;
    var opt = sel.options[i];
    if (!opt || opt.disabled) return;
    sel.selectedIndex = i;
    closeMenu();
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    try { sel.focus(); } catch (e) { /* 忽略 */ }
  }

  function setActive(i, scroll) {
    if (i < 0 || i >= menuOptions.length) return;
    var btn = menuOptions[i];
    if (!btn || btn.disabled) return;
    for (var k = 0; k < menuOptions.length; k++) menuOptions[k].classList.remove('is-active');
    activeIndex = i;
    btn.classList.add('is-active');
    if (scroll && btn.scrollIntoView) {
      try { btn.scrollIntoView({ block: 'nearest' }); } catch (e) { /* 忽略 */ }
    }
  }

  function moveActive(delta) {
    if (!activeSelect) return;
    var n = activeSelect.options.length;
    if (!n) return;
    var i = activeIndex;
    for (var step = 0; step < n; step++) {
      i += delta;
      if (i < 0) i = n - 1;
      if (i >= n) i = 0;
      if (!activeSelect.options[i].disabled) { setActive(i, true); return; }
    }
  }

  function buildOptions(sel) {
    var m = ensureMenu();
    m.innerHTML = '';
    menuOptions = [];
    var frag = document.createDocumentFragment();
    for (var i = 0; i < sel.options.length; i++) {
      var opt = sel.options[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cs-option' + (i === sel.selectedIndex ? ' is-selected' : '');
      btn.setAttribute('data-i', String(i));
      btn.setAttribute('role', 'option');
      if (i === sel.selectedIndex) btn.setAttribute('aria-selected', 'true');
      if (opt.disabled) btn.disabled = true;
      btn.textContent = opt.textContent;
      frag.appendChild(btn);
      menuOptions.push(btn);
    }
    if (!sel.options.length) {
      var empty = document.createElement('div');
      empty.className = 'cs-menu-empty';
      empty.textContent = '（暂无可选项）';
      frag.appendChild(empty);
    }
    m.appendChild(frag);
  }

  function positionMenu(sel) {
    var m = ensureMenu();
    var r = sel.getBoundingClientRect();
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var width = Math.max(r.width, 140);
    width = Math.min(width, Math.max(120, vw - 16));
    var left = Math.min(Math.max(8, r.left), Math.max(8, vw - width - 8));
    m.style.width = width + 'px';
    m.style.left = Math.round(left) + 'px';
    m.style.top = '';
    m.style.bottom = '';

    /* 先按最大高度量一下内容高度，再决定向上/向下展开 */
    m.style.maxHeight = '280px';
    var fullH = Math.min(m.scrollHeight + 10, 280);
    var gap = 6;
    var spaceBelow = vh - r.bottom - 10;
    var spaceAbove = r.top - 10;
    if (spaceBelow < Math.min(fullH, 160) && spaceAbove > spaceBelow) {
      m.style.maxHeight = Math.min(fullH, Math.max(100, spaceAbove)) + 'px';
      m.style.top = 'auto';
      m.style.bottom = Math.round(vh - r.top + gap) + 'px';
    } else {
      m.style.maxHeight = Math.min(fullH, Math.max(120, spaceBelow)) + 'px';
      m.style.top = Math.round(r.bottom + gap) + 'px';
    }
  }

  function openMenu(sel) {
    if (!sel || sel.disabled) return;
    if (activeSelect && activeSelect !== sel) closeMenu();
    var m = ensureMenu();
    activeSelect = sel;
    buildOptions(sel);
    sel.classList.add('cs-open');
    sel.setAttribute('aria-expanded', 'true');
    m.classList.add('is-open');
    positionMenu(sel);
    activeIndex = -1;
    var start = sel.selectedIndex;
    if (start < 0 || !sel.options[start] || sel.options[start].disabled) {
      start = -1;
      for (var i = 0; i < sel.options.length; i++) {
        if (!sel.options[i].disabled) { start = i; break; }
      }
    }
    if (start >= 0) setActive(start, true);
  }

  function onKeydown(e) {
    var sel = this;
    var isOpen = activeSelect === sel;
    if (e.key === 'Escape' || e.key === 'Esc') {
      if (isOpen) { e.preventDefault(); e.stopPropagation(); closeMenu(); }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) openMenu(sel);
      else moveActive(e.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!isOpen) openMenu(sel);
      else if (activeIndex >= 0) choose(activeIndex);
      return;
    }
    if (e.key === 'Tab' && isOpen) closeMenu();
  }

  function attach(sel) {
    if (sel.classList.contains('cs-enhanced')) return;
    if (sel.multiple || (sel.size && sel.size > 1)) return;
    if (sel.hasAttribute('data-cs-off')) return;
    sel.classList.add('cs-enhanced');
    sel.setAttribute('aria-expanded', 'false');

    sel.addEventListener('mousedown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      try { sel.focus(); } catch (err) { /* 忽略 */ }
      lastMouseSel = sel;
      lastMouseAt = Date.now();
      if (activeSelect === sel) closeMenu();
      else openMenu(sel);
    });
    sel.addEventListener('click', function (e) {
      /* 有真实鼠标按下时由 mousedown 处理；这里主要兜底程序化 click / 键盘触发 */
      if (lastMouseSel === sel && Date.now() - lastMouseAt < 600) {
        lastMouseSel = null;
        lastMouseAt = 0;
        return;
      }
      if (activeSelect === sel) return;
      e.preventDefault();
      openMenu(sel);
    });
    sel.addEventListener('keydown', onKeydown);
    sel.addEventListener('blur', function () {
      setTimeout(function () {
        if (activeSelect === sel && document.activeElement !== sel) closeMenu();
      }, 0);
    });
  }

  function enhanceAll() {
    var list = document.querySelectorAll('select');
    for (var i = 0; i < list.length; i++) attach(list[i]);
  }

  /* 点击面板外部 / 页面滚动 / 窗口尺寸变化时收起 */
  document.addEventListener('pointerdown', function (e) {
    if (!activeSelect) return;
    if (e.target === activeSelect || (activeSelect.contains && activeSelect.contains(e.target))) return;
    if (menu && menu.contains(e.target)) return;
    closeMenu();
  }, true);
  document.addEventListener('mousedown', function (e) {
    if (!activeSelect) return;
    if (e.target === activeSelect || (activeSelect.contains && activeSelect.contains(e.target))) return;
    if (menu && menu.contains(e.target)) return;
    closeMenu();
  }, true);
  window.addEventListener('scroll', function (e) {
    if (!activeSelect) return;
    if (menu && e.target && e.target !== window && menu.contains(e.target)) return;
    if (document.documentElement.contains(activeSelect)) positionMenu(activeSelect);
    else closeMenu();
  }, true);
  window.addEventListener('resize', function () { if (activeSelect) positionMenu(activeSelect); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && activeSelect) closeMenu();
  }, true);

  enhanceAll();

  /* 模块会动态插入下拉框 / 重写选项：自动增强新 select，选项变化时收起面板 */
  if (window.MutationObserver) {
    var obs = new MutationObserver(function (muts) {
      var close = false;
      if (activeSelect && !document.documentElement.contains(activeSelect)) close = true;
      for (var i = 0; i < muts.length && !close; i++) {
        var m = muts[i];
        if (m.type === 'childList' && activeSelect && (m.target === activeSelect || activeSelect.contains(m.target))) close = true;
      }
      if (close) closeMenu();
      enhanceAll();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }
})();
