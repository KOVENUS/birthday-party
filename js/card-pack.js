/* 卡片文本词典压缩：把高频中文词/常用任务短句替换为单字符 token，
   再由 LZString 压缩；仅用于链接载荷，不改变页面显示内容。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CardPack = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var DICT = [
    '*卧底A*', '*卧底B*', '*卧底C*', '*卧底D*', '*卧底E*', '*卧底F*', '*卧底G*', '*卧底H*', '*卧底I*', '*卧底J*',
    '两位卧底各 +1 分；中途若被发现，举报者 +1 分；', '几位卧底', '两位卧底', '三位卧底',
    '*卧底A* 与 *卧底B* 各持有一半爱心', '各持有一半爱心', '寻找不被注意的时机', '把它拼成一个完整爱心',
    '并藏到客厅视野不容易被察觉的地方', '若能一直坚持到活动结束都没人发现', '中途若被发现', '举报者 +1 分',
    '被抓包或被举报', '奖励可能归举报者哦', '以下是你需要秘密完成的任务', '请低调行事', '别被发现', '每完成一项', '即有相应加分',
    '需在自己手腕上盖下', '需在自己手腕上盖上', '两人各自完成即可', '需悄悄配合，别被发现', '要在合照时站在', '的中间，完成任务',
    '恭喜你，你是练习生里的', '恭喜你', '你是练习生里的', '练习生里的', '肩负', '任务',
    '写字笔', '爱心锁', '请合作在锁上写下属于你俩的爱心标记', '必须完成格式如', '双方首字母大写', '其他可自行创作',
    '完成后请将锁置于', '视野暴露处', '坚持到吃完饭前未被人发现', '中途若被发现', '若晚饭后被发现', '卧底双方不加分',
    '其余玩家根据首字母线索名称检举可', '其余玩家', '首字母线索', '线索名称', '检举可', '其他玩家', '根据首字母',
    '秘密完成', '相应加分', '低调行事', '被抓包', '奖励可能归', '举报者', '举报', '被发现', '发现',
    '爱心', '印章', '手腕', '合照', '客厅', '视野', '暴露', '坚持', '活动', '结束', '中途', '晚饭', '晚饭后',
    '线索', '首字母', '标记', '自己', '需要', '需要秘密', '秘密', '相应', '被抓', '奖励', '可能', '归举报者',
    '双方', '合作', '各自', '即可', '悄悄', '配合', '悄悄配合', '没有', '还没', '暂时', '学习', '努力', '持续', '成长',
    '新人', '固定', '定位', '摸索', '适合', '风格', '一直', '板块', '其他', '自行', '创作', '格式', '大写', '名称',
    '检举', '根据', '其余', '不加', '不加分', '写下', '写完', '属于', '你俩', '一个', '完整', '藏到', '容易', '察觉',
    '地方', '如果', '一位', '这些', '那些', '什么', '怎么', '为什么', '可以', '没有', '已经', '正在', '一起', '大家',
    '全部', '所有', '玩家', '主持人', '时间', '地方', '东西', '手机', '拍照', '照片', '合影', '游戏', '队伍', '小游戏',
    '加分', '扣分', '分数', '积分', '号码', '角色', '身份', '卧底', '普通角色', '隐藏身份', '恋爱咖', '皇族', '海王',
    '练习生', '队长', '主舞', '主唱', '领唱', '门面', '氛围担当', '全能', 'ACE', '演技', '表情担当', '说唱', '舞蹈',
    '统筹排练', '安排分工', '带领团队配合舞台', '把控整体节奏', '舞蹈功底扎实', '动作标准有力', '负责带领大家抠舞蹈细节',
    '说唱气场强', '咬字清晰', '舞台上负责输出', '说唱段落', '音色突出', '高音稳定', '是整首歌最核心的人声', '音色柔和适配和声',
    '衔接段落', '丰富歌曲层次', '镜头感出众', '外形亮眼', '面对镜头表现力抓人', '活泼放得开', '带动现场气氛', '综艺感很强',
    '唱跳都稳定均衡', '哪里缺人就可以补哪里', '表情管理细腻', '擅长用神态传递舞台情绪', '刚入社不久的新人',
    '暂时还没有固定定位', '还在摸索适合自己的风格', '一直在努力学习各个板块', '持续成长',
    '请', '在', '上', '下', '的', '了', '和', '与', '等', '各', '人', '就', '都', '不', '要', '把', '给', '让', '用',
    '做', '说', '问', '找', '带', '拿', '放', '站', '坐', '藏', '盖', '拼', '写', '看', '到', '前', '后', '时', '能',
    '可以', '需要', '自己', '一起', '时候', '以后', '之前', '之后', '里面', '外面', '上面', '下面', '这边', '那边',
    '注意', '小心', '不要', '不能', '不会', '不是', '就是', '还是', '或者', '但是', '因为', '所以', '如果', '然后',
    '同时', '最后', '首先', '接着', '完成', '开始', '发现', '看到', '找到', '拿到', '放到', '站在', '坐在', '藏在',
    '说话', '告诉', '提醒', '回答', '选择', '决定', '帮忙', '帮助', '参加', '参与', '进行', '准备', '检查', '确认'
  ];
  /* 去重、忽略单字（单字替换对 UTF-16 长度无收益） */
  var seen = {};
  var words = [];
  DICT.forEach(function (w) {
    if (typeof w !== 'string' || w.length < 2 || seen[w]) return;
    seen[w] = true;
    words.push(w);
  });
  words.sort(function (a, b) { return b.length - a.length; });
  var tokenOf = {};
  for (var i = 0; i < words.length; i++) tokenOf[words[i]] = String.fromCharCode(0xE000 + i);
  var tokenBase = 0xE000;
  var tokenMax = tokenBase + words.length;
  var byCode = {};
  for (i = 0; i < words.length; i++) byCode[tokenBase + i] = words[i];
  function encodeText(s) {
    s = String(s == null ? '' : s);
    var out = '', i = 0;
    while (i < s.length) {
      var matched = '';
      for (var wi = 0; wi < words.length; wi++) {
        var w = words[wi];
        if (w.length > s.length - i) continue;
        if (s.substr(i, w.length) === w) { matched = w; break; }
      }
      if (matched) { out += tokenOf[matched]; i += matched.length; }
      else { out += s.charAt(i); i++; }
    }
    return out;
  }
  function decodeText(s) {
    s = String(s == null ? '' : s);
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var cp = s.charCodeAt(i);
      out += (cp >= tokenBase && cp < tokenMax) ? byCode[cp] : s.charAt(i);
    }
    return out;
  }
  function encodeDeep(v) {
    if (typeof v === 'string') return encodeText(v);
    if (Array.isArray(v)) return v.map(encodeDeep);
    if (v && typeof v === 'object') {
      var o = {};
      Object.keys(v).forEach(function (k) { o[k] = encodeDeep(v[k]); });
      return o;
    }
    return v;
  }
  function decodeDeep(v) {
    if (typeof v === 'string') return decodeText(v);
    if (Array.isArray(v)) return v.map(decodeDeep);
    if (v && typeof v === 'object') {
      var o = {};
      Object.keys(v).forEach(function (k) { o[k] = decodeDeep(v[k]); });
      return o;
    }
    return v;
  }
  return { encodeText: encodeText, decodeText: decodeText, encodeDeep: encodeDeep, decodeDeep: decodeDeep, size: words.length };
});
