# 免费免版权素材来源与协议说明（CREDITS）

本项目所有视觉图标与装饰素材均已**本地化保存至 `assets/` 目录**，不依赖不稳定的第三方图片热链，可直接静态部署至 GitHub Pages。

## 1. 复古波普桌游主题（`pop`）图标套装
- **存放路径**：`assets/icons/pop/`（共 12 个 SVG：`cake.svg`、`logo.svg`、`quiz.svg`、`puzzle.svg`、`speeddraw.svg`、`players.svg`、`leaderboard.svg`、`crown.svg`、`star.svg`、`popper.svg`、`mic.svg`、`gift.svg`、`balloon.svg`、`ticket.svg`）
- **素材来源**：[OpenMoji](https://openmoji.org/)（通过开源图标网关 [Iconify API](https://api.iconify.design/) `openmoji:*` 获取原始 SVG 路径）
- **开源协议**：CC BY-SA 4.0（Creative Commons Attribution-ShareAlike 4.0 International）
- **适配调整**：保留 OpenMoji 统一粗描边卡通轮廓，将描边与色块微调至 `pop` 主题深可可 `#231942` 与高饱和桌游配色，以实现全套风格统一。

## 2. 暗夜游乐园 · 霓虹演播厅主题（`neon`）图标套装
- **存放路径**：`assets/icons/neon/`（共 12 个 SVG：`cake.svg`、`logo.svg`、`quiz.svg`、`puzzle.svg`、`speeddraw.svg`、`players.svg`、`leaderboard.svg`、`crown.svg`、`star.svg`、`popper.svg`、`mic.svg`、`gift.svg`、`ticket.svg`）
- **素材来源**：[Lucide Icons](https://lucide.dev/)（通过 [Iconify API](https://api.iconify.design/) `lucide:*` 获取）
- **开源协议**：ISC License（免版权免费商用/修改）
- **适配调整**：使用 `stroke="currentColor"`，由 CSS 变量动态控制霓虹荧光色与外发光投影。

## 3. 温馨法式烘焙 · 生日手账本主题（`bakery`）图标套装
- **存放路径**：`assets/icons/bakery/`（共 11 个 SVG：`cake.svg`、`logo.svg`、`quiz.svg`、`puzzle.svg`、`speeddraw.svg`、`players.svg`、`leaderboard.svg`、`crown.svg`、`star.svg`、`popper.svg`、`gift.svg`、`balloon.svg`、`ticket.svg`）
- **素材来源**：[Phosphor Icons (Duotone)](https://phosphoricons.com/)（通过 [Iconify API](https://api.iconify.design/) `ph:*-duotone` 获取）
- **开源协议**：MIT License（免版权免费商用/修改）
- **适配调整**：采用双色 Duotone 层叠风格与 `fill="currentColor"`，结合贴纸圆底徽章形成柔和手账贴纸质感。

## 4. 通用功能控制图标（`ui`）
- **存放路径**：`assets/icons/ui/`（共 12 个 SVG：`volume-on.svg`、`volume-off.svg`、`focus.svg`、`grid.svg`、`eye.svg`、`eye-off.svg`、`play.svg`、`pause.svg`、`reset.svg`、`shuffle.svg`、`help.svg`、`lock.svg`、`check.svg`、`grip.svg`）
- **素材来源**：[Lucide Icons](https://lucide.dev/)（通过 [Iconify API](https://api.iconify.design/) `lucide:*` 获取）
- **开源协议**：ISC License

## 5. 主题专属装饰矢量图（原创 SVG）
- **存放路径**：`assets/themes/`
  - `pop-bunting.svg`：波普主题复古三角彩旗横幅（原创 SVG，CC0）
  - `bakery-lace.svg`：烘焙手账主题波浪蕾丝糖粒花边（原创 SVG，CC0）
  - `bakery-cake.svg`：烘焙手账主题手绘感双层奶油草莓生日蛋糕（原创 SVG，CC0）
  - `neon-ring.svg`：暗夜霓虹主题星环装饰徽章（原创 SVG，CC0）

## 6. 字体与音效
- **展示字体**：可选加载 [Google Fonts](https://fonts.google.com/) 免费开源字体（`ZCOOL KuaiLe`、`ZCOOL QingKe HuangYou`、`Noto Sans SC`，SIL Open Font License 1.1），并配置完整的本地中文字体兜底，离线或弱网时依然正常显示。
- **现场短音效**：采用原生 Web Audio API 实时合成清脆短音效（叮咚、揭晓和弦、倒计时滴答、扭蛋滚落、拼图吸附咔哒、通关欢呼），零外部音频依赖、零加载延迟。

## 4. 人物 QUIZ 人物图片（`assets/celeb/`）
- **数量**：42 张人物/角色图片，分别保存在 `assets/celeb/c01.webp` ~ `c42.webp`（最长边 ≤900px、WebP、等比不裁剪），页面后台预加载全部图片；`c42.webp` 为田柾国（Jungkook），来源：Wikimedia Commons《Jungkook for Dispatch "Boy With Luv" MV behind the scene shooting, 15 March 2019 07 (cropped)》，CC BY 3.0。
- **素材来源**：[Wikimedia Commons](https://commons.wikimedia.org/)（通过中文维基百科页面主图接口获取，均为公开人物公开活动照片）
- **使用说明**：仅用于本站内部团建派对的「看图猜人名」娱乐问答；图片版权/授权归各原作者，具体授权以 Wikimedia Commons 对应文件页标注为准。如不希望某张照片被使用，可在「人物 QUIZ → ⚙ 配置题目」中删除/替换。


## 5. 人物 QUIZ 题库（2026-12 更新版）
- **题库内容**：42 题，含华语港台/内地实力派、年轻艺人、外国明星、日韩艺人、动漫卡通角色（角色图来自 Fandom / AniList；真人照片来自 Wikimedia Commons 与公开百科图）。
- **展示方式**：42 张独立 WebP（`assets/celeb/c01.webp` ~ `c42.webp`），**每张图等比完整缩放（contain）不裁剪**，页面后台预加载全部题库。
- **使用说明**：仅用于本站内部团建派对娱乐，图片版权/授权归各原作者；如不希望某张图被使用，可在「人物 QUIZ → ⚙ 配置题目」中删除/替换。


## 6. 人物 QUIZ 高清原比例版（2026-12）
- 42 张人物/角色图片各自独立保存为 `assets/celeb/c01.webp` ~ `c42.webp`（最长边 ≤900px、WebP、等比不裁剪）。
- 页面在后台一次性预加载全部图片，加载后切换题目瞬时显示；题面固定高度 480px（窄屏 340px），图片等比完整显示（contain），切换题目时模块高度不跳动。
- 真人照片来源：Wikimedia Commons（高清）/ 百度图片（部分内地艺人）；动漫角色图来源：Fandom / AniList。仅用于本次内部派对娱乐。

## 7. 展示字体（自托管）
- 站酷快乐体 ZCOOL KuaiLe（波普主题标题/装饰字体）与站酷庆科黄油体 ZCOOL QingKe HuangYou（霓虹主题标题字体），均采用 SIL Open Font License 1.1。
- 文件取自 Fontsource（`@fontsource/zcool-kuaile`、`@fontsource/zcool-qingke-huangyou`），存于 `assets/fonts/`，通过 CSS `@font-face` 本地加载，避免外网字体服务不可达时字体丢失。
- 正文字体 Noto Sans SC（500/700/900，SIL Open Font License 1.1）同样取自 Fontsource 并自托管于 `assets/fonts/`；页面不再依赖 Google Fonts 在线加载。

## 8. 工具库
- `js/lz-string.min.js`：lz-string（压缩角色卡片链接载荷），MIT License。
