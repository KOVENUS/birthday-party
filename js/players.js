/* ============================================================
   队伍与玩家管理：录入 / 头像 / 计分 / 排行榜
   数据保存在浏览器 localStorage（换浏览器/清缓存会丢）
   ============================================================ */
(function () {
  var STORAGE_KEY = 'ldlnd-party-v1';
  var EMOJIS = ['🐶', '🐱', '🦊', '🐼', '🐰', '🦁', '🐯', '🐸', '🐨', '🐷', '🐵', '🦄', '🐻', '🦉', '🐤', '🐙', '🐹', '🦖'];
  var AVATAR_BGS = ['#FFE3ED', '#EDE8FF', '#DFF7F4', '#FFF6DC', '#E8F4FF', '#FFE9DC'];

  var state = load();
  var lastBump = null;
  var fileInput = null;

  /* ---------- 存取 ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.teams && s.teams.length === 2) return s;
      }
    } catch (e) { /* 忽略损坏数据 */ }
    return { teams: [{ name: '老哆队', players: [] }, { name: '老泥队', players: [] }] };
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 配额满时静默 */ }
  }

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function findPlayer(ti, pid) {
    var t = state.teams[ti];
    if (!t) return null;
    for (var i = 0; i < t.players.length; i++) {
      if (t.players[i].id === pid) return t.players[i];
    }
    return null;
  }

  function totalCount() {
    return state.teams[0].players.length + state.teams[1].players.length;
  }

  function addPlayer(ti, name) {
    name = String(name || '').trim().slice(0, 10);
    if (!name) { alert('请输入玩家名字'); return; }
    var idx = totalCount() % EMOJIS.length;
    state.teams[ti].players.push({
      id: uid(),
      name: name,
      score: 0,
      emoji: EMOJIS[idx],
      bg: AVATAR_BGS[idx % AVATAR_BGS.length],
      avatar: ''
    });
  }

  /* ---------- 渲染 ---------- */
  function render() {
    renderTeams();
    renderLeaderboard();
    save();
  }

  function avatarHtml(p, extraCls) {
    var inner = p.avatar ? '<img src="' + esc(p.avatar) + '" alt="">' : (p.emoji || '🙂');
    var bg = p.avatar ? '#fff' : (p.bg || '#FFE3ED');
    return '<div class="avatar ' + (extraCls || '') + '" style="background:' + bg + '">' + inner + '</div>';
  }

  function renderTeams() {
    var wrap = document.getElementById('teams-container');
    wrap.innerHTML = '';
    state.teams.forEach(function (team, ti) {
      var col = document.createElement('div');
      col.className = 'team';
      col.dataset.ti = ti;
      var rows = team.players.map(function (p) {
        return '<div class="player" data-pid="' + p.id + '">'
          + avatarHtml(p, 'js-avatar')
          + '<div class="player-main"><div class="p-name" title="点击改名">' + esc(p.name) + '</div></div>'
          + '<button class="round-btn minus js-minus" title="-1 分">−</button>'
          + '<div class="p-score' + (lastBump === p.id ? ' bump' : '') + '">' + p.score + '</div>'
          + '<button class="round-btn plus js-plus" title="+1 分">+</button>'
          + '<button class="del js-del" title="删除玩家">✕</button>'
          + '</div>';
      }).join('');
      col.innerHTML =
        '<input class="team-name" data-ti="' + ti + '" value="' + esc(team.name) + '" maxlength="12" title="点击修改队名">'
        + '<div class="team-meta">'
        + '<span class="team-hint">共 ' + team.players.length + ' 人</span>'
        + '<span class="team-tools">'
        + '<button class="team-batch js-team-plus" title="全队每人 +1 分">全队 +1</button>'
        + '<button class="team-batch js-team-minus" title="全队每人 −1 分">全队 −1</button>'
        + '</span>'
        + '</div>'
        + rows
        + '<div class="add-row">'
        + '<input class="add-input js-new-name" placeholder="输入玩家名字，回车添加" maxlength="10">'
        + '<button class="add-btn js-add">添加</button>'
        + '</div>';
      wrap.appendChild(col);
    });
    lastBump = null;
  }

  function renderLeaderboard() {
    var totals = document.getElementById('team-totals');
    var list = document.getElementById('rank-list');

    totals.innerHTML = state.teams.map(function (t, i) {
      var sum = t.players.reduce(function (a, p) { return a + p.score; }, 0);
      return '<div class="team-total team' + i + '">' + esc(t.name) + ' · ' + sum + ' 分</div>';
    }).join('');

    var all = [];
    state.teams.forEach(function (t) {
      t.players.forEach(function (p) { all.push({ p: p, teamName: t.name }); });
    });
    all.sort(function (a, b) { return b.p.score - a.p.score; });

    if (!all.length) {
      list.innerHTML = '<div class="empty-tip">还没有玩家，先到「队伍与计分」添加吧 ~</div>';
      return;
    }
    list.innerHTML = all.map(function (it, i) {
      var cls = i === 0 ? 'g1' : (i === 1 ? 'g2' : (i === 2 ? 'g3' : ''));
      var medal = i === 0 ? '🥇' : (i === 1 ? '🥈' : (i === 2 ? '🥉' : (i + 1)));
      return '<div class="rank-item">'
        + '<div class="rank-no ' + cls + '">' + medal + '</div>'
        + avatarHtml(it.p)
        + '<div class="rank-name">' + esc(it.p.name) + '</div>'
        + '<span class="rank-team-tag">' + esc(it.teamName) + '</span>'
        + '<div class="rank-score">' + it.p.score + '</div>'
        + '</div>';
    }).join('');
  }

  /* ---------- 头像上传（压缩到 200px 方形，省空间） ---------- */
  function resizeToDataUrl(file, cb) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var size = 200;
      var c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      var ctx = c.getContext('2d');
      var s = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      cb(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = function () { URL.revokeObjectURL(url); cb(null); };
    img.src = url;
  }

  function pickAvatar(ti, pid) {
    if (!fileInput) {
      fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*';
      fileInput.style.display = 'none';
      document.body.appendChild(fileInput);
    }
    fileInput.onchange = function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      resizeToDataUrl(f, function (dataUrl) {
        if (!dataUrl) { alert('图片读取失败'); return; }
        var p = findPlayer(ti, pid);
        if (p) { p.avatar = dataUrl; render(); }
      });
      fileInput.value = '';
    };
    fileInput.click();
  }

  /* ---------- 事件 ---------- */
  function init() {
    var wrap = document.getElementById('teams-container');

    wrap.addEventListener('click', function (e) {
      var teamEl = e.target.closest('.team');
      if (!teamEl) return;
      var ti = Number(teamEl.dataset.ti);

      if (e.target.closest('.js-add')) {
        var input = teamEl.querySelector('.js-new-name');
        addPlayer(ti, input.value);
        render();
        var newInput = document.querySelector('.team[data-ti="' + ti + '"] .js-new-name');
        if (newInput) newInput.focus();
        return;
      }

      if (e.target.closest('.js-team-plus')) {
        if (!state.teams[ti].players.length) { alert('该队还没有玩家'); return; }
        state.teams[ti].players.forEach(function (p) { p.score += 1; });
        render();
        return;
      }
      if (e.target.closest('.js-team-minus')) {
        if (!state.teams[ti].players.length) { alert('该队还没有玩家'); return; }
        state.teams[ti].players.forEach(function (p) { p.score -= 1; });
        render();
        return;
      }

      var playerEl = e.target.closest('.player');
      if (!playerEl) return;
      var pid = playerEl.dataset.pid;
      var p = findPlayer(ti, pid);
      if (!p) return;

      if (e.target.closest('.js-plus')) {
        p.score += 1; lastBump = pid; render();
      } else if (e.target.closest('.js-minus')) {
        p.score -= 1; lastBump = pid; render();
      } else if (e.target.closest('.js-del')) {
        if (confirm('确定删除「' + p.name + '」吗？')) {
          state.teams[ti].players = state.teams[ti].players.filter(function (x) { return x.id !== pid; });
          render();
        }
      } else if (e.target.closest('.js-avatar')) {
        pickAvatar(ti, pid);
      } else if (e.target.closest('.p-name')) {
        var nn = prompt('修改名字（最多 10 字）', p.name);
        if (nn && nn.trim()) { p.name = nn.trim().slice(0, 10); render(); }
      }
    });

    wrap.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.classList.contains('js-new-name')) {
        var teamEl = e.target.closest('.team');
        addPlayer(Number(teamEl.dataset.ti), e.target.value);
        render();
        var newInput = document.querySelector('.team[data-ti="' + teamEl.dataset.ti + '"] .js-new-name');
        if (newInput) newInput.focus();
      }
    });

    wrap.addEventListener('input', function (e) {
      if (e.target.classList.contains('team-name')) {
        var ti = Number(e.target.dataset.ti);
        state.teams[ti].name = e.target.value.slice(0, 12);
        save();
        renderLeaderboard();
        window.dispatchEvent(new CustomEvent('teams-changed'));
      }
    });

    render();
  }

  window.Players = {
    init: init,
    getTeams: function () { return state.teams; }
  };
})();