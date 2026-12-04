# 第 5 轮 · lod：漫游成片的 LOD 跳档

## 1. 问题根因

漫游段（`src/video/player.js`）每帧用"本帧中心时刻的机位"调一次 `engine.applyShot`，所有按镜头选档的系统都跟着当前机位重新选档，相机一动，对象就在相邻两帧之间硬切。逐项摸清（成片模式下按机位切换的东西与判据）：

| 系统 | 文件 | 切换判据 | 跳档表现 |
|---|---|---|---|
| 植被 | `vegetation/instances.js` `_update` | 每株投影像素高度对 `v.px` 阈值（4 档 + 不画 `cullPx`）；±12 % 回滞 **但 onShot 里每帧 `resetHistory()`，漫游时回滞失效**；超出三角形预算时全园 LOD 距离按比例收缩（全园同时换档）；子样本之间相机移动 > 0.75 m 再排一次 | 叶片几何 ↔ 叶团 ↔ 叶卡 ↔ 公告板，远树出现 / 消失 |
| 花草、道具（InstSet） | `props/lod.js`（flora 4 万余实例、道具约 250） | 投影像素对 `levels[i].px`，低于 `cull` 不画；另有 onUpdate"相机移动 > 2 m 重排"，会在一帧的子样本中间换档 | 草丛、芦苇、花丛突现、换档（数量最多） |
| 叠石分档 | `rockery/batch.js` `_relod` | 投影直径 > 110 px 精模 / > 34 px 中模 / 粗模（中模只投两级阴影、粗模不投影） | 石块轮廓与影子突变 |
| instcull 远处粗模 | `core/instcull.js` | 单实例 ≥ 1200 三角形、投影 < 12 px 换 `decimate()` 粗模 | 远处石块、雕刻换模 |
| 阴影代理 | `core/shadowcull.js` | 树影 / 大网格远级联低模的顶点聚类格距 = 当前级联纹素 × 1.5，按 √2 档量化；纹素随机位逐帧贴合（`fitCascades`）连续变化 | 一整级联的树影、屋面影同时换档 |
| 地形 | `terrain/shotlod.js` | 只认定稿镜头；漫游用全园并集网格（不跳档，但路线上离镜头远处是 6 m 一格的兜底精度） | 近处低精度 |
| 构建期按镜头 | `sites/common.js` `viewDistance`、`rockery/world.js` `camDist` | 只看 13 个定稿镜头：离镜头 > 120 m 的石头整片用 `*Lo` 组（不分档、不投影），景区 S.detail 只看镜头距离 | 近处经过时是低档 |

## 2. 做了什么

### 2.1 成片 LOD 调度（新文件 `src/video/film.js`）
- 成片模式 = 页面带 `?video=1`（`tools/render-video.mjs` 默认带上；静帧 `render.mjs` 不带，`FILM.on = false`，所有系统走原逻辑——**13 个静帧镜头的代码路径不变**）。
- 路线每 0.2 s 取一个机位（601 个）。每个对象按**与原规则相同的投影像素判据**（不看视锥）算出各采样点所需档，再在时间窗 `[t − 1.5 s, t + 2.5 s]` 内取最细：对象提前 2.5 s 换细、离开后保持 1.5 s；短于 4 s 的"变粗又变细"被填平。
- **每次换档都做抖动淡变**：换档后 0.8 s 内 α 线性升到 1，每个对象在一帧的 spp 个子样本里恰有 round(α·spp) 个画新档、其余画旧档（按对象哈希错开）。累积缓冲就是两档的 α 混合（含阴影通道），不改任何着色器。spp 16 下是 16 级淡变；子样本之间只重排"本帧有对象在淡变"的系统（`filmSubSample`）。
- `FilmSched`：对象换档时间表（事件数组 + 二分查找），`level(i)`（含淡变）、`hard(i)`（目标档）、`fading()`。
- 模式：`?filmLod=window`（默认）/ `route`（整条路线恒定档，最细，三角形最多）/ `off`（原逐帧选档，对比用）。
- `?lodH=2160`：低分辨率试渲按 4K 画面高度选档（原逻辑与时间表都用它），试渲的跳档位置与正式成片一致。

### 2.2 各系统的最小改动（成片且漫游帧时生效）
- `vegetation/instances.js`：每变体一张时间表；`_update` 里视锥 / 影子扫掠剔除照旧逐帧做（画面外，不可见），选档改查表；成片不做按单帧三角形预算的全园收缩；页面实例 `instCull = false`（本系统自己剔除）。
- `props/lod.js`（InstSet，含 flora 的全部集合）：每集合一张表；成片时 onUpdate 的"相机移动 > 2 m 重排"关闭；网格 `instCull = false`（子样本重排会被 instcull 当成逐帧动画永久排除）。另记 `lastLevel` 供审计。
- `rockery/batch.js`：每组一张表（规则同 110 / 34 px，按 max(941, H) 计）；分档网格 `instCull = false`；`ROCK_BATCHES` 供审计。
- `core/instcull.js` 未改：成片时 `player.js` 把 `engine.instCull.lod = false`（关远处粗模，只保留视锥剔除）。
- `core/shadowcull.js`：新增 `SHADOW_CULL.fixedTexel`（成片设置）：阴影低模格距与子纹素剔除用每级联固定纹素（取路线起点视场角下 three 默认级联盒子纹素 × 0.7，与机位无关、与从哪帧开始渲无关），整片不再随级联贴合换档。静帧为 null，不变。
- `terrain/shotlod.js`：成片漫游镜头用按整条路线（每 0.5 s 一个机位，241 个）规划的地形网格（同 K / 最小格距 / 岸线加密），整片不换，三角形与原并集相当（约 8.4 M）。
- `rockery/world.js`：成片模式下路线 120 m 内经过的石头由 `*Lo` 组升为可分档的精模组（只做 1 → 0：两组随机数消耗相同，布置不动）。
- `sites/common.js`：`viewDistance` 可把路线机位当额外视点（`?filmBuild=sites,…`），**默认不开**——实测会挪动植被与花草布置（布置指纹变了），成片就和静帧、`--check` 的净空结论不再是同一套树。

### 2.3 工具
- `tools/popcheck.mjs`（新）：读帧目录（PNG/JPEG，ffmpeg 解码缩图），按分块做**运动补偿**（半分辨率粗搜 + 全分辨率细搜块匹配）后的帧间残差，残差 ≥ thr 且 ≥ ratio × 前后 ±3 帧中位数的块记为突跳，8 邻域聚成事件，打印 / 写 JSON / 出对比小图（前一帧 | 本帧 | 差 ×4，红框）。`--except <另一渲染的 pop.json>` 去掉两次渲染同帧同处都有的变化（风动、高光、采样噪声），只数本次独有的跳变。可在远端直接跑。
- `window.__lodAudit()` + `render-video.mjs --audit`：不渲染，沿路线逐帧 applyShot，统计各系统"画面内（真实视锥）、投影 ≥ 3 px 的对象换档次数"，并输出布置指纹（植被、花草、叠石位置哈希、占地数）。这是最直接的跳档计数。
- `render-video.mjs` 新选项：`--lodH`、`--film-lod`、`--no-film`、`--audit`、`--params`。

## 3. 指标

### 3.1 跳档次数（LOD 审计，`render-video.mjs --audit --audit-step 2 --lodH 2160 --quality high`，全程 1801 个采样 = 15 Hz）
画面内（真实视锥）、投影 ≥ 3 px 的对象在相邻两次采样之间换档的次数：

| | 植被 | 花草 / 道具（InstSet） | 叠石分档 | 合计 | 其中硬切 |
|---|---|---|---|---|---|
| 修前（`--film-lod off`，第 4 轮逐帧按机位选档） | 1854 | 23427 | 901 | **26182** | **26182**（峰值 3556 次/秒，约 48–49 s 稻香村北坡） |
| 修后（默认 `window`） | 1850 | 22721 | 983 | 25554 | **0**（全部为 0.8 s 抖动淡变） |

另：修前还有审计没数到的 instcull 远处粗模换档、阴影代理随级联纹素换档，修后两者整片固定（粗模关闭、纹素固定）。
整条路线的时间表事件（含画面外）：植被 7407、叠石 3783、花草 / 道具 53202，全部淡变。
`audit_*/lod_audit.json` 有逐秒分布与最坏帧（`out/r5-lod/audit_off/`、`audit_win/`）。

### 3.2 渲染画面的跳变（popcheck，45–48.5 s，960×540、spp 8、`--lodH 2160`，A/B 互相 `--except`）
两边同帧同处都有的变化（风动的杏花、竹叶、高光、采样噪声）约 990 个，去掉后：

| | 独有跳变事件 | 得分合计 | 得分 ≥ 25 |
|---|---|---|---|
| 修前（off） | 109 | 1589 | 5 |
| 修后（window） | 67 | 848 | 1 |

修前的前几名是真正的换档（远处屋顶上的柳树几何换档、花畦边缘一片花突现，见第 4 节）；修后的剩余事件全是单块（8 px）小变化，对比图里是近景草茎、竹竿的运动残差，不是换档。
注意：spp 1–2 的试渲里淡变退化成"每个对象在 0.8 s 内某一帧切换"（各对象错开），判断淡变效果要用 spp ≥ 8；640×360 / spp 1 的试渲 popcheck 分不出两种策略（`pop2_*`）。

### 3.3 其他
- 4K（3840×2160）spp 16、`--quality high`，帧 1400–1405 各 6 帧（远端 GPU 同时有别的代理和一个 4K 成片在跑，绝对值偏高）：修前 **11.6 s/帧**，修后 **12.3 s/帧**（+6 %，在 30 % 预算内）。时间表在第一个漫游帧建一次（花草 4 万余对象约数秒）。
- `render-video.mjs --check --check-r 4 --quality high`（成片模式，最终代码）：**481 个采样，0 within 4 m**（`out/r5-lod/check/tour_check.json`）。
- 布置指纹（`--audit` 输出）：成片默认构建（rock,terrain）与静帧构建的植被、花草位置哈希相同（`8cc5247b` / `eca678fb`，占地 3107）；打开 'sites' 会变（`97bfc3f8` / `b6984e78`），所以默认不开。
- 13 镜头 `render.mjs --shot all --quality preview`：0 报错 0 警告（`out/jpg/r5-lod/final_pre/`）。静帧不带 `?video=1`，本轮改动在静帧里全部不生效（`FILM.on = false`、`fixedTexel = null`、`filmViews() = []`），代码路径与第 4 轮相同。

## 4. 前后对比图（前一帧 | 本帧 | 差 ×4，红框 = 跳变块）
- 修前：`out/r5-lod/pops8_off/sheet/pop01_f1404.jpg`（远处屋顶柳树换档）、`pop02_f1444.jpg`（花畦边缘一片花突现），其余见同目录。
- 修后：`out/r5-lod/pops8_window/sheet/`（剩余事件均为近景草茎运动残差，如 `pop01_f1354.jpg`、`pop04_f1404.jpg`）。
- 第 4 轮已渲的 4K 前 375 帧（远端 `frames4k_v1_aborted`）的 popcheck：`out/r5-lod/pop_v1/`（0–12 s 正门、翠嶂段，主要是近景运动，换档事件少）。

## 5. 已知问题 / 给后续的说明
- **正式成片要用本轮代码重新快照、重渲**；`--check` 已在最终代码上为 0，但植被或景区再改要重跑。远端 `out/film`（11:49 起的 4K 成片进程，不是本代理启动的）用的是它启动时的代码。
- 淡变只在 spp 够多时平滑（正式 spp 16 = 16 级）；低 spp 试渲看起来仍像"逐个对象错开的跳档"。
- `route` 模式（整条路线恒定、零换档）已实现但未测三角形 / 耗时；默认 `window`。
- 阴影：低模格距固定为"默认级联纹素 × 0.7"，未逐帧 A/B 核对近级联树影精度；级联之间的切换仍靠 CSM 自己的淡入淡出区。
- 景区 `S.detail` 按路线提精度（'sites'）会挪动布置，默认关闭：路线近处经过、离镜头远的景区（省亲别墅、紫菱洲、芦雪庵）仍是中景精度（detail 0.6）。要打开需各景区把挂点 / 占地与精度解耦。
- 叠石只把 1 档（120–320 m）升精模；> 320 m 的 2 档（省下皮分支，改随机数序列）不动。
- 云影图按机位 250 m 量化重新居中（`lighting.updateCloudShadow`），本轮没动，属于连续变化。
- popcheck 在风动植被多的画面里有大量运动残差事件，单次渲染的事件数不代表跳档数；比较两种设置时用 `--except`。
- 远端残留一个父进程为 1 的无主 headless Chrome（pid 31851，12:14:45 启动，来源不明），自动模式拒绝了 kill，需要时请人工结束。
- `src/flora/*`、`src/modules/flora.js` 未改：花草经 InstSet 生效。

## 改动文件
新增：`src/video/film.js`、`tools/popcheck.mjs`。
修改：`src/video/player.js`、`tools/render-video.mjs`、`src/props/lod.js`、`src/vegetation/instances.js`、`src/rockery/batch.js`、`src/rockery/world.js`（lod 函数一行）、`src/terrain/shotlod.js`、`src/core/shadowcull.js`（fixedTexel）、`src/sites/common.js`（viewDistance 视点表，默认等同原来）。
未改：`src/core/engine.js`、`src/core/instcull.js`、`src/terrain/lod.js`。
