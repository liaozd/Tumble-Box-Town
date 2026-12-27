# Tumble-Box-Town

点心拼盒解谜小游戏《不碎点心铺》（Tumble Box Town）：每单给定一个盒子和一份点心清单，全部放进盒子并正好填满才算完成。第一个可玩版本已实现，是一个零依赖的单文件 H5，当前美术为占位。

## 游戏（`game/`、`test/`、`tools/`、`build.js`）

```bash
node --test                 # 全部自动化测试
node build.js               # 生成单文件 dist/tumble-box-town.html
node build.js --check       # 校验产物与源码是否一致
node tools/levels-report.js # 每单摆法数量与死局判定耗时
```

- 无需安装任何依赖，只要 Node 18 以上。运行时零依赖、无网络请求。
- `index.html` 是开发入口，按顺序引用 `game/` 下的脚本；`dist/` 是 `build.js` 的生成物，**不要手改**。改完源码要重新 `node build.js`，否则 `--check` 与测试会失败。
- 分层：`game/core/` 纯逻辑（可在 Node 测试）→ `game/render/` 绘制 → `game/platform/web.js` 浏览器适配层 → `game/app.js` 状态机与主循环。
- **平台隔离**：`game/core/**` 与 `game/render/**` 不得出现 `window`、`document`、`localStorage`、`navigator`、`requestAnimationFrame`，由 `test/boundary.test.js` 守着。平台能力只放在 `game/platform/`，这是之后移植微信 / B 站小游戏的前提。
- **拼块只能旋转、不能翻转**。点心只有九种基本形状（`game/core/shapes.js`）：小方糕 1×1、中方糕 2×2、大方糕 3×3、中圆饼 2×2、大圆饼 3×3、长条 1×2 / 1×3 / 1×4、长方 2×3。圆饼按同尺寸方糕占格（中圆 = 中方糕，大圆 = 大方糕），只是画成整圆、四角垫纸托——用户要求「圆形就当正方形处理」，不要在大圆饼的角上再放小方糕。只有一种朝向的点心转不动，点一下不计返工。
- 脚本不用 ES Module：每个文件挂到全局命名空间 `TBT`，同时在 Node 下导出，以便单文件内联和测试。
- 点心绘制只在 `game/render/art.js`，换正式美术时只改它，保持 `drawPastry` 的签名不变。每块点心画成一条连续的平滑轮廓，不要退回逐格画方块。
- 位图点心：`art.js` 的 `BITMAPS` 登记 type → 图片路径（`game/art/pastries/512/`，按 rot0 朝向出图、透明底、四周留约 12% 安全边），加载在 `game/platform/web.js`，`build.js` 构建时内联成 data URL，dist 仍是单文件。已登记的点心优先画位图，图片没就绪时回退矢量占位，所以新旧混用没问题。新出一款点心图：图放进 `512/`，在 `BITMAPS` 加一行，重跑 `node build.js`。
- 关卡数据在 `game/core/levels.js`，每单存一张字母图作为参考解（`#` 为卡槽）。改动后跑 `node --test`（逐单校验可拼满）和 `node tools/levels-report.js`（看难度）。长条和 1×1 小方糕都是万能补丁，难度要靠 3×3 方糕、2×3 长方互相争位置来制造：中后期单的首步死局率应在 30% 以上。卡槽（`#`）的能力还在，但十单都不使用——盒子里的方块看着像柱子，用户要求取消；小方糕目前也十单都不用。
- 写关卡时字母图与清单要对得上：`test/levels.test.js` 会逐单校验每个字母的形状。求解器现在要求点心总格数等于盒子格数，多一块少一块都判死局。
- `spike.html`、`studio.html` 及其脚本是两套**已暂停**的试验页（自由姿态摆放 / 压边吸附），不参与构建；方向已被否定，去留待定，不要往正式版里接。
- 调试：地址带 `?debug` 时控制台有 `globalThis.__tbt`，`?fps` 显示帧率。
- 设计与规格在 `openspec/`，真机验证清单在 `README.md`。

## 调研资料（`research/`）

## 目录

- `research/daoxiangcun/` — 北京稻香村官网产品快照（2026-12-26 抓取，210 款中排除礼盒后保留 191 款点心/面点），用作游戏内点心的**造型与文案设计参考**。动这块之前先读 `research/daoxiangcun/README_抓取说明.md`。
  - `products.json`（结构化全量数据，程序读取用这个）/ `products.csv`（UTF-8 BOM）/ `稻香村点心目录.md`（人类可读目录）
  - `excluded_giftbox.json` — 被排除的 19 款礼盒；`c*_items.json` — 各分类列表条目
  - `raw/` — 列表页与详情页原始 HTML，可离线重建全部产物
  - `images/` — 513 张产品图，命名 `{产品ID}_{品名}_{序号}.{jpg,png,JPG}`
  - `fetch_dxc.py` — 抓取/解析/下载/导出脚本，仅用 Python 3.8+ 标准库，无需 `pip install`
  - `fetch_images*.log` — 下载日志，可删
  - `material_review.json` — **素材适配人工策展源数据**（`picks` 九形首选 + `recommended` 推荐皮肤），可直接手改
  - `素材生成准备.md` — 九形原型表、AI 出图规范、与 `game/render/art.js` 的位图对接方案；做正式美术前先读
- `research/北京稻香村点心资料_191款_20261226.zip` — 同一资料打包（2026-12-26 初版，未含素材评审列）

`products.json` / CSV / 目录 MD 均为脚本生成物，**不要手改**；抓取内容改脚本或 `CATEGORY_IDS`，素材评级改 `material_review.json`，然后 `python3 fetch_dxc.py --reparse --no-images` 重新生成。CSV 含「素材适配 / 适配棋形 / 评审说明」三列（首选 9 / 推荐 46 / 可选 96 / 不适合 40）。

## 常用命令

```bash
cd research/daoxiangcun
python3 fetch_dxc.py --reparse --no-images   # 离线重建 JSON/CSV/MD（不联网）
python3 fetch_dxc.py --reparse               # 离线重建并校验/补下缺失图片
python3 fetch_dxc.py                         # 重新在线抓取全部分类
```

- 抓取分类在脚本顶部 `CATEGORY_IDS`（现为 `c1, c3, c4, c7, c8, c38`）；礼盒分类 `c21`/`c39` 有意排除，熟食 `c2`、速冻 `c5` 未抓。
- 在线抓取自带请求间隔（约 1 秒/请求）和 1.5 秒递增重试，不要去掉或并发轰炸官网。
- 节令食品随季节上下架，冬季快照里粽子、青团等可能缺失。

## 数据口径

- 主键是 `product_id`；分类字段为 `category_l1`（一级）/ `category_l2`（二级）。
- `价格`、`净含量`、`口味` 大量留空（散装糕点为“计量称重”），属官网本身未填，不是抓取 bug。
- `README` 里的“面包主食 / 主食”15 款是馒头、包子、面条等中式面点，不是点心，游戏选款时通常忽略。
- 素材评级口径：面包主食 28、糖醇糕点 9、糖果 3 标“不适合”；节令月饼与节气款多为“可选”（限定皮肤）；九形首选与推荐是人工对照实物图选定，轮廓按 `game/core/shapes.js` 的 `kind` 归位，不要只按品名判断（如山楂锅盔实为圆饼、枣泥方酥实为长条）。
- 棋子实物适配四条硬门槛（先过门槛再谈造型）：干爽不黏（糖浆/蜜汁/拉丝款出局）、不掉渣不松散（麻花、薄脆出局）、轮廓规整近矩形或圆、不渗油。蜜三刀、奶油味麻花、蜜贡因此降为“仅图鉴”，不做棋子。

## 版权红线

稻香村的名称、图片、文案、包装及“稻香村 / 稻香 / 三禾”商标均归北京稻香村食品有限责任公司所有。`research/` 仅限内部设计参考：

- 不得把官网图片、文案、包装或商标搬进游戏、宣传物料或上架素材。
- 游戏内点心须做**原创造型 + 泛化命名**，只借用品类特征（如“酥皮 + 枣泥 + 花形”），不复制具体产品的名称与外观。
