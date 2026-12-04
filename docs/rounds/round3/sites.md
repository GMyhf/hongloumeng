# 第 3 轮 · sites 代理报告（各景区 + 建筑库 arch-cn）

归属：`src/modules/{gate,xingqin,yihong,xiaoxiang,qiushuang,hengwu,daoxiang,ouxiang,longcui}.js`、对应 `src/sites/<景区>/`、
`src/arch-cn/*`（本轮无 arch 代理；没有碰 painted.js 等 night 代理的部分）。没有改共享文件（layout / shots / common / looks）。
渲染：`out/jpg/r3-sites/`（`base/` 开工前基线，`a/` 改后全世界，`final/` 收尾全世界；其余为单模块 / only= 核对图）。

## 做了什么

1. **正门"不施朱粉"**（第十七回"门栏窗槅皆是细雕新鲜花样，并无朱粉涂饰"）——`src/sites/gate/zhengmen.js`
   - `fillBay` 自建的门窗 Kit 先调 `joineryColors(fk, { lattice: 'wood', woodColor: 'wood' }, 'plain')`：棂心换 `painted:lf-wood-paper`，
     槛框、实榻门换本色木。镜头 1 正门中柱缝上的槅扇、槛窗不再有朱红边框（`final/shot1.jpg`）。
2. **藕香榭对联**——`src/sites/ouxiang/ouxiangxie.js`
   - 删掉第 1 轮自绘的抱柱对子（`coupletMaterial` 不再引用，mats.js 里的函数保留），改推两个 `slots.plaque`：
     `{ kind:'couplet', vertical:true, wrapR: 檐柱半径 0.155, size:[0.3, 2.1], style:'pearl' }`，柱轴在前檐明间两柱 (±1.8, D/2)，
     联心离地 1.55 m。上联"芙蓉影破归兰桨"在面对者右手（榭局部 +x），下联"菱藕香深写竹桥"在左手。镜头 8 已由 props 画成黑漆嵌蚌白字。
3. **游廊廊下灯位**
   - `buildCorridor` 新增 `lanterns`（每几间一盏，默认 3）/ `lanternKind`，灯位写在 `userData.slots.lantern`（该间正中廊中线，吊钩 = 檩上皮，
     `pos.y = 吊钩 − 0.55`，同殿堂檐下灯位约定），由调用者发布。
   - 已发布：怡红院抄手廊、潇湘馆游廊、秋爽斋游廊、蘅芜苑游廊、紫菱洲临水廊（每 2 间）、藕香榭三道曲廊、滴翠亭游廊（kind 'horn'）；
     省亲别墅东西抄手廊（kind 'palace'，行宫宫灯）。复道不挂。全世界羊角灯 40 → 94 盏，宫灯 12 → 30 盏。
   - **镜头 13**（凹晶一带没有游廊）：`longcui/util.js` 新增 `lanternPole`（竹竿 + 挑出横竹 + 斜撑，端头推 kind 'horn' 灯位）。
     凹晶溪馆台前两角各一根（灯挑向池面）、沿池竹栏内侧每约 7 m 一根（共 5 根），加上馆前檐两角的羊角灯；
     月夜近看见 `n13c/shot13.jpg`，成片见 `final/shot13.jpg`。
4. **建筑库**（API.md 末节"大观园第 3 轮"、READY 已追加）
   - `buildTower({ balconyGap })`：平坐栏杆开口 `{ side, width, at, level }`（可数组）。栏杆按开口切成开放折线，两端出望柱（`railRuns`）。
     省亲别墅：大观楼二层两山、缀锦阁 / 含芳阁朝内一山各开 3.1 m，东西复道首末端改为直抵平坐外沿（原退到栏杆外 0.55 m），
     廊面与二层楼面同高，真正接上阳台（`xq_v3b.jpg`）。
   - `platform.material: 'tiger' | 'mud'`（parts.js `rusticPlatform`，buildHall / buildTower / ARCH.platform 通用）：
     'tiger' = 虎皮石台帮 + 青石阶条；'mud' = 毛石台帮 + 夯土台面 + 毛石踏步，`platform.yWorld` 给返潮带。
     稻香村三座茅屋、芦雪庵三座茅屋改用 `platform: { height, material: 'mud', ... }` + `platformExtra`，不再外挂 `earthPlatform`
     （farm.js 的函数保留未删）；芦雪庵山墙、后檐竹牖随建筑原点下移补了 +台高。
   - 门楼（`buildGate type 'menlou'`）正脊两端加蝎子尾（三节逐节加陡的翘尾，`ridgeTail:false` 关；远景不出）。暖香坞两座门楼自动带上。
5. **怡红院蔷薇架**：第 2 轮已是 `horizontal:true, flower:'rose'`（`court.js pergola`，位置与 flora 报告一致），本轮核对无需改动。
6. **凹晶溪馆接低平台**——`src/sites/longcui/aojing.js`
   - 读 `layout.PLATEAUS` 中名含"凹晶"的平台：有则台面 = 平台顶 + 0.12（夹在 1.3–2.0 m），挡土台随之降为贴水的低台；
     没有则退回第 2 轮做法（台面 2.2 m）。`reg.aojing.onPlateau` 标明是否接上。
   - terrain-water 本轮已加 `{ name: '凹晶馆台', top: 1.5 }`：收尾构建日志为"凹晶台面 1.6/1.6 m"（原 2.2），馆后半落在平台上与地面齐平，
     前沿块石台帮直落池中、只高出水面约 1.6 m；凸碧—凹晶蹬道随之变为 72 级（`n13d/shot13.jpg` 近看，`final/shot13.jpg` 成片）。
7. **栊翠庵（镜头 12）**——`src/sites/longcui/an.js`
   - 殿前对柏压矮 7.0/6.6 → 5.2/5.0 m，不再挡正殿前檐与中间几株梅。
   - 前院西侧五株梅东移 1.4–2 m（原位贴着西耳房前檐，从西南高处看被耳房屋面挡去半截）；梅仍是 14 株（前院 10、后院 4），全在院内可见处。
   - 西墙外南端的松 (−22.5, 14) 北移到 (−24, −4)，不再挡左下的西南墙角。
   - 墙内除梅与对柏外没有我的配景树；墙内东南角也只有梅。镜头 12 里另外两株大柏（画面左右前景）是 vegetation 的散布树，不是 sites 挂点。
8. **顺手修**
   - 藕香榭南曲廊与小岛：第二段廊头往岛内收 1.3 m，廊基不再探出驳岸悬在水上；岛上竹栏按 0.5 m 加密后、凡落在两道廊基
     （中线 ±1.75 m）之内的点断开，栏杆收口正好贴着廊基两侧（原来廊口两侧各空出 2 m 多）。岛上垂柳随之让开 1.2 m。
     南岸俯看见 `ox_v3b.jpg`；镜头 8 构图不变，岛后多露出一点廊头山花（`final/shot8.jpg`）。
   - 稻香村稻畦：两片畦块改为规整格网（篱外 7.4×6.0、村东 6.7×5.4，田埂统一 0.5–0.6 m，偏转 ±0.8° 以内），
     随机数照常取用以保持其后林带、点景树的序列不变。0.3 m 碎缝消失（`dx6/shot6.jpg` 俯看）。

## 接口

- `ARCH.buildCorridor(pts, { lanterns: 3, lanternKind: 'horn' })` → `g.userData.slots.lantern`；调用者 `ARCH.publishSlots(engine, g)` 发布
  （`S.corridor` 返回的 g 同样适用）。
- `ARCH.buildTower({ balconyGap: { side, width, at, level } | [...] })`。
- `platform: { material: 'tiger' | 'mud', yWorld }`（buildHall / buildTower / ARCH.platform）。
- `buildGate({ type: 'menlou', ridgeTail: false })` 可关蝎子尾。
- `longcui/util.js lanternPole(X, engine, [x, 地面y, z], 罗盘角, { height, arm, kind, tag, site })`：挑灯竹竿 + 灯位。
- 灯位 tag：`'凹晶溪馆挑灯'`、`'凹晶池岸挑灯'`（site 'aojing'）；游廊灯位 tag = 廊的 group 名（如 '藕香榭曲廊'、'怡红院-corridor'）。
- 藕香榭对联挂点：tag `'藕香榭对联'`，site 'ouxiang'，`style:'pearl'`。
- `registry.longcui.aojing`：新增 `lanternPoles`（挑灯竿数）、`onPlateau`（是否落在 terrain-water 的凹晶平台上）。
- 测试视角：`--test ouxiang --view 2`（南岸俯看曲廊小岛）、`--view 3`（岛西廊头近看）；`--test xingqin --view 3`（东复道接大观楼平坐）。

## 构建耗时与三角形

全世界 preview（镜头 1、3、7、8、12、13，不加 only）：`a/` 一次 world built 5.9 s；收尾 `final/` 一次 13.1 s——多出的约 8 s 是 rockery 的
叠石 range 本轮未烘焙（日志 `rock ranges … 7945 ms`，terrain-water 的改动），与 sites 无关。两次都无报错、无警告。

| 模块 | 三角形 | 耗时 |
|---|---|---|
| gate（园墙 + 正门） | 65 k + 40 k | 56 ms |
| xingqin | 810 k | 290 ms |
| yihong | 381 k | 159 ms |
| xiaoxiang | 61 k | 48 ms |
| qiushuang | 116 k | 50 ms |
| hengwu | 122 k | 61 ms |
| daoxiang | 28 k | 15 ms |
| ouxiang | 353 k + 竹木 15 k + 菱荇 4 k | 163 ms |
| longcui | 241 k（含竹栏、挑灯竿 8.7 k） | 117 ms |

- 本轮几何增减都很小：藕香榭删去自绘对子（−0.3 k）、门楼蝎子尾每座约 +70、挑灯竿 7 根约 +1 k、平坐栏杆开口略减；
  村居台基从外挂改为 arch-cn 内建，三角形基本不变。
- 新增灯位使 props 实例化灯笼 72 → 144 盏（preview 下 props 构建 345 ms，含其他代理本轮新增陈设）。

## 给其他代理或下一轮的请求

- **terrain-water**：凹晶馆台已接上。若下一轮还想让馆更贴水，可以再降平台，或者告诉我，把台前的块石面改成贴水的条石驳岸。
  另：收尾构建 rockery 的 range 烘焙失效（约 8 s），请重烘。
- **flora**：栊翠庵梅挂点仍带 `bloom:'red'`、`species:'plum'`；`registry.longcui.plum.bloom` 仍是 URL 构建期开关（第 2 轮遗留），
  按镜头开花请以 flora 自己的 onShot 为准，不必读这个字段。收尾 `final/shot12.jpg` 中梅已按镜头开花，前院十株读得出，红墙、山门、殿宇清楚。
  画面右侧墙外另有几株开花的梅不是 sites 的挂点（应是 vegetation 散布的 plum），是否保留请 flora / director 定。
- **props / night**：游廊灯位多了一倍（羊角灯 94、宫灯 30），月夜点亮时如嫌太密，可在 props 侧按镜头距离只点亮近处的；
  或告诉我把 `lanterns` 从 3 间改为 4 间。挑灯竿的灯挂点 y = 横竹端头 − 0.59。
- **director**：镜头 12 左右前景两株大柏是 vegetation 的散布树（不是 sites 挂点），左边那株压在西南墙角上，如要露出墙角请在 scatter 侧让开。
- **perf**：本轮 sites 侧没有显著增量；省亲别墅仍是 810 k（大观楼 185 k 为大头）。

## 已知问题

- 藕香榭南曲廊第二段廊头在镜头 8 里从垂柳后露出一角山花（原来藏在岛后）；不影响构图，若嫌抢眼可把廊头再朝西南挪 1 m。
- 门楼蝎子尾是三节方块拼出的折线，近看（< 5 m）有棱角，镜头里的距离读成翘尾没问题。
- `balconyGap` 只处理矩形楼阁（buildTower）；多边形楼阁（buildPolyTower）的平坐栏杆暂不支持开口。
- 游廊灯位挂在檩上皮高度的廊中线上，卷棚顶下实际望板更高，吊杆顶端与望板之间有约 0.3 m 空当，镜头距离下看不出。
