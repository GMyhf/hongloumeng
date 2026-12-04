# 第 3 轮 night：中秋月夜的水中月影、窗内暖光，雪景水面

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
