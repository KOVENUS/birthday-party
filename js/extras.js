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
              answer: String(it.answer || ''),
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
  function activeCeleb() {
    return cItems.filter(function (it) { return it.on && it.img && it.answer; });
  }

  function celebRender() {
    var act = activeCeleb();
    if (cEls.counter) cEls.counter.textContent = (act.length ? (Math.min(cIdx, act.length - 1) + 1) : 0) + ' / ' + act.length;
    if (!act.length) {
      cEls.frame.innerHTML = '<div class="celeb-empty">还没有题目<br><span>点右上角「⚙ 配置题目」上传明星图片并填写答案</span></div>';
      cEls.answer.hidden = true;
      if (cEls.reveal) { cEls.reveal.disabled = true; cEls.reveal.textContent = '揭晓名字'; }
      cRevealed = false;
      return;
    }
    if (cIdx >= act.length) cIdx = 0;
    if (cIdx < 0) cIdx = act.length - 1;
    var it = act[cIdx];
    cEls.frame.innerHTML = '<img class="celeb-img" src="' + it.img + '" alt="猜猜TA是谁">';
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
  }

  function celebGo(d) {
    var act = activeCeleb();
    if (!act.length) return;
    cIdx = (cIdx + d + act.length) % act.length;
    cRevealed = false;
    playSfx('switch');
    celebRender();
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
    celebRender();
  }
  function celebReveal() {
    if (!activeCeleb().length) return;
    cRevealed = !cRevealed;
    playSfx(cRevealed ? 'reveal' : 'switch');
    celebRender();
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
        return '<div class="celeb-cfg-row' + (it.on ? '' : ' is-off') + '" data-i="' + i + '">'
          + '<div class="celeb-cfg-thumb"><img src="' + it.img + '" alt=""></div>'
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
          title: '人物答案', placeholder: '例如：周杰伦（可写提示）', maxLength: 30, okText: '保存', icon: 'star'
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

    ov.querySelector('.js-ce-add').addEventListener('click', function () {
      celebEnsureFileInput(function (file) {
        compressImage(file, function (dataUrl) {
          if (!dataUrl) { showAlert('图片读取失败，请换一张常见格式的图片。', { title: '上传失败' }); return; }
          showPrompt('这道题的人物答案（可写提示）：', '', {
            title: '新增题目', placeholder: '例如：周杰伦', maxLength: 30, okText: '保存',
            icon: 'star'
          }).then(function (ans) {
            if (ans == null || !String(ans).trim()) return;
            cItems.push({ id: 'c' + Date.now().toString(36), img: dataUrl, answer: String(ans).trim(), on: true });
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
      cEls.counter = document.getElementById('celeb-counter');
      cEls.answer = document.getElementById('celeb-answer');
      cEls.reveal = document.getElementById('celeb-reveal');
      if (!cEls.frame) return;
      cItems = loadCeleb();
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
      celebRender();
    }
  };

  /* ============================================================
     管理台：卧底身份（左侧浮标 → 密码弹窗 → 配置）
     - 卧底人数不限，可任意点选多名玩家为卧底（再点取消）
     - 数据：bday_spy = { sel: { 0:[pid...], 1:[pid...] } }
     ============================================================ */
  var SPY_KEY = 'bday_spy';
  var SPY_PASSWORD = 'yysyy';
  var spyState = loadSpy();
  var spyOverlay = null;

  function loadSpy() {
    var def = { sel: { 0: [], 1: [] } };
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
        }
      }
    } catch (e) { /* 忽略 */ }
    return def;
  }
  function saveSpy() {
    try { localStorage.setItem(SPY_KEY, JSON.stringify(spyState)); } catch (e) { /* 忽略 */ }
  }
  function isSpy(ti, pid) { return spyState.sel[ti].indexOf(pid) !== -1; }

  function placeSpyTab() {
    var tab = document.getElementById('spy-manage-tab');
    var m = document.getElementById('main-sections');
    if (!tab || !m) return;
    var rect = m.getBoundingClientRect();
    var tabW = tab.offsetWidth || 34;
    var left = rect.left - tabW - 6;
    if (left < 6) left = 6;
    tab.style.left = left + 'px';
  }

  function buildSpyBody(container) {
    var teams = (window.Players && Players.getTeams && Players.getTeams()) || [];
    if (!teams || teams.length < 2) { container.innerHTML = '<p class="spy-empty">还没有队伍</p>'; return; }
    var html = '<div class="spy-teams">';
    [0, 1].forEach(function (ti) {
      var team = teams[ti];
      var cls = ti === 0 ? 'a' : 'b';
      var count = spyState.sel[ti].length;
      html += '<div class="spy-team spy-team--' + cls + '">'
        + '<div class="spy-team-head"><span class="spy-dot"></span>' + esc(team.name || (ti === 0 ? 'A 队' : 'B 队'))
        + '<span class="spy-team-count">卧底 ' + count + ' 人</span></div>';
      if (!team.players || !team.players.length) {
        html += '<p class="spy-empty">该队还没有玩家，先去「队伍与计分」添加</p>';
      } else {
        html += '<div class="spy-chips">';
        team.players.forEach(function (p) {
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
      + '<p class="hint">点选即为「卧底」，可多选、再点取消。卧底仅在此管理台可见，不会出现在游戏模块区。</p>';
    container.innerHTML = html;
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
      + '<h3 class="party-modal-title">管理台 · 卧底身份</h3>'
      + '<button type="button" class="party-modal-close js-spy-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body"><div id="spy-mgr-body"></div></div>'
      + '<div class="party-modal-actions"><button type="button" class="btn js-spy-done">完成</button></div>'
      + '</div>';
    document.body.appendChild(ov);
    spyOverlay = ov;
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

    var body = ov.querySelector('#spy-mgr-body');
    buildSpyBody(body);

    body.addEventListener('click', function (e) {
      var chip = e.target.closest('.spy-chip');
      if (!chip) return;
      var ti = Number(chip.dataset.ti);
      var pid = chip.dataset.pid;
      var arr = spyState.sel[ti];
      var idx = arr.indexOf(pid);
      if (idx === -1) arr.push(pid); else arr.splice(idx, 1);
      saveSpy();
      playSfx('switch');
      buildSpyBody(body);
    });

    function close() {
      ov.classList.remove('is-open');
      setTimeout(function () { ov.hidden = true; if (spyOverlay === ov) { ov.remove(); spyOverlay = null; } }, 180);
    }
    ov.querySelector('.js-spy-close').addEventListener('click', close);
    ov.querySelector('.js-spy-done').addEventListener('click', function () { playSfx('switch'); close(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });

    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  function requestSpyManager() {
    if (!window.PartyUI || !PartyUI.modal) { openSpyManager(); return; }
    PartyUI.modal.prompt('请输入管理台密码：', '', {
      title: '进入管理台', password: true, placeholder: '输入密码', okText: '进入', cancelText: '取消', icon: 'players'
    }).then(function (pw) {
      if (pw === null) return;
      if (String(pw) === SPY_PASSWORD) {
        openSpyManager();
      } else {
        PartyUI.modal.alert('密码不正确，无法进入管理台。', { title: '密码错误', icon: 'players' });
      }
    });
  }

  var SpyPanel = {
    init: function () {
      var tab = document.getElementById('spy-manage-tab');
      if (tab) {
        tab.addEventListener('click', function () { playSfx('switch'); requestSpyManager(); });
      }
      placeSpyTab();
      window.addEventListener('resize', placeSpyTab);
      /* 卡片布局变化（切换模式/隐藏模块）后重新贴合 */
      window.addEventListener('mode-changed', placeSpyTab);
      setTimeout(placeSpyTab, 60);
    }
  };

  window.CelebrityGame = CelebrityGame;
  window.SpyPanel = SpyPanel;
})();