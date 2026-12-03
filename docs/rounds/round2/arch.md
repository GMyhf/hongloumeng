# 第 2 轮报告：arch（建筑构件库 src/arch-cn/、沁芳亭桥栏杆）

## 做了什么

本轮的新参数和接口已经全部写进 `src/arch-cn/API.md` 末节"大观园第 2 轮"，`src/arch-cn/READY` 也加了一行记录。
所有新功能都是加参数，不传就和以前一样；只有一处默认值按简报改了，见下面第 1 条。

1. **门窗木作换色**（hall.js、tower.js、painted.js、kit.js）
   - `lattice: 'red'|'green'|'wood'|'black'`（棂心边框）、`gauze: 'paper'|'rose'|'green'|'blue'|'white'`（窗纱，`rose` 是潇湘馆的霞影纱，银红色）、
     `woodColor`（控制槛框、门槛、横披框、廊内封板、走马板、板门和实榻门的颜色）。
   - lattice 取 wood 或 black、或者显式给了 woodColor 时，望板和连檐也跟着换色，檐下不再露出一道朱红。
   - **默认值变化**：`painting: 'plain'|'wood'`、茅草屋面、`columnColor: 'wood'` 这几种情况下，如果没写 lattice，棂心默认改为本色木，不再是朱红边框。
     已显式写 `lattice: 'green'` 的（潇湘馆退步、蘅芜苑等）不受影响。
   - 实现方法：图集已经排满，所以不新增图块。新做了一个变体材质 `painted:lf-<frame>-<gauze>`（painted.js 里的 `leafMaterial`），
     在着色器里把每个纹素拆成"朱红边框 / 窗纸 / 金"三种基色（3×3 线性求解；mip 过滤后的混合色同样适用），再按目标边框色、纱色、金饰色重新合成。
     本色木和黑漆的版本里，金线改成深色木线，金属度为 0。每用到一种变体，合并后多 1 个 draw call。
2. **buildHall 开间与门窗**
   - 偶数开间：`bayList: [2.5, 2.5]`（给出完整开间表），或 `bays: 2|4|6`（偶数，等宽）。
   - 逐间门窗：`doors.front/back` 可以写数组，例如 `['window', 'door', 'window']`，可实现"一明两暗"。
   - 两山可以分开写：`doors.left` / `doors.right`。
   - `wallStyle: 'brick'|'white'|'mud'|'red'`（和 wallMat 等价）；硬山、悬山的山墙也会跟着用粉墙或土壁。
   - buildTower 的门窗同样支持数组和 left/right。
3. **buildPavilion 加 `entrances: [0, 180]`**：可以对穿进出。入口所在的边不设坐凳；台基在入口处出踏跺，`steps: 0` 时不出。
   **buildTower 加 `seatsSkip`**：可指定某一面或某几间不设坐凳，写法如 `'left'`、`[{ side, bay }]`。
   坐凳楣子和挂落在 `columnColor: 'wood'` 时改为本色木。
4. **门楼 `buildGate({ type: 'menlou' })`**（gate.js 里的 `buildMenlou`）：砖砌过街门。
   - 构成：清水砖门垛、半圆券门（青石券脸）或平口门（青石过梁）；券上里外各嵌一方石匾（青石边框、汉白玉匾心）；
     上面是砖仿木做法（砖枋、四角砖雕垂柱头、一排砖椽、三层冰盘檐）；顶为灰筒瓦硬山，不出正吻。
   - 选项：`body: 'white'` 改为粉墙身；`doors: true` 加两扇本色板门；`plaqueText: ['外匾', '里匾']` 会写进匾的挂点。
   - 为此在 roof.js 加了 `kit.roofWoodKey / roofPaintKey`，让门楼的连檐和椽头用砖的材质。
   - 原著依据写在函数头注释里（第五十回"门楼上里外皆嵌着石头匾……'穿云'……'度月'"）。
5. **沁芳亭桥**（src/sites/yihong/qinfang.js）
   - 栏杆：原来 preview（detail 0.5）走的是 `balustrade` 的中景简化版，只有整块栏板加方柱，镜头 2 里看着像城垛。
     现在近景一律用完整的清式望柱栏板（detail ≥ 0.86）：寻杖、平滑的荷叶净瓶、华板双层起框、望柱头仰莲宝珠、桥头抱鼓石。
   - 兽面：原来是一组方盒子，现在全部改用 `pillow` 圆边挤出：
     - 如意形面板，四侧卷鬃为圆头加钝尾，法线全部平滑；
     - 后弯短角、内低外高的怒眉、杏核眼眶加凸起的眼珠、宽扁的如意鼻；
     - 张口：口内暗凹、上唇两端下撇、两枚獠牙、下颚，口中衔一个圆截面石环。
   - 桥亭改用 `entrances: [0, 180]`，删掉了原来自己补四条斜边坐凳的 `hexSeats`。
6. **测试**：在 `src/modules/arch_cn.js` 加了 `set=8`，用法 `--test arch_cn --params set=8 --view 0..7`，日志会打印各样板的三角形数。
   样图在 `out/jpg/r2-arch/s8_v*.jpg`（兽面特写看 `s8c_v6.jpg`，门楼看 `s8b_v4.jpg`）。

## 接口（各景区怎么用；sites 代理照此修改）

| 景区 | 原著 | 用法 |
|---|---|---|
| 正门（`src/sites/gate/zhengmen.js`） | 第十七回"门栏窗槅皆是细雕新鲜花样，并无朱粉涂饰" | 正门的门窗是用 `fillBay` 自己建的 Kit 画的，所以目前**仍是朱红棂心**（镜头 1 可见）。`fillBay` 之前加 `fk.leafKey = 'painted:lf-wood-paper'; fk.woodKey = 'wood';`（或者 `import { joineryColors } from '../../arch-cn/hall.js'; joineryColors(fk, { lattice: 'wood' }, 'plain')`）。主殿 buildHall 已经是 `painting: 'plain'`，现在默认就是本色棂心，可以再加 `columnColor: 'wood'`。如果梁枋也想全素，改 `painting: 'wood'`。`remapKeys` 可以保留（它不会碰 `painted:lf-*`）。 |
| 潇湘馆（xiaoxiang/index.js） | "小小两三间房舍，一明两暗"；霞影纱 | 正房：`doors: { front: ['window', 'door', 'window'] }, lattice: 'green', gauze: 'rose'`。"两间小小退步"：一座 `S.hall(x, z, face, { bayList: [2.6, 2.6], depth: 3.8, ..., doors: { front: ['window', 'door'] }, plaque: false })`，替换原来并排的两座单间小屋。注意 `n` 的简写只能出奇数间。 |
| 暖香坞夹道（ouxiang/ziling.js） | 第五十回过街门楼、石匾"穿云"/"度月" | 两座 chuihua 改为 `S.gate((xs + xj) / 2, ze + 1.2, 'S', { type: 'menlou', width: 1.8, height: 2.6, span: 3.4, thickness: 0.8, plaqueText: ['穿云', '度月'] }, { slots: true })`；东门在 `zw - 1.2` 处，朝 'N'，plaqueText 同样是外匾在前。然后删掉手动推的 4 个 plaque 挂点（或者给门楼传 `plaque: false`，保留原来的挂点）。门楼外面朝 +Z（即 face 方向），两侧夹道墙接到 ±span/2。 |
| 藕香榭（ouxiang/ouxiangxie.js） | 第三十八回"左右有曲廊可通" | buildTower 单层周围廊加 `seatsSkip: [{ side: 'left', bay: 1 }, { side: 'right', bay: 1 }]`，曲廊接进来的那一间不设坐凳（bay 序号从后往前数，left = 局部 -x 山）。 |
| 芦雪庵、稻香村 | "茅檐土壁，槿篱竹牖"；"数楹茅屋" | 茅草屋面和 `columnColor: 'wood'` 现在默认就是本色棂心，**什么都不用改**（芦雪庵窗格的朱红边已经消失）。台基想更朴素可以改 `platform.material: 'brick'`。 |
| 蘅芜苑（hengwu/index.js） | "一色水磨砖墙" | `wallStyle: 'brick'`（等价于已经在用的 `wallMat: 'brick'`）。 |
| 滴翠亭、各廊亭 | 第二十七回"四面俱是游廊曲栏" | `buildPavilion({ entrances: [0, 90, 180, 270] })` 或任意组合。 |
| 沁芳亭桥 | 第十七回"白石为栏……兽面衔吐" | 已完成（归我改）。 |

新导出：
- hall.js：`joineryColors`、`wallMatOf`、`bayKind`、`bayListOf`；
- gate.js：`buildMenlou`（也可经 `buildGate({ type: 'menlou' })` 调用）；
- painted.js：`leafMaterial`、`leafVariantName`、`LEAF_FRAMES`、`LEAF_GAUZES`；
- 材质键：`painted:lf-<frame>-<gauze>`（不投影）。

## 构建耗时与三角形

- `set=8` 测试集，preview：构建 342 ms，401 k 三角形，146 个 draw call；high：244 ms（缓存已热），662 k。
- 各样板 preview / high（k）：

  | 样板 | preview | high |
  |---|---|---|
  | 一明两暗三间 | 10.3 | 18.3 |
  | 两间退步 | 6.8 | 12.7 |
  | 五间本色正门 | 32.1 | 62.9 |
  | 茅屋 | 4.6 | 10.1 |
  | 粉墙黑漆三间 | 9.6 | 17.6 |
  | 对穿六角亭 | 18.4 | 45.8 |
  | 单层周围廊榭 | 30.9 | 66.4 |
  | 券门门楼 | 6.0 | 11.6 |
  | 平口粉墙门楼（带门扇） | 5.9 | 11.4 |
  | 沁芳亭桥本体（测试长 26 m） | 86.9 | 88.7 |

- 沁芳亭桥本体在 preview 下涨了不少：栏杆从中景简化版换成完整栏板，又加了圆边兽面（6 个）。
  世界里 yihong 模块合计 381 k 三角形、约 150 ms（第 1 轮报告是 320 k；中间还有其他代理的改动）。
- 全世界 preview（镜头 1、2、3、4、8，不加 only）：构建 19.9 s，12.7 M 三角形，1374 个 draw call，**没有报错或警告**。
  图在 `out/jpg/r2-arch/final/`。

## 给其他代理或下一轮的请求

- **sites**：按上表修改正门、潇湘馆、暖香坞、藕香榭。正门的门窗在 `fillBay` 自建的 Kit 上，必须手动设 leafKey / woodKey，否则还是朱红。
- **props**：门楼的石匾挂点带 `style: 'stone'`、`inset: true`、`text`。请画成石刻：汉白玉底、阴刻字、填色淡，或者直接不填色。
  匾心已经由几何做出（汉白玉匾心 + 青石边框），挂点在匾心外皮前 5 mm。
- **perf**：沁芳亭桥本体 preview 约 87 k。如果需要压，把 qinfang.js 里栏杆的 `Math.max(det, 0.86)` 降到 0.72：
  净瓶会变成折线轮廓，约省 4 万三角形。
- **look**：`painted:lf-*` 是一个新的着色器变体（每种组合一个 program，目前世界里最多三四种），调色时留意本色木棂心的明度。
  本色木边框目前取 (0.2, 0.125, 0.074)，和 lacquer 的 `wood` 接近。

## 已知问题

- `painting: 'plain'` 的梁枋图集本身是"绿枋 + 朱红垫板"，所以"素彩"并不是全素；要完全不施彩画请用 `painting: 'wood'`。
- 兽面贴到 2 m 近看仍偏程式化（卷鬃略像短刺）。在镜头 2 的距离上读成圆润的浮雕兽面，没问题。
- 换色是按三基色分解的近似：图集里窗纸上的暗影渐变和朱红交界处，偶尔会出现很淡的色边；黑漆变体读出来是深灰褐色。
- 偶数开间的建筑没有明间：`mixed` 在多于 3 间时会全出窗，请改用数组逐间指定；匾额会落在中柱上，建议 `plaque: false`。
- 门楼的正脊两端是平头，没有蝎子尾或清水脊翘头；砖雕垂柱头只是方柱加收圆。
- 镜头 1 正门的门窗仍是朱红棂心，原因在 zhengmen.js（归 sites/xingqin），修改方法见上表。
