/* ============================================================
   韩语跟读：提词舞台显示韩语句子(可朗读) + 韩国 40 音(点击发音)
   - 题库存 localStorage(bday_korean_bank)，可实时增删改
   - 支持临时输入任意韩语句子上屏并朗读（机器无韩语语音时会静默/用默认音）
   ============================================================ */
(function () {
  "use strict";
  var BANK_KEY = "bday_korean_bank";

  var DEFAULT_BANK = [
    { ko: "생일 축하해요", ro: "saeng-il chuk-ha-hae-yo", zh: "祝你生日快乐" },
    { ko: "안녕하세요", ro: "an-nyeong-ha-se-yo", zh: "你好" },
    { ko: "감사합니다", ro: "gam-sa-ham-ni-da", zh: "谢谢" },
    { ko: "사랑해요", ro: "sa-rang-hae-yo", zh: "我爱你" },
    { ko: "잘 먹겠습니다", ro: "jal meok-get-seum-ni-da", zh: "我开动了" },
    { ko: "건배", ro: "geon-bae", zh: "干杯" }
  ];

  /* 韩国 40 音：19 辅音 + 21 元音（name 为该音读法的韩文，供语音朗读） */
  var JAMO_CONS = [
    ["ㄱ", "기역", "g"], ["ㄲ", "쌍기역", "kk"], ["ㄴ", "니은", "n"], ["ㄷ", "디귿", "d"],
    ["ㄸ", "쌍디귿", "tt"], ["ㄹ", "리을", "r/l"], ["ㅁ", "미음", "m"], ["ㅂ", "비읍", "b"],
    ["ㅃ", "쌍비읍", "pp"], ["ㅅ", "시옷", "s"], ["ㅆ", "쌍시옷", "ss"], ["ㅇ", "이응", "ng"],
    ["ㅈ", "지읒", "j"], ["ㅉ", "쌍지읒", "jj"], ["ㅊ", "치읓", "ch"], ["ㅋ", "키읔", "k"],
    ["ㅌ", "티읕", "t"], ["ㅍ", "피읖", "p"], ["ㅎ", "히읗", "h"]
  ];
  var JAMO_VOW = [
    ["ㅏ", "아", "a"], ["ㅐ", "애", "ae"], ["ㅑ", "야", "ya"], ["ㅒ", "얘", "yae"], ["ㅓ", "어", "eo"],
    ["ㅔ", "에", "e"], ["ㅕ", "여", "yeo"], ["ㅖ", "예", "ye"], ["ㅗ", "오", "o"], ["ㅘ", "와", "wa"],
    ["ㅙ", "왜", "wae"], ["ㅚ", "외", "oe"], ["ㅛ", "요", "yo"], ["ㅜ", "우", "u"], ["ㅝ", "워", "wo"],
    ["ㅞ", "웨", "we"], ["ㅟ", "위", "wi"], ["ㅠ", "유", "yu"], ["ㅡ", "으", "eu"], ["ㅢ", "의", "ui"], ["ㅣ", "이", "i"]
  ];

  /* 音节拆解用：初声/中声顺序与上面数组一致；终声 -> 组成的基础辅音 */
  var CONS_GLYPH = {}, VOW_GLYPH = {};
  JAMO_CONS.forEach(function (x) { CONS_GLYPH[x[0]] = true; });
  JAMO_VOW.forEach(function (x) { VOW_GLYPH[x[0]] = true; });
  var FINAL_BASIC = [
    [], ["ㄱ"], ["ㄲ"], ["ㄱ", "ㅅ"], ["ㄴ"], ["ㄴ", "ㅈ"], ["ㄴ", "ㅎ"], ["ㄷ"],
    ["ㄹ"], ["ㄹ", "ㄱ"], ["ㄹ", "ㅁ"], ["ㄹ", "ㅂ"], ["ㄹ", "ㅅ"], ["ㄹ", "ㅌ"], ["ㄹ", "ㅍ"], ["ㄹ", "ㅎ"],
    ["ㅁ"], ["ㅂ"], ["ㅂ", "ㅅ"], ["ㅅ"], ["ㅆ"], ["ㅇ"], ["ㅈ"], ["ㅊ"], ["ㅋ"], ["ㅌ"], ["ㅍ"], ["ㅎ"]
  ];

  var els = {};
  var bank = [];
  var idx = 0;
  var custom = null; /* 临时输入的一句 */

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function showAlert(msg, opts) { if (window.PartyUI && PartyUI.modal) return PartyUI.modal.alert(msg, opts); return Promise.resolve(true); }
  function playSfx(kind) { if (window.PartyUI && PartyUI.sound) PartyUI.sound.play(kind); }

  function norm(it) { return { ko: String(it.ko || ""), ro: String(it.ro || ""), zh: String(it.zh || "") }; }
  function loadBank() {
    try {
      var raw = localStorage.getItem(BANK_KEY);
      if (raw) {
        var a = JSON.parse(raw);
        if (Array.isArray(a) && a.length) {
          var list = a.filter(function (x) { return x && x.ko; }).map(norm);
          if (list.length) return list;
        }
      }
    } catch (e) { /* 忽略 */ }
    return DEFAULT_BANK.map(clone);
  }
  function saveBank() { try { localStorage.setItem(BANK_KEY, JSON.stringify(bank)); } catch (e) { /* 忽略 */ } }

  /* ---------- 语音（韩语） ---------- */
  var koVoice = null;
  function pickVoice() {
    try {
      var vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
      for (var i = 0; i < vs.length; i++) {
        if (/^ko/i.test(vs[i].lang) || /korean|한국/i.test(vs[i].name)) { koVoice = vs[i]; return; }
      }
    } catch (e) { /* 忽略 */ }
  }
  function speak(text) {
    text = String(text || "").trim();
    if (!text) return;
    if (!("speechSynthesis" in window)) { showAlert("当前浏览器不支持语音朗读。", { title: "无法朗读", icon: "star" }); return; }
    try {
      if (!koVoice) pickVoice();
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "ko-KR";
      if (koVoice) u.voice = koVoice;
      u.rate = 0.9; u.pitch = 1;
      speechSynthesis.speak(u);
    } catch (e) { /* 忽略 */ }
  }
  if ("speechSynthesis" in window) {
    try { speechSynthesis.addEventListener("voiceschanged", pickVoice); } catch (e) { /* 兼容旧接口 */ }
  }

  function current() {
    if (custom) return custom;
    return bank[idx] || { ko: "—", ro: "", zh: "" };
  }
  function renderStage() {
    var cur = current();
    if (els.ko) els.ko.textContent = cur.ko || "—";
    if (els.ro) els.ro.textContent = cur.ro || "";
    if (els.zh) els.zh.textContent = cur.zh || "";
    if (els.counter) els.counter.textContent = custom ? "临时" : ((bank.length ? (idx + 1) : 0) + " / " + bank.length);
    applyHighlight(cur.ko);
  }

  /* 分析句子里出现了哪些辅音/元音（拆解韩文音节：初声/中声/终声） */
  function analyzeJamo(text) {
    var c = {}, v = {};
    var s = String(text || "");
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code >= 0xAC00 && code <= 0xD7A3) {
        var S = code - 0xAC00;
        var L = Math.floor(S / 588);
        var V = Math.floor((S % 588) / 28);
        var T = S % 28;
        c[JAMO_CONS[L][0]] = true;
        v[JAMO_VOW[V][0]] = true;
        (FINAL_BASIC[T] || []).forEach(function (g) { c[g] = true; });
      } else if (code >= 0x3131 && code <= 0x3163) {
        var ch = s.charAt(i);
        if (CONS_GLYPH[ch]) c[ch] = true;
        else if (VOW_GLYPH[ch]) v[ch] = true;
      }
    }
    return { c: c, v: v };
  }
  function markKeys(box, map) {
    if (!box) return;
    var keys = box.querySelectorAll(".kr-key");
    for (var i = 0; i < keys.length; i++) {
      var g = keys[i].getAttribute("data-jamo");
      keys[i].classList.toggle("is-active", !!map[g]);
    }
  }
  function applyHighlight(text) {
    var set = analyzeJamo(text);
    markKeys(els.cons, set.c);
    markKeys(els.vow, set.v);
  }
  function go(d) {
    if (!bank.length) return;
    custom = null;
    idx = (idx + d + bank.length) % bank.length;
    playSfx("switch");
    renderStage();
  }
  function goRandom() {
    if (!bank.length) return;
    custom = null;
    if (bank.length > 1) { var n; do { n = Math.floor(Math.random() * bank.length); } while (n === idx); idx = n; } else { idx = 0; }
    playSfx("switch");
    renderStage();
  }

  /* ---------- 40 音 ---------- */
  function jamoKey(item, kind) {
    return '<button type="button" class="kr-key kr-key--' + kind + '" data-say="' + esc(item[1]) + '" data-jamo="' + esc(item[0]) + '">'
      + '<b>' + esc(item[0]) + '</b><i>' + esc(item[1]) + '</i><em>' + esc(item[2]) + '</em>'
      + '</button>';
  }
  function renderJamo() {
    if (els.cons) els.cons.innerHTML = JAMO_CONS.map(function (x) { return jamoKey(x, "c"); }).join("");
    if (els.vow) els.vow.innerHTML = JAMO_VOW.map(function (x) { return jamoKey(x, "v"); }).join("");
  }
  function onJamoClick(e) {
    var btn = e.target.closest(".kr-key");
    if (!btn) return;
    var say = btn.getAttribute("data-say");
    speak(say);
    btn.classList.add("is-hit");
    setTimeout(function () { btn.classList.remove("is-hit"); }, 320);
  }

  /* ---------- 配置弹层 ---------- */
  var cfgOverlay = null;
  function openConfig() {
    if (cfgOverlay) { cfgOverlay.remove(); cfgOverlay = null; }
    var ov = document.createElement("div");
    ov.className = "party-modal-overlay";
    ov.hidden = true;
    ov.innerHTML =
      '<div class="party-modal-box kr-cfg-box">'
      + '<span class="party-modal-washi" aria-hidden="true"></span>'
      + '<div class="party-modal-head">'
      + '<span class="party-modal-ico" data-theme-icon="star" aria-hidden="true"></span>'
      + '<h3 class="party-modal-title">韩语跟读 · 句子题库</h3>'
      + '<button type="button" class="party-modal-close js-kr-close" aria-label="关闭">✕</button>'
      + '</div>'
      + '<div class="party-modal-body">'
      + '<p class="kr-cfg-tip">每行：韩语句子 / 罗马音(可空) / 中文意思(可空)。改完点「保存」即可实时生效。</p>'
      + '<div class="kr-cfg-list" id="kr-cfg-list"></div>'
      + '<button type="button" class="btn btn--ghost btn--sm js-kr-add">＋ 新增一句</button>'
      + '</div>'
      + '<div class="party-modal-actions">'
      + '<button type="button" class="btn btn--ghost js-kr-reset">恢复默认</button>'
      + '<button type="button" class="btn js-kr-save">保存</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(ov);
    cfgOverlay = ov;
    if (window.PartyUI && PartyUI.refreshIcons) PartyUI.refreshIcons();

    var listEl = ov.querySelector("#kr-cfg-list");
    function rowHtml(it, i) {
      return '<div class="kr-cfg-row" data-i="' + i + '">'
        + '<div class="kr-cfg-line">'
        + '<input class="kr-in js-ko" placeholder="韩语句子 (예: 생일 축하해요)" value="' + esc(it.ko) + '">'
        + '<button type="button" class="mini-btn js-kr-del" title="删除">✕</button>'
        + '</div>'
        + '<div class="kr-cfg-line">'
        + '<input class="kr-in js-ro" placeholder="罗马音 (可空)" value="' + esc(it.ro) + '">'
        + '<input class="kr-in js-zh" placeholder="中文意思 (可空)" value="' + esc(it.zh) + '">'
        + '</div>'
        + '</div>';
    }
    function renderList() {
      listEl.innerHTML = bank.map(rowHtml).join("") || '<p class="kr-cfg-empty">还没有句子，点下方「新增一句」。</p>';
    }
    renderList();

    function readList() {
      var rows = [].slice.call(listEl.querySelectorAll(".kr-cfg-row"));
      bank = rows.map(function (r) {
        return {
          ko: r.querySelector(".js-ko").value.trim(),
          ro: r.querySelector(".js-ro").value.trim(),
          zh: r.querySelector(".js-zh").value.trim()
        };
      }).filter(function (x) { return x.ko; });
    }

    listEl.addEventListener("click", function (e) {
      if (!e.target.closest(".js-kr-del")) return;
      var row = e.target.closest(".kr-cfg-row");
      readList();
      var i = Number(row.getAttribute("data-i"));
      bank.splice(i, 1);
      renderList();
      playSfx("switch");
    });

    ov.querySelector(".js-kr-add").addEventListener("click", function () {
      readList();
      bank.push({ ko: "새 문장", ro: "", zh: "" });
      renderList();
      var ins = listEl.querySelectorAll(".js-ko");
      if (ins.length) { ins[ins.length - 1].focus(); ins[ins.length - 1].select(); }
    });

    ov.querySelector(".js-kr-reset").addEventListener("click", function () {
      bank = DEFAULT_BANK.map(clone);
      renderList();
      playSfx("switch");
    });

    function close() {
      ov.classList.remove("is-open");
      setTimeout(function () { ov.hidden = true; if (cfgOverlay === ov) { ov.remove(); cfgOverlay = null; } }, 180);
    }
    ov.querySelector(".js-kr-close").addEventListener("click", close);
    ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
    ov.querySelector(".js-kr-save").addEventListener("click", function () {
      readList();
      if (!bank.length) { showAlert("至少保留一句哦。", { title: "题库为空", icon: "star" }); return; }
      saveBank();
      idx = 0; custom = null;
      renderStage();
      playSfx("reveal");
      close();
    });

    ov.hidden = false;
    void ov.offsetWidth;
    ov.classList.add("is-open");
  }

  /* ---------- 初始化 ---------- */
  function init() {
    var root = document.getElementById("sec-korean");
    if (!root) return;
    els.ko = document.getElementById("kr-ko");
    els.ro = document.getElementById("kr-ro");
    els.zh = document.getElementById("kr-zh");
    els.counter = document.getElementById("kr-counter");
    els.cons = document.getElementById("kr-cons");
    els.vow = document.getElementById("kr-vow");

    bank = loadBank();
    idx = 0; custom = null;

    renderJamo();
    renderStage();

    var consBox = document.getElementById("kr-cons");
    var vowBox = document.getElementById("kr-vow");
    if (consBox) consBox.addEventListener("click", onJamoClick);
    if (vowBox) vowBox.addEventListener("click", onJamoClick);

    var prev = document.getElementById("kr-prev");
    var next = document.getElementById("kr-next");
    var rand = document.getElementById("kr-random");
    if (prev) prev.addEventListener("click", function () { go(-1); });
    if (next) next.addEventListener("click", function () { go(1); });
    if (rand) rand.addEventListener("click", goRandom);

    var speakBtn = document.getElementById("kr-speak");
    if (speakBtn) speakBtn.addEventListener("click", function () { speak(current().ko); });

    var quick = document.getElementById("kr-quick");
    if (quick) {
      quick.addEventListener("keydown", function (e) {
        if (e.key !== "Enter") return;
        var v = quick.value.trim();
        if (!v) return;
        custom = { ko: v, ro: "", zh: "临时句子" };
        renderStage();
        speak(v);
        playSfx("switch");
      });
    }

    var cfgBtn = document.getElementById("kr-config-btn");
    if (cfgBtn) cfgBtn.addEventListener("click", function () { playSfx("switch"); openConfig(); });

    pickVoice();
  }

  window.KoreanGame = { init: init };
})();