/* ============================================================
   人物 QUIZ 内置题库（看图猜人名 · 完整画面雪碧图版）
   - 只给人物图片，不给文字线索；答案在「揭晓名字」时显示
   - 题库：华语港台/内地实力派、年轻艺人、外国明星、日韩艺人、动漫卡通
   - 图片来自 Wikimedia Commons / Fandom / AniList（仅用于本次内部派对游戏）
   - 所有题目合并为一张雪碧图 assets/celeb/sprite.webp（每格等比完整缩放、不裁剪，一次请求）
   ============================================================ */
window.CELEB_SPRITE = { url: 'assets/celeb/sprite.webp', cols: 7, rows: 6, tile: 320 };
window.CELEB_SEED = [
  { answer: '吴孟达', sprite: 0 },
  { answer: '苑琼丹', sprite: 1 },
  { answer: '叶童', sprite: 2 },
  { answer: '张敏', sprite: 3 },
  { answer: '邱淑贞', sprite: 4 },
  { answer: '关之琳', sprite: 5 },
  { answer: '蔡少芬', sprite: 6 },
  { answer: '倪大红', sprite: 7 },
  { answer: '王刚', sprite: 8 },
  { answer: '张国立', sprite: 9 },
  { answer: '张卫健', sprite: 10 },
  { answer: '王琳凯（小鬼）', sprite: 11 },
  { answer: '毕雯珺', sprite: 12 },
  { answer: '陆柯燃', sprite: 13 },
  { answer: '姜贞羽', sprite: 14 },
  { answer: '邢菲', sprite: 15 },
  { answer: '庄达菲', sprite: 16 },
  { answer: '提莫西·查拉梅（甜茶）', sprite: 17 },
  { answer: '斯嘉丽·约翰逊（寡姐）', sprite: 18 },
  { answer: '艾玛·沃森（赫敏）', sprite: 19 },
  { answer: '艾玛·斯通（石头姐）', sprite: 20 },
  { answer: '汤姆·赫兰德（荷兰弟）', sprite: 21 },
  { answer: '莱昂纳多·迪卡普里奥（小李子）', sprite: 22 },
  { answer: '盖尔·加朵（神奇女侠）', sprite: 23 },
  { answer: '石原里美', sprite: 24 },
  { answer: '桥本环奈', sprite: 25 },
  { answer: '米津玄师', sprite: 26 },
  { answer: '孔刘（鬼怪）', sprite: 27 },
  { answer: '宋智孝', sprite: 28 },
  { answer: '泫雅', sprite: 29 },
  { answer: '远山和叶', sprite: 30 },
  { answer: '吉田步美', sprite: 31 },
  { answer: '赤井秀一', sprite: 32 },
  { answer: '安室透', sprite: 33 },
  { answer: '白马探', sprite: 34 },
  { answer: '木之本桃矢', sprite: 35 },
  { answer: '月城雪兔', sprite: 36 },
  { answer: '野原美伢', sprite: 37 },
  { answer: '风间澈', sprite: 38 },
  { answer: '樱田妮妮', sprite: 39 },
  { answer: '小美人鱼爱丽儿', sprite: 40 }
];
