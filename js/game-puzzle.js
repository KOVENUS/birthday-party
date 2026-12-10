/* ============================================================
   拼图猜卧底（双队版 · 真拼图形状）
   - 3×3 拼图块：随机凹凸卡扣；边块有平边、角块有两平边
     （形状本身即位置线索；相邻两块卡扣严格互补）
   - 每队独立拼图 + 抽奖机会计数（赢一局 +1 次）
   - 每次抽一块，9 块不重复；拖到棋盘对应格吸附
   - 每队面板可隐藏；进度存 localStorage，刷新不丢
   ============================================================ */
(function () {
  var SIZE = 3;
  var TOTAL = SIZE * SIZE;
  var CELL = 100;          /* 拼块逻辑单元（SVG 用户坐标） */
  var MARGIN = 24;         /* 卡扣伸出单元的余量 */
  var STORAGE_KEY = 'ldlnd-puzzle-v2';

  var teams = load();
  var busy = [false, false];
  var els = {};
  var svgSeq = 0;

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

  function defaultTeam() {
    return {
      chances: 0,
      order: shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]),
      cuts: genCuts(),
      drawn: 0,
      placed: [],
      hidden: false
    };
  }

  /* ---------- 存取 ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length === 2) {
          return arr.map(function (s) {
            if (!s || !Array.isArray(s.order) || s.order.length !== TOTAL) return defaultTeam();
            var st = {
              chances: Math.max(0, parseInt(s.chances, 10) || 0),
              order: s.order.slice(),
              cuts: validCuts(s.cuts) ? s.cuts : genCuts(),
              drawn: Math.min(TOTAL, Math.max(0, parseInt(s.drawn, 10) || 0)),
              placed: Array.isArray(s.placed) ? s.placed.filter(function (x) { return x >= 0 && x < TOTAL; }) : [],
              hidden: !!s.hidden
            };
            if (st.drawn < st.placed.length) st.drawn = st.placed.length;
            return st;
          });
        }
      }
    } catch (e) { /* 损坏则重来 */ }
    return [defaultTeam(), defaultTeam()];
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(teams)); } catch (e) { /* 忽略 */ }
  }

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function teamNames() {
    var ts = (window.Players && Players.getTeams()) || [];
    return [(ts[0] && ts[0].name) || 'A 队', (ts[1] && ts[1].name) || 'B 队'];
  }

  function placeholderImage(ti) {
    var defs = [
      { bg: '#FFF1F6', accent: '#D6407A', label: 'A 队卧底图 · 待上传' },
      { bg: '#E8FBF9', accent: '#0FA79F', label: 'B 队卧底图 · 待上传' }
    ];
    var d = defs[ti] || defs[0];
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720">'
      + '<rect width="720" height="720" fill="' + d.bg + '"/>'
      + '<text x="360" y="300" font-size="140" text-anchor="middle">🕵️</text>'
      + '<text x="360" y="430" font-size="40" fill="' + d.accent + '" font-family="sans-serif" text-anchor="middle">' + d.label + '</text>'
      + '<text x="360" y="490" font-size="22" fill="#B9A6C9" font-family="sans-serif" text-anchor="middle">把正方形图片路径填到 data.js 的 puzzleImages</text>'
      + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function teamImage(ti) {
    var cfg = (window.PARTY_DATA && PARTY_DATA.puzzleImages) || [];
    return cfg[ti] || placeholderImage(ti);
  }

  /* ---------- 拼图路径生成 ----------
     每条内部边在规范方向（横向 +x / 纵向 +y）定义一条「卡扣曲线」，
     两侧相邻拼块共用同一几何曲线（一侧走正向、一侧走反向），严格互补。
  ------------------------------------------------------------ */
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

    /* 上边 */
    if (r === 0) {
      cmds.push({ type: 'L', to: [x1, y0] });
    } else {
      cmds = cmds.concat(tabCmds([x0, y0], [1, 0], [0, 1], cuts.h[r - 1][c]));
    }
    /* 右边 */
    if (c === SIZE - 1) {
      cmds.push({ type: 'L', to: [x1, y1] });
    } else {
      cmds = cmds.concat(tabCmds([x1, y0], [0, 1], [1, 0], cuts.v[r][c]));
    }
    /* 下边（与规范方向相反 → 反转曲线） */
    if (r === SIZE - 1) {
      cmds.push({ type: 'L', to: [x0, y1] });
    } else {
      var bottom = tabCmds([x0, y1], [1, 0], [0, 1], cuts.h[r][c]);
      cmds = cmds.concat(reverseCmds([x0, y1], bottom));
    }
    /* 左边（与规范方向相反 → 反转曲线） */
    if (c === 0) {
      cmds.push({ type: 'L', to: [x0, y0] });
    } else {
      var left = tabCmds([x0, y0], [0, 1], [1, 0], cuts.v[r][c - 1]);
      cmds = cmds.concat(reverseCmds([x0, y0], left));
    }
    return { start: start, cmds: cmds };
  }

  function cmdsToPathD(start, cmds) {
    var d = 'M ' + start[0] + ' ' + start[1];
    for (var k = 0; k < cmds.length; k++) {
      var cm = cmds[k];
      if (cm.type === 'L') {
        d += ' L ' + cm.to[0] + ' ' + cm.to[1];
      } else {
        d += ' C ' + cm.c1[0] + ' ' + cm.c1[1] + ' ' + cm.c2[0] + ' ' + cm.c2[1] + ' ' + cm.to[0] + ' ' + cm.to[1];
      }
    }
    return d + ' Z';
  }

  function buildPiecePath(r, c, cuts) {
    var p = buildPieceCmds(r, c, cuts);
    return cmdsToPathD(p.start, p.cmds);
  }

  /* ---------- 渲染 ---------- */
  function init() {
    els.container = document.getElementById('puzzle-teams');
    renderTeam(0);
    renderTeam(1);
    window.addEventListener('teams-changed', function () {
      var names = teamNames();
      [0, 1].forEach(function (ti) {
        var panel = els.container.querySelector('.puzzle-team[data-ti="' + ti + '"]');
        var h3 = panel && panel.querySelector('h3');
        if (h3) h3.textContent = '🧩 ' + names[ti] + ' 拼图';
      });
    });
  }

  function machineHtml(spinning) {
    return '<div class="machine' + (spinning ? ' spinning' : '') + '">'
      + '<div class="ball-wheel">'
      + '<span class="pball p1"></span><span class="pball p2"></span><span class="pball p3"></span>'
      + '<span class="pball p4"></span><span class="pball p5"></span>'
      + '</div>'
      + '<div class="machine-glass"></div>'
      + '</div>';
  }

  function renderTeam(ti) {
    var st = teams[ti];
    var names = teamNames();
    var old = els.container.querySelector('.puzzle-team[data-ti="' + ti + '"]');

    var panel = document.createElement('div');
    panel.className = 'puzzle-team' + (st.hidden ? ' is-hidden' : '');
    panel.dataset.ti = ti;

    var head = '<div class="pt-head">'
      + '<h3>🧩 ' + esc(names[ti]) + ' 拼图</h3>'
      + '<span class="chance-chip" title="每赢一局给该队 +1 次抽奖机会">🎟 机会 ×<b>' + st.chances + '</b>'
      + '<button class="mini-round js-chance-minus" title="−1 次机会">−</button>'
      + '<button class="mini-round js-chance-plus" title="+1 次机会（赢一局点一次）">+</button></span>'
      + '<button class="btn btn--ghost btn--sm js-hide">' + (st.hidden ? '👁 显示' : '👁 隐藏') + '</button>'
      + '</div>';

    var body = '';
    if (st.hidden) {
      body = '<div class="pt-hidden-tip">🙈 已隐藏 · 另一队看不到这里的拼图</div>';
    } else {
      var drawLabel, drawDisabled = '';
      if (st.drawn >= TOTAL) {
        drawLabel = '✅ 已全部抽出'; drawDisabled = ' disabled';
      } else if (busy[ti]) {
        drawLabel = '🎰 抽奖中…'; drawDisabled = ' disabled';
      } else if (st.chances <= 0) {
        drawLabel = '🎰 抽一块拼图（先点上方 + 获得机会）'; drawDisabled = ' disabled';
      } else {
        drawLabel = '🎰 抽一块拼图（消耗 1 次机会）';
      }
      body = '<div class="pt-body">'
        + '<div class="pt-top">'
        + machineHtml(busy[ti])
        + '<div class="pt-actions">'
        + '<button class="btn js-draw"' + drawDisabled + '>' + drawLabel + '</button>'
        + '<p class="hint js-status">已抽出 ' + st.drawn + ' / ' + TOTAL + ' · 已还原 ' + st.placed.length + ' / ' + TOTAL + '</p>'
        + '<button class="btn btn--ghost btn--sm js-reset">🔄 重新开始（重新抽）</button>'
        + '</div>'
        + '</div>'
        + '<div class="tray js-tray"></div>'
        + '<div class="board js-board" data-ti="' + ti + '"></div>'
        + (st.placed.length === TOTAL ? '<div class="finish-badge">🎉 拼图完成！可以开始猜卧底了</div>' : '')
        + '</div>';
    }

    panel.innerHTML = head + body;
    if (old) {
      old.replaceWith(panel);
    } else {
      els.container.appendChild(panel);
    }

    if (!st.hidden) {
      buildBoard(panel, st, ti);
      buildTray(panel, st, ti);
    }
    bindPanel(panel, ti);
  }

  /* 生成一块拼图（SVG：整图 + 拼块路径裁剪） */
  function makePieceSvg(pieceIdx, ti, extraCls) {
    var r = Math.floor(pieceIdx / SIZE);
    var c = pieceIdx % SIZE;
    var d = buildPiecePath(r, c, teams[ti].cuts);
    var ns = 'http://www.w3.org/2000/svg';

    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'piece-svg' + (extraCls ? ' ' + extraCls : ''));
    svg.dataset.idx = pieceIdx;
    svg.setAttribute('viewBox',
      (c * CELL - MARGIN) + ' ' + (r * CELL - MARGIN) + ' ' +
      (CELL + MARGIN * 2) + ' ' + (CELL + MARGIN * 2));

    var clipId = 'clip-' + ti + '-' + pieceIdx + '-' + (++svgSeq);
    var defs = document.createElementNS(ns, 'defs');
    var clip = document.createElementNS(ns, 'clipPath');
    clip.setAttribute('id', clipId);
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    clip.appendChild(path);
    defs.appendChild(clip);
    svg.appendChild(defs);

    var img = document.createElementNS(ns, 'image');
    img.setAttribute('href', teamImage(ti));
    img.setAttribute('x', 0);
    img.setAttribute('y', 0);
    img.setAttribute('width', SIZE * CELL);
    img.setAttribute('height', SIZE * CELL);
    img.setAttribute('preserveAspectRatio', 'none');
    img.setAttribute('clip-path', 'url(#' + clipId + ')');
    svg.appendChild(img);

    return svg;
  }

  /* 生成棋盘上的拼图凹槽（完整轮廓线：直边 + 卡扣圆弧全部描出） */
  function makeSlotSvg(pieceIdx, ti) {
    var r = Math.floor(pieceIdx / SIZE);
    var c = pieceIdx % SIZE;
    var d = buildPiecePath(r, c, teams[ti].cuts);
    var ns = 'http://www.w3.org/2000/svg';

    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'slot-svg');
    svg.setAttribute('viewBox',
      (c * CELL - MARGIN) + ' ' + (r * CELL - MARGIN) + ' ' +
      (CELL + MARGIN * 2) + ' ' + (CELL + MARGIN * 2));

    var fillPath = document.createElementNS(ns, 'path');
    fillPath.setAttribute('d', d);
    fillPath.setAttribute('fill', 'rgba(90, 66, 150, .07)');
    svg.appendChild(fillPath);

    var linePath = document.createElementNS(ns, 'path');
    linePath.setAttribute('d', d);
    linePath.setAttribute('fill', 'none');
    linePath.setAttribute('stroke', 'rgba(124, 92, 255, .5)');
    linePath.setAttribute('stroke-width', '2.5');
    linePath.setAttribute('stroke-linejoin', 'round');
    linePath.setAttribute('stroke-linecap', 'round');
    svg.appendChild(linePath);
    return svg;
  }

  function buildBoard(panel, st, ti) {
    var board = panel.querySelector('.js-board');
    for (var i = 0; i < TOTAL; i++) {
      var cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.idx = i;
      if (st.placed.indexOf(i) === -1) {
        cell.appendChild(makeSlotSvg(i, ti));
      } else {
        cell.appendChild(makePieceSvg(i, ti, 'placed'));
      }
      board.appendChild(cell);
    }
  }

  function buildTray(panel, st, ti) {
    var tray = panel.querySelector('.js-tray');
    for (var i = 0; i < st.drawn; i++) {
      var idx = st.order[i];
      if (st.placed.indexOf(idx) !== -1) continue;
      if (busy[ti] && i === st.drawn - 1) continue; /* 抽奖动画期间先不显示最新一块 */
      var p = makePieceSvg(idx, ti);
      tray.appendChild(p);
      bindDrag(p, ti);
    }
  }

  /* ---------- 抽奖 ---------- */
  function doDraw(ti) {
    var st = teams[ti];
    if (busy[ti] || st.chances <= 0 || st.drawn >= TOTAL) return;
    st.chances -= 1;
    st.drawn += 1;
    busy[ti] = true;
    save();
    renderTeam(ti);
    setTimeout(function () {
      busy[ti] = false;
      renderTeam(ti);
      var panel = els.container.querySelector('.puzzle-team[data-ti="' + ti + '"]');
      if (panel) {
        var pieces = panel.querySelectorAll('.tray .piece-svg');
        if (pieces.length) pieces[pieces.length - 1].classList.add('pop');
      }
    }, 1200);
  }

  /* ---------- 拖拽 ---------- */
  /* 基于几何位置找目标格（不受其它元素遮挡影响；卡扣伸出区域同样计入） */
  function cellAt(x, y, ti) {
    var board = els.container.querySelector('.js-board[data-ti="' + ti + '"]');
    if (!board) return null;
    var cells = board.querySelectorAll('.cell');
    var best = null;
    var bestD = Infinity;
    for (var i = 0; i < cells.length; i++) {
      var r = cells[i].getBoundingClientRect();
      var padX = r.width * 0.22;
      var padY = r.height * 0.22;
      if (x >= r.left - padX && x <= r.right + padX && y >= r.top - padY && y <= r.bottom + padY) {
        var dx = x - (r.left + r.width / 2);
        var dy = y - (r.top + r.height / 2);
        var d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = cells[i]; }
      }
    }
    return best;
  }

  function clearHighlights() {
    var cells = document.querySelectorAll('.cell.hover');
    for (var i = 0; i < cells.length; i++) {
      cells[i].classList.remove('hover');
    }
  }

  function bindDrag(piece, ti) {
    piece.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (e.button !== undefined && e.button !== 0) return;
      if (piece.classList.contains('placed')) return;

      var startX = e.clientX;
      var startY = e.clientY;
      var dragging = false;
      try { piece.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }

      function onMove(ev) {
        if (!dragging && (Math.abs(ev.clientX - startX) > 4 || Math.abs(ev.clientY - startY) > 4)) {
          dragging = true;
          piece.classList.add('dragging');
        }
        if (dragging) {
          piece.style.left = ev.clientX + 'px';
          piece.style.top = ev.clientY + 'px';
          clearHighlights();
          var cell = cellAt(ev.clientX, ev.clientY, ti);
          if (cell) cell.classList.add('hover');
        }
      }

      function onUp(ev) {
        piece.removeEventListener('pointermove', onMove);
        piece.removeEventListener('pointerup', onUp);
        piece.removeEventListener('pointercancel', onUp);
        clearHighlights();
        if (!dragging) return;
        piece.classList.remove('dragging');
        piece.style.left = '';
        piece.style.top = '';
        var cell = cellAt(ev.clientX, ev.clientY, ti);
        if (cell && Number(cell.dataset.idx) === Number(piece.dataset.idx)) {
          var st = teams[ti];
          st.placed.push(Number(piece.dataset.idx));
          save();
          renderTeam(ti);
          if (st.placed.length === TOTAL && window.App && App.confetti) {
            App.confetti(90);
          }
        }
      }

      piece.addEventListener('pointermove', onMove);
      piece.addEventListener('pointerup', onUp);
      piece.addEventListener('pointercancel', onUp);
    });
  }

  /* ---------- 面板事件 ---------- */
  function bindPanel(panel, ti) {
    var st = teams[ti];

    panel.querySelector('.js-hide').addEventListener('click', function () {
      st.hidden = !st.hidden;
      save();
      renderTeam(ti);
    });
    panel.querySelector('.js-chance-plus').addEventListener('click', function () {
      st.chances += 1;
      save();
      renderTeam(ti);
    });
    panel.querySelector('.js-chance-minus').addEventListener('click', function () {
      st.chances = Math.max(0, st.chances - 1);
      save();
      renderTeam(ti);
    });

    if (!st.hidden) {
      panel.querySelector('.js-draw').addEventListener('click', function () { doDraw(ti); });
      panel.querySelector('.js-reset').addEventListener('click', function () {
        if (!confirm('重新开始本队拼图？已抽到的拼图会清空（抽奖机会保留）')) return;
        st.order = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
        st.cuts = genCuts();
        st.drawn = 0;
        st.placed = [];
        save();
        renderTeam(ti);
      });
    }
  }

  window.PuzzleGame = { init: init };
})();