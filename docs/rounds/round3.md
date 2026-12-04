# 第 3 轮汇总

本轮 9 个代理：director、look、snow、night、terrain-water、flora、sites、props 并行，perf 收尾。各代理报告原文如下。

---

## 第 3 轮 · director（导演）报告

## 做了什么
1. **镜头 3 怡红院（游廊屋面太重）**：(104, 11, 84) → **(124, 26, 94)**，target (130, 2, 52) → (128, 2, 52)，fov 48 → 46。
   - 方法：针孔投影（与 three PerspectiveCamera 同一投影）在 (112…134, 12…26, 84…104) × 3 个 target × 3 个 fov 的网格上搜索。
     约束是芭蕉落在 x 480–820、海棠落在 x 880–1250、正房屋脊落在 y 110–320，目标是南游廊屋面在画内的高度最小。
     选 3 个候选，用一次构建渲出来比较（`out/jpg/r3-director/s3a`）。
   - 结果：南游廊和院门压在画框下缘之外，右下只剩一条檐口；西游廊在左缘，是一条斜着远去的窄带。
     芭蕉一丛在 (494, 724)，西府海棠在 (1219, 654)，分在画心左右；抱厦和正房屋脊在 (823, 268)。
   - 代价：机位离地 25 m，比 r2 更像"楼上俯看"。
2. **镜头 5 与框景树**
   - sites r2 说镜头 5 右前景有一棵"大槐 (−107, −94)"。用新加的 `--probe` 查，这个点 10 m 内没有树，frame 层也没有这一项。
     右前景那棵其实是框景松 (−106, −64)，现在挪到 **(−103, −63)**，树干移出画面右缘，院落东半没有遮挡。
   - 9 项框景树里没种上的那一项，**是镜头 6 的杏 (−146, 118)，不是镜头 4 的竹**：
     - 树干落在稻香村菜畦的 `court` 占地上，trunkFree 拒绝；
     - 左前 7–13 m 扇区逐点查过，全都压在菜畦上；
     - 镜头 4 的竹 (−91, 158) 已经种上。
   - 镜头 6 的左前景本来就是"分畦列亩，佳蔬菜花"，所以**取消这棵杏**。
   - 现在 frame 共 9 项（镜头 1 两棵、2 一棵、4 两棵、5 一棵、9 两棵、10 一棵），全部种上（vegetation 日志 `frame 9`）。
3. **镜头 2 沁芳亭桥**：
   - terrain-water 本轮在桥东南岸加了叠石，居中下，构图比 r2 更接近 ref2 的"溪—叠石—桥"。
   - 南岸土路让开后，(37, 105) 离土路占地 ≥ 1.2 m、离水 2 m，于是**恢复右缘框景松** `['pine', 37, 105, 1.0, 300]`。
     树干在画面右缘 x≈1660，树冠压住右上角，对应 ref2 右上的大松。
   - flora 的桃花在定稿渲染里还看不出来。左下仍是一段土路和草地。
4. **镜头 12、13 复核定稿**（look、snow、night、flora、props 的成果都已进世界）
   - 镜头 12 雪景：红梅是全画面饱和度最高的一块，雪中读得出。fov 42 → **38**，target y 3 → **4**，裁掉左下约一半空雪地，红梅和山门放大约 1.1 倍。
     r2 写的"左侧光"会把太阳放到正北（look 指出不成立），COMPOSITION 改为阴天淡影，机位不改。
   - 镜头 13 月夜：r2 定的月亮 255° / 16° 有问题（night 报告）：水面反射点 (9, −104) 朝月方向被西岸柳树挡住，看不到"池中一轮水月"。
     把 `shots.js` 的 `moon` 改为 **270° / 14°**，`LOOKS[13].sun` 直接读这个字段。
     - 改后月盘在 (628, 280)，正下方水面是月轮倒影和碎银月路；右侧馆窗的暖色倒影与之左右相对，"上下争辉"成立。
     - 机位不动。试过右转 5°：月盘到 x≈530，但右半边暗坡太多，没有采用。
5. **漫游成片**（新文件 `src/video/route.js`，改写 `sequence.js`、`player.js`、`tools/render-video.mjs`）
   - 路线按第十七回游览顺序：正门 → 越过翠嶂 → 沁芳亭桥 → 潇湘馆 → 稻香村 → 低掠大池 → 蘅芜苑 → 绕到中轴 → 省亲别墅 → 拔高后拉收于鸟瞰。
     **约 120.0 s（3601 帧），路程 881 m**。各停留点就是对应镜头 1、4、5、6、7 的构图（附近 25 m 内没有散布树）。
     沁芳亭桥的停留点改在桥东溪面上空，侧看三孔桥；时间表见 COMPOSITION 第 6 节。
   - 全程白天方案：借用镜头 7 的观感（太阳 110° / 41°）。离地 40 → 110 m 时，大气和曲线目标渐变到镜头 11 的鸟瞰霾。
     每帧用合成镜头 `{ id: 'tour', pos, target, fov, sun, grade, atmo, sky }` 调一次 `applyShot`，
     所以植被、叠石、道具 LOD 和实例剔除都跟着机位走。`schemeOf('tour') === 'day'`；地形镜头 LOD 不认 'tour'，用全园网格。
   - 平滑：
     - 机位和视点各走一条 centripetal Catmull-Rom 样条；
     - 时间按弧长重排：关键点给速度上限，前后两遍把加速度限到 2.4 m/s²，±5 m 平滑后再限一次；
     - 视线方向再做 σ = 0.9 s 的高斯时间平滑。
     - 实测：最高速度 14 m/s，最大视线角速度 15.5°/s，最低离地（含水面）8.2 m。
   - 净空校验：新加 `--check`，见"接口"。定稿路线 481 个采样点（每 0.25 s 一个）**0 处进入 4 m**。迭代中查出并绕开了三处：
     - 原桥停留点在一棵槐 (6, 127) 的树冠里；
     - 稻香村东的竹丛 (−124, 113…122)；
     - 省亲别墅西南一棵 25 m 高的榆 (−18.6, 22)。
   - 试渲：
     - 640×360、spp 1、每 10 帧一帧，整条路线渲染加编码 4 分 45 秒（`out/jpg/r3-director/vprev/seg01/`，363 帧）；
     - 抽帧见 `v1`、`v2`、`v3`、`v4`；
     - 4K high spp16 测了 3 帧，见下。
   - 定稿前把西去潇湘馆、北去蘅芜苑几段抬高了 2–5 m。原来那几段是贴着树冠、杏林掠过，画面会被叶子占满。
6. **src/world/index.js**：`buildWorld` 末尾显式调用一次 `installNight(engine)`。这是 night 的请求，调用是幂等的，`only=` 不含 water 时也有月夜窗光。
7. **COMPOSITION.md**：
   - 第 4 节镜头表按定稿更新：3、12、13，以及 2、5、6 的框景；
   - 加上方案切换约定，特殊光照两节改为定稿描述，更新差距清单；
   - 第 5 节加 r3 变更记录，新增第 6 节漫游成片。

## 接口
- `SHOTS` 的变化：
  - 镜头 3 `pos [124, 26, 94]`、`target [128, 2, 52]`、`fov 46`；
  - 镜头 12 `target [148, 4, −132]`、`fov 38`；
  - 镜头 13 `moon { azimuth: 270, elevation: 14 }`；
  - frame：镜头 2 加松 (37, 105)，镜头 5 松改到 (−103, −63)，镜头 6 清空。
- `src/video/route.js`：
  - `WAYPOINTS`：`{ p, t, fov, v, stop? }` 列表；
  - `buildTour()` → `{ duration, length, stops, at(t) → { pos, target, fov, speed } }`；
  - `planReport(tour, dt)`。
  - 纯 JS，node 和浏览器都能用。
- `src/video/sequence.js`：`TOUR`，`SEQUENCE = [{ tour: true, dur, look: 7, lookAerial: 11 }]`。镜头段（`shot` + `move`）的机制保留，但没有编入。
- `src/video/player.js`：
  - `window.__renderVideoFrame` 能处理 tour 段；
  - 新增 `window.__tourCheck({ dt, r, res })`：净空校验，返回 `{ samples, hits: [{ t, pos, agl, faces, trees }] }`；
  - 新增 `window.__nearTrees(x, z, r)`：列出附近的植被实例。
- `tools/render-video.mjs` 新选项：
  - `--plan`：纯 node，打印时长、停留点、离地高度、速度、加速度、角速度，本机也能跑；
  - `--check [--check-dt 0.25] [--check-r 4]`：构建全园，写 `<out>/tour_check.json`；
  - `--probe "x,z,r;…"`：列出附近的树和 1.2 m 内的占地标签；
  - `--step n`：低帧率试渲，只渲帧号是 n 倍数的帧，编码时按 FPS/n 拉伸。
  - puppeteer 改为按需加载。
  - 输出文件名仍是 `daguanyuan_<W>x<H>_<codec>.mp4`。

**正式成片的命令（第 4 轮主会话）**
```
tools/remote.sh node tools/render-video.mjs --check --check-r 4 --quality preview --w 640 --h 360 --out out/video_check   # 先校验净空（约 1 分钟）
tools/remote.sh node tools/render-video.mjs --w 3840 --h 2160 --spp 16 --quality high --rest 0 --out out/video \
    --codec h265 --title "大观园" --subtitle "第十七回 · 大观园试才题对额"            # 可断点续渲；--shard k/n 可分片
```
- 预计耗时：4K high spp16 实测 7.6 s/帧（3 帧平均，含首帧编译，其他代理同时在用 GPU）。3601 帧约 **7.6 h**（`--rest 0`）；用默认帧间休息 1.5 s 约 9 h。
  1080p spp16 按像素数估约 2–2.5 h。
- PNG 帧约 20 MB/帧，4K 共约 70 GB，要留足远端磁盘。
- 编码会同时出 4K 母版和 1080p 分享版。
- 低帧率预览：`--w 640 --h 360 --spp 1 --quality preview --step 10 --rest 150`，约 5 分钟。

## 构建耗时与三角形
- director 的改动本身不产生几何：`directorRegistry()` < 1 ms；`buildTour()` 约 70 ms（node 与页面各一次）。
- 漫游每帧多一次 `applyShot`：PMREM 环境图、实例剔除、植被 LOD。preview 下整帧约 0.2–0.4 s（含 1 spp 渲染）。
- `--check`：481 个采样 × 6 个 24² 小相机，约 35 s。
- 全世界 preview `--shot all`（含其他代理本轮当时的改动）：构建 13.0 s，最后一个镜头（13）1611 次 draw call、15.8 M 三角形。
  日志里没有报错，也没有警告。
- 确定性：在同一次远端会话里，先渲 `--shot all`，再单独渲 `--shot 2,3,9,11`，四张图逐字节相同（PSNR inf）。

## 给其他代理或下一轮的请求
- **look**：
  - 镜头 13 的月亮改到 270° / 14° 后，月盘贴着一朵积云的下缘。请挪开那朵云或减少云量，月盘要露全。
  - 镜头 12 的布光不再要求"左侧光"。
- **flora**：镜头 2 中部的桃花在定稿渲染里还看不出（ref2 中部是叠石加桃花）。若已种上，可能被叠石挡住，请核对。
- **perf**：
  - 漫游段每帧调一次 `applyShot`（为了 LOD 和实例剔除随机位走）。4K 下这一项的开销请评估：PMREM 每帧重建，可以考虑改成只在太阳变化时重建。
  - `instCull` 的 widen 1.12 对运动模糊子帧够用。
- **下一轮主会话**：正式成片前先跑一次 `--check`。路线只按 r3 定稿的世界校验过。翠嶂、沁芳亭桥一带、稻香村东、省亲别墅西南这几处，
  景区、植被或叠石一改，就可能有树冠进入机位 4 m 内。
- **night**：`installNight` 已在 `buildWorld` 末尾显式调用，surface.js 里的那次调用可以保留，两次调用是幂等的。

## 已知问题
- 漫游的自动色调曲线和测光会在连续帧上做 EMA 平滑。断点续渲后第一帧不平滑，可能有一帧的色阶跳变。这是 pipeline 原有的行为，圆明园也一样。
- 越过翠嶂（约 10–14 s）时，石峰从画面下半很近地掠过，离石面 ≥ 4 m。这是有意保留的"翠嶂挡在面前"，嫌近可以把 (2, 28.5, 150) 再抬 2 m。
  西去潇湘馆（约 31 s）时从一棵大树冠顶上方掠过，离树冠 ≥ 4 m。
- `--check` 的覆盖材质不跑顶点着色器里的风动和 billboard，树叶按静止几何算，判断偏保守。天空球和不写深度的覆盖层不参与检测。
- 镜头 3 现在离地 25 m，偏"航拍"。若想更像 ref3 的凭栏视角，只能接受游廊屋面重新入画。
- 远端渲染时其他代理的模块没有报错。本轮迭代都用全世界构建，没有用 only= 隔离。

---

## 第 3 轮 look：太阳派生量跟随镜头，雪景、月夜重调，白天逐镜头复查

归属：look。改动文件：
- `src/world/looks.js`
- `src/core/engine.js`：只在 applyShot 的 `_restoreDefaults()` 之后加一行
- `src/core/sky.js`：新增月盘和星空
- `src/core/pipeline.js`：调色部分新增 Purkinje 与细雪
- `lighting.js`、`atmosphere.js`、`clouds.js` 没有改。

渲染目录：`out/r3-look/`（JPEG 在 `out/jpg/r3-look/`）。
- `base`：开工基线；
- `a`–`k`：迭代过程；
- `seq` / `single`：确定性核对；
- `final`：收尾时 13 个镜头的全世界 preview，没有加 only；
- `k`：镜头 4 补调。

`final` 的页面日志里 0 个报错、0 个警告。迭代过程中出现过别人模块的报错，均不是 look 引入的，见"已知问题"。

## 做了什么

### 1. 太阳派生量跟随各镜头自己的光（engine.applyShot）
- 在 `_restoreDefaults()` 之后调用 `this.lighting._syncSkyUniforms()`。`SKY.uSunIrr`（云的受光、水体散射）和 `ATMO.uSunColor` 现在取本镜头的太阳。looks 里显式给出的 `atmo.uSunColor` 在这之后覆盖，仍然有效。
- 白天 1–11 不受影响，可以从代码上逐项推出：
  - 默认值快照取自 `LOOKS[1].sun`，颜色是 SUN_WARM，强度 12；
  - 白天各镜头的太阳由 `amSun()` 给出，颜色也是 SUN_WARM；高度都 ≥ 37°，按 `setSun` 的规则强度同为 12；
  - 所以同步写入的值与快照逐位相同。
- 确定性核对：同一份代码下，`--shot 13,12,1,9,11` 与单独渲 `--shot 1,9,11` 比较：
  - 镜头 1 逐字节一致；
  - 镜头 9 差 58.6 dB，镜头 11 差 54.0 dB。差异集中在一处小物体上：镜头 9 画面右上 (1510, 260)，镜头 11 画面 (1160, 360)，都在栊翠庵方向。判断是红梅（flora/longcui）切回白天后的状态没有完全复原，与天空和调色无关，见请求。

### 2. 月夜（镜头 13，第七十六回"一轮皓月""池中水影"）
- 云的银边：同步后云的受光降到月光量级（约为白天的 1/14）。另外 `uCloudBright` 0.3、`uCloudCover` 0.06，只剩几朵暗云，边缘有淡淡的月光。
- 眩光范围偏大：查明主要来源是**霾的 Mie 前向散射**（`atmoHazeInscatter` 用 g 0.76，宽度达十几度），其次是天空日晕的宽项 `uSkyAureole.y`。bloom 和镜头眩光 `uLensGlare` 都不是主因：月盘辐亮度低于 LensFX 的阈值，vis≈0。验证方法是 `out/r3-look/f`、`g` 的逐项关闭对比。
  - 处理：`uMie` [0.92, 0.006, 0.05]，`uSkyAureole` [0, 0.012, 1.5]，bloom 0.03，`uLensGlare` 0。
  - 结果：月旁只留一圈约 100 px 的辉光，原来是半屏的灰白光晕。
- 月盘：sky.js 新增 `uMoon`，置 1 时把日轮画成月盘。盘面亮度几乎均匀，有几块低频"月海"暗斑，边缘软约 1 px。`uSunSize` 0.0085 → 0.012，在 fov 50 下半径约 13 px。
- 星空：sky.js 新增 `uStars`。做法：
  - 天球格网哈希，每格至多一颗星，亮度按 h⁶ 分布，亮星少、暗星多，色温略有变化；
  - 星光会被云、地平线霾（d.y < 0.25 渐隐）遮掉，月旁 20° 内被月光淹没；
  - 确定性，不进 IBL。
- Purkinje 蓝移：pipeline 新增 `GRADE.uPurkinje`。
  - 曝光之后在 scene-linear 里计算视杆响应 rod = (0.02, 0.62, 0.36)·c。对灰色，rod 等于 Y；红色变暗，蓝绿相对变亮。
  - 结果染成冷蓝 (0.55, 0.8, 1.35)，亮度取 rod。
  - 只作用于暗部：亮度从 0.12 到 0.6 逐渐退出。所以暖窗、灯笼和它们在水中的倒影保持暖色。
  - 植物不再发绿，成为冷蓝灰。
- 天空：`uZenith` (0.004, 0.008, 0.024)，深靛色。
- 冷暖对比：`uHighSat` 0.7、橙带饱和 1.5。AgX 会把暖窗漂成奶白，加上这两项后窗光读成暖黄，与冷月对得上。
- 整体曝光：曲线 `LV(3, 9, 42, 118, 200)`，实测 p02 4、p50 42、p90 118。暗部是带蓝的深灰，不死黑。

### 3. 雪景（镜头 12，第四十九、五十回）
- 天空和光沿用 r2 的阴天方案：均匀亮灰天、无云、无日轮、近地雪霾，天光 ×2.6。同步后 `uSunIrr` 也是阴天弱光，场景里没有体积云，所以不影响画面。
- snow 代理的积雪层已经进来，反照率约 0.8、略偏蓝。曲线 `LV(14, 48, 128, 214, 242)` 下实测 p90 213、p98 235，雪地没有过曝成纯白，雪面上能看到瓦垄和雪的起伏。
- 红带饱和 1.25 → 1.4（"如胭脂一般，映着雪色"）。其余色带 0.7–0.9，整体饱和 0.82。画面里饱和的只有红梅和红墙，全图平均饱和度 12%。
- 细雪飘落（可选项，已做）：pipeline 新增 `GRADE.uSnowfall`，屏幕空间三层：
  - 远层小、密、实，近层大、虚，模拟离焦；
  - 竖向拉长表现快门内下落，略斜表现风；
  - 位置由格网哈希决定，不随子帧抖动，确定性。
  - 雪片亮度 = 测光亮度 × 1.7：在松柏暗部读成白点，在灰天上几乎看不见。镜头 12 设 [0.3, 1.7, 1.0]。
- director 的光照意图是"左侧光 sunRel(12, −60…−90)"，换算方位约 330°–350°，太阳在正北。北京冬日不可能，所以保留 150°/28° 的阴天淡影，只决定淡影的走向。

### 4. 白天 1–11 复查
- 镜头 9 的 p98 偏低：原来是 226。原因：上方大片积云和粉墙被肩部压在一起，斜率上限 4.5 拉不开。改动：`uLevelSlope` 6、`uShoulder` [0.8, 0.98]、p98 目标 242，实测 233。镜头 4 的 p98 原来 229，同样处理后实测 240（`out/r3-look/k`）。
- 镜头 11 京城屋顶海偏硬偏冷，改动如下：
  - `uHazePlain` 0.0007 → 0.0013，起始距离 600 → 550 m；
  - 霾色少一点蓝：(1.28, 1.55, 2.0) → (1.42, 1.55, 1.78)；
  - 阴影不再加蓝：`uShadowTint` (0.002, 0.002, 0)；
  - 中尺度局部对比减弱：`uLtmMid` 0.3 → 0.2，`uLtmLarge` 0.18 → 0.12；
  - 白平衡略回暖：(1.025, 1, 0.965)。

  结果：1–3 km 的城退成暖灰，屋面瓦垄与阴面不再一格一格地跳。园墙紧邻的城（400–700 m）与园中主体到机位的距离差不多，空气透视分不开它们，只能缓和到这一步。

分位表（sRGB 亮度；`final` 全世界 preview；镜头 4 取 `k` 补调后的结果）：

| 镜头 | p02 | p10 | p50 | p90 | p98 | 目标 / 说明 |
|---|---|---|---|---|---|---|
| 1 | 9 | 31 | 103 | 200 | 235 | 白天目标 5–15 / 25–40 / 95–115 / 195–205 / 230–242 |
| 2 | 16 | 30 | 104 | 201 | 235 | p02 高 1（沿用 r2） |
| 3 | 10 | 27 | 104 | 200 | 238 | |
| 4 | 10 | 29 | 103 | 198 | 240 | 原来 229 → 240 |
| 5 | 10 | 31 | 104 | 199 | 233 | |
| 6 | 11 | 30 | 104 | 201 | 236 | |
| 7 | 12 | 31 | 103 | 198 | 230 | |
| 8 | 15 | 30 | 104 | 201 | 235 | |
| 9 | 10 | 31 | 103 | 204 | 233 | 原来 226 → 233 |
| 10 | 9 | 30 | 104 | 201 | 236 | |
| 11 | 16 | 34 | 110 | 202 | 231 | p02 高 1 |
| 12 雪 | 19 | 45 | 126 | 213 | 235 | 雪景目标：p90 ≈ 215，不过曝 |
| 13 月 | 4 | 8 | 42 | 118 | 201 | 月夜：p50 ≈ 42，暗部不死黑 |

基线（`base`，开工时）为参照：镜头 9 的 p98 226，镜头 4 的 p98 230；镜头 12 的 p50 109、p90 217（当时还没有积雪）；镜头 13 的 p50 51。

## 接口
- `SKY.uMoon`（0/1，默认 0）：置 1 时日轮画成月盘，盘面有月海暗斑。尺寸仍由 `uSunSize` 决定，亮度由 `uSunDisk × ATMO.uSunColor` 决定。
- `SKY.uStars`：Vector3（最亮星辐亮度，每格有星的概率，每弧度格数），默认 (0, 0.3, 260)，即关闭。
- `GRADE.uPurkinje`：Vector3（强度，开始退出的亮度，完全退出的亮度），曝光后线性值。默认 (0, 0.08, 0.9)，即关闭。
- `GRADE.uSnowfall`：Vector3（每格有雪片的概率，雪片亮度相对测光亮度的倍数，尺寸倍数）。默认 (0, 1.8, 1)，即关闭。
- 以上四项都是普通 uniform，可以在 looks 的 sky / grade 里按镜头覆盖，也能被 `_restoreDefaults` 复位，所以按镜头可逆。
- `engine.applyShot`：太阳派生量（`SKY.uSunIrr`、`ATMO.uSunColor`）跟随本镜头的太阳。水面 `uSunIrrW` 共享 `SKY.uSunIrr`，月夜里水体散射随之变弱。night 代理做月影时，以这个量级为准。
- `schemeOf()`、`amSun()`、`solarAt()`、`LOOKS` 的结构都没有变。

## 构建耗时与三角形
look 不加几何。新增的着色开销：
- 星空：只在天空像素上，每像素一次哈希；
- 月盘：只在月盘附近有效，噪声 3 个八度；
- Purkinje 和细雪：在调色 pass 里，镜头 12、13 才开，细雪每像素 3 次哈希。

收尾全世界 preview（`final`，13 个镜头）：构建 13.4 s（远端负载下；基线这一次是 5.3 s，差别来自其他代理同时加的内容和远端负载），最后一个镜头 1623 次 draw call、15.2 M 三角形，都是别的模块的量。

## 给其他代理或下一轮的请求
- **flora / sites（红梅切换）**：`--shot 13,12,1,9,11` 与单独渲 `--shot 1,9,11` 比较，镜头 9、11 在栊翠庵方向有一处小物体不一致（58.6 dB / 54.0 dB），其余逐字节相同。判断是镜头 12 开花之后切回白天没有完全复原，例如实例的包围球、LOD 或花的可见性。请按 perf r2 的约定，切换后把 `boundingSphere` 置 null，并核对状态全部复位。
- **night**：
  - 月夜的整体曝光是 `uExposure` 2.0、自动曝光 0.3、曲线 p50 42；Purkinje 在曝光后亮度 0.12–0.6 之间退出。
  - 窗光、灯笼要读出暖色，HDR 亮度最好 ≥ 0.6（曝光后），否则会被蓝移吃掉一部分。
  - 现在的窗光和倒影已经是暖黄。
  - 水中月影可以依赖 `SKY.uSunIrr`（月光量级）与 `ATMO.uSunColor`（looks 显式给的 0.05/0.058/0.075）。
- **props**：灯笼自发光同上，曝光后亮度 ≥ 0.6 能保住暖色。镜头 13 左侧远处的几盏小灯笼已经可见。
- **snow**：
  - 雪地 p90 213，不过曝，look 这边不需要再改。
  - 地面雪上有块状、像素化的深色斑，像是遮挡或覆盖图的分辨率不够，在镜头 12 的左下、右下最明显。
  - 镜头 13 左岸草地在月光下偏白，像霜，请确认积雪层在月夜确实关闭（代码上 `uSnow = 0`，可能只是月光加去饱和造成的）。
- **director**：镜头 12 的"左侧光"在物理上不成立（太阳会在正北）。若要立体感，可以把机位朝向改成东南，或者接受现在的阴天淡影。

## 已知问题
- 迭代过程中远端出现过别人模块的报错，`final` 时都已消失：
  - `water`、`mansions` 模块加载失败；
  - 一个着色器错误 `'V' : undeclared identifier`，判断来自正在改的 water/surface 或 materials/painted；
  - `rockery` 构建时 `forEach` 报错。

  这几次迭代的镜头 11 水面是黑的，结论以 `final` 为准。
- 镜头 11：紧邻园墙的城与园中主体到机位的距离差不多，空气透视无法单独把它压下去，根本上仍要靠 city 的屋面反照率差异和院中树。
- 镜头 13 的星空在 preview（spp 1）下星点约 1 px，没有抗锯齿；high 下累积后会更圆。星的数量偏多一点，可以把 `uStars.y` 从 0.05 再降。
- 细雪是屏幕空间的，雪片不会被前景遮挡，也没有景深关系。远景里雪片落在近处建筑前面属于正常，但不会"落到"地面上。
- 白天 1–11 不受 `_syncSkyUniforms` 影响，是按代码逐项推出的结论（见第 1 节），没有做改前、改后的逐像素 A/B：同一时间其他代理在改内容，前后图无法直接比较。

---

## 第 3 轮 snow：雪景积雪层（镜头 12）

依据：第四十九回"一夜大雪……四面粉妆银砌""十数株红梅如胭脂一般，映着雪色"；第五十回芦雪广"匝地惜琼瑶"。
原文短引写在 `src/core/snow.js` 文件头。

## 做了什么
1. **全局积雪层**（`src/core/snow.js`，新建）：`engine.patchMaterial` 给所有受光材质（Standard/Physical/Lambert/Phong）
   在 `#include <lights_*_fragment>` 之前注入积雪片段，反照率混向雪色（线性 0.78/0.80/0.845，略偏蓝），粗糙度改为 0.78，
   金属度和自发光按覆盖率压掉，法线往上抹平一半（雪把瓦垄、石缝填平）。程序化材质的缝隙 AO（`cgAO`，用于瓦沟、叶团）
   在积雪处放松，否则阴天里屋面雪会被压成灰色。叶片透光 `cgLeafTrans` 也按覆盖率压掉。
   - 覆盖率 = smoothstep(世界法线 y + 噪声) × 顶面暴露度 × 材质系数 × uSnow。法线用扰动后的法线，所以筒瓦垄的侧面留出
     一道道灰线，屋面读成"一垄一垄的白"；立面墙、柱、门窗、台阶踢面不积雪；墙头、栏杆扶手、台阶踏面、叠石顶面、地面积雪。
   - **顶面暴露度**：雪景镜头时用正交相机俯视全园（720 m 见方，preview 2048²、high 3072²，R32F 存世界 Y），只画受光、
     不透明、可见的网格。片元低于顶面 0.3–0.9 m 视为被遮挡（檐下台明、廊下、亭内），所以屋檐下没有雪。树冠类顶面
     （foliage- / leaf- / flora- 材质）标成"透雪"，只遮一半、过渡更宽（树下的雪薄一些）。水面画成 B = 2，水面以下的
     池底、溪床、没入水中的石脚都不积雪。我把双线性比较和 5 个采样点叠在一起，用来柔化滴水线，避免最近邻纹理的方块感。
     矮的实例（草、花、小道具，高度 < 0.8 m）不参与遮挡。
   - **材质系数**按材质名分类（也可以显式写 `mat.userData.snow = [amount, slopeBias, bury]`）：
     瓦面 `tile-*` 斜面也挂雪（bias −0.12）；松柏竹 `foliage-bai/pine/baipi/bamboo` 压雪团；红梅 `foliage-plum*` 只给 0.3，
     保留胭脂色；其他落叶树冠 0.45；地被 `flora-herb/moss` 按"埋在雪里"处理，覆盖与法线无关；水面 `water*` 不注入。
2. **树冠与竹**：植被都是 proceduralMaterial（MeshStandard），本来就走 patchMaterial，所以不用 flora 另外接入。叶片的弯曲法线
   朝上，冠顶自然压雪；树干、枝条的朝上面也落一点雪。vegetation/flora 本轮已经按方案把落叶树换成光枝、红梅开花，
   两边配合正常（见 `out/jpg/r3-snow/FA/shot12.jpg`）。
3. **水面**：水面材质归 night，night 已经做了雪景方案（水色转冷暗、静水）。积雪层不碰水面，水下也不积雪。薄冰 `uIce` 我没开，见请求。
4. **远景**：远处只淡出噪声（60–400 m），覆盖照常，园墙、园外屋顶海都积雪。顶面图以外的区域按"头顶是天"处理。
5. **性能与白天一致性**：方案切换用**着色器变体**来做。雪景镜头时受光材质换用带积雪的程序（缓存键后缀 `|snow3`），
   其他镜头用原来的程序，源码与不注入时逐字相同。切换时只把编译过的受光材质标脏，three 会在各材质已编译的程序之间切换，
   来回切换不会重复编译。白天和月夜镜头**零开销、逐像素一致**。不加 draw call、不加几何，
   雪景镜头只多一次俯视高度图渲染（首次约 30–100 ms，之后约 2–4 ms）。

## 接口
- `src/core/snow.js`
  - `SNOW`：共享 uniform，包括 `uSnow`（雪量，0 = 关）、`tSnowTop`、`uSnowBox`、`uSnowTexel`、`uSnowColor`（rgb + 粗糙度）、
    `uSnowParams`（法线阈值下沿 / 上沿、噪声幅度、调试）。
  - `snowPatch(shader, mat)`、`snowCacheKey()`：给 engine.patchMaterial 用。`setSnowVariant(on)` 切换变体。
  - `installSnow(engine, schemeOf)`：注册 onShot。`schemeOf(id) === 'snow'` 时打开积雪并重画顶面图，否则关闭。可逆、确定性。
  - `renderSnowTop(engine, {size, res, cx, cz})`：手动重画顶面图。
  - `snowParamsOf(mat)`：材质系数。各代理可以在材质上写 `userData.snow = [amount, slopeBias, bury]` 覆盖默认值；
    网格上写 `userData.snowNoOcclude = true`，它就不参与顶面遮挡。
- `src/modules/snow.js`（新建）：只调用 `installSnow`。已追加进 `MODULE_ORDER`，位置在 props 之后、clouds 之前，
  并写入 `registry.snow = { SNOW }`。**用 `only=` 迭代雪景时要带上 `snow`**。
- `src/core/engine.js`（追加式改动）：引入 snow.js；patchMaterial 的 onBeforeCompile 末尾调用 `snowPatch`；缓存键追加 `snowCacheKey()`。
- URL 参数：`snowPatch=0` 完全不注入（A/B 用）；`snowAmt=<0..1>` 调雪量；`snowShots=1,7` 只给这些镜头切积雪层，光照不变；
  `snowDbg=1` 显示覆盖率，`=2` 显示暴露度。试验整套雪景可以用 `lookcopy1=12`，它会把 look 和 schemeOf 一起带过去，不用改 shots.js。

## 构建耗时与三角形
- 构建：snow 模块 0 ms，不增加几何，三角形 +0，draw call +0。
- 雪景镜头：顶面图首次 30–100 ms（全世界 1086 个遮挡网格），同一镜头再次 applyShot 约 2–4 ms。积雪变体首次编译并入
  镜头 12 的着色器编译。白天和月夜镜头没有任何额外开销。
- 全世界 preview，`--shot 12,1,13` 一次构建：buildMs 13.2 s，镜头 12 约 9.6 M 三角形、1350 次 draw call（这是世界本身的量，不是 snow 加的）。
- 镜头 12 颜色分位（全世界 preview）：p02 20、p10 43、p50 124、p90 211、p98 234（look 目标 p50 ≈ 128、p90 ≈ 214）。

## 验证
- 镜头 12 全世界：`out/jpg/r3-snow/FA/shot12.jpg`。近景屋面：`out/jpg/r3-snow/c/shot12.jpg`（cam12 拉近）。
- 镜头 1、5、7 套雪景（只是本地试验，`lookcopyN=12`）：`out/jpg/r3-snow/h/shot1.jpg`（翠嶂石顶积雪）、
  `out/jpg/r3-snow/j/shot5.jpg`（溪水不积雪、板桥扶手、院墙）、`out/jpg/r3-snow/b/shot7.jpg`（省亲别墅屋面海）。
- 可逆与一致性。为避开其他代理中途推送代码，以下比较都在同一次推送、同一个私有远端目录 `~/hongloumeng-snow` 里完成：
  - 只构建部分模块时，`--shot 12,1,7` 里的 1、7 与单独渲染的 1、7 逐像素一致（PSNR inf）。
  - 全世界：`snowPatch=0` 与默认相比，镜头 1、13 逐像素一致（inf）。`--shot 12,1,13` 里的 13 与单独渲染的 13 一致（inf）。
  - 全世界 `--shot 12,1` 里的 1 与单独渲染的 1 有 1–2 个像素差 1 级（PSNR 111 dB）。`skip=snow` 时差异完全相同，
    说明来自其他模块的镜头切换（可能是 vegetation 的 "shot LOD (snow)" 或 flora 红梅切换），与 snow 无关。见已知问题。

## 给其他代理或下一轮的请求
- **night（水面）**：雪景水下已经不积雪，水面交给你们。如果以后有能看到芦雪庵溪面或大池的雪景镜头，建议在
  `WATER_SCHEMES.snow` 里开 `uIce ≈ 0.3`（近岸薄冰）。镜头 12 画面里没有水，本轮没开。
- **vegetation / flora**：积雪按材质名分类：`foliage-<树种>-*`、`flora-herb/moss`、`leaf-*`、`tile-*`。新增材质如果需要不同的积雪量，
  写 `material.userData.snow = [amount, slopeBias, bury]` 就行，不用改 snow.js。雪景里落叶树已经是光枝，冠上的雪看起来合理；
  侧柏（bai）雪团偏厚，如果显得太白，可以给它的材质写 `userData.snow = [0.8, -0.05, 0]`。
- **look**：雪反照率是线性 0.78/0.80/0.845，粗糙度 0.78，可以通过 `SNOW.uSnowColor` 调。曲线目标已经达到（p90 211）。
  地面近乎纯白、层次不多，如果要更多起伏，可以考虑在雪景里加强 AO 或天空方向性（`uSkyFalloff`）。
- **director**：镜头 12 构图已经可以按雪景定稿。前院红梅（flora）在雪中很醒目。
- **perf**：积雪是着色器变体，只在雪景镜头编译和使用，白天无开销。顶面图在每次雪景 applyShot 都会重画
  （确定性优先，2–4 ms），不需要优化。

## 已知问题
- 渲染时其他模块的报错我没处理，只用 `only=` 隔离了：`rockery/cuizhang.js` 在 `plan()` 处报错（部分构建时出现，归 terrain-water）。
- 全世界 `--shot 12,1` 中的白天镜头 1 有 1–2 个像素差 1 级，`skip=snow` 时同样存在，不是 snow 引入的（见"验证"）。
- 顶面图覆盖园心 720 m 见方，更远的京城屋顶下的檐下地面不做遮挡（远景看不出）。
- 草、花等矮实例不参与遮挡，所以花丛下的地面也有雪（符合"一夜大雪"）。高度在 0.8 m 以上的花灌木会在地面留下略浅的雪影。
- 远景树的 billboard 在俯视高度图里只是一条线，几乎不遮挡；这些树都在远处，看不出来。
- 远端私有目录 `~/hongloumeng-snow`（node_modules、generated 是指向 `~/hongloumeng` 的符号链接），只用于一致性比较，可以删除。
  这个目录里的渲染不走主目录的 GPU 锁，以后的比较请尽量少用。

---

## 第 3 轮 night：中秋月夜的水中月影、窗内暖光，雪景水面

原著依据：第七十六回"凸碧堂品笛感凄清，凹晶馆联诗悲寂寞"——"只见天上一轮皓月，池中一轮水月，上下争辉，如置身于晶宫鲛室之内"；
联句到"寒塘渡鹤影，冷月葬花魂"，"已是四更"。雪景见第四十九、五十回。各文件头已写明。

渲染：`out/jpg/r3-night/`。主要几组：
- `final/shot13.jpg`、`shot8.jpg`、`shot10.jpg`：全世界 preview，不加 only。
- `noveg/shot13.jpg`：skip=vegetation，岸树不挡月时月路与水月的完整效果。
- `az270/shot13.jpg`：月亮方位改为 270°、高 14° 的试验，见"请求"。
- `g/crop.jpg`、`d/crop_path.jpg`：只建 terrain、water、longcui、ouxiang，看月路细节。
- `snowt/shot12.jpg`：雪景水面加薄冰，借镜头 13 机位看。

## 做了什么

### 1. 水中月影（`src/water/surface.js`、`src/water/reflection.js`）
- **倒影里的月盘**：`reflection.js` 新增 `REFL_OPTS.keepDisk`。月夜方案下，反射 pass 保留天空的月盘，所以平面反射里能看到清晰的月轮；风小的地方月轮碎成几片，仍读得出是圆的。白天仍按第 2 轮去掉日盘。
  - 反射缓存键加入 keepDisk 和镜头 id：同一机位换方案时一定重渲。
- **月路**：在水面自发光钩子里加了一个解析项 `uMoonPath`，由三部分组成。
  - 包络：Cox–Munk / Beckmann 形式的波面斜率分布，用半程向量加上可分辨波纹的斜率来算。低月时光带自然是竖长横窄的。
  - 碎银：水面按 1/`uGlitCell` 米分格，每格一块随机斜率的小面（Box–Muller 高斯），斜率对上的格子在格内一个随机位置闪一个小圆斑。闪点的期望值等于包络，所以远处一格小于一个像素时，平滑过渡成连续光带，亮度不跳变。闪点随 `uTime` 每 0.2 s 换一次，对视频有用；时间是确定性的。
  - 遮挡：直接查平面反射的深度图，朝月方向那一点如果是物体而不是天空，就没有月路。这等价于月光在水面上的阴影：岸树、山、馆挡住的地方没有月路。深度取 5 点平均，避免柳叶卡片在月路上划出梳齿状条纹。
- **其他月夜参数**（`WATER_SCHEMES.moon`）：
  - 细波 ×0.3（"微风细波"）。
  - 倒影里的天空不再压暗偏青：`uSkyRefl` 改为 (0.42, 0.45, 0.5)。
  - GGX 直射高光 ×0.15（`uDirSpec`），由月路取代。
  - 月路方向跟随 `SKY.uSunDiskMode / uSunDiskDir`：look 如果改用美术指定的月盘方向，月路会自动对准。
- **方案切换**：`attachScheme()` 在构建时给每块水面（大水面和全部 `createPoolWater` 小水池）拍一张受控 uniform 的快照。每次 `onShot` 先复位快照，再按 `schemeOf(shot.id)` 叠加方案，所以切换可逆。

### 2. 窗内暖光（新建 `src/core/night.js`，在 `src/materials/painted.js` 末尾追加）
- 简报说"arch-cn 的窗纸材质"，实际上槅扇窗纸画在彩画图集里，材质是 **`src/materials/painted.js`** 的 `paintedMaterial()` 和 `leafMaterial()`，不在 `src/arch-cn/`。所以我**没有改 arch-cn 的任何文件**，只在 painted.js 上做了追加式改动：
  1. 文件末尾新增 `WIN_GLOW`（共享 uniform）、`winGlowUniforms()`、`WIN_GLOW_HEAD`、`WIN_GLOW_EMISSIVE`。
  2. `leafMaterial()` 和 `paintedMaterial()` 的 uniforms、head 各追加了这些项，并加了 `emissive` 钩子。其余一字未改。
- 发光区域的判定：
  - 只认图集里 leaf.0..7 的棂心窗纸矩形（按 UV 换算）。
  - 用掩码图的浮雕高度区分纸和棂条：纸在 25/255，棂条在 240。所以透过棂心花格读得出格子；远处 mip 平均后，变成按纸面占比的均匀暖光。
  - 灯在室内桌上：纸面下部亮、上沿渐暗，扇与扇之间略有明暗。
  - 纱色变体（霞影纱、碧纱等）透出的灯色按纱色染色。
- 点亮方式：
  - 颜色是线性 (1.0, 0.62, 0.28)，强度 0.6。
  - 只在 `schemeOf === 'moon'` 时点亮。
  - 按世界坐标圈选：凹晶溪馆 1.0、凸碧山庄 0.9、芦雪庵 0.45、藕香榭 0.35。圈选可以用 `registry.night.setSites()` 修改。
- 安装：`installNight(engine)` 由水面方案钩子顺带安装，只装一次（见"请求"）。

### 3. 灯笼和窗口的倒影
- 平面反射 pass 用的就是场景里的原材质，所以 props 的灯面自发光、我的窗光都会进倒影；全世界渲染里馆窗和沿岸灯笼在水中都有暖色倒影（`final/shot13.jpg`）。
- 我**没有加点光**，回复 props 的问题：月夜着色器里的点光只有 props 那 4 盏。

### 4. 雪景水面（镜头 12）
- `WATER_SCHEMES.snow` 的设置：
  - 水色转冷、转暗：`uScatter` 约 (0.005, 0.009, 0.011)。
  - 静水：细波 ×0.22，`uCalm` 0.85。
  - 倒影天空冷灰：(0.24, 0.26, 0.3)。
- 预留了**薄冰** `uIce`（0..1）：近岸浅水先结冰，冰缘按噪声破碎，灰白、哑光、不透明，冰上有斑驳薄雪。缺省是 0，snow 代理有需要时开。效果见 `snowt/shot12.jpg`（uIce 0.6）。
- 镜头 12 的画面里实际没有水面，这项只对以后的芦雪庵雪景镜头有用。

### 5. 白鹤（可选）：本轮没做
月影受岸树遮挡是更要紧的问题，见下。

### 确定性和白天不变
- `only=terrain,water,longcui,ouxiang,yihong` 下：
  - 先渲 13、12 再渲 8、10，与单独渲 8、10 的 PNG **md5 完全相同**。
  - 与"我的三个文件回退到 337a014"的参照比，镜头 10 md5 相同；镜头 8 只有约 2 个像素差 1 个色阶（YMAX = 1，平均 1e-6）。这是着色器代码变了以后 GPU 编译的浮点舍入差异，肉眼和对比度 ×20 的差图里都看不出来。
- 全世界渲染下镜头 10 在 13 之后渲染，凸碧堂旁有一处藤花不同（`out/jpg/r3-night/c10.jpg`，左右对比）。这来自 flora/vegetation 的按方案切换，不是水面，请 flora 检查。

### 开发参数
- `?winGlow=<强度>`
- `?waterMoon=<JSON>`、`?waterSnow=<JSON>`：覆盖方案字段，例如 `{"uMoonPath":0.4,"waveMul":0.5,"uIce":0.6}`。

## 接口
- `src/water/surface.js`：
  - `WATER_SCHEMES`（`day` / `moon` / `snow`）：字段可以是任意受控 uniform，另有 `waveMul` 和 `keepDisk`。
  - `applyWaterScheme(sc)`：可逆切换。
  - `WATER_STATE.scheme`。
  - 新 uniform：`uMoonPath`、`uMoonSig`、`uGlitCell`、`uDirSpec`、`uIce`（各水面 `uniforms` 上都有）。
- `src/water/reflection.js`：`REFL_OPTS.keepDisk`。
- `src/materials/painted.js`：`WIN_GLOW = { uWinGlow, uWinGlowCol, uWinSites[8], uWinSiteN }`。
- `src/core/night.js`：
  - `installNight(engine)`。
  - `engine.registry.night = { sites, glow: WIN_GLOW, setSites([[x, z, 半径, 强度], …]), color }`。

## 构建耗时与三角形
- 没有新几何，三角形 +0；水面模块构建 144 ms，与第 2 轮相同；night 安装 < 1 ms。
- 着色器：
  - 月路分支只在 `uMoonPath > 0` 时执行（每像素一次哈希、5 次深度采样）。
  - 窗光分支只在 `uWinGlow > 0`、并且落在棂心矩形内时执行。
  - 白天的额外开销只有几次 uniform 比较。
- 全世界 preview（镜头 8、10、13）：建 13.9 s，14.6 M 三角形，1610 次 draw call。这次的建造时间受其他代理改动的影响，单看我的模块没有变化。

## 给其他代理或下一轮的请求
- **look / director（最重要）**：现在的月亮方位 255°、高 16°，在镜头 13 里**看不到"池中一轮水月"**。
  - 原因：反射月亮的水面点在 (9, −104) 左右（机位离水面 5 m，水面点距机位 17 m）。从这一点朝 255° 仰 16° 看去，正好被西岸的柳树挡住。高 10 m 的树要在 35 m 以外才不挡，物理上就是月光在水面上的影子。
  - 我已用 `look13={"sun":{"azimuth":270,"elevation":14}}` 试过（`out/jpg/r3-night/az270/shot13.jpg`）：月亮落在画面中上 (628, 280)，正下方的池面上有完整的月轮倒影、碎银月路，与馆窗的暖色倒影左右相对，"上下争辉"读得很清楚。
  - 建议 look 采用 270° / 14°。月盘现在贴着一朵云的下缘，需要挪开那朵云或调整云量。
  - 如果必须保持月亮在左上 (336, 213)，就要请 vegetation/flora 清掉一条廊道：从 (9, −104) 出发，沿方位 255° 到 (−30, −93)，左右各约 5 m，这一带不能有高于 0.28 × 距离的树（也就是 35 m 以内不要有柳树）。
- **director**：`installNight()` 现在由水面钩子顺带安装（只用 `only=` 不建 water 时没有窗光）。建议在 `src/world/index.js` 的 `buildWorld` 末尾显式调用一次（幂等）。COMPOSITION 第 4 节写的"池中月影在 (850, 800)"与月亮 (336, 213) 不在同一条竖线上：倒影只会出现在月亮的正下方，请按实际方位更新。
- **props**：我没有加点光，月夜的点光总数仍是你的 4 盏。灯笼在水中的倒影已经确认可见。
- **snow**：要薄冰时，把 `WATER_SCHEMES.snow.uIce` 设为 0.3–0.7，或者告诉我数值由我来设。镜头 12 视野里没有水面。
- **flora**：全世界渲染里，镜头 10 在 13 之后渲染时凸碧堂旁的藤花不同（`c10.jpg`），请检查方案切换的复位。
- **下一轮**：白鹤（"寒塘渡鹤影"）可以做成静态几何：一只掠水的白鹤剪影，放在月路上方，只在月夜可见。需要先定下月亮方位。

## 已知问题
- 按现在的月亮方位，全世界镜头 13 的月路和水月几乎全被岸树挡掉（见上）。不建植被、或月亮改 270° 时效果完整。
- 碎银闪点在 preview（1 spp）下是单像素硬边；`high` 多采样后会柔和，还没有用 high 核对。
- 窗光圈选是按锚点圆圈划的。圈内其他使用槅扇图集的建筑也会亮，比如芦雪庵一带如有别的槅扇。目前镜头 13 视野里没有看到误亮。
- 镜头 8 与第 2 轮相比有约 2 个像素差 1 个色阶，是着色器编译的舍入差异，见上。

---

## 第 3 轮 · terrain-water（地形 / 水 / 叠石 / 园外城市）

渲染目录 `out/r3-terrain-water/`：`base` 是开工时的基线；`a`–`g` 是迭代过程（`b`、`c` 含翠嶂南面、洞口、北口近景，`d` 含凸碧南坡近景，`f` 是中轴甬路近景）；
`prev1`、`prev2` 是在远端 node 里对翠嶂 SDF 直接光线步进的形体预览（不走 GPU）；`final` 是收尾时镜头 1、2、6、7、10、13 的全世界 preview（不加 only）。

## 做了什么

### 1. 翠嶂返工（镜头 1）
第十七回："往前一望，见白石崚嶒，或如鬼怪，或如猛兽，纵横拱立，上面苔藓成斑，藤萝掩映，其中微露羊肠小径。"

第 2 轮的三四列直立石笋读成一排灰白尖耸的"石林"。本轮改写 `src/rockery/cuizhang.js`，翠嶂改用新的 `massifPlan`，陡坎石壁仍用原来的石笋写法（`pillarPlan`）。

- **形体**：横卧的圆角大石块分层叠起。
  - 每层高 1.9–2.8 m，层里沿走向排 4–8.5 m 长的石块，前后 1–3 块。
  - 层层向后收进，越往上越短、越窄，整座山是一座浑厚、横向舒展的石山。
  - 轮廓 = 峰间山脊（12.4 m）与各峰高斯的较大者。峰有主次：
    - 主峰 19.5 m，偏西，在曲径西侧；
    - 次峰约 16.8 m，在东；
    - 东西两端各一座约 13 m 的矮峰；
    - 洞顶上方一道 14.6 m 的石梁，不留豁口。
  - 主峰、次峰顶上各有一块外挑的"头"（"或如鬼怪，或如猛兽"）。
  - 山脚 4 处向南开口的洞穴，山前 6 块横卧散石。
- **皱**：改为横向——水平层纹与凹槽，加团块起伏；透漏的孔道只在少数处。
- **山芯**：`layout.HILLS[0]` 从 13 m 压到 5.5 m。石块构成山体，土坡只在石隙间露出来。
- **曲径**：
  - 石洞（`heightfield.CUIZHANG.cave`）从 0.22–0.60 延长到 0.22–0.72。洞顶上就是山脊，北段石峡不再把山脊劈开。
  - 去掉"石衬"。山芯压低后，石衬在北口成了一片片薄板。
  - 洞壁与峡壁的起伏加大。
- **苔藓**：材质 `stoneCuizhang` 的 moss 从 1.0 调到 1.2，石色略偏青，雨痕减弱。`cnShade` 本来就按朝上的面加凹处 aCavity 混青苔，横卧的叠法顶面多，绿得明显。
- **挂点**：
  - 33 个藤萝挂点（`slots.vine`，`host:'rock'`，`site:'cuizhang'`），在各层前缘石块的南面，少数在北面；
  - 5 个层间台面小树挂点（`slots.specimen_tree`，油松 3.5–5.5 m 或灌丛，y 已落在石面上）；
  - 19 个山脚蕨草挂点（`slots.herb`）。
  - flora 与 vegetation 已经在接这些挂点：渲染里能看到藤萝和台面上的树。
- **烘焙**：版本升到 `cz7`。烘焙命令：
  ```
  tools/remote.sh node tools/bake.mjs cuizhang
  ```
  本轮已在远端跑过，耗时 24 s，产出 4 个文件：

  | 文件 | 大小 | 顶点数 |
  |---|---|---|
  | `range-cz7-cuizhang-0_150-p.bin` | 8.7 MB | 167 k |
  | `range-cz7-cuizhang-0_150-h.bin` | 17.0 MB | 325 k |
  | `range-cz7-scarp0-12_-129-p.bin` | 0.5 MB | — |
  | `range-cz7-scarp0-12_-129-h.bin` | 1.0 MB | — |

  - 旧的 `range-cz5-*`、`range-cz6-*` 留在远端没有删，perf 清理时可以删。
- **对照 ref1**：`final/shot1_cmp.jpg`。
  - 翠嶂现在是一座带苔藓的分层石山，从正门屋脊以上露出 6–10 m，主峰、次峰高出。
  - 省亲别墅的黄瓦只在次峰右侧露出一小角。
  - 左前油松、右前国槐和翠嶂周边的散树仍然遮掉一部分山体（这些是 director / vegetation 的树）。

### 2. 镜面石
- 新的镜面石在洞口正上方，即曲径洞内 3.6 m 处的路线中心：一块 3.2 × 2.1 m 的平整石板。
  - 石面朝南，石面 z = 洞口路线 z + 1.5，中心高为地坪 + 5.3 m（世界 y 6.3）。
  - 背后有一块衬石把石板与山体连成一体。
- SDF 的处理顺序（保证字面是一个平面）：
  1. 先把字面范围外扩 0.25 m、前方 1.2 m 内的乱石削平；
  2. 再并入石板，石板不加皱；
  3. 这一步放在曲径切口之后，曲径也切不到它。
- 挂点与 `rangeInfo().mirrorStone` 一致：`pos [-0.363, 6.3, 156.116]`（石面前 1 cm），`facing 180`，`size [2.9, 1.8]`。
- props 已经在自动贴字：`b/shot3`、`b/shot4` 里能看到"曲径通幽"贴在石面上。
- `c/shot4` 里字只露出一角。这是 props 本轮同时在改石刻贴面造成的；我这边的石板几何在 b、c 两次之间没有变。请 props 复核。

### 3. 凸碧南坎 27/33 与主山南坡
- **原因**：坎脚线西端 6 个点压在 longcui 的"凸碧—凹晶"蹬道占地上（tag `'longcui-trail'`，`sites/longcui/trails.js`："绕过凸碧南坎西端"），被整点丢掉。
- **修改**：坎面石壁本来就是 SDF 叠石山，坎脚线不再按别人的占地截断，只去掉临水的点。
  - 坎脚落石和坎脚占地逐点避让别人的占地与新的石径。
  - 落石从 4 处增加到 6 处。
  - 日志现在是 `凸碧南坎 33/33 (坎脚避让 石径×5 longcui-trail×6)`。
- **南坡（镜头 10 正对的坡面）**：
  - **穿坎石径**：从凹晶池北岸穿过凸碧南坎，直上山顶平台南沿，路线写在 `layout.SCARPS[0].path`。
    - `heightfield.applyScarps` 在石径两侧 1.4–3.4 m 内让开一道豁口；
    - 陡坎 SDF 在石径处劈开一道露天石峡，峡底随地面；
    - rockery 沿线铺 18 段黄石蹬道（踏步 0.62 m），占地 tag `'rockery'`；
    - 石径两侧有太湖石、蕨草和灌丛挂点。镜头 10 里这条石径把凹晶馆与凸碧堂连起来（"一上一下"）。
  - **南坡叠石**：9 处太湖石组 / 黄石堆。5 处放上；4 处压在 longcui 蹬道上，避让掉了，日志 `skipped south …` 里列出。每处配 2 个灌丛挂点和蕨草挂点，flora 和 vegetation 可以接着补。

### 4. 凹晶低平台
新增 `layout.PLATEAUS` 第二项：

```
{ name: '凹晶馆台', c: [-6, -123.5], half: [7.2, 4.6], top: 1.5, r: 2, edge: 1.6 }
```

- 依据第七十六回"因洼而近水，故颜其额曰'凹晶溪馆'"。
- 平台顶面 1.5 m，北缘按高差放坡接回山坡。
- sites 的 `aojing.js` 已经按名含"凹晶"读取，台面 = 平台 + 0.12。`final/shot10`、`shot13` 里馆台比第 2 轮低约 0.6 m，贴水。
- 注意：园路寻路（masks.js）把所有平台内部视为不可通行，所以园路不会穿过馆台。

### 5. 镜头 7 中轴石板路上的椭圆绿斑
- **原因**：省亲别墅中轴甬路是 sites/xingqin 用 `buildPavingPath`（slab，宽 5 m）铺的，只在两侧边缘按 heightAt 取高，路心是线性插值。地坪微起伏在路心比路面高，地形从路面下透上来。
- **修改**：在 `layout.DITCHES` 追加一项 `{ name:'省亲别墅中轴甬路', kind:'underpave', width:4.4, depth:0.16, pts:[[32,15.5],[32,51.5]] }`。
  - 沿路心挖 0.16 m；半宽 2.2 m 外为 0，路边和路牙处的地面不变。
  - `kind:'underpave'` 表示不放水。
  - `f/` 的近景和 `final/shot7` 里绿斑都没有了。

### 6. 镜头 2：桥东南岸叠石、南岸土路让开
- **土路**：`masks.trailOffset` 在 x −2…62、z 98…128（边缘 8 m 平滑）内再离溪 3.5 m，土路离水约 8–9.5 m。director 已经在右前恢复了框景松（`g/shot2`、`final/shot2`）。
- **叠石**：溪与路之间加了 6 堆圆浑的太湖卧石和 3 处临水点石。
  - 桥前（画面中部）的压低，左缘近机位的大；不立尖峰，避免挡住桥洞。
  - 加了一株桃（29.8, 113.8）、2 个灌丛挂点和 4 个蕨草挂点。
  - rockery 日志里 `qinfang groups` 从 6 增加到 12。

### 7. 园外：镜头 6 的低多边形尖丘
- **原因**：这些尖丘是 `terrain/landmarks.js` 的院树简模，二十面体又高又尖，离园墙约 30–120 m。用 `only=terrain` 的渲染确认过（`t6.jpg`）。
- **修改**：
  - 离园墙 260 m（`CROWN_NEAR`）以内不再画简模树冠，交给 vegetation 园外的真树（scatter.js 第 4 节在园外 6 m 起已经在种）。
  - 简模树冠压矮：高 / 半径从 1.4–1.9 改为 1.05–1.45。
  - 院树简模从 6626 团减到 6034 团。
- `final/shot6` 里园墙外是真树和屋顶。

### 8. 烘焙文件是否纳入 git
远端 `generated/` 现有 51 个文件，97 MB。与我相关的：

| 组 | 文件 | 大小 | 不烘焙时的首次构建代价 |
|---|---|---|---|
| 叠石库 preview（`rk-v4-p-*`） | 8 | 7.5 MB | 约 4–5 s |
| 叠石库 high（`rk-v4-h-*`） | 8 | 18.3 MB | — |
| 翠嶂 + 陡坎（`range-cz7-*`） | 4 | 26.0 MB（翠嶂 p 8.7、h 17.0；陡坎 p 0.5、h 1.0） | preview 约 8.1 s（本轮实测） |
| 远山（已在 git 例外里） | `terrain-far-hlm1-160.bin` | 0.25 MB | — |

建议：**不把这些烘焙纳入 git**。理由：
- **对远端没用**：`tools/remote.sh` 的 rsync 明确排除了 `generated/`。远端渲染节点的烘焙文件只能在远端生成，提交到 git 帮不上远端。
- **只对新克隆的本地浏览有用**：本机 serve.mjs 自己看。
- **会让仓库持续变大**：翠嶂一个版本就 26 MB，每次改生成器都要改名重烘，git 历史会一直累积。

如果要照顾新机器，有两个替代办法：
- 在 `remote.sh --setup` 后加一句 `node tools/bake.mjs cuizhang && node tools/bake.mjs rockery`；
- 或者只把最小、最稳定的 `range-cz7-scarp0-*-p.bin`（0.5 MB）按 `.gitignore` 现有写法加例外，即 `!generated/range-cz7-scarp0-12_-129-p.bin`。这一项收益很小，不建议为此专门加。

## 接口
- **`registry.cuizhang`**：`{ mirrorStone, path, cave, footprint, mesh, vines, trees }`。`vines` / `trees` 是新增的。
  - **`mirrorStone`**：`{ pos:[x,y,z], facing:180, size:[w,h], text:'曲径通幽' }`。`pos` 在石面前 1 cm，石面是平面，字面范围内没有起伏。
- **挂点**：
  - `slots.vine`：翠嶂层前缘，`host:'rock'`、`site:'cuizhang'`、`size:[宽, 高]`、`facing` 为 180 或 0；
  - `slots.specimen_tree`：翠嶂层间台面，`{ pos, facing, size, tag/species:'pine'|'shrub', site:'cuizhang', host:'rock' }`，y 已落在石面上，比石面低 0.35 m；
  - `slots.herb`：山脚蕨草。
- **`layout.PLATEAUS`**：新增 `'凹晶馆台'`（顶面 1.5 m）。`registry.terrain.plateaus` 同步。
- **`layout.SCARPS[].path`**：穿坎石径，世界坐标折线。
  - `heightfield.scarpLines()` 的返回值带 `path`；
  - 地形与陡坎 SDF 都在石径处让开；
  - 沿线占地 tag `'rockery'`，半宽 1.2 m。
- **`layout.DITCHES[].kind`**：`'underpave'` 表示路面下的让位挖低，不是水沟。xiaoxiang 只按名字读自己那一项，不受影响。
- **`rockery/cuizhang.js`**：
  - 新导出 `rangeSDF(spec)`，调试和预览用；
  - 规格新增 `massif: { peaks, ridgeH, depth0, crestV, caves, skirt }`；
  - 陡坎规格可带 `path / pathW / cave:[0,0] / floorGround`。
- **城市**：`terrain/city-plan.js` 的 `insideWall(x, z, m = 0)` 接口说明（给 flora 修园外散树越墙用）：
  - 返回点是否在内城城墙**内皮**以内；
  - 城墙外皮矩形 `WALL = { x0:-1760, x1:1660, z0:-1420, z1:1820 }`，墙厚 `WALL.base = 16 m`，所以内皮是外皮各边向内 16 m；
  - `m` 是外扩量：`m > 0` 放宽到墙内皮以外 m 米，`m < 0` 收进到墙内 |m| 米；
  - 园外散树建议用 `insideWall(x, z, -(树冠半径 + 2))`，整棵树冠都留在墙内。北墙内皮在 z = −1404。

## 构建耗时与三角形
全世界 preview（`final`，不加 only，含其他代理本轮当时的改动）：
- 整园构建 5.0 s。
  - terrain 1557 ms：地块 3.38 M 三角形（并集），京城 1.02 M；
  - water 95 ms；
  - rockery 布置 51 ms，叠石山已烘焙，读取 15 ms。
- 最后一个镜头 1697 次 draw call，16.1 M 三角形（全场景）。
- 翠嶂 + 陡坎 SDF 山体：preview 364 k 三角形（第 2 轮 407 k）；high 版翠嶂 325 k 顶点，约 0.65 M 三角形。
- 叠石实例：总量 3.89 M（第 2 轮 3.32 M，主要是镜头 2 东南岸和南坡新增的石块），单镜头 LOD 后约 0.3–0.5 M。
- 未烘焙时，翠嶂 + 陡坎在浏览器里现建约 8.1 s（preview）。
- 页面日志里没有我引入的报错或警告。

## 给其他代理或下一轮的请求
- **props**：
  - 镜面石按新的 `mirrorStone` 重新贴字（`pos [-0.363, 6.3, 156.116]`，`size [2.9, 1.8]`）；
  - `c/shot4` 的近景里字只露出一角，可能是 `stoneDepth` 求交时命中了石板以外的三角形。现在的石面是一个平面，深度应该全是 0。
- **flora**：
  - 翠嶂新的 33 个藤萝挂点和 19 个蕨草挂点；
  - 凸碧南坡新增的灌丛和蕨草挂点：5 组叠石、石径两侧；
  - 镜头 2 东南岸叠石间的 4 个蕨草挂点；
  - 园外散树越过北城墙：请用 `insideWall(x, z, -(r + 2))` 过滤（见"接口"）。
- **vegetation / director**：
  - 镜头 1 翠嶂前后的散树（左侧大槐、右侧团树）挡住了石山的东西两翼。如果想让翠嶂在 ref1 里那样占满画面上半，可以在翠嶂四周（|x| < 30、z 136…160）给 `hero` 点或减散树；
  - 镜头 2 南岸土路离溪 8–9.5 m，框景松的位置已经让出来。
- **sites（longcui）**：
  - 凹晶平台已加（顶面 1.5 m），aojing.js 已读到；
  - 南坡 4 处叠石被"凸碧—凹晶""凸碧—园路"两条蹬道占地挡掉。如果蹬道路线再调整，叠石会自动补上。
- **perf**：
  - 远端 `generated/` 里的 `range-cz5-*`、`range-cz6-*`（约 46 MB）已经不用了，可以删；
  - 叠石实例增加了约 0.5 M 三角形，在单镜头 LOD 后影响很小。

## 已知问题
- 翠嶂石面的竖向雨痕来自通用石材着色 `materials/stone.js`，不是我的文件。在北口高大的峡壁上，近看仍有平滑的竖条。
- 凸碧南坎本身在镜头 10 里仍不显眼：坎高 4.5 m，坎前坡本来就陡。南坡靠新石径和叠石已经不秃。要让坎读成一道石壁，需要把坎脚线下移、坎高加到约 7 m，并重新核对 longcui 的两条蹬道，留给下一轮。
- 南坡 9 处叠石只放上 5 处，其余被 longcui 蹬道占地避让掉。
- 镜头 2 的东南岸卧石用的是圆浑的太湖点石库，堆在一起略显同质。下一轮可以混一些青石、黄石，再加一两块横卧大石。
- 本轮只做了 preview 核对，没有跑 `--quality high`。

---

## 第 3 轮 · flora（植被 / 花草）

## 做了什么

1. **季相按镜头切换（可逆，两版都建好）**：`modules/vegetation.js`、`modules/flora.js` 的 `engine.onShot` 按 `world/looks.js` 的 `schemeOf(shot.id)` 切换，`--shot all` 来回切换结果一致。
   - 雪景（镜头 12，第四十九回"一夜大雪""十数株红梅如胭脂一般"）：梅换成孪生变体 plumRed（满枝红梅、无叶）；落叶树（`materials/foliage.js` DECID：柳槐榆银杏梧桐、桃杏海棠梨玉兰、灌木）叶片按噪声丢弃，只剩灰褐枝梢，叶影不投；常绿（松柏竹）保留，积雪由 snow 代理的 snowPatch 负责。flora 的野花、牡丹、芍药、红蓼、地被、蔷薇、紫藤藏起，草与芦苇换枯黄材质 `flora-herb-dry`。
   - 月夜（镜头 13，第七十六回中秋）：花木的花瓣色换成叶色；野花、牡丹、紫藤藏起；山坡花灌丛换只叶几何。
   - 删除旧的 `registry.plumBloom` / `?plumBloom=1`。开发参数 `?vegSeason=snow|moon|day`。
2. **栊翠庵墙内东南角**（director r3）：`scatter.js` 的院落随机配景在庵心东、南各 4 m 以外不种，红梅读得出（镜头 12）。
3. **翠嶂"藤萝掩映"**（第十七回）：`flora/garden.js` vineWall 加 `leafK / dens / hangLen` 与紫藤花序（`flowerKind:'wisteria'`）；翠嶂（site 'cuizhang'）石面藤约四成换紫藤（叶放大、垂藤成帘、淡紫花序），共 123 片；层间台面小树挂点由 vegetation 按 specimen_tree 种。
4. **主山南坡**（镜头 10）：hillShrubs 在朝南坡面灌丛密度约 ×3、尺寸 ×1.4，空当里 3–6 簇放大的草 / 狗尾草成团的野草。
5. **镜头 2 桥东南岸桃花**（第十七回"佳木茏葱，奇花闪灼"）：岸上被岸石组与山道占满，按"叠石间的桃花"直接种两株（force，英雄物遮挡检查照旧），画面左中桥头可见。
6. **京城树**：`scatter.js` 第 4 节用 `terrain/city-plan.js` 的 `insideWall`——城墙、护城河上不种；城外只在地形着色器画的田块防护林带上稀疏种一行（`fieldEdge` 与 `terrain/material.js` 同一田块网格公式）。
7. **黄绿"萤火虫"亮点与 hs1 NaN 的根因**：叶片材质的 varying 在 MSAA 下对亚像素细叶片外插（采样点落在三角形外），uv / 法线 / 顶点色外插出界 → 过亮的点，极端时 NaN 紫斑。`flora/foliage.js` 的 leafMaterial 把 color / normal / vLeafUv 改为 `centroid varying`。验证：镜头 13 芦苇、镜头 4 花丛亮点消失；hillShrub 种子恢复为 `'hs' + i`（不再靠换种子绕开）。
8. 叶图集烘焙（可选）：未做，图集 canvas 绘制每次约 70 ms，收益小。

## 接口

- `materials/foliage.js`：`export const FOL_SEASON = { uSeason }`（0 暮春 / 1 雪 / 2 月夜）；SPECIES 字段 `decid`、`petal`；新树种 `plumRed`。
- `vegetation/instances.js`：`VegSystem.season`；variant 可选字段 `season`（'snow' | 'nosnow'）、`twin`（孪生变体，随 add 一起放实例）、`bareInSnow`。
- `flora/garden.js`：`vineWall(rng, { leafK, dens, hangLen, flowerKind:'wisteria' })`（新增选项，旧调用不变）。
- `modules/flora.js`：消费 vine 挂点的 `site:'cuizhang'`；FM.herbDry（材质名 `flora-herb-dry`，snow 代理按 `flora-herb` 前缀会给积雪）。
- READY 已更新（`src/vegetation/READY`）。

## 构建耗时与三角形

- 全世界 preview `--shot all`：buildMs 12.7 s（vegetation 0.94 s，flora 0.71–1.05 s）；整帧约 16.0 M 三角形；flora 单镜头约 0.44 M。
- 植被 3454 株；flora 27.9 k 实例（紫藤 123、山坡灌丛 418、+约 600 野草簇）。无报错、无警告。
- 预览：`out/jpg/r3-flora/final/shot{1..13}.jpg`（全世界），`out/jpg/r3-flora/final2/shot{10,12,13}.jpg`。

## 给其他代理或下一轮的请求

- **snow**：镜头 12 左前景的侧柏 / 桧柏积雪读成白色毛团（叶团整体发白、没有暗部），建议 `foliage-bai` 积雪量降到 0.6 左右或只盖朝上面。
- **sites（longcui）**：`an.js` 还在读 `reg.plum.bloom` / URL 的旧开关，已无作用，可删；殿前院心那株白色侧柏是景区挂点，不是随机配景。
- **terrain-water / rockery**：主山南坡下半（凹晶池北岸到山道）仍偏空；石组与山道占地把灌丛挤掉，如需"佳木葱茏"可再给 6–10 个 specimen_tree 灌丛挂点。桥东南岸也被岸石组占满，桃只能 force 种在石间。

## 已知问题

- 镜头 10 南坡野草簇在 50 m 外仍不明显（与草地同色），读感主要靠灌丛。
- 雪景落叶树的枝梢是叶片丢弃后剩下的枝叶卡骨架，近看不如真枝条细。
- 镜头 2 东南岸第二株桃被英雄物遮挡检查缩小 / 拒绝，只有桥头一株明显。

---

## 第 3 轮 · sites 代理报告（各景区 + 建筑库 arch-cn）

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

---

## 第 3 轮 · props（道具与题额）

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

---

## 第 3 轮 · perf 代理报告

远端为 M4 Max（ANGLE Metal），three r186。渲染全部通过 `tools/remote.sh` 完成。图像只看 `out/jpg/...` 下的 JPEG。

## 做了什么

### 1. 基线（修改前，`out/r3-perf/base`、`out/r3-perf/base_high`）
- preview：构建 4893 ms，13 个镜头 0 报错 0 警告。draw call 728（镜头 12）到 1907（镜头 2），三角形 5.27 M 到 14.23 M（镜头 1），每张写图 0.3–1.0 s。
- high spp8：构建 7847 ms，0 报错。三角形与 draw call 和下面的最终表一致。
  - 镜头 12、13 第一次写图分别要 10.3 s、12.1 s，原因是 Chrome 着色器磁盘缓存的首次编译（雪景、月夜变体）。缓存建好后两者都是 1.6 s。
- 与第 2 轮相比：high 镜头 1 由 2039 call / 23.96 M 变为 2063 / 25.08 M，镜头 13 由 15.28 M 变为 17.12 M。增量来自梅花和 flora 季相。

### 2. 预算核对（全部达标）
预算为 draw call ≤ 4000、三角形 ≤ 40 M、单模块 high 构建 ≤ 15 s。
- high 最大值：draw call 2296（镜头 11），三角形 25.08 M（镜头 1）。
- 4K（3840×2160）high 最大值：2378 call / 37.7 M，出现在镜头 1，仍低于 40 M。
- high 构建 7.9 s。最慢的单个模块是 terrain，3.3 s。
- 逐模块剖析（`--profile`，`out/r3-perf/prof`）：
  - **snow 模块在所有白天镜头都是 0 三角形、0 draw call**。积雪对白天零开销，只在镜头 12 构建，"snow built in 0 ms"。
  - 夜景（night.js）的灯光和材质也只在镜头 13 切换，白天镜头的三角形和 call 与只关夜景时一致。
  - 梅花（flora）在镜头 1 是 4.5 M，在镜头 13 是 4.24 M，属于正常的画面内容。

### 3. 方案切换的确定性：已查明并修复
现象：镜头 1、7、12、13 单渲与 `--shot all` 相比，或在 13,12,1,7 逆序下，有 1–12 像素、每处 1 个色阶的差异。snow 代理报告的"镜头 1 有 1–2 像素差"、look 代理报告的"镜头 9/11 排在 13、12 之后有差异"，都是这个问题。

先逐项排除了以下可能，内容都一致：
- 场景状态：灯光 uniform、instcull、阴影代理、季相材质替换、PMREM 环境图、程序源码、贴图、绘制顺序；
- 累积 mix 精度。

决定性实验：第一帧只画草，草与芦苇共用 program 178。之后第二、第三帧完全一致。

**结论**：在 Metal（ANGLE）上，"着色器程序 × 渲染目标 × 顶点布局 / 混合等管线状态"这个组合在页面里**第一次被绘制的那一帧**，结果与之后各帧有半浮点末位差。这是驱动层行为，推测与按状态特化的管线首次创建有关。单渲时整个镜头都处在"首次"状态，排在别的镜头之后则不是，所以出现差异。

修复如下：
- `engine._watchDraws()`：包装 `renderer.renderBufferDirect`，按组合记录画过与否。组合由以下各项构成：程序、渲染目标、顶点布局签名、透明 / 深度 / 剔除面 / 混合等。
  - 它装在 `installShadowCull` 之前，因为剖析模式会把 renderBufferDirect 换回安装时取到的函数。
- `renderStill`：如果这一轮累积里出现了"首次组合"（在第 0 个或最后一个样本处检查），就整轮丢弃重做，最多重做 2 次。重做前会：
  - 复原 `SKY.uFrame`；
  - 调用 `_resetCaches()`，作废按机位缓存的平面倒影 `_key` 和 CSM 键；
  - 调用 `pipeline.begin()`。
  - 后处理阶段遇到首次组合则再 resolve 一次。
  - 代价通常是每个镜头多 1 个样本。`stats.redo` 记录重做次数。
- `video/player.js`：每帧做同样的检查和重做，保证断点续渲后的第一帧与连续渲染时一致。
- `pipeline.begin()` 把 `accIndex` 复位为 0。原来乒乓缓冲从哪一块开始写，取决于此前渲过多少样本。
- `pipeline` 的 copyMat 在 `uW >= 1` 时直接写新样本，不再经过 `mix`。
- `shadowcull` 的代理包围球改为按实例实际范围计算，修正了包围球过期。画面完全没变。
- `water/reflection.js` 注册 `engine.onCacheReset`，重做时作废倒影缓存。

结果：
- **high spp8**：镜头 1、7、12、13 在单渲、全序、逆序之间两两比较（8 组），**全部 0 像素差**。最终验收图与修复验证图也逐字节一致。
- **preview**：镜头 1、2、4、7、8、9、11、12、13 在单渲、正序、倒序下逐字节一致。
  - 残留：正序全部与倒序全部之间，镜头 3、5、6、10 各有 2–23 个像素差，每处 1 个色阶（见已知问题）。
- 与修复前的 base 相比，画面只有 ≤ 10 像素、每处 1 个色阶的差别。没有任何设计改动。

### 4. 4K 试渲（远端，high spp16，3840×2160）

| | 构建 | 渲染 | 总耗时 | draw call | 三角形 | GPU 显存峰值 | Chrome RSS 峰值 | 结果 |
|---|---|---|---|---|---|---|---|---|
| 镜头 1 单渲 | 7.9 s | 7.0 s（437 ms/样本） | 17.3 s | 2378 | 37.7 M | 12.8 GB | 4.4 GB | 成功 |
| 镜头 12 单渲 | 8.0 s | 3.2 s | 13.3 s | 1039 | 11.7 M | 9.2 GB | 4.3 GB | 成功 |
| 13 镜头一次全渲 | 7.8 s | 每镜头 2.2–7.3 s | **69.9 s** | — | — | 13.2 GB | 7.3 GB | 成功，0 报错 |

- 机器内存共 128 GB，峰值很宽裕。显存峰值以 AGX 的 "In use system memory" 采样，每秒一次。
- 4K 与 1672 宽的画面一致。镜头 1 左侧松树冠上的"黑色三角碎片"在第 2 轮的图里就有，与分辨率无关（见请求）。
- **第 4 轮估算**：
  - 13 张 4K 静帧约 70 s。
  - 4K 全片 3601 帧：静帧实测每样本 0.2–0.44 s，每帧（spp16）3–7 s；director 实测 7.6 s/帧，含首帧编译，测时 GPU 与他人共用。
  - 由此估算全片约 **6–7.6 h**（`--rest 0`）；用默认帧间休息 1.5 s 时为 **7.5–9 h**。
  - 视频每帧都会做首次组合检查，正常情况下只有每段的第一帧会重做，总量增加可以忽略。

### 5. 最终验收
- `out/r3-final/preview/`：构建 5020 ms，0 报错，0 警告。
- `out/r3-final/high/`（spp8）：构建 7902 ms，0 报错，0 警告。逐镜头指标见下表。
- 收尾时已跑过一次全世界 preview（即 r3-final/preview）。

## 接口
- `engine.onCacheReset(fn)`：注册"按机位 / 按帧缓存"的作废函数。重做累积时会调用。凡是有按机位缓存的模块（例如平面倒影 `_key`），都应注册。
- `engine._resetCaches()`：调用全部钩子，并清空 `lighting._csKey`。
- `engine._progWatch.fresh`：本次绘制中是否出现了首次组合。仅供 `renderStill` 和 `video/player.js` 使用。
- `engine.stats.redo`：本镜头因首次绘制而重做的次数，取值 0–2，也会写入 `window.__STATS`。
- `pipeline.begin()` 现在同时复位 `accIndex`。

## 构建耗时与三角形

最终 high spp8，1672×941，`out/r3-final/high`：

| 镜头 | 写图 s | ms/样本 | draw call 合计 / 主通道 | 三角形 M 合计 / 主 / 阴影 |
|---|---|---|---|---|
| 1 | 3.0 | 105.8 | 2063 / 1094 | 25.08 / 16.85 / 8.23 |
| 2 | 1.6 | 75.0 | 2262 / 1233 | 22.42 / 15.36 / 7.07 |
| 3 | 1.2 | 28.8 | 1467 / 839 | 16.79 / 11.03 / 5.76 |
| 4 | 1.1 | 77.8 | 2084 / 1079 | 22.04 / 14.19 / 7.84 |
| 5 | 1.2 | 76.3 | 1175 / 696 | 15.43 / 10.73 / 4.70 |
| 6 | 1.2 | 88.5 | 1648 / 863 | 16.38 / 11.98 / 4.40 |
| 7 | 1.2 | 72.5 | 1497 / 859 | 18.96 / 12.99 / 5.97 |
| 8 | 1.2 | 88.3 | 1203 / 748 | 12.77 / 9.49 / 3.28 |
| 9 | 0.9 | 70.3 | 1519 / 864 | 17.06 / 11.02 / 6.04 |
| 10 | 1.0 | 81.5 | 1151 / 690 | 14.26 / 10.00 / 4.25 |
| 11 | 1.3 | 49.0 | 2296 / 1173 | 18.08 / 12.25 / 5.83 |
| 12 | 1.6 | 48.0 | 990 / 661 | 8.13 / 6.17 / 1.96 |
| 13 | 1.6 | 76.5 | 1405 / 839 | 17.12 / 10.81 / 6.32 |

high 各模块构建耗时（ms）：

| terrain | vegetation | flora | xingqin | props | yihong | ouxiang | longcui | water | mansions | rockery | hengwu | qiushuang | xiaoxiang | gate | daoxiang | snow |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 3302 | 996 | 913 | 548 | 466 | 205 | 205 | 192 | 151 | 150 | 120 | 82 | 81 | 64 | 56 | 30 | 0 |

最终 preview（`--profile light`，`out/r3-final/preview`），构建 5020 ms：

| 镜头 | 写图 s | draw call 合计 / 主 | 三角形 M 合计 / 主 / 阴影 |
|---|---|---|---|
| 1 | 1.2 | 1672 / 849 | 14.23 / 9.79 / 4.44 |
| 2 | 0.6 | 1907 / 986 | 13.29 / 9.44 / 3.84 |
| 3 | 0.5 | 1208 / 664 | 9.66 / 6.44 / 3.22 |
| 4 | 0.4 | 1743 / 865 | 13.71 / 9.07 / 4.64 |
| 5 | 0.4 | 840 / 491 | 9.58 / 7.04 / 2.54 |
| 6 | 0.4 | 1324 / 652 | 10.10 / 7.59 / 2.51 |
| 7 | 0.5 | 1171 / 610 | 11.26 / 7.63 / 3.63 |
| 8 | 0.5 | 881 / 523 | 7.75 / 5.93 / 1.82 |
| 9 | 0.3 | 1154 / 623 | 9.67 / 6.28 / 3.39 |
| 10 | 0.3 | 882 / 508 | 8.16 / 5.86 / 2.30 |
| 11 | 0.5 | 1898 / 977 | 9.37 / 6.61 / 2.76 |
| 12 | 0.9 | 728 / 473 | 5.27 / 3.91 / 1.36 |
| 13 | 1.0 | 1055 / 630 | 9.65 / 6.32 / 3.33 |

## 给其他代理或下一轮的请求
1. **flora / vegetation**：镜头 1 左侧松树冠上方有一圈黑色三角碎片，像飞鸟一样散在天空前。第 2 轮的图里就有，4K 下同样存在。推测是松针卡片的 alpha 或法线背面朝向问题，请 flora 检查松树的 card 材质。
2. **所有代理**：新增按机位缓存的东西（RT、uniform 快照等）时，请用 `engine.onCacheReset(fn)` 注册作废函数，否则重做累积时会读到旧缓存。
3. **director（第 4 轮出片）**：
   - 4K 静帧整套约 70 s，全片约 6–9 h。显存峰值约 13 GB，可以放心。
   - 建议出片前先跑一遍 `--shot all` 预热着色器磁盘缓存，以免雪景和月夜镜头首次编译要多花约 10 s。
4. **工具**：为确定性排查写的临时脚本已全部删除。如需复现，做法是：
   - 用 `render.mjs` 分别按单渲、正序、倒序出图；
   - 用一个 20 行的 node 脚本（pngjs）逐像素比较。
   - 建议下一轮把它做成正式的 `tools/pxdiff.mjs`。

## 已知问题
- preview 下仍有残留：13 个镜头正序全渲与倒序全渲相比，镜头 3、5、6、10 各有 2–23 像素差，每处 1 个色阶。
  - 两两成对的顺序（如 9→10、4→5、2→3）重复渲染已验证一致，只在较长序列中出现。
  - 推测是首次组合的签名还没覆盖某项 Metal 管线状态（例如顶点缓冲的对齐或步长）。
  - 肉眼不可见。high spp8 下镜头 1、7、12、13 已完全一致。
- 重做机制让每个镜头多花约 1 个样本，长序列里个别镜头会重做 2 次。high spp8 下多花约 5–12%。
- 雪景和月夜镜头首次运行时，着色器磁盘缓存冷启动会让写图多出约 10 s，只发生一次。
