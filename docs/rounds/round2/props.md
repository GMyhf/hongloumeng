# 第 2 轮 · props（道具与题额）

归属文件：`src/modules/props.js`、`src/props/plaque.js`（改）、`src/props/garden.js`（新）。没有改动其他代理的文件。
渲染：`out/jpg/r2-props/final/shot{3..8}.jpg`（全世界 preview，最终核对），`final_high7.jpg`（high）；
近景：`c1/shot5.jpg`（蘅芜苑对联）、`c1/shot7.jpg`（顾恩思义对联）、`c1/shot4.jpg`（潇湘馆鹦鹉架、羊角灯）、
`c4/shot1.jpg`（翠嶂石刻"曲径通幽"）、`c5/shot7.jpg`（宫门石狮）、`c5/shot3.jpg`（怡红院石桌）、`c4/shot8.jpg`（藕香榭前采莲小舟）、
`c3/shot6.jpg`（荇叶渚两船）、`t1_v9/v11.jpg`、`t2_v10.jpg`（独立测试：陈设一排、对联、竖匾、石刻）。

## 做了什么

### 1. 匾额（全部挂点逐一核对）
全世界 35 块匾 / 联 + 1 处石刻。简报要求的题额全部按原文出现：有凤来仪、秋爽斋、晓翠堂、怡红快绿、蘅芷清芬、杏帘在望
（稻香村酒幌，hengwu 自绘，已在镜头 6 看到）、顾恩思义、天仙宝境、大观楼、缀锦阁、含芳阁、藕香榭、凸碧山庄、凹晶溪馆、
栊翠庵、沁芳、沁芳闸；另有大观园（正门）、滴翠亭、缀锦楼、蓼风轩、暖香坞、芦雪庵、嘉荫堂、穿云 / 度月 ×4。
- 栊翠庵正殿挂点没有文字（原来会从备用名池里取"澹怀堂"之类）：改用第十八回元妃在园中佛寺所题"苦海慈航"。
- 蓝地 / 黑地的选择表从圆明园的殿名换成大观园：省亲别墅一组与正门"大观园"用蓝地云龙斗匾，其余按原规则轮换。
- **石刻"曲径通幽"**（rockery 推的 `kind:'stone'`）：不再画成木匾，改为透明贴花（alphaTest，1 个 draw call）：字口填朱，
  字口左上沿一圈暗影表现阴刻槽壁背光；横写自右向左。翠嶂镜面石实际并不平（挂点前后起伏约 2 m，见"已知问题"），
  所以贴花做成 24×12 的网格，逐点贴着石面（props 把翠嶂网格中落在字面附近的三角形挑出来一次，再逐点求交，约 10 ms）。

### 2. 对联 / 竖写
- `plaque.js` 支持竖写：`vertical:true`，或 `size` 高 > 宽时自动竖写（带斗框的竖匾，测试见 `t2_v10.jpg` 的"天仙宝境"）。
  竖写格在图集里横跨 1–4 格（按板面长宽比），字按板面的实际米制尺寸逐字缩放，贴到板上是方的；标点自动去掉，逗号处留半字空。
- 新挂点类型 **`kind:'couplet'`**：贴柱的弧形抱柱联（`wrapR` = 柱半径，6 段弧板 + 金线边 + 贴金侧沿），无 `wrapR` 时为平板联。
  字体：canvas 回退链 `"Kaiti SC", "STKaiti", "KaiTi", …, "Songti SC", …`（远端 Mac 渲染出来是楷体）。
- 已挂：
  - 蘅芜苑正房明间两檐柱：上联"吟成豆蔻才犹艳"、下联"睡足酴醾梦也香"（第十七回宝玉拟；黑漆金字）。
  - 省亲别墅正殿明间两檐柱：上联"天地启宏慈，赤子苍头同感戴"、下联"古今垂旷典，九州万国被恩荣"
    （第十八回元妃题"顾恩思义"时的对联；蓝地金字）。
  - 上联挂在面对建筑者的右手（坐北朝南时在东），近景核对无误。
  - 这两处景区没有推对联挂点，props 从主殿 `plaque:'outer'` 匾挂点反推明间两檐柱（明间宽 = 2 × 匾宽，柱顶 = 匾顶 + 0.02，
    额枋高、柱径按 arch-cn 的公式；柱高写在 `props.js` 的 `COUPLETS` 表里）。若景区自己推了 `kind:'couplet'`（6 m 内），props 不再重复。
- **藕香榭**的"芙蓉影破归兰桨／菱藕香深写竹桥"仍是 ouxiang 第 1 轮在 `ouxiangxie.js` 里自绘的（那个文件这一轮归 sites，我没动）。
  现在 props 的挂点已能画同样的抱柱联，迁移办法见"给其他代理的请求"。

### 3. 石狮
第 1 轮日志里没有 lion 计数的原因：旧过滤规则只保留"附近 9 m 内有石灯"的狮位，而大观园没有石灯，arch-cn 各殿、正门、宫门的
76 个狮位全被丢掉了。查原著：第十七回正门只写"正门五间……白石台阶，凿成西番草花样"，没有石狮（石狮见第三回宁荣二府的府门）；
省亲别墅是行宫，宫门设石狮合体制。新规则：**只放 tag '宫门' 的一对**（左雄右雌，须弥座），其余（含正门）一概不放；
景区确需石狮可推 `kind:'force'`。镜头 7 中这对狮子在牌坊后面，近景见 `c5/shot7.jpg`。
石狮 SDF 原先每次现场构建约 3 s：已在远端跑 `node tools/bake.mjs props` 烘焙到 `generated/props-lion-*.bin`，props 构建回到约 0.2 s。

### 4. 新陈设（`src/props/garden.js`，全部实例化，三级 LOD）
- **鹦鹉架**（`slots.parrot` kind 'stand'）：挂式（第三十五回"将架摘下来，另挂在月洞窗外的钩上"）——铜钩、吊杆、半圆提梁、
  漆木横杆、两端青花小罐，红嘴绿鹦哥立在杆上。**鸟笼**（kind 'cage'）：圆笼、24 根竹丝收成穹顶、三道箍、漆木底圈、提钩，笼里一只小鹦哥。
  挂点 y 视为吊钩位置。潇湘馆两处都已挂上（`c1/shot4.jpg`）。
- **羊角灯 / 纱灯**：arch-cn 殿堂前檐两角的灯位改为按地点分配：省亲别墅（行宫）仍挂宫灯 12 盏；稻香村、芦雪庵的茅屋不挂；
  其余园居挂羊角灯（蜜黄半透角片、黑漆盖托、红穗）40 盏，怡红院、缀锦楼、蓼风轩、暖香坞一带及少数按名字散列的挂红纱灯（竹骨、黄绢腰边）20 盏。
  景区也可以在 lantern 挂点上写 `kind:'horn'|'gauze'|'palace'` 指定。游廊下没有灯位（见请求）。
- **石桌石凳**：鼓腹圆石桌 + 四个鼓墩石凳（近景带乳钉箍），青白石。挂点 `slots.table` 优先；没有时在怡红院、潇湘馆、秋爽斋院中
  自找空地（只落在 court / paving / path / trail 占地上，避开树干、竹丛、芭蕉、挂点树、湖石、herb 挂点，半径 1.6 m），
  地面高向下拾取院面网格（院面比地形高约 0.18 m）。
- **稻香村鸡鸭鹅**：院中公鸡 1、母鸡 6；篱外井边坡下白鹅 3、麻鸭 6（镜头 6 前景可见），避开田畦、篱笆、井。种子随机（`engine.rng`）。
- **小舟**：`slots.boat` 优先；目前没有景区推船，于是自放 3 只：大池东北小渚（荇叶渚）旁画舫式棠木舫 1 只、乌篷小舟 1 只
  （第四十回"两只棠木舫"），船身顺岸（由 waterSDF 梯度求切向）离岸约 1.6 m；藕香榭东南荷叶间采莲小舟 1 只（镜头 8 左前景）。

### 5. 性能
- 全部陈设实例化（InstSet），每个镜头按投影像素选 LOD；匾 / 联合并成 2 个网格（2 draw call），石刻 1 个。
- `high` 下 props 构建 304 ms，preview 209 ms（石狮已烘焙）。

## 接口
- `slots.plaque`：
  - 横匾 `{pos, facing, size:[w,h], text, style?:'blue'|'black'}`（不变）。
  - 竖匾：`vertical:true` 或 `size[1] > size[0]`。
  - 对联：`{pos:柱轴上对联中心, facing, size:[弧弦宽, 高], wrapR:柱半径, text, kind:'couplet', style}`，上下联各一个挂点；
    `text` 可含"，"（自动留空）。
  - 石刻：`{pos:石面上字面中心, facing, size:[w,h], text, kind:'stone'}`，若 `site === 'cuizhang'` 则自动贴合 `registry.cuizhang.mesh`。
- `slots.lantern` 檐下灯位可选 `kind:'horn'|'gauze'|'palace'`。
- `slots.lion` 只消费 tag '宫门' 或 `kind:'force'`。
- `slots.parrot`：`{pos:吊钩, facing, size, kind:'stand'|'cage'}`。
- `slots.table`（新）：`{pos:[x,地面y,z], facing}`，一组石桌 + 四凳。
- `slots.boat`：`{pos, facing, size:船长, kind:'pleasure'|'skiff'|'dragon'}`（不变；有任何 boat 挂点时不再自放）。
- `src/props/garden.js` 导出 `hornLantern, gauzeLantern, parrotStand, birdCage, stoneTableSet, chicken(lod,'hen'|'rooster'), duck, goose`，
  每个返回 `[{key, geo}]`、总高 1，可直接喂给 `InstSet`。
- `plaque.js` 导出 `buildPlaques(slots)`、`buildStoneInscriptions(slots)`、`isVertical(slot)`、`plaqueText(slot, i)`。
- `engine.registry.props = { stats, sets, plaques: 文字表, buildMs }`。

## 构建耗时与三角形
- props 构建：preview 209 ms、high 304 ms（远端 M4 Max，全世界构建内）。
- 镜头内 props 三角形约 26 k（镜头 3–8 各不相同，LOD 后）；匾 / 联 2 draw call、石刻 1，实例化陈设每个可见 LOD 级每种材质 1 个 draw call。
- 全世界 preview（镜头 3–8，含所有模块）：构建约 21 s（大头在其他模块，props 占 0.2 s），13.6 M 三角形，1370 draw call。

## 给其他代理或下一轮的请求
- **sites（藕香榭，`src/sites/ouxiang/ouxiangxie.js`）**：可以删掉自绘对子，改为推两个挂点，例如
  `{pos:[柱x, 联心y, 柱z], facing:榭朝向, size:[0.3, 2.1], wrapR:柱半径, kind:'couplet', text:'芙蓉影破归兰桨', style:'black'}`（上联在面对者右手），
  下联同理"菱藕香深写竹桥"。黑漆嵌蚌的乳白字目前 props 没有专门样式，若要保留螺钿效果，可请 props 下一轮加 `style:'pearl'`。
- **sites / arch**：游廊下目前没有灯位，"廊下挂灯"只能挂在殿堂前檐两角。希望 `buildCorridor` 或景区在廊下每 2–3 间推一个
  `slots.lantern {pos:檩下吊点, facing, kind:'horn'}`。
- **terrain-water / rockery**：翠嶂"镜面白石"挂点的位置与实际网格不符：挂点在石面前方约 1 m 悬空，字面范围内石面前后起伏 2 m
  （`propsDebug=1` 日志：深度 −2.04…0.03 m），并不是一块"平整的立面"。props 已逐点贴合，字能完整显示，但字迹随石面起伏。
  建议核对 `rangeInfo().mirrorStone` 与 cz5 版几何是否一致，或把镜面石的平面做得更突出。
- **sites（xingqin）**：牌坊柱顶石螭现在是 arch-cn 走兽网格；props 的石狮是 SDF 烘焙件，若要换成石狮或石螭雕塑可以提需求（需要新 SDF）。
- **director**：镜头 8 现机位下，荷叶间的采莲小舟在左下（约 x 400、y 720）。若觉得抢画面，告诉我改位置；船位在 `props.js` 的 `want` 表。
- **perf**：石狮已烘焙（`generated/props-lion-*.bin`）；若 `bake.mjs all --prune`，请保留 `props-lion-*-v1`。

## 已知问题
- 石刻贴花按石面逐点起伏，镜面石本身不平，字在近景有轻微扭曲；离面 1.2 cm，大角度斜看可能有极小的漂浮。
- 对联柱位是从匾挂点反推的，依赖 arch-cn 当前的匾位与额枋公式（`plaque:'outer'`）；若 arch 改了匾位公式，对联会上下错位，需同步 `COUPLETS` 推算。
- 石桌落位是自动搜索的，没有与各景区代理确认"该院这块空地是否另有用途"；怡红院那组在芭蕉东侧，若 sites 后续在那里加东西，可推 `slots.table` 指定。
- 家禽、船都是静止的（无动画）；鸭鹅只在陆上。
- 稻香村院内的鸡在镜头 6 里被矮墙和茅屋挡住，只有篱外的鹅鸭可见。
- 全世界渲染时其他模块无报错；本模块没有新的报错或警告。
