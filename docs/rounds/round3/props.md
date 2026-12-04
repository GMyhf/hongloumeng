# 第 3 轮 · props（道具与题额）

归属文件：`src/modules/props.js`、`src/props/mats.js`、`src/props/plaque.js`、`src/props/garden.js`、`src/props/lion.js`、
`src/bake/props.js`（道具烘焙入口，阶段 0 随底座移植，只追加了望天吼）。没有改其他代理的文件。
渲染：`out/jpg/r3-props/final/shot{1,7,8,12,13}.jpg`（全世界 preview，最终核对）；
近景：`t_v12.jpg`（黑漆嵌蚌对联 vs 金字联）、`t_v13.jpg` / `t_v14.jpg`（上马石、望天吼、湘妃竹墩）、
`stone3.jpg`（翠嶂镜面石"曲径通幽"，侧看）；月夜灯笼调参：`g/`、`h/shot13.jpg`。

## 做了什么

### 1. 灯笼按镜头点亮（镜头 13 重点）
- `mats.js` 新增共享 uniform `LAMP = { uLampOn, uLampColor }`，所有灯笼的绢面 / 角片（`silk()` 材质）共用：
  点亮时自发光 = 暖黄 (1.0, 0.62, 0.28) × 强度 × 灯面自身色调（红纱灯偏橘红、羊角灯蜜黄、宫灯红绢），正对视线处最亮、轮廓处暗
  （中空发光体的样子）；熄灯时只剩原来的透光微亮。黑漆盖托、竹骨、角片接缝不发光，灯面上留出骨架暗线。
- `props.js` 的 `lampLights()`：`engine.onShot` 里 `schemeOf(shot.id) === 'moon'` 时 `uLampOn = 1`，并在画面内、70 m 以内
  最近的 4 盏灯下各放一个**不投影**的 PointLight（9 m 截止，强度 6 cd），给灯下柱面、台明、栏杆一圈暖光；
  白天 / 雪景 `uLampOn = 0`、点光 `visible = false`。只改 uniform 与 visible，不重建几何。
  **确定性**：`--shot 13,8` 与单独 `--shot 8` 的镜头 8 逐像素相同（PSNR inf）。点光在白天不可见，白天着色器程序与以前相同。
- 灯面强度取 **0.8**，不是 look 约定的 6–12：镜头 13 的调色（曝光 2.0 + 自动色阶 p98 → 205 + AgX）下，自发光 ≥ 1 的灯面全被压成
  纯白（实测 1、3、4、8 都是 (240,240,235) 左右的白点，看不出暖色）；0.4–0.8 时红纱灯读作橘红、羊角灯读作蜜黄。见"请求"。
- 消费 sites 本轮的廊灯 / 挑灯位（`kind:'horn'`，corridor.js 与 aojing 挑灯竿）：全园羊角灯 40 → 94 盏、宫灯 12 → 30 盏。
- 凹晶溪馆前檐：两角灯位之间每间补挂一盏羊角灯（`LAMP_STRING`，按两角间距 / 3.2 m），与 sites 的池岸挑灯一起，
  镜头 13 馆前一串暖灯、灯下栏杆与台明有暖色光斑、水中有倒影。

### 2. 对联 `style:'pearl'`（黑漆嵌蚌）
- `plaque.js`：黑漆地（比 black 更深）；字是螺钿：离屏小画布上写字，乳白底 + 粉 / 绿 / 蓝的虹彩斑 + 蚌片拼缝折线，平嵌（无投影浮雕，
  只一圈极细暗缝）；边线是蚌片细线；抱柱联的侧沿改黑漆（不贴金）。
- 字面材质：线性 `min(rgb) > 0.45` 判定为螺钿（金字、色地都到不了），随视角泛虹彩（cos 调色，加世界噪声）、粗糙度 0.2。
- sites 已在藕香榭推了两个挂点（`style:'pearl'`），镜头 8 里上联"芙蓉影破归兰桨"在面对者右手，核对无误。

### 3. 翠嶂镜面石"曲径通幽"重新贴字
- terrain-water 的 cz7 镜面石已是平整立面。贴面算法改为：射线取挂点平面 −0.5…+0.6 m 窗口内最靠前的交点；
  对命中点做最小二乘平面拟合，九成以上残差 < 5 cm 时**整块按一个平面贴**，平面再抬到残差上沿（石面有 ±2–4 cm 的体素麻点，
  只抬 1.2 cm 时字被麻点吃掉）。日志：`325/325 点命中，平整立面，抬 2.5 cm`。字不再随起伏扭曲（`stone3.jpg` 侧看）。
  不平整的石面（以后若再变）自动退回第 2 轮的逐点贴合。

### 4. 新道具与石狮核对
- **上马石**（`garden.js mountingBlock`）：长方青石墩 + 两级踏步（0.22 / 0.44 / 0.66 m），近景两长面开光板心、顶面压边。
  消费 `slots.mounting_block`：6 块（荣府、宁府大门各 2，正门前广场 2）。成对时踏步朝向门的中线。
- **望天吼 / 石螭**（`lion.js houSdf / houGeometry`）：SDF 雕刻，蹲坐、前腿直撑、昂首向天张口、双角、颈后头后成排螺旋卷鬃、
  火焰尾；底面平切（坐在柱顶云冠上）。三级 LOD（67k / 16k / 2.9k 三角形），已烘焙到 `generated/props-hou-l*-v1.bin`。
  接口：`slots.lion` 推 `{pos: 云冠顶面中心, facing, size: 兽高 m, kind: 'hou'}`（或 `'chi'`）。**本轮世界里还没有挂点**
  （牌坊仍用 arch-cn 走兽件），只在独立测试里核对（`t_v14.jpg`）。
- **石狮核对**：`slots.lion` 共 3 类来源——arch-cn 各殿（一概不放，第 2 轮的原著理由不变）、宫门（放）、mansions 两府大门
  `kind:'lion'`（**本轮新放**，第三回"街北蹲着两个大石狮子"）。现在 lionM 3、lionF 3（宫门 1 对 + 荣府 1 对 + 宁府 1 对）。
  **园正门**（gate/zhengmen.js 推的 2 个狮位，无 tag）仍不放：第十七回写正门"白石台阶，凿成西番草花样"，未提石狮；
  如导演 / sites 认为镜头 1 需要，推 `kind:'force'` 即可放上。
- **湘妃竹墩**（`garden.js bambooStool`）：竹丝鼓墩、斑竹紫褐斑、上下竹箍。凹晶溪馆前檐中点内 1.1 m 处左右各一（向下拾取台面，
  落在 2.44 m 的台明铺地上）。第七十六回二人联诗无纸笔（后到栊翠庵由妙玉誊写），所以不放笔砚、茶具。

### 5. 雪景
- 道具材质（石材 marble、漆木 paint、绢 silk、铜、匾额 field/frame、石刻）全部经过 `engine.patchMaterial`，snow 代理的积雪层
  （`src/core/snow.js` 注入 `uSnow`）自动覆盖，不需要另接 uniform。镜头 12 栊翠庵檐下纱灯、匾额顶面随积雪层变化，灯不点。

## 接口
- `mats.js`：`LAMP = { uLampOn: {value 0|1}, uLampColor: {value Vector3 线性 = 颜色 × 强度} }`（共享 uniform，任何人可读）。
- `engine.registry.props.lamps = { count, lights, set({ emissive, light, rgb }) }`：look / night 可在运行时调灯面强度、点光强度、灯色
  （下一次 applyShot 起生效）。开发参数：`lampE=<灯面强度>`、`lampI=<点光坎德拉>`、`lampRGB=r,g,b`。
- `slots.plaque` 对联新增 `style:'pearl'`（黑漆嵌蚌）。
- `slots.lion`：另消费 `kind:'lion'`（府门）；`kind:'hou'|'chi'` = 望天吼 `{pos: 座面中心, facing, size: 高 m（缺省 1.0）}`。
- `slots.mounting_block`：`{pos:[x,地面y,z], facing, size?: 高度倍数}`。
- `garden.js` 新导出 `mountingBlock(lod)`、`bambooStool(lod)`；`lion.js` 新导出 `houSdf`、`buildHouGeometry`、`houGeometry`、`HOU_VERSION`。

## 构建耗时与三角形
- props 构建：preview 约 320 ms（全世界构建内；第 2 轮 200 ms，多出的是 96 盏新灯、上马石、府门石狮的实例与竹墩拾取）。
  望天吼未进世界，不占构建时间（有挂点时读烘焙件，约 10 ms）。
- 镜头内 props 三角形约 51 k（镜头 13 时的统计；灯笼数增加所致）。新增 draw call：上马石 / 竹墩各按可见 LOD 级 1–2 个；
  月夜镜头 4 个点光（不投影）。
- 全世界 preview（镜头 1,7,8,12,13）：构建 13.2 s，15.3 M 三角形，1656 draw call，188 个着色器程序。

## 给其他代理或下一轮的请求
- **look**：镜头 13 的曝光（2.0 + 自动色阶）把任何 ≥ 1 的自发光压成纯白，灯笼和 night 的窗光都失去暖色。若希望灯面按约定的 6–12 发光、
  同时保留暖黄，需要调色在高光段保色（例如降 uExposure、给 AgX 之前的高光加饱和、或 uHighSat），之后调
  `registry.props.lamps.set({ emissive: … })` 或改 `props.js` 的 `LAMP_E`。现在灯面 0.8、点光 6 cd。
- **sites（xingqin）**：牌坊柱顶石螭可以换成 props 的望天吼：去掉 `paifang.js` 里 `beastMesh('long', …)` 的合并，改推
  `slots.lion {pos:[柱 x, PH+H+0.12（云冠顶）, 0] 的世界坐标, facing: 牌坊朝向 ± 20°, size: 1.0, kind:'hou'}`，四柱各一。
- **director / sites（gate）**：园正门的两个狮位目前按原著不放；若镜头 1 构图需要，推 `kind:'force'`。
- **night**：灯笼的点光只挑画面里最近 4 盏；若 night 也加点光，请告诉我总数上限，避免月夜着色器里点光过多。
- **perf**：`generated/props-hou-l*-v1.bin` 已烘焙；`bake.mjs all --prune` 时请保留 `props-lion-*-v1`、`props-hou-*-v1`。

## 已知问题
- 灯面强度低于 look 约定（原因见上）；远景（镜头 13 中 100 m 外芦雪庵、藕香榭方向）的灯只有 1–2 像素，主要靠 night 的窗光。
- 望天吼体型偏"犬"，近看（< 5 m）不够雄浑；柱顶 10 m 高处看是够的。张口的凹口在吻部有一个小透洞。
- 上马石踏步方向（朝门中线）没有找到原著明文，按北京府门常见做法。
- 湘妃竹墩在镜头 13 被栏杆和柱子挡住，几乎看不到；只在近景有意义。
- 凹晶溪馆"每间补一盏"是按 arch-cn 两角灯位插值的，若 sites 以后改馆的开间或灯位，灯会跟着变。
- 全世界渲染时没有新的报错或警告。
