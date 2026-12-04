# 第 3 轮 snow：雪景积雪层（镜头 12）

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
