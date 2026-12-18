/* ============================================================
   拼图猜皇族（个人碎片堆版 · 4×4 = 16 块）
   规则：
   - 每位玩家有独立、互不相通的隐藏碎片堆（左右两侧排布，随玩家数量动态变化）
   - 发放方式：① 分组批量：选一个组，组内所有人同时获得同一块碎片；
              ② 单人定向：指定一位玩家发放碎片
   - 碎片进入玩家碎片堆后默认显示背面（隐藏拼图正面图案）
   - 扭蛋抽取有出片动画，抽取的碎片直接进入对应玩家的隐藏碎片池
   - 单人拼图：仅指定玩家可见；可把 TA 自己的碎片拖到底板凹槽（自动吸附）；
     每位玩家的底板进度各自持久化，结束拼图后再进入可继续拼；「重置本局拼图」才清空，碎片归属不变
   - 规格固定 4×4（16 块不重复）；保留提示「像来→向来」等历史兼容
   ============================================================ */
(function () {
  var CELL = 100;          /* 拼块逻辑单元（SVG 用户坐标） */
  var MARGIN = 24;         /* 卡扣伸出单元的余量 */
  var SIZE = 4;            /* 固定 4×4 */
  var TOTAL = SIZE * SIZE; /* 16 */
  var STORAGE_KEY = 'ldlnd-puzzle-v3';
  var CONFIG_KEY = 'bday_puzzle_cfg';
  var PREVIEW_KEY = 'bday_puzzle_preview_player';
  var DEFAULT_LABEL = '皇位之争，向来激烈...';
  var OLD_DEFAULT_LABEL = '可恶的皇族💢';
  var SHOW_PASSWORD = 'yysyy';
  var DRAW_LABEL = '扭蛋抽碎片';
  var DRAW_ICON = '<svg class="draw-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    + 'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<circle cx="12" cy="12.6" r="8.1"/>'
    + '<path d="M3.9 12.6h16.2"/>'
    + '<path d="M10 4.6V3.2h4v1.4"/>'
    + '</svg>';

  var config = loadConfig();
  var state = loadState();
  var els = {};
  var svgSeq = 0;
  var gachaOverlay = null;
  var gachaTimers = [];
  var busy = false;
  var focus = null; /* { playerId, playerName, pool, placed } */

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
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 配置（线索图 + 名称；规格固定 4×4） ---------- */
  function loadConfig() {
    var def = { label: DEFAULT_LABEL, image: '' };
    try {
      var raw = localStorage.getItem(CONFIG_KEY);
      if (raw) {
        var c = JSON.parse(raw);
        if (c && typeof c === 'object') {
          var lab = (Array.isArray(c.labels) && c.labels[0]) ? String(c.labels[0]) : (typeof c.label === 'string' ? c.label : '');
          lab = lab.trim();
          if (!lab || lab === OLD_DEFAULT_LABEL) lab = DEFAULT_LABEL;
          if (lab.indexOf('像来') !== -1) lab = lab.replace(/像来/g, '向来');
          def.label = lab;
          var img = (Array.isArray(c.images) && c.images[0]) ? String(c.images[0]) : (typeof c.image === 'string' ? c.image : '');
          def.image = img;
        }
      }
    } catch (e) { /* 忽略 */ }
    return def;
  }
  function saveConfig() {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify({ size: SIZE, count: 1, labels: [config.label], images: [config.image] }));
      return true;
    } catch (e) { return false; }
  }

  /* ---------- 拼图切割 ---------- */
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function genCuts() {
    var h = [], v = [], r, c;
    for (r = 0; r < SIZE - 1; r++) {
      h.push([]);
      for (c = 0; c < SIZE; c++) h[r].push(Math.random() < 0.5 ? 1 : -1);
    }
    for (r = 0; r < SIZE; r++) {
      v.push([]);
      for (c = 0; c < SIZE - 1; c++) v[r].push(Math.random() < 0.5 ? 1 : -1);
    }
    return { h: h, v: v };
  }
  function validCuts(cc) {
    if (!cc || !Array.isArray(cc.h) || !Array.isArray(cc.v)) return false;
    if (cc.h.length !== SIZE - 1 || cc.v.length !== SIZE) return false;
    var i;
    for (i = 0; i < SIZE - 1; i++) {
      if (!Array.isArray(cc.h[i]) || cc.h[i].length !== SIZE) return false;
    }
    for (i = 0; i < SIZE; i++) {
      if (!Array.isArray(cc.v[i]) || cc.v[i].length !== SIZE - 1) return false;
    }
    return true;
  }

  /* ---------- 状态存取（新结构：机会 / 全局已抽 / 玩家碎片池 / 切割） ---------- */
  function newState() {
    return { chance: 0, drawn: [], pools: {}, boards: {}, cuts: genCuts(), hidden: false };
  }
  function loadState() {
    var st = null;
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) st = JSON.parse(raw);
    } catch (e) { st = null; }
    if (!st || typeof st !== 'object' || Array.isArray(st)) st = newState();
    if (typeof st.chance !== 'number' || isNaN(st.chance)) st.chance = 0;
    st.chance = Math.max(0, Math.floor(st.chance));
    if (!Array.isArray(st.drawn)) st.drawn = [];
    st.drawn = st.drawn.map(function (n) { return parseInt(n, 10); }).filter(function (n) { return n >= 0 && n < TOTAL; });
    if (!st.pools || typeof st.pools !== 'object' || Array.isArray(st.pools)) st.pools = {};
    Object.keys(st.pools).forEach(function (pid) {
      if (!Array.isArray(st.pools[pid])) st.pools[pid] = [];
      st.pools[pid] = st.pools[pid].map(function (n) { return parseInt(n, 10); }).filter(function (n) { return n >= 0 && n < TOTAL; });
    });
    if (!st.boards || typeof st.boards !== 'object' || Array.isArray(st.boards)) st.boards = {};
    Object.keys(st.boards).forEach(function (pid) {
      var b = st.boards[pid];
      var norm = {};
      if (Array.isArray(b)) {
        b.forEach(function (n) { n = parseInt(n, 10); if (n >= 0 && n < TOTAL) norm[n] = true; });
      } else if (b && typeof b === 'object') {
        Object.keys(b).forEach(function (k) {
          if (!b[k]) return;
          var n = parseInt(k, 10);
          if (n >= 0 && n < TOTAL) norm[n] = true;
        });
      }
      st.boards[pid] = norm;
    });
    if (!validCuts(st.cuts)) st.cuts = genCuts();
    st.hidden = !!st.hidden;
    return st;
  }
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 忽略 */ }
  }

  /* ---------- 玩家工具 ---------- */
  function getTeams() {
    var ts = (window.Players && Players.getTeams && Players.getTeams()) || [];
    return Array.isArray(ts) ? ts.filter(Boolean) : [];
  }
  function allPlayers() {
    var out = [];
    getTeams().forEach(function (t, ti) {
      (t.players || []).forEach(function (p) {
        if (!p) return;
        out.push({ id: p.id, name: p.name || '玩家', team: ti });
      });
    });
    return out;
  }

  /* ---------- 线索图 ---------- */
  function puzzleImage() {
    if (config.image) return config.image;
    var cfg = (window.PARTY_DATA && PARTY_DATA.puzzleImages) || [];
    if (cfg[0]) return cfg[0];
    return placeholderImage();
  }
  function placeholderImage() {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720">'
      + '<defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1">'
      + '<stop offset="0%" stop-color="#FFD13B"/><stop offset="50%" stop-color="#FF8A5B"/><stop offset="100%" stop-color="#FF4D5A"/>'
      + '</linearGradient></defs>'
      + '<rect width="720" height="720" fill="url(#pg)"/>'
      + '<circle cx="150" cy="150" r="110" fill="#231942" opacity="0.88"/>'
      + '<circle cx="150" cy="150" r="62" fill="#FFD13B"/>'
      + '<rect x="500" y="90" width="170" height="170" rx="30" fill="#1EC9A8" stroke="#231942" stroke-width="10"/>'
      + '<polygon points="0,540 240,720 0,720" fill="#8B5CF6"/>'
      + '<circle cx="590" cy="590" r="90" fill="#FFF8EC" stroke="#231942" stroke-width="10"/>'
      + '<text x="360" y="378" font-size="88" font-weight="900" fill="#231942" font-family="sans-serif" text-anchor="middle">皇族线索</text>'
      + '<text x="360" y="456" font-size="40" font-weight="800" fill="#FFFFFF" font-family="sans-serif" text-anchor="middle" letter-spacing="6">拼图猜皇族</text>'
      + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /* ---------- 手动裁剪（线索图上传）：拖动 + 滑杆/滚轮缩放，输出 720×720 ---------- */
  function openCropper(file, cb) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var natW = img.naturalWidth || img.width;
      var natH = img.naturalHeight || img.height;
      var V = Math.min(340, Math.round(window.innerWidth * 0.8));
      var coverScale = Math.max(V / natW, V / natH);
      var zoom = 1;
      var scale = coverScale;
      var dispW = natW * scale, dispH = natH * scale;
      var ox = (V - dispW) / 2, oy = (V - dispH) / 2;

      var ov = document.createElement('div');
      ov.className = 'crop-overlay';
      ov.innerHTML =
        '<div class="crop-box">'
        + '<div class="crop-head">调整裁剪 · 拖动移动，滑杆或滚轮缩放</div>'
        + '<div class="crop-viewport" style="width:' + V + 'px;height:' + V + 'px">'
        + '  <img class="crop-img" alt="">'
        + '  <div class="crop-grid" aria-hidden="true"></div>'
        + '</div>'
        + '<div class="crop-zoom"><span>缩放</span><input type="range" class="crop-range" min="1" max="8" step="0.01" value="1"><span class="crop-zoom-val">100%</span></div>'
        + '<div class="crop-actions">'
        + '  <button type="button" class="btn btn--ghost crop-cancel">取消</button>'
        + '  <button type="button" class="btn crop-ok">使用这张</button>'
        + '</div>'
        + '</div>';
      document.body.appendChild(ov);

      var vp = ov.querySelector('.crop-viewport');
      var imgEl = ov.querySelector('.crop-img');
      var range = ov.querySelector('.crop-range');
      var zoomVal = ov.querySelector('.crop-zoom-val');
      imgEl.src = url;

      function clampPos() {
        var w = natW * scale, h = natH * scale;
        ox = Math.min(0, Math.max(V - w, ox));
        oy = Math.min(0, Math.max(V - h, oy));
      }
      function place() {
        dispW = natW * scale; dispH = natH * scale;
        imgEl.style.width = dispW + 'px';
        imgEl.style.height = dispH + 'px';
        imgEl.style.left = ox + 'px';
        imgEl.style.top = oy + 'px';
      }
      function setZoom(nz, focusX, focusY) {
        nz = Math.max(1, Math.min(8, nz));
        var fx = focusX == null ? V / 2 : focusX;
        var fy = focusY == null ? V / 2 : focusY;
        var cx = (fx - ox) / scale;
        var cy = (fy - oy) / scale;
        var oldScale = scale;
        scale = coverScale * nz;
        ox = fx - cx * scale;
        oy = fy - cy * scale;
        zoom = nz;
        clampPos();
        place();
        range.value = nz;
        zoomVal.textContent = Math.round(nz * 100) + '%';
        return oldScale;
      }

      clampPos(); place();

      var dragging = false, lastX = 0, lastY = 0;
      function onMove(ev) {
        if (!dragging) return;
        var p = ev.touches ? ev.touches[0] : ev;
        ox += p.clientX - lastX;
        oy += p.clientY - lastY;
        lastX = p.clientX; lastY = p.clientY;
        clampPos(); place();
        ev.preventDefault();
      }
      function onUp() { dragging = false; window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); }
      vp.addEventListener('pointerdown', function (ev) {
        dragging = true; lastX = ev.clientX; lastY = ev.clientY;
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        ev.preventDefault();
      });
      vp.addEventListener('wheel', function (ev) {
        var rect = vp.getBoundingClientRect();
        var fx = ev.clientX - rect.left, fy = ev.clientY - rect.top;
        setZoom(zoom + (ev.deltaY < 0 ? 0.08 : -0.08), fx, fy);
        ev.preventDefault();
      }, { passive: false });

      range.addEventListener('input', function () { setZoom(parseFloat(range.value)); });

      function done() {
        ov.remove();
        var cropX = (-ox) / scale;
        var cropY = (-oy) / scale;
        var cropSize = V / scale;
        cropX = Math.max(0, Math.min(natW - cropSize, cropX));
        cropY = Math.max(0, Math.min(natH - cropSize, cropY));
        var target = 720;
        var canvas = document.createElement('canvas');
        canvas.width = target; canvas.height = target;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, target, target);
        try {
          ctx.drawImage(img, cropX, cropY, cropSize, cropSize, 0, 0, target, target);
          cb({ dataUrl: canvas.toDataURL('image/jpeg', 0.86), cropped: true, origW: natW, origH: natH });
        } catch (e) { cb(null); }
        URL.revokeObjectURL(url);
      }
      function cancel() { ov.remove(); URL.revokeObjectURL(url); cb(null); }

      ov.querySelector('.crop-ok').addEventListener('click', done);
      ov.querySelector('.crop-cancel').addEventListener('click', cancel);
      ov.addEventListener('click', function (e) { if (e.target === ov) cancel(); });
    };
    img.onerror = function () { URL.revokeObjectURL(url); cb(null); };
    img.src = url;
  }

  /* ---------- 拼图路径生成 ---------- */
  function tabCmds(start, dir, perp, sign) {
    function P(t, o) {
      return [
        start[0] + dir[0] * t * CELL + perp[0] * o * CELL * sign,
        start[1] + dir[1] * t * CELL + perp[1] * o * CELL * sign
      ];
    }
    return [
      { type: 'L', to: P(0.35, 0) },
      { type: 'C', c1: P(0.37, 0.05), c2: P(0.30, 0.12), to: P(0.40, 0.15) },
      { type: 'C', c1: P(0.47, 0.18), c2: P(0.53, 0.18), to: P(0.60, 0.15) },
      { type: 'C', c1: P(0.70, 0.12), c2: P(0.63, 0.05), to: P(0.65, 0) },
      { type: 'L', to: P(1, 0) }
    ];
  }
  function reverseCmds(start, cmds) {
    var pts = [start];
    for (var i = 0; i < cmds.length; i++) pts.push(cmds[i].to);
    var out = [];
    for (var j = cmds.length - 1; j >= 0; j--) {
      var cm = cmds[j];
      var segStart = pts[j];
      if (cm.type === 'L') out.push({ type: 'L', to: segStart });
      else out.push({ type: 'C', c1: cm.c2, c2: cm.c1, to: segStart });
    }
    return out;
  }
  function buildPieceCmds(r, c, cuts) {
    var x0 = c * CELL, y0 = r * CELL, x1 = x0 + CELL, y1 = y0 + CELL;
    var start = [x0, y0];
    var cmds = [];
    if (r === 0) cmds.push({ type: 'L', to: [x1, y0] });
    else cmds = cmds.concat(tabCmds([x0, y0], [1, 0], [0, 1], cuts.h[r - 1][c]));
    if (c === SIZE - 1) cmds.push({ type: 'L', to: [x1, y1] });
    else cmds = cmds.concat(tabCmds([x1, y0], [0, 1], [1, 0], cuts.v[r][c]));
    if (r === SIZE - 1) cmds.push({ type: 'L', to: [x0, y1] });
    else {
      var bottom = tabCmds([x0, y1], [1, 0], [0, 1], cuts.h[r][c]);
      cmds = cmds.concat(reverseCmds([x0, y1], bottom));
    }
    if (c === 0) cmds.push({ type: 'L', to: [x0, y0] });
    else {
      var left = tabCmds([x0, y0], [0, 1], [1, 0], cuts.v[r][c - 1]);
      cmds = cmds.concat(reverseCmds([x0, y0], left));
    }
    return { start: start, cmds: cmds };
  }
  function cmdsToPathD(start, cmds) {
    var d = 'M ' + start[0] + ' ' + start[1];
    for (var k = 0; k < cmds.length; k++) {
      var cm = cmds[k];
      if (cm.type === 'L') d += ' L ' + cm.to[0] + ' ' + cm.to[1];
      else d += ' C ' + cm.c1[0] + ' ' + cm.c1[1] + ' ' + cm.c2[0] + ' ' + cm.c2[1] + ' ' + cm.to[0] + ' ' + cm.to[1];
    }
    return d + ' Z';
  }
  function buildPiecePath(r, c, cuts) {
    var p = buildPieceCmds(r, c, cuts);
    return cmdsToPathD(p.start, p.cmds);
  }
  function pieceViewBox(pieceIdx) {
    var r = Math.floor(pieceIdx / SIZE), c = pieceIdx % SIZE;
    return (c * CELL - MARGIN) + ' ' + (r * CELL - MARGIN) + ' ' + (CELL + MARGIN * 2) + ' ' + (CELL + MARGIN * 2);
  }

  /* ---------- 碎片 SVG：正面（临时预览） / 背面（碎片堆） / 凹槽 ---------- */
  function makeFrontPieceSvg(pieceIdx, extraCls) {
    var r = Math.floor(pieceIdx / SIZE);
    var c = pieceIdx % SIZE;
    var d = buildPiecePath(r, c, state.cuts);
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'piece-svg' + (extraCls ? ' ' + extraCls : ''));
    svg.dataset.idx = pieceIdx;
    svg.setAttribute('viewBox', pieceViewBox(pieceIdx));
    var clipId = 'clip-' + pieceIdx + '-' + (++svgSeq);
    var defs = document.createElementNS(ns, 'defs');
    var clip = document.createElementNS(ns, 'clipPath');
    clip.setAttribute('id', clipId);
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    clip.appendChild(path);
    defs.appendChild(clip);
    svg.appendChild(defs);
    var img = document.createElementNS(ns, 'image');
    img.setAttribute('href', puzzleImage());
    img.setAttribute('x', 0);
    img.setAttribute('y', 0);
    img.setAttribute('width', SIZE * CELL);
    img.setAttribute('height', SIZE * CELL);
    img.setAttribute('preserveAspectRatio', 'none');
    img.setAttribute('clip-path', 'url(#' + clipId + ')');
    svg.appendChild(img);
    var outline = document.createElementNS(ns, 'path');
    outline.setAttribute('class', 'piece-outline');
    outline.setAttribute('d', d);
    svg.appendChild(outline);
    return svg;
  }
  function makeBackPieceSvg(pieceIdx, extraCls) {
    var r = Math.floor(pieceIdx / SIZE);
    var c = pieceIdx % SIZE;
    var d = buildPiecePath(r, c, state.cuts);
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'pz-back-svg' + (extraCls ? ' ' + extraCls : ''));
    svg.dataset.idx = pieceIdx;
    svg.setAttribute('viewBox', pieceViewBox(pieceIdx));
    var fill = document.createElementNS(ns, 'path');
    fill.setAttribute('class', 'pz-back-fill');
    fill.setAttribute('d', d);
    svg.appendChild(fill);
    var outline = document.createElementNS(ns, 'path');
    outline.setAttribute('class', 'pz-back-outline');
    outline.setAttribute('d', d);
    svg.appendChild(outline);
    var q = document.createElementNS(ns, 'text');
    q.setAttribute('class', 'pz-back-q');
    q.setAttribute('x', c * CELL + CELL / 2);
    q.setAttribute('y', r * CELL + CELL / 2 + 16);
    q.setAttribute('text-anchor', 'middle');
    q.textContent = '?';
    svg.appendChild(q);
    return svg;
  }
  function makeSlotSvg(pieceIdx) {
    var r = Math.floor(pieceIdx / SIZE);
    var c = pieceIdx % SIZE;
    var d = buildPiecePath(r, c, state.cuts);
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'slot-svg');
    svg.setAttribute('viewBox', pieceViewBox(pieceIdx));
    var fillPath = document.createElementNS(ns, 'path');
    fillPath.setAttribute('class', 'slot-fill-path');
    fillPath.setAttribute('d', d);
    svg.appendChild(fillPath);
    var linePath = document.createElementNS(ns, 'path');
    linePath.setAttribute('class', 'slot-stroke-path');
    linePath.setAttribute('d', d);
    svg.appendChild(linePath);
    return svg;
  }

  /* ---------- 拼图底板渲染（公共底板 / 预览共用） ---------- */
  function boardRender(placedMap) {
    var board = els.board;
    if (!board) return;
    board.innerHTML = '';
    board.style.gridTemplateColumns = 'repeat(' + SIZE + ', 1fr)';
    board.dataset.size = String(SIZE);
    for (var i = 0; i < TOTAL; i++) {
      var cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.idx = i;
      if (placedMap && placedMap[i]) cell.appendChild(makeFrontPieceSvg(i, 'placed'));
      else cell.appendChild(makeSlotSvg(i));
      board.appendChild(cell);
    }
  }
  function cellAt(x, y) {
    if (!els.board) return null;
    var cells = els.board.querySelectorAll('.cell');
    var best = null, bestD = Infinity;
    for (var i = 0; i < cells.length; i++) {
      var r = cells[i].getBoundingClientRect();
      if (r.width <= 0) continue;
      var padX = r.width * 0.22;
      var padY = r.height * 0.22;
      if (x >= r.left - padX && x <= r.right + padX && y >= r.top - padY && y <= r.bottom + padY) {
        var dx = x - (r.left + r.width / 2);
        var dy = y - (r.top + r.height / 2);
        var dd = dx * dx + dy * dy;
        if (dd < bestD) { bestD = dd; best = cells[i]; }
      }
    }
    return best;
  }
  function clearCellHighlights() {
    if (!els.board) return;
    var cs = els.board.querySelectorAll('.cell.hover');
    for (var i = 0; i < cs.length; i++) cs[i].classList.remove('hover');
  }

  /* ---------- 扭蛋抽取舞台（展示碎片背面） ---------- */
  function clearGachaTimers() {
    for (var i = 0; i < gachaTimers.length; i++) clearTimeout(gachaTimers[i]);
    gachaTimers = [];
  }
  function ensureGachaStage() {
    if (gachaOverlay) return gachaOverlay;
    var ov = document.createElement('div');
    ov.id = 'gacha-stage-overlay';
    ov.className = 'gacha-stage-overlay';
    ov.hidden = true;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="gacha-stage-card">'
      + '<div class="gacha-stage-badge" id="gacha-stage-team">幸运扭蛋抽奖</div>'
      + '<div class="gacha-stage-scene">'
      + '  <div class="gacha-capsule-wrap" id="gacha-capsule-wrap">'
      + '    <div class="gacha-capsule-halo"></div>'
      + '    <div class="gacha-capsule">'
      + '      <div class="gacha-cap-top"></div>'
      + '      <div class="gacha-cap-band"><span class="gacha-cap-btn"></span></div>'
      + '      <div class="gacha-cap-bottom"></div>'
      + '    </div>'
      + '  </div>'
      + '  <div class="gacha-reveal-wrap" id="gacha-reveal-wrap" hidden>'
      + '    <div class="golden-rays" aria-hidden="true"></div>'
      + '    <div class="golden-rays golden-rays--reverse" aria-hidden="true"></div>'
      + '    <div class="golden-glow" aria-hidden="true"></div>'
      + '    <div class="golden-sparkles" aria-hidden="true">'
      + '      <span class="gsp s1">✦</span><span class="gsp s2">✧</span><span class="gsp s3">✦</span>'
      + '      <span class="gsp s4">★</span><span class="gsp s5">✧</span><span class="gsp s6">✦</span>'
      + '      <span class="gsp s7">★</span><span class="gsp s8">✦</span>'
      + '    </div>'
      + '    <div class="gacha-piece-holder" id="gacha-piece-holder"></div>'
      + '  </div>'
      + '</div>'
      + '<p class="gacha-stage-caption" id="gacha-stage-caption">扭蛋正在滚落…</p>'
      + '<button type="button" class="btn gacha-stage-btn" id="gacha-stage-close" hidden>收入碎片堆</button>'
      + '</div>';
    document.body.appendChild(ov);
    gachaOverlay = ov;
    return ov;
  }
  function showGachaModal(targets, pieceIdx, onDone, opts) {
    var ov = ensureGachaStage();
    clearGachaTimers();
    var teamBadge = ov.querySelector('#gacha-stage-team');
    var capWrap = ov.querySelector('#gacha-capsule-wrap');
    var revWrap = ov.querySelector('#gacha-reveal-wrap');
    var holder = ov.querySelector('#gacha-piece-holder');
    var caption = ov.querySelector('#gacha-stage-caption');
    var closeBtn = ov.querySelector('#gacha-stage-close');

    var names = targets.map(function (t) { return t.name; });
    var label = names.length > 3 ? (names.slice(0, 3).join('、') + ' 等 ' + names.length + ' 人') : names.join('、');
    teamBadge.textContent = '发放给：' + label + ' · 幸运扭蛋';

    capWrap.hidden = false;
    capWrap.classList.remove('is-opening');
    capWrap.classList.add('is-shaking');
    revWrap.hidden = true;
    holder.innerHTML = '';
    caption.textContent = '扭蛋剧烈摇晃中，即将开启…';
    closeBtn.hidden = true;

    var closed = false;
    function finishModal() {
      if (closed) return;
      closed = true;
      clearGachaTimers();
      ov.classList.remove('is-open');
      setTimeout(function () {
        ov.hidden = true;
        if (onDone) onDone();
      }, 180);
    }
    closeBtn.onclick = function () { playSfx('switch'); finishModal(); };
    ov.onclick = function (e) { if (e.target === ov && !closeBtn.hidden) { playSfx('switch'); finishModal(); } };

    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');

    gachaTimers.push(setTimeout(function () {
      capWrap.classList.remove('is-shaking');
      capWrap.classList.add('is-opening');
      caption.textContent = '咔哒！金光乍现——';
    }, 1250));

    gachaTimers.push(setTimeout(function () {
      capWrap.hidden = true;
      revWrap.hidden = false;
      holder.innerHTML = '';
      holder.appendChild(makeBackPieceSvg(pieceIdx, 'gacha-piece-svg'));
      caption.textContent = (opts && opts.mixed)
        ? '全组已没有共同缺少的碎片，改为给还没集齐的成员各发一块自己缺少的新碎片！'
        : '抽到一块拼图碎片（背面）！点击下方按钮放入 TA 的碎片堆';
      closeBtn.hidden = false;
      playSfx('reveal');
      if (window.App && App.confetti) App.confetti(38);
      closeBtn.focus();
    }, 1620));
  }

  /* 扭蛋碎片飞入目标玩家碎片堆 */
  function flyToPiles(targets, pieceIdx, done) {
    var layer = document.createElement('div');
    layer.className = 'pz-fly-layer';
    document.body.appendChild(layer);
    var ox = window.innerWidth / 2, oy = window.innerHeight / 2;
    var total = targets.length, finished = 0;
    if (!total) { layer.remove(); done(); return; }
    targets.forEach(function (tp) {
      var tx = ox, ty = oy;
      var piles = document.querySelectorAll('.pz-pile');
      for (var i = 0; i < piles.length; i++) {
        if (piles[i].dataset.pid === tp.id) {
          var box = piles[i].querySelector('.pz-pile-box');
          var rect = (box || piles[i]).getBoundingClientRect();
          if (rect.width > 0) { tx = rect.left + rect.width / 2; ty = rect.top + rect.height / 2; }
          break;
        }
      }
      var f = document.createElement('div');
      f.className = 'pz-flying-frag';
      f.style.left = (ox - 32) + 'px';
      f.style.top = (oy - 32) + 'px';
      f.appendChild(makeBackPieceSvg(tp.piece != null ? tp.piece : pieceIdx));
      layer.appendChild(f);
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          f.style.transform = 'translate(' + (tx - ox) + 'px,' + (ty - oy) + 'px) scale(.5)';
          f.style.opacity = '0.85';
        });
      });
      setTimeout(function () {
        f.remove();
        finished++;
        if (finished >= total) { layer.remove(); done(); }
      }, 650);
    });
  }

  /* ---------- 状态 / 发放目标 / 玩家碎片堆 ---------- */
  var modeValue = 'group';

  function hashStr(x) {
    var h = 0;
    x = String(x == null ? '' : x);
    for (var i = 0; i < x.length; i++) h = (h * 31 + x.charCodeAt(i)) % 100000;
    return h;
  }
  function seeded(seed) {
    var x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function savePreviewPlayer(pid) {
    try { localStorage.setItem(PREVIEW_KEY, String(pid || '')); } catch (e) { /* 忽略 */ }
  }
  function targetRestore(sel, prev) {
    if (!sel || !prev) return;
    for (var i = 0; i < sel.options.length; i++) {
      if (sel.options[i].value === prev) { sel.value = prev; return; }
    }
  }
  function fillSelects() {
    var players = allPlayers();
    var teams = getTeams();
    if (els.target) {
      var prevTarget = els.target.value;
      var html = '';
      if (modeValue === 'group') {
        teams.forEach(function (t, ti) {
          html += '<option value="team:' + ti + '">' + esc((t && t.name) || ('队伍' + (ti + 1))) + '</option>';
        });
      } else {
        players.forEach(function (p) {
          html += '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>';
        });
      }
      els.target.innerHTML = html || '<option value="">（暂无）</option>';
      targetRestore(els.target, prevTarget);
    }
    if (els.previewPlayer) {
      var prevP = els.previewPlayer.value;
      if (!prevP) { try { prevP = localStorage.getItem(PREVIEW_KEY) || ''; } catch (e) { prevP = ''; } }
      var ph = '';
      players.forEach(function (p) { ph += '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; });
      els.previewPlayer.innerHTML = ph || '<option value="">（暂无玩家）</option>';
      targetRestore(els.previewPlayer, prevP);
      if (!els.previewPlayer.value && els.previewPlayer.options.length) els.previewPlayer.value = els.previewPlayer.options[0].value;
      savePreviewPlayer(els.previewPlayer.value);
    }
    if (els.modeTabs) {
      var tabs = els.modeTabs.querySelectorAll('.pz-tab');
      for (var i = 0; i < tabs.length; i++) {
        var on = tabs[i].getAttribute('data-mode') === modeValue;
        tabs[i].classList.toggle('is-active', on);
        tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      }
    }
  }
  function getTargetPlayers() {
    var val = els.target ? els.target.value : '';
    if (!val) return [];
    if (modeValue === 'group') {
      var ti = parseInt(String(val).split(':')[1], 10);
      var t = getTeams()[ti];
      if (!t || !Array.isArray(t.players)) return [];
      return t.players.map(function (p) { return { id: p.id, name: p.name || '玩家' }; });
    }
    var players = allPlayers();
    for (var i = 0; i < players.length; i++) {
      if (players[i].id === val) return [{ id: players[i].id, name: players[i].name }];
    }
    return [];
  }
  function poolOf(pid) {
    return (state.pools[pid] || []).filter(function (n) { return n >= 0 && n < TOTAL; });
  }
  function missingFor(pid) {
    var owned = {};
    poolOf(pid).forEach(function (n) { owned[n] = true; });
    var out = [];
    for (var i = 0; i < TOTAL; i++) if (!owned[i]) out.push(i);
    return out;
  }
  /* 每次抽碎片都给到「该玩家当前没有」的碎片：
     - 个人：从该玩家缺失的碎片中随机 1 块
     - 团体：优先给「全组每个人都还没有」的同一块碎片（尽量保持统一）；
       若组内已经有人拥有某块，则跳过它换一块；只有全组覆盖了全部 16 种时才算无可用新碎片 */
  function pickPieceForTargets(targets, mode) {
    if (mode === 'group') {
      var union = {};
      targets.forEach(function (t) {
        poolOf(t.id).forEach(function (n) { union[n] = true; });
      });
      var common = [];
      for (var i = 0; i < TOTAL; i++) if (!union[i]) common.push(i);
      if (common.length) return { piece: common[Math.floor(Math.random() * common.length)], reason: '' };
      /* 全组没有共同缺少的碎片：退化为「每位还没集齐的成员各得一块自己缺少的新碎片」 */
      var fallback = [];
      targets.forEach(function (t) {
        var missing = missingFor(t.id);
        if (missing.length) fallback.push({ id: t.id, name: t.name, piece: missing[Math.floor(Math.random() * missing.length)] });
      });
      if (!fallback.length) return { piece: null, reason: 'group-complete' };
      return { piece: null, perTarget: fallback, reason: 'group-fallback' };
    }
    var t = targets[0];
    if (!t) return { piece: null, reason: 'no-target' };
    var missing = missingFor(t.id);
    if (!missing.length) return { piece: null, reason: 'solo-full' };
    return { piece: missing[Math.floor(Math.random() * missing.length)], reason: '' };
  }
  function focusPlacedCount() {
    if (!focus) return 0;
    var n = 0;
    for (var k in focus.placed) if (focus.placed[k]) n++;
    return n;
  }
  function boardCount(pid) {
    var b = (state.boards && state.boards[pid]) || {};
    var n = 0;
    for (var k in b) if (b[k]) n++;
    return n;
  }
  function updateStats() {
    if (els.chances) els.chances.textContent = String(state.chance);
    if (els.drawn) {
      var playersNow = allPlayers();
      var distTotal = 0;
      playersNow.forEach(function (p) { distTotal += poolOf(p.id).length; });
      els.drawn.textContent = String(distTotal);
      if (els.drawnTotal) els.drawnTotal.textContent = String(TOTAL * Math.max(1, playersNow.length));
    }
    if (els.placed) {
      var placedNow = focus ? focusPlacedCount() : 0;
      if (!focus && els.previewPlayer && els.previewPlayer.value) placedNow = boardCount(els.previewPlayer.value);
      els.placed.textContent = String(placedNow);
    }
    if (els.hideBtn) els.hideBtn.textContent = state.hidden ? '显示拼图' : '隐藏拼图';
    if (els.layout) els.layout.hidden = !!state.hidden || !!focus;
    if (els.focus) els.focus.hidden = !focus;
    if (els.hiddenTip) els.hiddenTip.hidden = !state.hidden;
    if (els.boardTitle) els.boardTitle.textContent = config.label || DEFAULT_LABEL;
    var locked = !!state.hidden || !!focus;
    if (els.modeTabs) {
      var tabs = els.modeTabs.querySelectorAll('.pz-tab');
      for (var t = 0; t < tabs.length; t++) tabs[t].disabled = locked;
    }
    if (els.target) els.target.disabled = locked;
    if (els.previewPlayer) els.previewPlayer.disabled = locked;
    if (els.draw) {
      els.draw.disabled = locked || busy || state.chance <= 0 || getTargetPlayers().length === 0;
    }
    if (els.previewBtn) {
      els.previewBtn.textContent = focus ? '⏹ 结束拼图' : '🧩 开始拼图';
      els.previewBtn.disabled = !!state.hidden;
    }
  }
  function makePileCard(p) {
    var pool = (state.pools[p.id] || []).filter(function (n) { return n >= 0 && n < TOTAL; });
    var card = document.createElement('div');
    card.className = 'pz-pile';
    card.dataset.pid = p.id;
    card.dataset.team = String(p.team);
    card.innerHTML = '<div class="pz-pile-head">'
      + '<span class="pz-pile-dot pz-pile-dot--' + (p.team === 0 ? 'a' : 'b') + '"></span>'
      + '<span class="pz-pile-name">' + esc(p.name) + '</span>'
      + '<span class="pz-pile-count">' + pool.length + '</span>'
      + '</div>'
      + '<div class="pz-pile-box"></div>';
    var box = card.querySelector('.pz-pile-box');
    if (!pool.length) {
      box.innerHTML = '<span class="pz-pile-none">暂无碎片</span>';
      return card;
    }
    pool.forEach(function (idx, k) {
      var frag = document.createElement('span');
      frag.className = 'pz-pile-frag';
      var seedBase = hashStr(p.id) + idx * 17 + k * 29;
      var col = k % 4, row = Math.floor(k / 4);
      var leftPct = 18 + (col + 0.5) / 4 * 64 + (seeded(seedBase + 1) - 0.5) * 6;
      var topPct = 24 + (row + 0.5) / 4 * 52 + (seeded(seedBase + 2) - 0.5) * 6;
      leftPct = Math.max(18, Math.min(82, leftPct));
      topPct = Math.max(24, Math.min(76, topPct));
      var rot = ((seeded(seedBase + 3) - 0.5) * 20).toFixed(1);
      frag.style.left = leftPct.toFixed(1) + '%';
      frag.style.top = topPct.toFixed(1) + '%';
      frag.style.setProperty('--rot', rot + 'deg');
      frag.style.zIndex = String(5 + k);
      frag.title = '碎片背面（内容保密）';
      frag.appendChild(makeBackPieceSvg(idx));
      frag.addEventListener('click', function () {
        var sel = box.querySelectorAll('.pz-pile-frag.is-selected');
        for (var si = 0; si < sel.length; si++) if (sel[si] !== frag) sel[si].classList.remove('is-selected');
        frag.classList.toggle('is-selected');
      });
      box.appendChild(frag);
    });
    return card;
  }
  function renderPiles() {
    if (!els.pilesLeft || !els.pilesRight) return;
    els.pilesLeft.innerHTML = '';
    els.pilesRight.innerHTML = '';
    var players = allPlayers();
    if (!players.length) {
      els.pilesLeft.innerHTML = '<div class="pz-pile-empty">先在「队伍与计分」添加玩家<br>每位玩家都会有一个独立的碎片堆</div>';
      return;
    }
    players.forEach(function (p, i) {
      (i % 2 === 0 ? els.pilesLeft : els.pilesRight).appendChild(makePileCard(p));
    });
  }
  function renderAll() {
    fillSelects();
    renderPiles();
    if (focus) { boardRender(focus.placed); renderFocusTray(); }
    else boardRender(null);
    updateStats();
  }
  function updateHeaderMeta() {
    var badge = document.getElementById('puzzle-size-badge');
    if (badge) badge.textContent = '4×4 · 16 块';
    var hint = document.getElementById('puzzle-hint');
    if (hint) {
      hint.textContent = '每赢一局小游戏可获得抽奖机会：用「团体 / 个人」切换发放方式，选好对象后点「扭蛋抽碎片」——每位玩家每次都会抽到自己还没有的碎片；团体发放优先让全组同时获得同一块大家都还没有的新碎片（若有成员已有该块，会自动换一块）。选中玩家点「开始拼图」，就能在页面里用 TA 自己的碎片拼到底板上看线索；每位玩家拼好的进度会各自保存，结束拼图后再点进来可以接着拼，碎片归属不变（只有「重置本局拼图」才会清空底板）。';
    }
  }

  /* ---------- 开始拼图（页面内：左=当前玩家可见碎片，右=拼图底板，两列对齐） ---------- */
  function openFocus(playerId) {
    if (state.hidden) { showAlert('拼图当前处于隐藏状态，请先点「显示拼图」。', { title: '拼图已隐藏' }); return; }
    if (focus) endFocus();
    var players = allPlayers();
    var p = null;
    for (var i = 0; i < players.length; i++) if (players[i].id === playerId) p = players[i];
    if (!p) { showAlert('请先在上方「拼图玩家」里选择一位玩家。', { title: '选择玩家' }); return; }
    var pool = (state.pools[p.id] || []).filter(function (n) { return n >= 0 && n < TOTAL; }).slice();
    if (!pool.length) { showAlert('「' + p.name + '」还没有拼图碎片，先给 TA 发放碎片吧。', { title: '暂无碎片' }); return; }
    /* 恢复该玩家上次拼好的底板进度 */
    var savedBoard = (state.boards && state.boards[p.id]) || {};
    var placed = {};
    var placedCnt = 0;
    pool.forEach(function (idx) { if (savedBoard[idx]) { placed[idx] = true; placedCnt++; } });
    if (!state.boards) state.boards = {};
    state.boards[p.id] = placed;
    saveState();
    focus = { playerId: p.id, playerName: p.name, pool: pool, placed: placed, cheered: placedCnt === TOTAL };
    var pileEl = null;
    var pileEls = document.querySelectorAll('.pz-pile');
    for (var pi = 0; pi < pileEls.length; pi++) { if (pileEls[pi].dataset.pid === p.id) { pileEl = pileEls[pi]; break; } }
    var oldBoardRect = els.board ? els.board.getBoundingClientRect() : null;
    var oldPileRect = pileEl ? pileEl.getBoundingClientRect() : null;
    if (els.focusName) els.focusName.textContent = p.name;
    if (els.layout) els.layout.hidden = true;
    if (els.focus) els.focus.hidden = false;
    if (els.focusBoardSlot && els.board) els.focusBoardSlot.appendChild(els.board);
    if (els.focusComplete) { els.focusComplete.hidden = true; els.focusComplete.textContent = ''; }
    boardRender(focus.placed);
    renderFocusTray();
    updateStats();
    flipIn(els.board, oldBoardRect);
    flipIn(els.focusTray, oldPileRect);
    playSfx('switch');
  }
  /* 平滑过渡：从旧位置/旧尺寸过渡到新位置（FLIP） */
  function flipIn(el, fromRect) {
    if (!el || !fromRect || !fromRect.width || !fromRect.height) return;
    var nr = el.getBoundingClientRect();
    if (!nr.width || !nr.height) return;
    var dx = fromRect.left - nr.left;
    var dy = fromRect.top - nr.top;
    var sx = fromRect.width / nr.width;
    var sy = fromRect.height / nr.height;
    el.style.transition = 'none';
    el.style.transformOrigin = 'top left';
    el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
    el.style.opacity = '0.5';
    void el.offsetWidth;
    el.style.transition = 'transform .42s cubic-bezier(.22,.85,.3,1), opacity .42s ease';
    el.style.transform = '';
    el.style.opacity = '';
    var done = function () {
      el.style.transition = '';
      el.style.transformOrigin = '';
      el.style.transform = '';
      el.style.opacity = '';
      el.removeEventListener('transitionend', done);
    };
    el.addEventListener('transitionend', done);
  }
  function endFocus() {
    if (!focus) return;
    if (state.boards) { state.boards[focus.playerId] = focus.placed; saveState(); }
    var oldBoardRect = els.board ? els.board.getBoundingClientRect() : null;
    focus = null;
    boardRender(null);
    if (els.focus) els.focus.hidden = true;
    if (els.layout) els.layout.hidden = !!state.hidden;
    if (els.boardHome && els.board && els.board.parentNode !== els.boardHome) els.boardHome.appendChild(els.board);
    if (els.focusComplete) { els.focusComplete.hidden = true; els.focusComplete.textContent = ''; }
    updateStats();
    flipIn(els.board, oldBoardRect);
  }
  function renderFocusTray() {
    var tray = els.focusTray;
    if (!tray || !focus) return;
    tray.innerHTML = '';
    var remaining = focus.pool.filter(function (idx) { return !focus.placed[idx]; });
    if (!remaining.length) {
      tray.innerHTML = '<div class="pz-focus-empty">碎片都已放到底板上了</div>';
    }
    remaining.forEach(function (idx, k) {
      var piece = makeFrontPieceSvg(idx, 'pz-focus-frag');
      var seedBase = hashStr(focus.playerId) + idx * 23 + k * 11;
      var col = k % 4, row = Math.floor(k / 4);
      var leftPct = 15 + (col + 0.5) / 4 * 70 + (seeded(seedBase + 1) - 0.5) * 4;
      var topPct = 15 + (row + 0.5) / 4 * 70 + (seeded(seedBase + 2) - 0.5) * 4;
      leftPct = Math.max(15, Math.min(85, leftPct));
      topPct = Math.max(15, Math.min(85, topPct));
      var rot = ((seeded(seedBase + 3) - 0.5) * 14).toFixed(1);
      piece.style.left = leftPct.toFixed(1) + '%';
      piece.style.top = topPct.toFixed(1) + '%';
      piece.style.setProperty('--rot', rot + 'deg');
      piece.style.zIndex = String(10 + k);
      bindFocusDrag(piece, idx);
      tray.appendChild(piece);
    });
    var cnt = focusPlacedCount();
    if (els.focusComplete) {
      if (cnt === TOTAL) {
        els.focusComplete.hidden = false;
        els.focusComplete.textContent = '🎉 拼图完成！可以开始猜皇族了';
        if (!focus.cheered) { focus.cheered = true; playSfx('cheer'); if (window.App && App.confetti) App.confetti(80); }
      } else {
        els.focusComplete.hidden = true;
        els.focusComplete.textContent = '';
        focus.cheered = false;
      }
    }
    updateStats();
  }
  function bindFocusDrag(pieceEl, idx) {
    pieceEl.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      pieceEl.classList.add('is-selected');
      var startX = e.clientX, startY = e.clientY;
      var dragging = false, ghost = null, rect = pieceEl.getBoundingClientRect();
      function onMove(ev) {
        if (!dragging) {
          if (Math.abs(ev.clientX - startX) > 4 || Math.abs(ev.clientY - startY) > 4) {
            dragging = true;
            ghost = pieceEl.cloneNode(true);
            ghost.classList.add('pz-drag-ghost');
            ghost.classList.remove('is-selected');
            ghost.style.cssText = 'position:fixed;left:0;top:0;width:' + rect.width + 'px;height:' + rect.height + 'px;pointer-events:none;z-index:6000;will-change:transform;filter:drop-shadow(0 6px 12px rgba(0,0,0,.3));';
            document.body.appendChild(ghost);
            pieceEl.style.opacity = '0.35';
          } else return;
        }
        ghost.style.transform = 'translate(' + (ev.clientX - rect.width / 2) + 'px,' + (ev.clientY - rect.height / 2) + 'px)';
        clearCellHighlights();
        var cell = cellAt(ev.clientX, ev.clientY);
        if (cell) cell.classList.add('hover');
      }
      function onUp(ev) {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        clearCellHighlights();
        pieceEl.classList.remove('is-selected');
        if (ghost) ghost.remove();
        pieceEl.style.opacity = '';
        if (!dragging) return;
        var cell = cellAt(ev.clientX, ev.clientY);
        if (cell && Number(cell.dataset.idx) === idx && focus) {
          focus.placed[idx] = true;
          if (!state.boards) state.boards = {};
          state.boards[focus.playerId] = focus.placed;
          saveState();
          playSfx('snap');
          boardRender(focus.placed);
          renderFocusTray();
        } else {
          playSfx('minus');
        }
      }
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    });
  }

  /* ---------- 抽取发放 ---------- */
  function doDraw() {
    if (busy) return;
    if (state.hidden || focus) return;
    if (state.chance <= 0) { showAlert('抽奖机会不足，先点上方的「+」争取机会。', { title: '机会不足' }); return; }
    var targets = getTargetPlayers();
    if (!targets.length) { showAlert('请先选择要发放的分组或玩家。', { title: '选择发放对象' }); return; }
    var pick = pickPieceForTargets(targets, modeValue);
    if (!pick.perTarget && pick.piece === null) {
      if (pick.reason === 'solo-full') {
        showAlert('「' + targets[0].name + '」已经集齐 16 块碎片啦，换一位玩家或换种方式试试。', { title: '已集齐' });
      } else {
        var selOpt = els.target && els.target.options[els.target.selectedIndex];
        var tname = selOpt ? selOpt.textContent : '这个组';
        showAlert('「' + tname + '」全组都已经集齐 16 块碎片啦。', { title: '已集齐' });
      }
      return;
    }
    var plan;
    if (pick.perTarget) {
      plan = pick.perTarget;
    } else {
      plan = targets.map(function (t) { return { id: t.id, name: t.name, piece: pick.piece }; });
    }
    var firstPiece = plan[0].piece;
    var mixed = plan.some(function (p) { return p.piece !== firstPiece; });
    busy = true;
    updateStats();
    showGachaModal(plan, firstPiece, function () {
      flyToPiles(plan, firstPiece, function () {
        state.chance = Math.max(0, state.chance - 1);
        plan.forEach(function (tp) {
          if (!Array.isArray(state.pools[tp.id])) state.pools[tp.id] = [];
          if (state.pools[tp.id].indexOf(tp.piece) === -1) state.pools[tp.id].push(tp.piece);
        });
        saveState();
        busy = false;
        playSfx('snap');
        renderAll();
      });
    }, { mixed: mixed });
  }

  /* ---------- 恢复 / 隐藏 ---------- */
  function changeChance(d) {
    state.chance = Math.max(0, Math.min(999, state.chance + d));
    saveState();
    playSfx(d > 0 ? 'plus' : 'minus');
    updateStats();
  }
  function toggleHidden() {
    state.hidden = !state.hidden;
    if (state.hidden && focus) endFocus();
    saveState();
    playSfx('switch');
    updateStats();
  }
  function doRestart() {
    showConfirm('确定重新开始本局拼图吗？所有玩家的碎片、已抽记录和底板都会清空（抽奖机会保留）。', {
      title: '重置本局拼图', okText: '确认重置', danger: true, icon: 'puzzle'
    }).then(function (ok) {
      if (!ok) return;
      if (focus) endFocus();
      state.drawn = [];
      state.pools = {};
      state.boards = {};
      state.cuts = genCuts();
      saveState();
      boardRender(null);
      renderAll();
      playSfx('switch');
    });
  }

  /* ---------- 配置弹窗（线索图 + 名称；规格固定 4×4） ---------- */
  function requestConfigAccess() {
    var modal = window.PartyUI && window.PartyUI.modal;
    if (!modal) { openConfigModal(); return; }
    modal.prompt('配置工具需要密码才能打开（防止玩家看到谜底图片）：', '', {
      title: '拼图配置 · 密码', password: true, placeholder: '输入密码', okText: '进入', cancelText: '取消', icon: 'puzzle'
    }).then(function (pw) {
      if (pw === null) return;
      if (String(pw).trim() === SHOW_PASSWORD) openConfigModal();
      else modal.alert('密码不正确，无法打开配置工具。', { title: '密码错误', icon: 'puzzle' });
    });
  }
  function openConfigModal() {
    var old = document.querySelector('.pz-cfg-overlay');
    if (old) old.remove();
    var ov = document.createElement('div');
    ov.className = 'party-modal-overlay pz-cfg-overlay';
    ov.hidden = true;
    ov.innerHTML =
      '<div class="party-modal-box puzzle-cfg-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '  <span class="party-modal-ico" data-theme-icon="puzzle" aria-hidden="true"></span>'
      + '  <h3 class="party-modal-title">拼图配置工具</h3>'
      + '  <button type="button" class="party-modal-close js-cfg-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body">'
      + '  <div class="cfg-group">'
      + '    <div class="cfg-label">拼图规格</div>'
      + '    <div class="pz-fixed-spec">4 × 4 · 16 块（固定）</div>'
      + '    <p class="cfg-tip">规格固定 4×4、共 16 块不重复碎片；改规格需改代码。</p>'
      + '  </div>'
      + '  <div class="cfg-group">'
      + '    <div class="cfg-label">线索图片（非正方形将自动居中裁剪为 1:1 正方形）</div>'
      + '    <div class="cfg-img-grid"><div class="cfg-img-card" data-ti="0">'
      + '      <div class="cfg-img-head"><span class="cfg-dot cfg-dot--a"></span><span>线索图</span></div>'
      + '      <div class="cfg-preview-wrap"><img class="js-cfg-preview" src="" alt="线索图预览"><span class="cfg-crop-tag js-cfg-tag" hidden>已居中裁方</span></div>'
      + '      <div class="cfg-img-btns">'
      + '        <button type="button" class="btn btn--sm js-cfg-upload">上传图片</button>'
      + '        <button type="button" class="btn btn--ghost btn--sm js-cfg-clear">恢复默认</button>'
      + '      </div>'
      + '      <input type="file" accept="image/*" class="js-cfg-file" hidden>'
      + '    </div></div>'
      + '  </div>'
      + '  <div class="cfg-group">'
      + '    <div class="cfg-label">图片上方名称（可改；默认「皇位之争，向来激烈...」）</div>'
      + '    <input type="text" class="cfg-tname-input js-cfg-label" maxlength="30" value="' + esc(config.label || DEFAULT_LABEL) + '">'
      + '  </div>'
      + '</div>'
      + '<div class="party-modal-actions">'
      + '  <button type="button" class="btn btn--ghost js-cfg-cancel">取消</button>'
      + '  <button type="button" class="btn js-cfg-save">应用配置</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(ov);
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

    var draftLabel = config.label || DEFAULT_LABEL;
    var draftImage = config.image || '';
    var cropped = false;
    var previewImg = ov.querySelector('.js-cfg-preview');
    var tag = ov.querySelector('.js-cfg-tag');
    var clearBtn = ov.querySelector('.js-cfg-clear');
    var labelInput = ov.querySelector('.js-cfg-label');
    function sync() {
      var src = draftImage || ((window.PARTY_DATA && PARTY_DATA.puzzleImages) || [])[0] || placeholderImage();
      previewImg.src = src;
      tag.hidden = !cropped;
      clearBtn.disabled = !draftImage;
      if (labelInput.value !== draftLabel) labelInput.value = draftLabel;
    }
    var fileInput = ov.querySelector('.js-cfg-file');
    ov.querySelector('.js-cfg-upload').onclick = function () { fileInput.value = ''; fileInput.click(); };
    fileInput.onchange = function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      openCropper(f, function (res) {
        if (!res || !res.dataUrl) { showAlert('图片读取失败，请换一张常见格式的图片（PNG / JPG / WebP）。', { title: '上传失败', icon: 'puzzle' }); return; }
        draftImage = res.dataUrl;
        cropped = !!res.cropped;
        playSfx('switch');
        sync();
      });
    };
    clearBtn.onclick = function () { draftImage = ''; cropped = false; playSfx('switch'); sync(); };
    labelInput.addEventListener('input', function () { draftLabel = labelInput.value; });
    function closeCfg() { ov.classList.remove('is-open'); setTimeout(function () { ov.hidden = true; ov.remove(); }, 180); }
    ov.querySelector('.js-cfg-close').onclick = function () { playSfx('switch'); closeCfg(); };
    ov.querySelector('.js-cfg-cancel').onclick = function () { playSfx('switch'); closeCfg(); };
    ov.onclick = function (e) { if (e.target === ov) closeCfg(); };
    ov.querySelector('.js-cfg-save').onclick = function () {
      draftLabel = String(labelInput.value || '').trim() || DEFAULT_LABEL;
      if (draftLabel.indexOf('像来') !== -1) draftLabel = draftLabel.replace(/像来/g, '向来');
      config.label = draftLabel;
      config.image = draftImage;
      var ok = saveConfig();
      updateHeaderMeta();
      renderAll();
      playSfx('reveal');
      closeCfg();
      if (!ok) showAlert('图片已生效，但浏览器本地存储空间接近上限，刷新后自定义图片可能无法保留。建议换用体积较小的图片。', { title: '存储空间提示', icon: 'puzzle' });
    };
    sync();
    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  /* ---------- 初始化 ---------- */
  function init() {
    els.layout = document.getElementById('pz-layout');
    els.board = document.getElementById('pz-board');
    els.boardHome = els.board ? els.board.parentNode : null;
    els.pilesLeft = document.getElementById('pz-piles-left');
    els.pilesRight = document.getElementById('pz-piles-right');
    els.hiddenTip = document.getElementById('pz-hidden-tip');
    els.chances = document.getElementById('pz-chances');
    els.drawn = document.getElementById('pz-drawn');
    els.drawnTotal = document.getElementById('pz-drawn-total');
    els.placed = document.getElementById('pz-placed');
    els.chancePlus = document.getElementById('pz-chance-plus');
    els.chanceMinus = document.getElementById('pz-chance-minus');
    els.hideBtn = document.getElementById('pz-hide');
    els.restartBtn = document.getElementById('pz-restart');
    els.draw = document.getElementById('pz-draw');
    els.target = document.getElementById('pz-target');
    els.previewBtn = document.getElementById('pz-preview-btn');
    els.previewPlayer = document.getElementById('pz-preview-player');
    els.boardTitle = document.getElementById('pz-board-title');
    els.modeTabs = document.getElementById('pz-mode-tabs');
    els.focus = document.getElementById('pz-focus');
    els.focusName = document.getElementById('pz-focus-name');
    els.focusTray = document.getElementById('pz-focus-tray');
    els.focusBoardSlot = document.getElementById('pz-focus-board-slot');
    els.focusComplete = document.getElementById('pz-focus-complete');
    var cfgBtn = document.getElementById('puzzle-config-btn');
    if (cfgBtn) cfgBtn.addEventListener('click', function () { playSfx('switch'); requestConfigAccess(); });
    if (els.draw) els.draw.innerHTML = DRAW_ICON + '<span>' + DRAW_LABEL + '</span>';
    if (els.chancePlus) els.chancePlus.addEventListener('click', function () { changeChance(1); });
    if (els.chanceMinus) els.chanceMinus.addEventListener('click', function () { changeChance(-1); });
    if (els.hideBtn) els.hideBtn.addEventListener('click', toggleHidden);
    if (els.restartBtn) els.restartBtn.addEventListener('click', doRestart);
    if (els.draw) els.draw.addEventListener('click', doDraw);
    if (els.modeTabs) els.modeTabs.addEventListener('click', function (e) {
      var tb = e.target.closest('.pz-tab');
      if (!tb || tb.disabled) return;
      var m = tb.getAttribute('data-mode') === 'solo' ? 'solo' : 'group';
      if (m === modeValue) return;
      modeValue = m;
      fillSelects(); updateStats(); playSfx('switch');
    });
    if (els.target) els.target.addEventListener('change', function () { updateStats(); });
    if (els.previewPlayer) els.previewPlayer.addEventListener('change', function () {
      savePreviewPlayer(els.previewPlayer.value);
      if (!focus) updateStats();
    });
    if (els.previewBtn) els.previewBtn.addEventListener('click', function () {
      playSfx('switch');
      if (focus) { endFocus(); return; }
      openFocus(els.previewPlayer ? els.previewPlayer.value : '');
    });
    window.addEventListener('teams-changed', function () {
      if (focus) endFocus();
      renderAll();
    });
    updateHeaderMeta();
    renderAll();
  }

  window.PuzzleGame = { init: init };
})();
