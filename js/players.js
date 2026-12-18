/* ============================================================
   队伍与玩家管理：录入 / 头像 / 计分 / PK 拉锯条 / 立体领奖台排行榜
   保留原有 localStorage 键名 ldlnd-party-v1，兼容已有存档
   ============================================================ */
(function () {
  var STORAGE_KEY = 'ldlnd-party-v1';
  var EMOJIS = ['🐶', '🐱', '🦊', '🐼', '🐰', '🦁', '🐯', '🐸', '🐨', '🐷', '🐵', '🦄', '🐻', '🦉', '🐤', '🐙', '🐹', '🦖', '🐮', '🐔', '🐧', '🐦', '🐺', '🐗', '🐴', '🐝', '🐞', '🐢', '🐍', '🦋', '🐳', '🐬', '🦈', '🐊', '🦒', '🐘', '🦔', '🦥', '🦦', '🐿', '🐲', '🐡'];
  var AVATAR_BGS = ['#FFE3ED', '#EDE8FF', '#DFF7F4', '#FFF6DC', '#E8F4FF', '#FFE9DC'];

  var state = load();
  var lastBump = null;
  var fileInput = null;

  function playSfx(kind) {
    if (window.PartyUI && PartyUI.sound) PartyUI.sound.play(kind);
  }

  function showAlert(msg, opts) {
    if (window.PartyUI && PartyUI.modal) return PartyUI.modal.alert(msg, opts);
    return Promise.resolve(true);
  }
  function showConfirm(msg, opts) {
    if (window.PartyUI && PartyUI.modal) return PartyUI.modal.confirm(msg, opts);
    return Promise.resolve(false);
  }
  function showPrompt(msg, defVal, opts) {
    if (window.PartyUI && PartyUI.modal) return PartyUI.modal.prompt(msg, defVal, opts);
    return Promise.resolve(null);
  }

  /* 飘出 +1 / -1 浮动气泡特效 */
  function spawnFloatPop(triggerEl, text, isPlus) {
    if (!triggerEl || !triggerEl.getBoundingClientRect) return;
    var rect = triggerEl.getBoundingClientRect();
    var pop = document.createElement('span');
    pop.className = 'float-pop ' + (isPlus ? 'float-pop--plus' : 'float-pop--minus');
    pop.textContent = text;
    pop.style.left = (rect.left + rect.width / 2) + 'px';
    pop.style.top = (rect.top - 4) + 'px';
    document.body.appendChild(pop);
    setTimeout(function () { pop.remove(); }, 800);
  }

  /* ---------- 存取 ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.teams && s.teams.length === 2) {
          if (!Array.isArray(s.pending)) s.pending = [];
          return s;
        }
      }
    } catch (e) { /* 忽略损坏数据 */ }
    return { teams: [{ name: '老哆队', players: [] }, { name: '老泥队', players: [] }], pending: [] };
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 配额满时静默 */ }
  }

  /* 一次性把待分队名单导入（仅首次，之后不覆盖；名字可再编辑） */
  var PENDING_SEED_KEY = 'bday_pending_seed_v1';
  var PENDING_NAMES = ['陈垚洁', '汪雨青', '陈玥', '杨芸', '宋金源', '王宗琴', '王羽航', '吕萧羽', '李宇彤', '何语馨'];
  function seedPendingOnce() {
    try {
      if (localStorage.getItem(PENDING_SEED_KEY)) return;
    } catch (e) { return; }
    if (!Array.isArray(state.pending)) state.pending = [];
    var existing = {};
    state.pending.forEach(function (p) { existing[p.name] = true; });
    state.teams.forEach(function (t) { t.players.forEach(function (p) { existing[p.name] = true; }); });
    PENDING_NAMES.forEach(function (name) {
      if (existing[name]) return;
      var idx = (state.teams[0].players.length + state.teams[1].players.length + state.pending.length) % EMOJIS.length;
      state.pending.push({
        id: uid(),
        name: name,
        score: 0,
        emoji: EMOJIS[idx],
        bg: AVATAR_BGS[idx % AVATAR_BGS.length],
        avatar: ''
      });
    });
    try { localStorage.setItem(PENDING_SEED_KEY, '1'); } catch (e) { /* 忽略 */ }
    save();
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
  function findPending(pid) {
    var arr = state.pending || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].id === pid) return arr[i];
    return null;
  }
  function avatarTarget(target) {
    if (!target) return null;
    return target.kind === 'pending' ? findPending(target.pid) : findPlayer(target.ti, target.pid);
  }

  function totalCount() {
    return state.teams[0].players.length + state.teams[1].players.length;
  }

  function teamSum(ti) {
    return state.teams[ti].players.reduce(function (a, p) { return a + p.score; }, 0);
  }

  function addPlayer(ti, name) {
    name = String(name || '').trim().slice(0, 10);
    if (!name) {
      showAlert('请先输入玩家名字，再点击添加～', { title: '忘记填名字啦', icon: 'players' });
      return false;
    }
    var idx = totalCount() % EMOJIS.length;
    state.teams[ti].players.push({
      id: uid(),
      name: name,
      score: 0,
      emoji: EMOJIS[idx],
      bg: AVATAR_BGS[idx % AVATAR_BGS.length],
      avatar: ''
    });
    return true;
  }

  /* ---------- 渲染 ---------- */
  function render() {
    renderPkBar();
    renderTeams();
    renderPending();
    renderLeaderboard();
    save();
    window.dispatchEvent(new CustomEvent('scores-changed'));
  }

  /* 待分队玩家池（已录入、尚未加入 A/B 队；名字可编辑，可随时分队） */
  function addPending(name) {
    name = String(name || '').trim().slice(0, 10);
    if (!name) {
      showAlert('请先输入玩家名字，再点击添加～', { title: '忘记填名字啦', icon: 'players' });
      return false;
    }
    if (!Array.isArray(state.pending)) state.pending = [];
    var idx = (state.teams[0].players.length + state.teams[1].players.length + state.pending.length) % EMOJIS.length;
    state.pending.push({
      id: uid(), name: name, score: 0,
      emoji: EMOJIS[idx], bg: AVATAR_BGS[idx % AVATAR_BGS.length], avatar: ''
    });
    return true;
  }
  function assignPending(pid, ti) {
    if (!Array.isArray(state.pending)) return;
    var i = state.pending.findIndex(function (p) { return p.id === pid; });
    if (i === -1) return;
    var p = state.pending.splice(i, 1)[0];
    p.score = 0;
    state.teams[ti].players.push(p);
  }

  function renderPending() {
    var wrap = document.getElementById('pending-container');
    if (!wrap) return;
    var list = state.pending || [];
    var addRow = '<div class="add-row"><input class="add-input js-pending-new" placeholder="输入待分队玩家名字，回车添加" maxlength="10"><button class="add-btn js-pending-add">添加</button></div>';
    if (!list.length) {
      wrap.innerHTML = '<div class="pending-head"><span class="pending-title">待分队玩家</span><span class="pending-count">0 人</span></div>'
        + '<p class="pending-empty">暂无待分队玩家，可在下方输入名字先录入，之后再点 →A / →B 分队。</p>'
        + addRow;
      return;
    }
    var chips = list.map(function (p) {
      var bg = p.avatar ? '#fff' : (p.bg || '#FFE3ED');
      var inner = p.avatar ? '<img src="' + esc(p.avatar) + '" alt="">' : (p.emoji || '🙂');
      return '<div class="pending-chip" data-pid="' + p.id + '">'
        + '<span class="pc-emoji" style="background:' + bg + '" title="点击选择头像">' + inner + '</span>'
        + '<span class="pc-name" title="点击改名">' + esc(p.name) + '</span>'
        + '<button class="pc-assign js-pc-a" title="分到 A 队">→A</button>'
        + '<button class="pc-assign js-pc-b" title="分到 B 队">→B</button>'
        + '<button class="pc-del js-pc-del" title="删除">✕</button>'
        + '</div>';
    }).join('');
    wrap.innerHTML = '<div class="pending-head"><span class="pending-title">待分队玩家</span><span class="pending-count">' + list.length + ' 人</span><span class="pending-tip">点头像换头像 · 点名字改名 · 点 →A / →B 分到队伍</span></div>'
      + '<div class="pending-chips">' + chips + '</div>'
      + addRow;
  }

  function avatarHtml(p, extraCls) {
    var inner = p.avatar ? '<img src="' + esc(p.avatar) + '" alt="">' : (p.emoji || '🙂');
    var bg = p.avatar ? '#fff' : (p.bg || '#FFE3ED');
    return '<div class="avatar ' + (extraCls || '') + '" style="background:' + bg + '">' + inner + '</div>';
  }

  /* 顶部实时「两队总分 PK 拉锯进度条」 */
  function renderPkBar() {
    var bar = document.getElementById('team-pk-bar');
    if (!bar) return;
    var s0 = teamSum(0);
    var s1 = teamSum(1);
    var pctA = 50;
    if (s0 !== s1) {
      var minVal = Math.min(s0, s1, 0);
      var adj0 = s0 - minVal + 1;
      var adj1 = s1 - minVal + 1;
      pctA = Math.round((adj0 / (adj0 + adj1)) * 100);
      pctA = Math.max(12, Math.min(88, pctA));
    }
    bar.innerHTML =
      '<div class="pk-labels">'
      + '<span class="pk-side pk-side--a"><span>' + esc(state.teams[0].name) + '</span><span class="pk-score-num">' + s0 + '</span></span>'
      + '<span class="pk-vs">PK</span>'
      + '<span class="pk-side pk-side--b"><span class="pk-score-num">' + s1 + '</span><span>' + esc(state.teams[1].name) + '</span></span>'
      + '</div>'
      + '<div class="pk-track">'
      + '<div class="pk-fill-a" style="width:' + pctA + '%"></div>'
      + '<div class="pk-fill-b"></div>'
      + '</div>';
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
          + '<button class="del js-move" title="换到另一队（换阵营）">⇄</button>'
          + '<button class="del js-untrack" title="退回待分队（不删除）">↩</button>'
          + '</div>';
      }).join('');
      col.innerHTML =
        '<input class="team-name" data-ti="' + ti + '" value="' + esc(team.name) + '" maxlength="12" title="点击修改队名">'
        + '<div class="team-meta">'
        + '<span class="team-hint">共 ' + team.players.length + ' 人 · 总分 ' + teamSum(ti) + '</span>'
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

  /* 前三名专属加冕皇冠（金/银/铜三档区分，造型贴合派对粗描边/霓虹/手账风格） */
  function podiumCrownSvg(place) {
    if (place === 1) {
      /* 冠军：华丽五尖帝王金冠 + 红蓝宝石 */
      return '<svg class="crown-svg crown-svg--1" viewBox="0 0 80 56" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
        + '<path class="cr-body" d="M10 44 L6 16 L24 28 L40 8 L56 28 L74 16 L70 44 Z" stroke-linejoin="round"/>'
        + '<rect class="cr-band" x="10" y="42" width="60" height="9" rx="4"/>'
        + '<circle class="cr-tip" cx="6" cy="14" r="4"/>'
        + '<circle class="cr-tip" cx="40" cy="6" r="5"/>'
        + '<circle class="cr-tip" cx="74" cy="14" r="4"/>'
        + '<polygon class="cr-gem-main" points="40,22 46,30 40,38 34,30"/>'
        + '<circle class="cr-gem-side" cx="23" cy="34" r="3.4"/>'
        + '<circle class="cr-gem-side" cx="57" cy="34" r="3.4"/>'
        + '</svg>';
    }
    if (place === 2) {
      /* 亚军：优雅三尖星银冠 + 浅蓝星饰 */
      return '<svg class="crown-svg crown-svg--2" viewBox="0 0 72 52" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
        + '<path class="cr-body" d="M11 40 L9 18 L25 27 L36 10 L47 27 L63 18 L61 40 Z" stroke-linejoin="round"/>'
        + '<rect class="cr-band" x="11" y="38" width="50" height="8" rx="4"/>'
        + '<circle class="cr-tip" cx="9" cy="16" r="3.4"/>'
        + '<circle class="cr-tip" cx="36" cy="8" r="4.2"/>'
        + '<circle class="cr-tip" cx="63" cy="16" r="3.4"/>'
        + '<circle class="cr-gem-main" cx="36" cy="29" r="4.2"/>'
        + '</svg>';
    }
    /* 季军：灵巧月桂铜冠 / 派对小皇冠 */
    return '<svg class="crown-svg crown-svg--3" viewBox="0 0 68 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
      + '<path class="cr-body" d="M12 37 L13 18 L26 26 L34 12 L42 26 L55 18 L56 37 Z" stroke-linejoin="round"/>'
      + '<rect class="cr-band" x="12" y="35" width="44" height="8" rx="4"/>'
      + '<circle class="cr-tip" cx="13" cy="16" r="3"/>'
      + '<circle class="cr-tip" cx="34" cy="10" r="3.8"/>'
      + '<circle class="cr-tip" cx="55" cy="16" r="3"/>'
      + '<circle class="cr-gem-main" cx="34" cy="27" r="3.5"/>'
      + '</svg>';
  }

  function podiumSlotHtml(item, place) {
    var crown = '<span class="podium-crown podium-crown--' + place + '" aria-hidden="true">'
      + podiumCrownSvg(place)
      + '</span>';
    var label = place === 1 ? 'NO.1' : (place === 2 ? 'NO.2' : 'NO.3');
    return '<div class="podium-slot place-' + place + '">'
      + crown
      + avatarHtml(item.p)
      + '<div class="podium-name">' + esc(item.p.name) + '</div>'
      + '<span class="podium-team t' + item.ti + '">' + esc(item.teamName) + '</span>'
      + '<div class="podium-block">'
      + '<span class="podium-rank">' + label + '</span>'
      + '<span class="podium-score">' + item.p.score + ' 分</span>'
      + '</div>'
      + '</div>';
  }

  /* 金字塔分层：1,2,3,4,...（上窄下宽）；凑满 n 人 */
  function pyramidRows(n) {
    var rows = [];
    var need = n;
    var size = 1;
    while (need > 0) {
      var take = Math.min(size, need);
      rows.push(take);
      need -= take;
      size++;
    }
    return rows;
  }
  function nowHM() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function pyCard(item, rank) {
    var p = item.p;
    var champ = rank === 1;
    var crown = rank <= 3
      ? '<span class="py-crown py-crown--' + rank + '" aria-hidden="true">' + podiumCrownSvg(rank) + '</span>'
      : '';
    return '<div class="py-card t' + item.ti + ' pr-' + rank + (champ ? ' is-champ' : '') + '">'
      + '<span class="py-rank">' + rank + '</span>'
      + '<div class="py-ava-wrap">' + crown + avatarHtml(p, 'py-avatar') + '</div>'
      + '<div class="py-name" title="' + esc(p.name) + '">' + esc(p.name) + '</div>'
      + '<div class="py-score">' + p.score + '</div>'
      + '</div>';
  }

  /* ---------- 排行榜两侧理事主持人（怡PD / 悦PD，头像可上传本地持久化） ---------- */
  var HOSTS_KEY = 'bday_lb_hosts_v1';
  var DEFAULT_HOSTS = [
    { id: 'yi', side: 'left', name: '怡PD', role: '总理事 · PD' },
    { id: 'yue', side: 'right', name: '悦PD', role: '总理事 · PD' }
  ];
  function loadHostAvatars() {
    try {
      var o = JSON.parse(localStorage.getItem(HOSTS_KEY) || '{}');
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }
  function saveHostAvatar(id, dataUrl) {
    var o = loadHostAvatars();
    if (dataUrl) o[id] = dataUrl; else delete o[id];
    try { localStorage.setItem(HOSTS_KEY, JSON.stringify(o)); } catch (e) { /* 忽略 */ }
  }
  /* 酷感理事默认头像（墨镜剪影矢量，支持随头像上传替换） */
  function hostDefaultAvatarSvg(id) {
    var isLeft = id === 'yi';
    var gradA = isLeft ? '#3B2D6E' : '#25396B';
    var gradB = isLeft ? '#181131' : '#101830';
    var accent = isLeft ? '#FFD13B' : '#00E5FF';
    var badge = isLeft ? '怡' : '悦';
    return '<svg class="pd-def-svg" viewBox="0 0 80 80" aria-hidden="true">'
      + '<defs><linearGradient id="pdg-' + id + '" x1="0" y1="0" x2="1" y2="1">'
      + '<stop offset="0%" stop-color="' + gradA + '"/><stop offset="100%" stop-color="' + gradB + '"/>'
      + '</linearGradient></defs>'
      + '<rect width="80" height="80" fill="url(#pdg-' + id + ')"/>'
      /* 西装垫肩 */
      + '<path d="M12 80 C16 58 26 52 40 52 C54 52 64 58 68 80 Z" fill="#0B0918"/>'
      + '<polygon points="40,54 33,66 40,78 47,66" fill="' + accent + '" opacity="0.92"/>'
      /* 头部与发型轮廓 */
      + '<circle cx="40" cy="33" r="15.5" fill="#FBE5D6"/>'
      + '<path d="M24 31 C24 19 32 14 40 14 C48 14 56 19 56 31 C53 24 46 21 40 21 C34 21 27 24 24 31 Z" fill="#18122B"/>'
      /* 酷炫理事墨镜 */
      + '<rect x="26.5" y="28.5" width="12" height="8" rx="3" fill="#110C22" stroke="' + accent + '" stroke-width="1.2"/>'
      + '<rect x="41.5" y="28.5" width="12" height="8" rx="3" fill="#110C22" stroke="' + accent + '" stroke-width="1.2"/>'
      + '<line x1="38.5" y1="32" x2="41.5" y2="32" stroke="' + accent + '" stroke-width="1.4"/>'
      + '<line x1="29" y1="31" x2="34" y2="34" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>'
      + '<line x1="44" y1="31" x2="49" y2="34" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>'
      /* 自信微笑 */
      + '<path d="M35.5 41.5 Q40 44.5 44.5 41.5" fill="none" stroke="#3D2622" stroke-width="1.7" stroke-linecap="round"/>'
      /* 角落理事字标 */
      + '<circle cx="65" cy="15" r="9.5" fill="' + accent + '"/>'
      + '<text x="65" y="19" font-size="10.5" font-weight="900" fill="#141026" font-family="sans-serif" text-anchor="middle">' + badge + '</text>'
      + '</svg>';
  }
  function renderHostCard(h, avatars) {
    var src = avatars[h.id] || '';
    var avaInner = src ? '<img src="' + esc(src) + '" alt="' + esc(h.name) + '">' : hostDefaultAvatarSvg(h.id);
    return '<aside class="lb-host lb-host--' + h.side + '" data-host-id="' + h.id + '">'
      + '<div class="lb-host-pill">'
      + '  <span class="lb-host-crown" aria-hidden="true">✦</span>'
      + '  <span>' + esc(h.role) + '</span>'
      + '</div>'
      + '<button type="button" class="lb-host-ava js-host-ava" data-host-id="' + h.id + '" title="点击上传 ' + esc(h.name) + ' 头像" aria-label="上传 ' + esc(h.name) + ' 头像">'
      +    avaInner
      + '  <span class="lb-host-ava-tip">换头像</span>'
      + '</button>'
      + '<div class="lb-host-name">' + esc(h.name) + '</div>'
      + '<div class="lb-host-sub">DIRECTOR</div>'
      + (src ? '<button type="button" class="lb-host-reset js-host-reset" data-host-id="' + h.id + '" title="恢复默认头像">恢复默认</button>' : '')
      + '</aside>';
  }
  function renderHostsHtml() {
    var avatars = loadHostAvatars();
    return '<div class="lb-hosts">'
      + renderHostCard(DEFAULT_HOSTS[0], avatars)
      + renderHostCard(DEFAULT_HOSTS[1], avatars)
      + '</div>';
  }
  function pickHostAvatar(hostId) {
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
        if (!dataUrl) {
          showAlert('图片读取失败，请换一张常见格式的图片试试。', { title: '头像上传失败', icon: 'players' });
          return;
        }
        saveHostAvatar(hostId, dataUrl);
        playSfx('reveal');
        renderLeaderboard();
      });
      fileInput.value = '';
    };
    fileInput.click();
  }

  function renderLeaderboard() {
    var totals = document.getElementById('team-totals');
    var list = document.getElementById('rank-list');

    totals.innerHTML = state.teams.map(function (t, i) {
      var sum = teamSum(i);
      return '<div class="team-total team' + i + '">' + esc(t.name) + ' · ' + sum + ' 分</div>';
    }).join('');

    var all = [];
    state.teams.forEach(function (t, ti) {
      t.players.forEach(function (p) { all.push({ p: p, teamName: t.name, ti: ti }); });
    });
    all.sort(function (a, b) { return b.p.score - a.p.score; });

    var hostsHtml = renderHostsHtml();

    if (!all.length) {
      list.innerHTML = '<div class="leaderboard-stage leaderboard-stage--empty">'
        + hostsHtml
        + '<div class="empty-tip">还没有玩家，先到「队伍与计分」添加吧 ~</div>'
        + '</div>';
      return;
    }

    var n = all.length;
    var DEBUT = Math.min(6, n);
    var debut = all.slice(0, DEBUT);
    var waifs = all.slice(DEBUT);

    var rows = pyramidRows(DEBUT);
    var idx = 0;
    var rowsHtml = '';
    rows.forEach(function (cnt) {
      rowsHtml += '<div class="pyramid-row">';
      for (var k = 0; k < cnt; k++) {
        if (idx < DEBUT) { rowsHtml += pyCard(debut[idx], idx + 1); idx++; }
      }
      rowsHtml += '</div>';
    });

    /* 出道位之外（第 7 名及以后）飘在两侧，仰望出道位 */
    var leftHtml = '', rightHtml = '';
    waifs.forEach(function (it, i) {
      var rank = DEBUT + i + 1;
      var chip = pyWaif(it, rank);
      if (i % 2 === 0) leftHtml += chip; else rightHtml += chip;
    });
    var sidesHtml = waifs.length
      ? '<div class="py-side py-side--left" aria-hidden="true">' + leftHtml + '</div>'
        + '<div class="py-side py-side--right" aria-hidden="true">' + rightHtml + '</div>'
      : '';

    var footText = waifs.length
      ? '数据实时更新 · 共 ' + n + ' 位选手 · 出道位 ' + DEBUT + ' 席 · 名次随积分实时变化'
      : '数据实时更新 · 共 ' + n + ' 位选手 · 全员进入出道位';

    list.innerHTML = '<div class="leaderboard-stage">'
      + '<span class="py-spark s1" aria-hidden="true"></span>'
      + '<span class="py-spark s2" aria-hidden="true"></span>'
      + '<span class="py-spark s3" aria-hidden="true"></span>'
      + '<span class="py-spark s4" aria-hidden="true"></span>'
      + hostsHtml
      + '<div class="pyramid-head">出道位 · 排名公布 <span class="pyramid-time">更新于 ' + nowHM() + '</span></div>'
      + '<svg class="pyramid-frame" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'
      + '  <polygon points="50,3 97,97 3,97" />'
      + '  <polygon points="50,15 87,97 13,97" opacity="0.5" />'
      + '</svg>'
      + '<div class="pyramid">' + rowsHtml + '</div>'
      + sidesHtml
      + '<div class="pyramid-foot">' + footText + '</div>'
      + '</div>';
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();
  }

  /* 场边「可怜仰望」小卡（第7名及以后） */
  function pyWaif(item, rank) {
    var p = item.p;
    var bg = p.avatar ? '#fff' : (p.bg || '#FFE3ED');
    var inner = p.avatar ? '<img src="' + esc(p.avatar) + '" alt="">' : (p.emoji || '🙂');
    return '<div class="py-waif t' + item.ti + '">'
      + '<span class="py-waif-rank">' + rank + '</span>'
      + '<span class="py-waif-ava" style="background:' + bg + '">' + inner + '</span>'
      + '<span class="py-waif-name">' + esc(p.name) + '</span>'
      + '<span class="py-waif-tag">🥺求出道</span>'
      + '</div>';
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

  /* ---------- 头像选择弹窗：可选动物头像 + 上传照片 ---------- */
  var avatarPickerOverlay = null;
  function closeAvatarPicker() {
    var ov = avatarPickerOverlay;
    if (!ov) return;
    avatarPickerOverlay = null;
    ov.classList.remove('is-open');
    setTimeout(function () { if (ov.parentNode) ov.remove(); }, 180);
  }
  function openAvatarPicker(target) {
    var p = avatarTarget(target);
    if (!p) return;
    if (avatarPickerOverlay) { avatarPickerOverlay.remove(); avatarPickerOverlay = null; }
    var ov = document.createElement('div');
    ov.className = 'party-modal-overlay';
    ov.hidden = true;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    var opts = EMOJIS.map(function (em, i) {
      var bg = AVATAR_BGS[i % AVATAR_BGS.length];
      var on = !p.avatar && p.emoji === em;
      return '<button type="button" class="av-pick-opt' + (on ? ' is-on' : '') + '" data-emoji="' + em + '" data-bg="' + bg + '" title="选择 ' + em + '">'
        + '<span class="av-pick-emoji" style="background:' + bg + '">' + em + '</span>'
        + '</button>';
    }).join('');
    ov.innerHTML =
      '<div class="party-modal-box avatar-pick-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '<span class="party-modal-ico" data-theme-icon="players" aria-hidden="true"></span>'
      + '<h3 class="party-modal-title">选择头像 · ' + esc(p.name) + '</h3>'
      + '<button type="button" class="party-modal-close js-av-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body">'
      + '<p class="av-pick-tip">点击任意动物头像即可替换；也可以上传自己的照片（上传后会替换当前动物头像）。</p>'
      + '<div class="av-pick-grid">' + opts + '</div>'
      + '</div>'
      + '<div class="party-modal-actions">'
      + '<button type="button" class="btn btn--ghost js-avatar-upload">📷 上传照片</button>'
      + '<button type="button" class="btn js-av-close">取消</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(ov);
    avatarPickerOverlay = ov;
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

    ov.querySelectorAll('.av-pick-opt').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var q = avatarTarget(target);
        if (!q) return;
        q.emoji = btn.getAttribute('data-emoji') || q.emoji;
        q.bg = btn.getAttribute('data-bg') || q.bg;
        q.avatar = '';
        playSfx('switch');
        render();
        closeAvatarPicker();
      });
    });
    ov.addEventListener('click', function (e) {
      if (e.target === ov || e.target.closest('.js-av-close')) { closeAvatarPicker(); return; }
      if (e.target.closest('.js-avatar-upload')) {
        closeAvatarPicker();
        pickAvatarFor(target);
      }
    });
    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  function pickAvatarFor(target) {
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
        if (!dataUrl) {
          showAlert('图片读取失败，请换一张常见格式的图片试试。', { title: '头像上传失败', icon: 'players' });
          return;
        }
        var q = avatarTarget(target);
        if (q) { q.avatar = dataUrl; render(); }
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
        if (addPlayer(ti, input.value)) {
          playSfx('switch');
          render();
        }
        var newInput = document.querySelector('.team[data-ti="' + ti + '"] .js-new-name');
        if (newInput) newInput.focus();
        return;
      }

      var batchPlus = e.target.closest('.js-team-plus');
      if (batchPlus) {
        if (!state.teams[ti].players.length) {
          showAlert('当前队伍还没有成员，先添加玩家再批量加分吧！', { title: '暂无队员', icon: 'players' });
          return;
        }
        state.teams[ti].players.forEach(function (p) { p.score += 1; });
        spawnFloatPop(batchPlus, '全队 +1', true);
        playSfx('plus');
        render();
        return;
      }
      var batchMinus = e.target.closest('.js-team-minus');
      if (batchMinus) {
        if (!state.teams[ti].players.length) {
          showAlert('当前队伍还没有成员，先添加玩家再批量减分吧！', { title: '暂无队员', icon: 'players' });
          return;
        }
        state.teams[ti].players.forEach(function (p) { p.score -= 1; });
        spawnFloatPop(batchMinus, '全队 −1', false);
        playSfx('minus');
        render();
        return;
      }

      var playerEl = e.target.closest('.player');
      if (!playerEl) return;
      var pid = playerEl.dataset.pid;
      var p = findPlayer(ti, pid);
      if (!p) return;

      var plusBtn = e.target.closest('.js-plus');
      var minusBtn = e.target.closest('.js-minus');
      if (plusBtn) {
        p.score += 1;
        lastBump = pid;
        spawnFloatPop(plusBtn, '+1', true);
        playSfx('plus');
        render();
      } else if (minusBtn) {
        p.score -= 1;
        lastBump = pid;
        spawnFloatPop(minusBtn, '−1', false);
        playSfx('minus');
        render();
      } else if (e.target.closest('.js-move')) {
        /* 换阵营：移到另一队（保留分数） */
        state.teams[ti].players = state.teams[ti].players.filter(function (x) { return x.id !== pid; });
        state.teams[1 - ti].players.push(p);
        playSfx('plus');
        render();
      } else if (e.target.closest('.js-untrack')) {
        /* 退回待分队（不是删除） */
        var idxp = state.teams[ti].players.findIndex(function (x) { return x.id === pid; });
        if (idxp !== -1) {
          var moved = state.teams[ti].players.splice(idxp, 1)[0];
          if (!Array.isArray(state.pending)) state.pending = [];
          state.pending.push(moved);
        }
        playSfx('switch');
        render();
      } else if (e.target.closest('.js-avatar')) {
        playSfx('switch');
        openAvatarPicker({ kind: 'team', ti: ti, pid: pid });
      } else if (e.target.closest('.p-name')) {
        showPrompt('请输入新的玩家昵称（最多 10 字）：', p.name, {
          title: '修改玩家昵称',
          placeholder: '输入玩家名字',
          maxLength: 10,
          okText: '保存昵称',
          icon: 'players'
        }).then(function (nn) {
          if (nn && nn.trim()) {
            p.name = nn.trim().slice(0, 10);
            render();
          }
        });
      }
    });

    wrap.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.classList.contains('js-new-name')) {
        var teamEl = e.target.closest('.team');
        if (addPlayer(Number(teamEl.dataset.ti), e.target.value)) {
          playSfx('switch');
          render();
        }
        var newInput = document.querySelector('.team[data-ti="' + teamEl.dataset.ti + '"] .js-new-name');
        if (newInput) newInput.focus();
      }
    });

    wrap.addEventListener('input', function (e) {
      if (e.target.classList.contains('team-name')) {
        var ti = Number(e.target.dataset.ti);
        state.teams[ti].name = e.target.value.slice(0, 12);
        save();
        renderPkBar();
        renderLeaderboard();
        window.dispatchEvent(new CustomEvent('teams-changed'));
      }
    });

    /* 待分队玩家池事件 */
    var pend = document.getElementById('pending-container');
    if (pend) {
      pend.addEventListener('click', function (e) {
        var chip = e.target.closest('.pending-chip');
        if (e.target.closest('.js-pending-add')) {
          var pin = pend.querySelector('.js-pending-new');
          if (addPending(pin.value)) { playSfx('switch'); render(); }
          var npin = document.querySelector('#pending-container .js-pending-new');
          if (npin) npin.focus();
          return;
        }
        if (!chip) return;
        var pid = chip.dataset.pid;
        if (e.target.closest('.pc-emoji')) { playSfx('switch'); openAvatarPicker({ kind: 'pending', pid: pid }); return; }
        if (e.target.closest('.js-pc-a')) { assignPending(pid, 0); playSfx('plus'); render(); return; }
        if (e.target.closest('.js-pc-b')) { assignPending(pid, 1); playSfx('plus'); render(); return; }
        if (e.target.closest('.js-pc-del')) {
          var pp = (state.pending || []).find(function (x) { return x.id === pid; });
          showConfirm('确定删除待分队的「' + (pp ? pp.name : '') + '」吗？', { title: '删除待分队玩家', okText: '删除', danger: true, icon: 'players' }).then(function (ok) {
            if (!ok) return;
            state.pending = (state.pending || []).filter(function (x) { return x.id !== pid; });
            playSfx('switch'); render();
          });
          return;
        }
        if (e.target.closest('.pc-name')) {
          var cur = (state.pending || []).find(function (x) { return x.id === pid; });
          if (!cur) return;
          showPrompt('请输入新的玩家昵称（最多 10 字）：', cur.name, {
            title: '修改玩家昵称', placeholder: '输入玩家名字', maxLength: 10, okText: '保存昵称', icon: 'players'
          }).then(function (nn) {
            if (nn && nn.trim()) { cur.name = nn.trim().slice(0, 10); render(); }
          });
        }
      });
      pend.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target.classList.contains('js-pending-new')) {
          if (addPending(e.target.value)) { playSfx('switch'); render(); }
          var npin = document.querySelector('#pending-container .js-pending-new');
          if (npin) npin.focus();
        }
      });
    }

    /* 排行榜两侧理事主持人头像上传 / 恢复默认 */
    var rankListEl = document.getElementById('rank-list');
    if (rankListEl) {
      rankListEl.addEventListener('click', function (e) {
        var avaBtn = e.target.closest('.js-host-ava');
        if (avaBtn) {
          var hid = avaBtn.getAttribute('data-host-id');
          if (hid) { playSfx('switch'); pickHostAvatar(hid); }
          return;
        }
        var rstBtn = e.target.closest('.js-host-reset');
        if (rstBtn) {
          var rhid = rstBtn.getAttribute('data-host-id');
          if (rhid) {
            saveHostAvatar(rhid, '');
            playSfx('switch');
            renderLeaderboard();
          }
        }
      });
    }

    seedPendingOnce();
    render();
  }

  window.Players = {
    init: init,
    getTeams: function () { return state.teams; },
    getPending: function () { return state.pending || []; },
    addScore: function (pid, delta) {
      for (var i = 0; i < state.teams.length; i++) {
        var arr = state.teams[i].players;
        for (var j = 0; j < arr.length; j++) {
          if (arr[j].id === pid) {
            arr[j].score += delta;
            lastBump = pid;
            render();
            return true;
          }
        }
      }
      return false;
    }
  };
})();
