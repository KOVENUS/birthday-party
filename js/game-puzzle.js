/* ============================================================
   拼图猜皇族（双队版 · 真拼图形状）
   升级：
   - 移除面板常驻扭蛋机；点击抽奖时在页面正中央弹出扭蛋滚落动效，
     随后伴随持续旋转闪烁的金光特效揭晓本次抽出的拼图块
   - 拼图摆放托盘改为固定尺寸区域，已抽拼块以自然凌乱的角度与堆叠
     摆放在其上；鼠标略过某块碎片时边缘高亮并置顶，按住即可拖拽到拼图区
   - 重置确认走主题化居中弹窗，保留原有 localStorage 键名 ldlnd-puzzle-v2
   ============================================================ */
(function () {
  var VALID_SIZES = [3, 4, 5];
  var CELL = 100;          /* 拼块逻辑单元（SVG 用户坐标） */
  var MARGIN = 24;         /* 卡扣伸出单元的余量 */
  var STORAGE_KEY = 'ldlnd-puzzle-v2';
  var CONFIG_KEY = 'bday_puzzle_cfg';

  var config = loadConfig();
  var SIZE = config.size;
  var TOTAL = SIZE * SIZE;

  var teams = load();
  var busy = [];
  for (var _bi = 0; _bi < config.count; _bi++) busy.push(false);
  var els = {};
  var svgSeq = 0;
  var gachaOverlay = null;
  var gachaTimers = [];
  var configOverlay = null;

  /* 抽奖按钮固定文案 + 扭蛋图标（左右两队永远一致，使用 currentColor 随主题与禁用态自动变色） */
  var DRAW_LABEL = '扭蛋抽碎片';
  /* 隐藏拼图后，重新「显示拼图」需要输入的密码 */
  var SHOW_PASSWORD = 'yysyy';
  var DRAW_ICON = '<svg class="draw-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    + 'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<circle cx="12" cy="12.6" r="8.1"/>'
    + '<path d="M3.9 12.6h16.2"/>'
    + '<path d="M10 4.6V3.2h4v1.4"/>'
    + '</svg>';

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

  /* ---------- 配置存取（块数 9/16/25 + 两队自定义线索图） ---------- */
  function loadConfig() {
    var def = { size: 3, count: 1, labels: ['可恶的皇族💢'], images: [''] };
    try {
      var raw = localStorage.getItem(CONFIG_KEY);
      if (raw) {
        var c = JSON.parse(raw);
        if (c && typeof c === 'object') {
          var sz = parseInt(c.size, 10);
          if (VALID_SIZES.indexOf(sz) !== -1) def.size = sz;
          var cnt = parseInt(c.count, 10);
          if (isNaN(cnt) || cnt < 1) cnt = Array.isArray(c.images) ? c.images.length : 1;
          cnt = Math.max(1, Math.min(4, cnt || 1));
          var imgs = Array.isArray(c.images) ? c.images : [];
          var labs = Array.isArray(c.labels) ? c.labels : [];
          def.count = cnt;
          def.images = []; def.labels = [];
          for (var i = 0; i < cnt; i++) {
            def.images.push(String(imgs[i] || ''));
            def.labels.push(String(labs[i] || '可恶的皇族💢'));
          }
        }
      }
    } catch (e) { /* 忽略 */ }
    return def;
  }

  function saveConfig() {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- 拼图切割 ---------- */
  function makeOrder(total) {
    var arr = [];
    for (var i = 0; i < total; i++) arr.push(i);
    return shuffle(arr);
  }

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
      order: makeOrder(TOTAL),
      cuts: genCuts(),
      drawn: 0,
      placed: [],
      hidden: false
    };
  }

  /* ---------- 存取（保留原有 ldlnd-puzzle-v2 键名） ---------- */
  function load() {
    var arr = null;
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) { arr = JSON.parse(raw); }
    } catch (e) { arr = null; }
    var out = [];
    for (var ti = 0; ti < config.count; ti++) {
      var s = Array.isArray(arr) ? arr[ti] : null;
      if (!s || !Array.isArray(s.order) || s.order.length !== TOTAL) { out.push(defaultTeam()); continue; }
      var st = {
        chances: Math.max(0, parseInt(s.chances, 10) || 0),
        order: s.order.slice(),
        cuts: validCuts(s.cuts) ? s.cuts : genCuts(),
        drawn: Math.min(TOTAL, Math.max(0, parseInt(s.drawn, 10) || 0)),
        placed: Array.isArray(s.placed) ? s.placed.filter(function (x) { return x >= 0 && x < TOTAL; }) : [],
        hidden: !!s.hidden
      };
      if (st.drawn < st.placed.length) st.drawn = st.placed.length;
      out.push(st);
    }
    return out;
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
    var out = [];
    for (var i = 0; i < config.count; i++) {
      out.push((config.labels && config.labels[i]) || '可恶的皇族💢');
    }
    return out;
  }

  /* 明显、色彩丰富、每块拼图都极具辨识度的双队专属派对插画占位图 */
  function placeholderImage(ti) {
    if (ti === 0) {
      /* A 队：热带日光火焰波普派对（9 个区域各有鲜明图形与撞色，单块也很容易辨认） */
      var svgA = '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720">'
        + '<defs>'
        + '<linearGradient id="bgA" x1="0" y1="0" x2="1" y2="1">'
        + '<stop offset="0%" stop-color="#FF4D5A"/><stop offset="52%" stop-color="#FF9F1C"/><stop offset="100%" stop-color="#FFD13B"/>'
        + '</linearGradient>'
        + '</defs>'
        + '<rect width="720" height="720" fill="url(#bgA)"/>'
        /* 四角撞色波普色块，让边角拼块特征鲜明 */
        + '<circle cx="88" cy="88" r="118" fill="#231942" opacity="0.9"/>'
        + '<polygon points="60,85 95,45 130,85 112,132 78,132" fill="#FFD13B" stroke="#FFFFFF" stroke-width="6"/>'
        + '<rect x="540" y="0" width="180" height="180" fill="#1EC9A8"/>'
        + '<circle cx="630" cy="90" r="54" fill="#FFF8EC" stroke="#231942" stroke-width="8"/>'
        + '<circle cx="630" cy="90" r="24" fill="#FF4D5A"/>'
        + '<polygon points="0,520 220,720 0,720" fill="#8B5CF6"/>'
        + '<circle cx="80" cy="642" r="36" fill="#FFD13B" stroke="#231942" stroke-width="6"/>'
        + '<rect x="520" y="540" width="200" height="180" fill="#2D8CFF"/>'
        + '<path d="M555 630 L605 575 L655 630 L605 685 Z" fill="#FFD13B" stroke="#231942" stroke-width="7"/>'
        /* 放射线 */
        + '<g stroke="#FFF8EC" stroke-width="8" stroke-linecap="round" opacity="0.45">'
        + '<line x1="360" y1="30" x2="360" y2="120"/><line x1="360" y1="600" x2="360" y2="690"/>'
        + '<line x1="30" y1="360" x2="120" y2="360"/><line x1="600" y1="360" x2="690" y2="360"/>'
        + '</g>'
        /* 中心主角：戴墨镜的红色王牌派对猫 */
        + '<circle cx="360" cy="350" r="205" fill="#FFF8EC" stroke="#231942" stroke-width="14"/>'
        /* 猫耳朵 */
        + '<polygon points="215,245 250,140 315,210" fill="#FF4D5A" stroke="#231942" stroke-width="10" stroke-linejoin="round"/>'
        + '<polygon points="505,245 470,140 405,210" fill="#FF4D5A" stroke="#231942" stroke-width="10" stroke-linejoin="round"/>'
        /* 派对小皇冠 */
        + '<polygon points="315,175 335,120 360,152 385,120 405,175" fill="#FFD13B" stroke="#231942" stroke-width="8" stroke-linejoin="round"/>'
        /* 猫脸 */
        + '<ellipse cx="360" cy="330" rx="145" ry="122" fill="#FF6B57" stroke="#231942" stroke-width="10"/>'
        /* 酷炫墨镜 */
        + '<rect x="245" y="280" width="98" height="62" rx="16" fill="#231942"/>'
        + '<rect x="377" y="280" width="98" height="62" rx="16" fill="#231942"/>'
        + '<rect x="340" y="302" width="40" height="14" fill="#231942"/>'
        + '<line x1="264" y1="296" x2="294" y2="326" stroke="#1EC9A8" stroke-width="9" stroke-linecap="round"/>'
        + '<line x1="396" y1="296" x2="426" y2="326" stroke="#FFD13B" stroke-width="9" stroke-linecap="round"/>'
        /* 腮红与笑容 */
        + '<circle cx="255" cy="370" r="20" fill="#FFD13B" opacity="0.85"/>'
        + '<circle cx="465" cy="370" r="20" fill="#FFD13B" opacity="0.85"/>'
        + '<polygon points="346,356 374,356 360,374" fill="#231942"/>'
        + '<path d="M322 392 Q360 430 398 392" fill="none" stroke="#231942" stroke-width="10" stroke-linecap="round"/>'
        /* 底部大字铭牌 */
        + '<rect x="132" y="510" width="456" height="84" rx="22" fill="#231942" stroke="#FFD13B" stroke-width="7"/>'
        + '<text x="360" y="566" font-size="44" font-weight="900" fill="#FFD13B" font-family="sans-serif" text-anchor="middle" letter-spacing="4">TEAM A · 神秘卧底</text>'
        + '</svg>';
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgA);
    }

    /* B 队：霓虹星际电音熊（高对比蓝紫青撞色，与 A 队一眼区分） */
    var svgB = '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720">'
      + '<defs>'
      + '<linearGradient id="bgB" x1="0" y1="0" x2="1" y2="1">'
      + '<stop offset="0%" stop-color="#1E3A8A"/><stop offset="50%" stop-color="#2D8CFF"/><stop offset="100%" stop-color="#00D2D3"/>'
      + '</linearGradient>'
      + '</defs>'
      + '<rect width="720" height="720" fill="url(#bgB)"/>'
      /* 四角高辨识度图案 */
      + '<rect x="0" y="0" width="180" height="180" fill="#FFD13B"/>'
      + '<polygon points="90,26 112,72 162,78 124,112 134,160 90,136 46,160 56,112 18,78 68,72" fill="#FF3D8B" stroke="#141130" stroke-width="6"/>'
      + '<circle cx="635" cy="90" r="106" fill="#9D6BFF"/>'
      + '<circle cx="635" cy="90" r="46" fill="#2EE59D" stroke="#141130" stroke-width="8"/>'
      + '<rect x="0" y="535" width="190" height="185" fill="#FF3D8B"/>'
      + '<circle cx="95" cy="628" r="52" fill="#FFF8EC" stroke="#141130" stroke-width="8"/>'
      + '<polygon points="720,515 720,720 515,720" fill="#FFD13B"/>'
      + '<circle cx="645" cy="645" r="34" fill="#141130"/>'
      /* 星际轨道环 */
      + '<ellipse cx="360" cy="350" rx="285" ry="102" transform="rotate(-18 360 350)" fill="none" stroke="#FFD13B" stroke-width="10" stroke-dasharray="22 14"/>'
      /* 中心主角：太空宇航墨镜熊 */
      + '<circle cx="360" cy="345" r="205" fill="#141130" stroke="#00E5FF" stroke-width="14"/>'
      /* 熊耳朵 */
      + '<circle cx="235" cy="215" r="50" fill="#00E5FF" stroke="#FFFFFF" stroke-width="8"/>'
      + '<circle cx="235" cy="215" r="22" fill="#FF3D8B"/>'
      + '<circle cx="485" cy="215" r="50" fill="#00E5FF" stroke="#FFFFFF" stroke-width="8"/>'
      + '<circle cx="485" cy="215" r="22" fill="#FF3D8B"/>'
      /* 熊头 */
      + '<circle cx="360" cy="335" r="134" fill="#EAF6FF" stroke="#00E5FF" stroke-width="10"/>'
      /* 宇航面罩/护目镜 */
      + '<rect x="242" y="274" width="236" height="78" rx="38" fill="#141130" stroke="#FFD13B" stroke-width="8"/>'
      + '<circle cx="310" cy="313" r="18" fill="#2EE59D"/>'
      + '<circle cx="410" cy="313" r="18" fill="#2EE59D"/>'
      + '<circle cx="316" cy="307" r="6" fill="#FFFFFF"/>'
      + '<circle cx="416" cy="307" r="6" fill="#FFFFFF"/>'
      /* 鼻子与领结 */
      + '<ellipse cx="360" cy="382" rx="34" ry="22" fill="#FFD13B" stroke="#141130" stroke-width="6"/>'
      + '<circle cx="360" cy="376" r="10" fill="#141130"/>'
      + '<polygon points="310,458 360,435 360,480" fill="#FF3D8B" stroke="#FFFFFF" stroke-width="5"/>'
      + '<polygon points="410,458 360,435 360,480" fill="#FF3D8B" stroke="#FFFFFF" stroke-width="5"/>'
      + '<circle cx="360" cy="458" r="12" fill="#FFD13B"/>'
      /* 底部大字铭牌 */
      + '<rect x="132" y="510" width="456" height="84" rx="22" fill="#00E5FF" stroke="#141130" stroke-width="7"/>'
      + '<text x="360" y="566" font-size="44" font-weight="900" fill="#141130" font-family="sans-serif" text-anchor="middle" letter-spacing="4">TEAM B · 神秘卧底</text>'
      + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgB);
  }

  function teamImage(ti) {
    if (config.images && config.images[ti]) return config.images[ti];
    var cfg = (window.PARTY_DATA && PARTY_DATA.puzzleImages) || [];
    return cfg[ti] || placeholderImage(ti);
  }

  /* 将上传的任意宽高比图片居中裁剪成正方形（720×720），用于拼图切割 */
  function cropImageToSquare(file, cb) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var target = 720;
      var canvas = document.createElement('canvas');
      canvas.width = target;
      canvas.height = target;
      var ctx = canvas.getContext('2d');
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      var side = Math.min(w, h);
      var sx = Math.floor((w - side) / 2);
      var sy = Math.floor((h - side) / 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, target, target);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
      URL.revokeObjectURL(url);
      cb({
        dataUrl: canvas.toDataURL('image/jpeg', 0.86),
        cropped: w !== h,
        origW: w,
        origH: h
      });
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      cb(null);
    };
    img.src = url;
  }

  /* 手动裁剪：拖动移动 + 滑杆/滚轮缩放，输出 720×720 正方形（供配置拼图图片） */
  function openCropper(file, cb) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var natW = img.naturalWidth || img.width;
      var natH = img.naturalHeight || img.height;
      var V = Math.min(340, Math.round(window.innerWidth * 0.8));
      var coverScale = Math.max(V / natW, V / natH);
      var zoom = 1;                    /* 相对「铺满」的缩放 1..4 */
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

      /* 拖动 */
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
        /* 视口对应的源图裁剪区域 */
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

  /* 确定性伪随机，保证同一块碎片在托盘上的凌乱位置与角度稳定不抖动 */
  function seeded(seed) {
    var x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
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

    if (r === 0) {
      cmds.push({ type: 'L', to: [x1, y0] });
    } else {
      cmds = cmds.concat(tabCmds([x0, y0], [1, 0], [0, 1], cuts.h[r - 1][c]));
    }
    if (c === SIZE - 1) {
      cmds.push({ type: 'L', to: [x1, y1] });
    } else {
      cmds = cmds.concat(tabCmds([x1, y0], [0, 1], [1, 0], cuts.v[r][c]));
    }
    if (r === SIZE - 1) {
      cmds.push({ type: 'L', to: [x0, y1] });
    } else {
      var bottom = tabCmds([x0, y1], [1, 0], [0, 1], cuts.h[r][c]);
      cmds = cmds.concat(reverseCmds([x0, y1], bottom));
    }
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

  /* ---------- 页面中央「扭蛋抽奖 → 金光闪烁揭晓拼图」弹窗舞台 ---------- */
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
      + '  <!-- 阶段 1：中央扭蛋球剧烈摇晃滚落 -->'
      + '  <div class="gacha-capsule-wrap" id="gacha-capsule-wrap">'
      + '    <div class="gacha-capsule-halo"></div>'
      + '    <div class="gacha-capsule">'
      + '      <div class="gacha-cap-top"></div>'
      + '      <div class="gacha-cap-band"><span class="gacha-cap-btn"></span></div>'
      + '      <div class="gacha-cap-bottom"></div>'
      + '    </div>'
      + '  </div>'
      + '  <!-- 阶段 2：金光四射 + 闪烁星芒 + 抽出拼图展示 -->'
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

  function showGachaModal(ti, pieceIdx, onDone) {
    var ov = ensureGachaStage();
    clearGachaTimers();

    var names = teamNames();
    var teamBadge = ov.querySelector('#gacha-stage-team');
    var capWrap = ov.querySelector('#gacha-capsule-wrap');
    var revWrap = ov.querySelector('#gacha-reveal-wrap');
    var holder = ov.querySelector('#gacha-piece-holder');
    var caption = ov.querySelector('#gacha-stage-caption');
    var closeBtn = ov.querySelector('#gacha-stage-close');

    teamBadge.textContent = names[ti] + ' · 幸运扭蛋';
    teamBadge.setAttribute('data-ti', String(ti));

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

    closeBtn.onclick = function () {
      playSfx('switch');
      finishModal();
    };
    ov.onclick = function (e) {
      if (e.target === ov && !closeBtn.hidden) {
        playSfx('switch');
        finishModal();
      }
    };

    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');

    /* 1.25 秒后扭蛋弹开 */
    gachaTimers.push(setTimeout(function () {
      capWrap.classList.remove('is-shaking');
      capWrap.classList.add('is-opening');
      caption.textContent = '咔哒！金光乍现——';
    }, 1250));

    /* 1.6 秒时切换到金光闪烁 + 拼图碎片中央展示 */
    gachaTimers.push(setTimeout(function () {
      capWrap.hidden = true;
      revWrap.hidden = false;
      holder.innerHTML = '';
      var bigPiece = makePieceSvg(pieceIdx, ti, 'gacha-piece-svg');
      holder.appendChild(bigPiece);
      caption.textContent = '恭喜抽中全新拼图碎片！点击下方按钮收入碎片堆';
      closeBtn.hidden = false;
      playSfx('reveal');
      if (window.App && App.confetti) App.confetti(38);
      closeBtn.focus();
    }, 1620));
  }

  /* ---------- 拼图配置弹窗（块数 9/16/25 + 两队线索图上传与自动正方形裁剪） ---------- */
  function ensureConfigModal() {
    if (configOverlay) return configOverlay;
    var ov = document.createElement('div');
    ov.id = 'puzzle-config-overlay';
    ov.className = 'party-modal-overlay';
    ov.hidden = true;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="party-modal-box puzzle-cfg-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '<span class="party-modal-ico" data-theme-icon="puzzle" aria-hidden="true"></span>'
      + '<h3 class="party-modal-title">拼图配置工具</h3>'
      + '<button type="button" class="party-modal-close js-cfg-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body">'
      + '  <div class="cfg-group">'
      + '    <div class="cfg-label">拼图块数</div>'
      + '    <div class="cfg-size-opts" role="radiogroup" aria-label="拼图块数">'
      + '      <button type="button" class="cfg-size-btn" data-size="3"><b>9 块</b><span>3 × 3 · 轻松</span></button>'
      + '      <button type="button" class="cfg-size-btn" data-size="4"><b>16 块</b><span>4 × 4 · 进阶</span></button>'
      + '      <button type="button" class="cfg-size-btn" data-size="5"><b>25 块</b><span>5 × 5 · 挑战</span></button>'
      + '    </div>'
      + '    <p class="cfg-tip">修改块数后会重新生成各份切割与进度（已获得的抽奖机会会保留）。</p>'
      + '  </div>'
      + '  <div class="cfg-group">'
      + '    <div class="cfg-label">拼图份数（猜皇族：填几份就显示几份拼图，并生成同样数量的线索图上传入口）</div>'
      + '    <div class="cfg-count-row"><input type="number" id="cfg-count" class="num-input" min="1" max="4" step="1" value="1"> 份</div>'
      + '  </div>'
      + '  <div class="cfg-group">'
      + '    <div class="cfg-label">卧底线索图片（每份一张；名称为图片上方显示的文字，默认「可恶的皇族💢」可改）</div>'
      + '    <div class="cfg-img-grid" id="cfg-img-grid"></div>'
      + '  </div>'
      + '</div>'
      + '<div class="party-modal-actions">'
      + '  <button type="button" class="btn btn--ghost js-cfg-cancel">取消</button>'
      + '  <button type="button" class="btn js-cfg-save">应用配置</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(ov);
    configOverlay = ov;
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();
    return ov;
  }

  /* 配置工具加锁：需输入密码才可打开（防止玩家看到上传的谜底图片） */
  function requestConfigAccess() {
    var modal = window.PartyUI && window.PartyUI.modal;
    if (!modal) { openConfigModal(); return; }
    modal.prompt('配置工具需要密码才能打开（防止玩家看到谜底图片）：', '', {
      title: '拼图配置 · 密码', password: true, placeholder: '输入密码', okText: '进入', cancelText: '取消', icon: 'puzzle'
    }).then(function (pw) {
      if (pw === null) return;
      if (String(pw).trim() === SHOW_PASSWORD) {
        openConfigModal();
      } else {
        modal.alert('密码不正确，无法打开配置工具。', { title: '密码错误', icon: 'puzzle' });
      }
    });
  }

  function openConfigModal() {
    var ov = ensureConfigModal();
    var draftSize = SIZE;
    var draftCount = Math.max(1, Math.min(4, config.count || 1));
    var draftImages = [];
    var draftLabels = [];
    var croppedFlags = [];
    for (var di = 0; di < draftCount; di++) {
      draftImages.push((config.images && config.images[di]) || '');
      draftLabels.push((config.labels && config.labels[di]) || '可恶的皇族💢');
      croppedFlags.push(false);
    }
    var grid = ov.querySelector('#cfg-img-grid');
    var countInput = ov.querySelector('#cfg-count');
    if (countInput) countInput.value = draftCount;

    function buildGrid() {
      var cfgData = (window.PARTY_DATA && PARTY_DATA.puzzleImages) || [];
      var html = '';
      for (var ti = 0; ti < draftCount; ti++) {
        var src = draftImages[ti] || cfgData[ti] || placeholderImage(ti % 2);
        html += '<div class="cfg-img-card" data-ti="' + ti + '">'
          + '<div class="cfg-img-head"><span class="cfg-dot cfg-dot--' + (ti === 0 ? 'a' : 'b') + '"></span>'
          + '<input type="text" class="cfg-tname-input js-cfg-lname" data-ti="' + ti + '" maxlength="16" value="' + esc(draftLabels[ti]) + '" title="图片上方显示的名称">'
          + '</div>'
          + '<div class="cfg-preview-wrap"><img class="js-cfg-preview" src="' + esc(src) + '" alt="线索图预览"><span class="cfg-crop-tag js-cfg-tag"' + (croppedFlags[ti] ? '' : ' hidden') + '>已居中裁方</span></div>'
          + '<div class="cfg-img-btns">'
          + '<button type="button" class="btn btn--sm js-cfg-upload">上传图片</button>'
          + '<button type="button" class="btn btn--ghost btn--sm js-cfg-clear"' + (draftImages[ti] ? '' : ' disabled') + '>恢复默认</button>'
          + '</div>'
          + '<input type="file" accept="image/*" class="js-cfg-file" hidden>'
          + '</div>';
      }
      grid.innerHTML = html;
      bindCards();
    }
    function bindCards() {
      var cards = grid.querySelectorAll('.cfg-img-card');
      for (var c = 0; c < cards.length; c++) {
        (function (card) {
          var ti = Number(card.getAttribute('data-ti'));
          var fileInput = card.querySelector('.js-cfg-file');
          var labelInput = card.querySelector('.js-cfg-lname');
          if (labelInput) labelInput.oninput = function () { draftLabels[ti] = this.value; };
          card.querySelector('.js-cfg-upload').onclick = function () { fileInput.value = ''; fileInput.click(); };
          fileInput.onchange = function () {
            var f = fileInput.files && fileInput.files[0];
            if (!f) return;
            openCropper(f, function (res) {
              if (!res || !res.dataUrl) { showAlert('图片读取失败，请换一张常见格式的图片（PNG / JPG / WebP）。', { title: '上传失败', icon: 'puzzle' }); return; }
              draftImages[ti] = res.dataUrl; croppedFlags[ti] = !!res.cropped;
              playSfx('switch'); buildGrid();
            });
          };
          card.querySelector('.js-cfg-clear').onclick = function () { draftImages[ti] = ''; croppedFlags[ti] = false; playSfx('switch'); buildGrid(); };
        })(cards[c]);
      }
    }
    function syncSizeUi() {
      var sizeBtns = ov.querySelectorAll('.cfg-size-btn');
      for (var i = 0; i < sizeBtns.length; i++) {
        var isCur = Number(sizeBtns[i].dataset.size) === draftSize;
        sizeBtns[i].classList.toggle('is-active', isCur);
        sizeBtns[i].setAttribute('aria-checked', isCur ? 'true' : 'false');
      }
    }
    function closeCfg() { ov.classList.remove('is-open'); setTimeout(function () { ov.hidden = true; }, 180); }

    var sizeBtns = ov.querySelectorAll('.cfg-size-btn');
    for (var i = 0; i < sizeBtns.length; i++) {
      sizeBtns[i].onclick = function () { draftSize = Number(this.dataset.size); playSfx('switch'); syncSizeUi(); };
    }
    if (countInput) {
      countInput.onchange = function () {
        var n = parseInt(countInput.value, 10);
        if (isNaN(n) || n < 1) n = 1;
        if (n > 4) n = 4;
        draftCount = n; countInput.value = n;
        while (draftImages.length < n) { draftImages.push(''); draftLabels.push('可恶的皇族💢'); croppedFlags.push(false); }
        draftImages.length = n; draftLabels.length = n; croppedFlags.length = n;
        playSfx('switch'); buildGrid();
      };
    }

    ov.querySelector('.js-cfg-close').onclick = function () { playSfx('switch'); closeCfg(); };
    ov.querySelector('.js-cfg-cancel').onclick = function () { playSfx('switch'); closeCfg(); };
    ov.onclick = function (e) { if (e.target === ov) closeCfg(); };

    ov.querySelector('.js-cfg-save').onclick = function () {
      var sizeChanged = draftSize !== SIZE;
      var countChanged = draftCount !== config.count;
      config.size = draftSize;
      config.count = draftCount;
      config.images = draftImages.slice(0, draftCount);
      config.labels = draftLabels.slice(0, draftCount).map(function (x) { return String(x || '可恶的皇族💢'); });
      var savedOk = saveConfig();

      if (sizeChanged || countChanged) {
        SIZE = config.size;
        TOTAL = SIZE * SIZE;
        var next = [];
        for (var ti = 0; ti < draftCount; ti++) {
          var old = teams[ti];
          if (sizeChanged || !old) {
            next.push({ chances: 0, order: makeOrder(TOTAL), cuts: genCuts(), drawn: 0, placed: [], hidden: old ? old.hidden : false });
          } else {
            next.push(old);
          }
        }
        teams = next;
        busy = teams.map(function () { return false; });
        save();
      }

      updateHeaderMeta();
      renderAll();
      playSfx('reveal');
      closeCfg();

      if (!savedOk) {
        showAlert('图片已生效，但浏览器本地存储空间接近上限，刷新后自定义图片可能无法保留。建议换用体积较小的图片。', { title: '存储空间提示', icon: 'puzzle' });
      }
    };

    syncSizeUi();
    buildGrid();
    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add('is-open');
  }

  function updateHeaderMeta() {
    var badge = document.getElementById('puzzle-size-badge');
    if (badge) badge.textContent = SIZE + '×' + SIZE + ' · ' + TOTAL + ' 块';
    var hint = document.getElementById('puzzle-hint');
    if (hint) {
      hint.textContent = '每赢一局小游戏，给对应拼图点「+」获得一次抽奖机会 → 抽一块拼图（' + TOTAL + ' 块不重复）→ 棋盘凹槽与拼块形状一一对应，拖到对应凹槽自动吸附。拼完整图即揭晓卧底线索图片（猜皇族）；看完记得点击隐藏，防止偷看。';
    }
  }

  /* ---------- 渲染 ---------- */
  function renderAll() {
    if (!els.container) return;
    els.container.innerHTML = '';
    els.container.classList.toggle('is-single', teams.length === 1);
    for (var i = 0; i < teams.length; i++) renderTeam(i);
    var hb = document.getElementById('puzzle-hide-all-btn');
    if (hb) {
      var anyVisible = false;
      for (var k = 0; k < teams.length; k++) if (!teams[k].hidden) { anyVisible = true; break; }
      hb.textContent = anyVisible ? '隐藏拼图' : '显示拼图';
    }
  }
  function init() {
    els.container = document.getElementById('puzzle-teams');
    var cfgBtn = document.getElementById('puzzle-config-btn');
    if (cfgBtn) {
      cfgBtn.addEventListener('click', function () {
        playSfx('switch');
        requestConfigAccess();
      });
    }
    var hideAllBtn = document.getElementById('puzzle-hide-all-btn');
    if (hideAllBtn) hideAllBtn.addEventListener('click', function () {
      var anyVisible = false;
      for (var k = 0; k < teams.length; k++) if (!teams[k].hidden) { anyVisible = true; break; }
      for (var j = 0; j < teams.length; j++) teams[j].hidden = anyVisible;
      busy = teams.map(function () { return false; });
      save(); playSfx('switch'); renderAll();
    });
    var rulesToggle = document.getElementById('puzzle-rules-toggle');
    var rulesEl = document.getElementById('puzzle-rules');
    if (rulesToggle && rulesEl) rulesToggle.addEventListener('click', function () {
      var open = rulesEl.classList.toggle('is-open');
      var arrow = rulesToggle.querySelector('.puzzle-rules-arrow');
      if (arrow) arrow.textContent = open ? '收起 ▴' : '展开 ▾';
    });
    updateHeaderMeta();
    renderAll();
    window.addEventListener('teams-changed', function () {
      var names = teamNames();
      for (var ti = 0; ti < teams.length; ti++) {
        var panel = els.container.querySelector('.puzzle-team[data-ti="' + ti + '"]');
        var title = panel && panel.querySelector('.pt-title-text');
        if (title) title.textContent = names[ti];
      }
    });
  }

  function renderTeam(ti) {
    var st = teams[ti];
    var names = teamNames();
    var old = els.container.querySelector('.puzzle-team[data-ti="' + ti + '"]');

    var panel = document.createElement('div');
    panel.className = 'puzzle-team' + (st.hidden ? ' is-hidden' : '');
    panel.dataset.ti = ti;

    var atCap = st.chances >= TOTAL;
    var head = '<div class="pt-head">'
      + '<h3><span class="team-dot"></span><span class="pt-title-text">' + esc(names[ti]) + '</span></h3>'
      + '<span class="pt-progress-pill">已抽 <b>' + st.drawn + '</b>/' + TOTAL + ' · 已拼 <b>' + st.placed.length + '</b>/' + TOTAL + '</span>'
      + '<span class="chance-chip" title="每赢一局点 + 获得 1 次抽奖机会（上限 ' + TOTAL + ' 次，等于拼图块数）">机会 ×<b>' + st.chances + '</b>'
      + '<button class="mini-round js-chance-minus" title="−1 次机会">−</button>'
      + '<button class="mini-round js-chance-plus"' + (atCap ? ' disabled title="已达机会上限（' + TOTAL + ' 次）"' : ' title="+1 次机会（赢一局点一次）"') + '>+</button></span>'
      + '</div>';

    var body = '';
    if (st.hidden) {
      body = '<div class="pt-hidden-tip">'
        + '<span class="secret-tape">TOP SECRET · 防偷看机密封条</span>'
        + '<span class="secret-desc">当前拼图已加密隐藏，点击右上角「显示拼图」即可恢复</span>'
        + '</div>';
    } else {
      /* 按钮文案固定为 DRAW_LABEL；状态仅通过置灰与悬停提示表达 */
      var canDraw = !(st.drawn >= TOTAL) && !busy[ti] && st.chances > 0;
      var drawDisabled = canDraw ? '' : ' disabled';
      var drawTitle;
      if (st.drawn >= TOTAL) {
        drawTitle = '拼图碎片已全部抽出';
      } else if (busy[ti]) {
        drawTitle = '扭蛋开启中，请稍候…';
      } else if (st.chances <= 0) {
        drawTitle = '抽奖机会不足，先点上方 + 争取机会';
      } else {
        drawTitle = '消耗 1 次机会，抽一块拼图碎片';
      }

      var pendingCount = Math.max(0, st.drawn - st.placed.length - (busy[ti] ? 1 : 0));

      body = '<div class="pt-body">'
        + '<div class="pt-action-row">'
        + '<button class="btn btn--lottery js-draw"' + drawDisabled + ' title="' + drawTitle + '">'
        + DRAW_ICON + '<span>' + DRAW_LABEL + '</span>'
        + '</button>'
        + '</div>'
        + '<div class="pt-workspace">'
        + '<div class="pt-side">'
        + '<div class="tray-section">'
        + '<div class="tray-header">'
        + '<span class="tray-title">待拼碎片堆（' + pendingCount + ' 块）</span>'
        + '<span class="tray-sub">滑过高亮 · 拖入凹槽</span>'
        + '</div>'
        + '<div class="tray tray--scattered js-tray"></div>'
        + '</div>'
        + '</div>'
        + '<div class="pt-board-wrap">'
        + '<div class="board js-board" data-ti="' + ti + '"></div>'
        + '</div>'
        + '</div>'
        + '<div class="pt-footer"><button class="btn btn--ghost btn--sm js-reset">重新开始</button></div>'
        + (st.placed.length === TOTAL ? '<div class="finish-badge">拼图完成！可以开始猜皇族了 👑</div>' : '')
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

  /* 生成一块拼图（SVG：整图 + 拼块路径裁剪 + 悬停边缘高亮轮廓） */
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

    /* 碎片轮廓描边：常规细边 + 鼠标悬停/选中时边缘高亮发光 */
    var outline = document.createElementNS(ns, 'path');
    outline.setAttribute('class', 'piece-outline');
    outline.setAttribute('d', d);
    svg.appendChild(outline);

    return svg;
  }

  /* 生成棋盘上的拼图凹槽 */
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
    fillPath.setAttribute('class', 'slot-fill-path');
    fillPath.setAttribute('d', d);
    svg.appendChild(fillPath);

    var linePath = document.createElementNS(ns, 'path');
    linePath.setAttribute('class', 'slot-stroke-path');
    linePath.setAttribute('d', d);
    svg.appendChild(linePath);
    return svg;
  }

  function buildBoard(panel, st, ti) {
    var board = panel.querySelector('.js-board');
    board.style.gridTemplateColumns = 'repeat(' + SIZE + ', 1fr)';
    board.dataset.size = String(SIZE);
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

  /* 固定大小托盘：已抽出但未拼上的碎片略带凌乱地交错堆叠在托盘上（自适应 9 / 16 / 25 块） */
  function buildTray(panel, st, ti) {
    var tray = panel.querySelector('.js-tray');
    tray.dataset.size = String(SIZE);
    var pending = [];
    for (var i = 0; i < st.drawn; i++) {
      var idx = st.order[i];
      if (st.placed.indexOf(idx) !== -1) continue;
      if (busy[ti] && i === st.drawn - 1) continue;
      pending.push({ idx: idx, orderPos: i });
    }

    var count = pending.length;
    var isSingle = teams.length === 1;
    var cols = isSingle
      ? (SIZE === 3 ? 3 : (SIZE === 4 ? 4 : 5))
      : (SIZE === 3 ? 4 : (SIZE === 4 ? 5 : 6));
    var rows = Math.max(1, Math.ceil(count / cols));
    pending.forEach(function (item, k) {
      var p = makePieceSvg(item.idx, ti, 'scattered-piece');
      /* 使用固定锚点 + 轻微随机抖动，既有凌乱堆叠感又不会溢出固定托盘边界 */
      var seedBase = (ti + 1) * 97 + item.idx * 31 + item.orderPos * 13;
      var rIdx = Math.floor(k / cols);
      var cIdx = k % cols;
      var itemsInRow = (rIdx === rows - 1) ? (count - rIdx * cols) : cols;
      var colSlot = itemsInRow <= 1 ? 0.5 : (cIdx + 0.5) / itemsInRow;
      var rowSlot = rows <= 1 ? 0.5 : (rIdx + 0.5) / rows;
      var jitterX = (seeded(seedBase + 1) - 0.5) * (SIZE === 5 ? 9 : 13);
      var jitterY = (seeded(seedBase + 2) - 0.5) * (rows >= 3 ? 10 : 16);
      var leftPct = Math.max(12, Math.min(88, colSlot * 78 + 11 + jitterX));
      var topPct = Math.max(15, Math.min(85, rowSlot * 76 + 12 + jitterY));
      var rotDeg = ((seeded(seedBase + 3) - 0.5) * 26).toFixed(1);

      p.style.left = leftPct.toFixed(1) + '%';
      p.style.top = topPct.toFixed(1) + '%';
      p.style.setProperty('--rot', rotDeg + 'deg');
      p.style.zIndex = String(10 + k);

      tray.appendChild(p);
      bindDrag(p, ti);
    });
  }

  /* ---------- 抽奖：页面中央弹出扭蛋动效 → 金光闪烁展示抽出拼图 ---------- */
  function doDraw(ti) {
    var st = teams[ti];
    if (busy[ti] || st.chances <= 0 || st.drawn >= TOTAL) return;
    var drawnPieceIdx = st.order[st.drawn];
    st.chances -= 1;
    st.drawn += 1;
    busy[ti] = true;
    save();
    playSfx('gacha');
    renderTeam(ti);

    showGachaModal(ti, drawnPieceIdx, function () {
      busy[ti] = false;
      renderTeam(ti);
      var panel = els.container.querySelector('.puzzle-team[data-ti="' + ti + '"]');
      if (panel) {
        var newPiece = panel.querySelector('.tray .piece-svg[data-idx="' + drawnPieceIdx + '"]');
        if (newPiece) newPiece.classList.add('pop');
      }
    });
  }

  /* ---------- 拖拽 ---------- */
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
      if (e.button !== undefined && e.button !== 0) return;
      if (piece.classList.contains('placed')) return;
      e.preventDefault();

      var startX = e.clientX;
      var startY = e.clientY;
      var origParent = piece.parentNode;
      var origNext = piece.nextSibling;
      var origLeft = piece.style.left;
      var origTop = piece.style.top;
      var origZ = piece.style.zIndex;
      var dragging = false;

      /* 选中置顶高亮反馈 */
      piece.classList.add('is-selected');
      piece.style.zIndex = '60';

      function positionPiece(ev) {
        piece.style.left = ev.clientX + 'px';
        piece.style.top = ev.clientY + 'px';
      }

      function beginDrag(ev) {
        dragging = true;
        /* 拖拽尺寸与当前棋盘单格（含卡扣）保持一致，便于 9/16/25 块精确对准 */
        var boardEl = els.container.querySelector('.js-board[data-ti="' + ti + '"]');
        var cellEl = boardEl && boardEl.querySelector('.cell');
        var dragSize = cellEl ? Math.round(cellEl.getBoundingClientRect().width * 1.48) : 122;
        piece.style.setProperty('--drag-size', Math.max(68, Math.min(148, dragSize)) + 'px');
        /* 挂载到 document.body，避免被 overflow:hidden / backdrop-filter 裁剪或偏移。
           注意：重挂 DOM 会释放指针捕获，因此移动/抬起事件统一监听在 window 上，而非碎片自身。 */
        document.body.appendChild(piece);
        piece.classList.add('dragging');
        positionPiece(ev);
      }

      function onMove(ev) {
        if (!dragging) {
          if (Math.abs(ev.clientX - startX) > 4 || Math.abs(ev.clientY - startY) > 4) {
            beginDrag(ev);
          } else {
            return;
          }
        }
        positionPiece(ev);
        clearHighlights();
        var cell = cellAt(ev.clientX, ev.clientY, ti);
        if (cell) cell.classList.add('hover');
      }

      function detach() {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
      }

      function onUp(ev) {
        detach();
        clearHighlights();
        piece.classList.remove('is-selected');
        if (!dragging) {
          piece.style.zIndex = origZ;
          return;
        }
        piece.classList.remove('dragging');
        piece.style.left = origLeft;
        piece.style.top = origTop;
        piece.style.zIndex = origZ;

        var cell = cellAt(ev.clientX, ev.clientY, ti);
        if (cell && Number(cell.dataset.idx) === Number(piece.dataset.idx)) {
          if (piece.parentNode === document.body) piece.remove();
          var st = teams[ti];
          st.placed.push(Number(piece.dataset.idx));
          save();
          renderTeam(ti);
          if (st.placed.length === TOTAL) {
            playSfx('cheer');
            if (window.App && App.confetti) App.confetti(100);
          } else {
            playSfx('snap');
          }
        } else if (origParent) {
          /* 没放对位置，归还到原碎片托盘 */
          if (origNext && origNext.parentNode === origParent) {
            origParent.insertBefore(piece, origNext);
          } else {
            origParent.appendChild(piece);
          }
        }
      }

      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    });
  }

  /* ---------- 面板事件 ---------- */
  /* 隐藏态下点「显示拼图」：需输入指定密码才可显示 */
  function promptPasswordThenShow(ti, st) {
    var modal = window.PartyUI && PartyUI.modal;
    if (!modal) {
      st.hidden = false;
      save();
      renderTeam(ti);
      return;
    }
    modal.prompt('拼图已加密隐藏，请输入密码后才能显示：', '', {
      title: '显示拼图 · 请输入密码',
      password: true,
      placeholder: '输入密码',
      okText: '确认显示',
      cancelText: '取消',
      icon: 'puzzle'
    }).then(function (pw) {
      if (pw === null) return; /* 取消 */
      if (String(pw) === SHOW_PASSWORD) {
        st.hidden = false;
        save();
        playSfx('reveal');
        renderTeam(ti);
      } else {
        playSfx('minus');
        modal.alert('密码不正确，拼图继续保持隐藏。', { title: '密码错误', icon: 'puzzle' });
      }
    });
  }

  function bindPanel(panel, ti) {
    var st = teams[ti];

    var hideBtn = panel.querySelector('.js-hide');
    if (hideBtn) hideBtn.addEventListener('click', function () {
      st.hidden = !st.hidden;
      save();
      playSfx('switch');
      renderTeam(ti);
    });
    panel.querySelector('.js-chance-plus').addEventListener('click', function () {
      if (st.chances >= TOTAL) {
        playSfx('minus');
        return;
      }
      st.chances += 1;
      save();
      playSfx('plus');
      renderTeam(ti);
    });
    panel.querySelector('.js-chance-minus').addEventListener('click', function () {
      st.chances = Math.max(0, st.chances - 1);
      save();
      playSfx('minus');
      renderTeam(ti);
    });

    if (!st.hidden) {
      panel.querySelector('.js-draw').addEventListener('click', function () { doDraw(ti); });
      panel.querySelector('.js-reset').addEventListener('click', function () {
        showConfirm('确定重新开始本队拼图吗？已抽到的碎片与已拼进度会清空（抽奖机会仍保留）。', {
          title: '重置本队拼图',
          okText: '确认重置',
          danger: true,
          icon: 'puzzle'
        }).then(function (ok) {
          if (!ok) return;
          st.order = makeOrder(TOTAL);
          st.cuts = genCuts();
          st.drawn = 0;
          st.placed = [];
          save();
          playSfx('switch');
          renderTeam(ti);
        });
      });
    }
  }

  window.PuzzleGame = { init: init };
})();
