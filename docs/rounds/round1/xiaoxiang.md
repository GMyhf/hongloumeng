# 第 1 轮 · xiaoxiang（潇湘馆、秋爽斋）

## 做了什么
- **潇湘馆**（`src/modules/xiaoxiang.js` 组织，内容在 `src/sites/xiaoxiang/index.js`、`brook.js`），依据第十七、二十六、三十五回：
  - 一带粉垣 42 × 38 m，南墙正中垂花门；南墙、东墙开圆形/方形漏窗。
  - 正房"小小三间，一明两暗"：卷棚硬山灰瓦、绿柱绿槅扇、苏式彩画，匾挂檐外（`plaque:'outer'`），挂点文字"有凤来仪"。
  - "入门便是曲折游廊"：沿西侧五折游廊从院门折到正房西山（绿柱、步步锦挂落）。
  - "阶下石子漫成甬路"：院门 → 阶下略曲的卵石甬路（宽 1.5 m）+ 一条通往东侧竹下的小径。
  - 后院：正房后一道隔墙（西段月洞门），大株梨花两株（pear，9.5 m / 7.5 m）兼芭蕉 6 丛（banana），"两间小小退步"
    （arch-cn 无法出偶数开间，用两座单开间小屋并排代替），退步前一小片方砖地。
  - 引泉小石沟（`brook.js`）：后墙外泉眼山石 → 墙下"忽开一隙"→ 后院东侧南流 → 穿隔墙 → 缘正房东山 → 绕阶前 →
    前院竹下盘旋 → 南墙东段墙下流出。71 m，Catmull-Rom 平滑；卵石沟底 + 两侧 307 块大小高低各异的乱石沟帮 +
    细长条水面（water 的 `createPoolWater`，墨绿浅水，`reflect:false`；无 water 模块时退回简单深色水面）；
    与甬路相交处自动架 2 块青石板；穿墙处做低矮水洞（暗色洞口 + 青石过梁与立石，墙身不开缺口）。
  - 千百竿翠竹：160 个 bamboo 挂点分片布置（前院东 / 前院西 / 游廊外西墙下 / 正房两侧 / 后院边角 / 院外北、西成片作背景、
    东墙外北段、南墙外两角），避开甬路、沟、游廊、阶前、院门，留三处林间空地；近镜头的前院东片矮（0.78–1.0），院外背景高（1.15–1.45），
    正房屋面从竹梢间露出。整个台地 `S.clear()` 登记为 court：随机散布与"墙根竹丛"不再进来，vegetation 也不再把挂点扩成 3–6 丛，
    竹的疏密完全由本模块控制（阶段 0 的问题是竹子盖满整个院子）。
  - 挂点：鹦鹉架 `slots.parrot` ×2（正房前廊东次间檐下 kind 'stand'、游廊上 kind 'cage'）；
    沟边蕨草 `slots.herb`（kind 'fern'，沿沟每隔约 3.6 m 一处，共 ~20 处）；藤萝 `slots.vine` ×3（host 'wall'，泉眼两侧后墙、月洞门边）；
    山石 `slots.rock` ×2（泉眼 peak、出水口 flat）。
- **秋爽斋**（`src/modules/qiushuang.js` 组织，内容在 `src/sites/qiushuang/index.js`），依据第三十七、四十回：
  - 粉墙 46 × 40 m，南墙垂花门，东墙月洞门与漏窗。
  - 前厅"晓翠堂"：三间卷棚歇山，前后槅扇可穿行（前后踏跺），绿柱；匾"晓翠堂"。
  - 正房"秋爽斋"：三间面阔大（4.8 + 2×4.4 m）、进深 7.6 m、歇山灰瓦朱柱，"三间屋子并不曾隔断"（arch-cn 不出室内隔断）；匾"秋爽斋"。
  - 两侧抄手游廊连接晓翠堂后檐与秋爽斋两山，围出内院；内院十字甬路、阶前月台。
  - 梧桐 5 株（内院一对，东株让开镜头 9 看正房的视线；前院一株、院东院西草地各一株），芭蕉 11 丛（"蕉下客"），山石 2 块，
    晓翠堂前花畦 `slots.field` ×2（kind 'flower'）。院内整体 `S.clear()`，随机植被不进院——比潇湘馆开敞、阔朗。
- 迭代渲染：`out/jpg/xiaoxiang/it1..it3`、近景 `close2.jpg`（沿甬路看正房、石板、石沟）、全世界 `final/shot4.jpg`、`final/shot9.jpg`。

## 接口（给其他代理用的）
- `src/sites/xiaoxiang/brook.js`：`buildBrook(engine, S, ctrl, o)` —— 院内小石沟，可复用（凹晶溪馆、稻香村等院内细流）。
  `ctrl` 局部控制点；`o.hw` 半宽（默认 0.3）、`o.slabs` 与之相交处架石板的局部折线数组、`o.rng`、`o.tag`（占地 tag，默认 'brook'）。
  返回 `{ pts（世界 [x,z]）, crossings, water: Promise<Object3D>, len, stones, level }`；调用方 `await water` 后 `engine.add`。
  沟走地面上（不下挖地形），水面在地面上 ~0.08 m。
- 挂点：`slots.parrot`（`{pos, facing, size, tag:'parrot', kind:'stand'|'cage'}`，给 props 做鹦鹉架/鸟笼）；
  `slots.herb`（kind 'fern'）、`slots.vine`（host 'wall'）、`slots.field`（kind 'flower'）按本轮统一约定；
  `slots.plaque` 文字"有凤来仪"、"秋爽斋"、"晓翠堂"。
- 占地 tag：甬路 'path'，石沟 'brook'，台地 'court'。

## 构建耗时与三角形
| 模块 | preview（detail 0.5） | high（detail 1.0） |
|---|---|---|
| xiaoxiang | 63 k 三角形，38–80 ms | 118 k，96 ms |
| qiushuang | 116 k 三角形，47–63 ms | 222 k，98 ms |
竹 160 丛（每挂点一丛，阶段 0 是 18 个挂点 × 扩 3–6 丛 + 院内随机竹，镜头 4 里共 426 丛）——vegetation 总实例与三角形反而下降。
全世界 preview（镜头 4、9）：构建 8.3 s，10.9 M 三角形，1513 draw call（含其他代理本轮的改动）。

## 给其他代理或下一轮的请求
- **flora / vegetation**：`scatter.js` 的 `COURT_W['潇湘馆']` 里 `peach: 8` 现在用不到（台地已 clear），若以后放开请改成 pear/banana；
  竹的树形近看是叶团状，ref4 里是秆高叶疏、能看到成排竹竿——希望竹子下部 40% 只见秆、叶簇集中在上部，远看能读出"竿"。
- **flora**：本轮全世界渲染里 flora 报 `ReferenceError: gardenSlots is not defined`（不是本模块引起）；修好后请确认
  `slots.herb`（fern，沿潇湘馆石沟）、`slots.vine`（后墙）、`slots.field`（秋爽斋花畦）被消费。
- **props**：消费 `slots.parrot`（鹦鹉架 / 鸟笼），潇湘馆"有凤来仪"、秋爽斋、晓翠堂匾额文字已写进 plaque 挂点。
- **arch**：buildHall 支持偶数开间（"两间小小退步"）；`doors.front:'mixed'` 在三开间时全部出槅扇门，希望能指定"明间门、次间窗"
  （"一明两暗"）；窗可选糊纱色（潇湘馆霞影纱"软烟罗"，银红）。
- **terrain-water**：如有余力，heightfield 可沿 `engine.registry` 提供的折线下挖 0.2 m 浅沟（潇湘馆石沟现在架在地面上，近看沟帮偏高）。
- **director**：镜头 4、9 的新机位效果好（粉垣在下、屋顶从竹梢露出；秋爽斋晓翠堂居中、左后省亲别墅黄瓦）。镜头 9 秋爽斋正房被前厅
  挡住下半，如要多露正房可把机位再抬高 3–4 m。

## 已知问题
- 石沟不下挖地形，沟帮与水面都在地面之上；远看是一道石砌细沟，近看（< 10 m）会显得沟浅。
- "两间小小退步"用两座单开间小屋并排；正房三开间全为槅扇门（不是"一明两暗"的门窗区分）。
- 镜头 4 里正房只露出屋面与前檐上半，甬路、石沟大部分被竹遮住（符合"千百竿翠竹遮映"，近景 close2 可看到）。
- 秋爽斋室内大案、法帖、汝窑花囊等陈设未做（镜头看不到）。
