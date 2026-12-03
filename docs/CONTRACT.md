# 工程约定（写代码前必读）

项目：`/data/ubuntu/hongfei_1/hongloumeng`。零构建 ES 模块 + three.js r186（index.html 里用 import map）。
底座移植自 yuanmingyuan（`/data/ubuntu/hongfei_1/yuanmingyuan`，只读参考）；引擎来自 athenaion（MIT，见 NOTICE）。
圆明园里做过、这里还没有的东西（西洋楼石作、喷泉、各轮代理的手法），可以去那边读代码、读 `docs/rounds/`，
按需移植（改写为大观园语境，文件头注明来源）。

## 渲染：在远程 GPU 节点上跑
本机（Linux，AMD 核显）**不渲染**。所有渲染通过 `tools/remote.sh` 在 flightmacbook-pro（`hfyan@100.75.220.69`，
M4 Max，Chrome + ANGLE Metal）上执行：先 rsync 代码到远端 `~/hongloumeng`，跑完把结果的 **JPEG 预览**拉回 `out/jpg/`。
一次只构建自己模块的渲染往返约 15–30 s，全世界约 30–40 s。想清楚再渲染，不要回传大文件。

- 整个世界：`tools/remote.sh node tools/render.mjs --shot 3 --quality preview --out out/<你>/shot3.png`
  → 本地看 `out/jpg/<你>/shot3.jpg`；有参考图的镜头另有 `shot3_cmp.jpg`（左参考 | 右渲染）。
  多个镜头：`--shot 1,2,3 --out out/<你>`（--out 是目录 → out/<你>/shotN.png）；`--shot all` 含全部 11 个镜头。
  `--quality high --spp 8` 用于最终核对。
- 单个模块：`tools/remote.sh node tools/render.mjs --test <module> --view <n> --out out/<你>/test_v<n>.png`。
  景区模块的 `test()` 用 `src/sites/common.js` 的 `siteTest()`：构建地形 + 水 + 本模块，视角取镜头或自定义。
- 只构建部分模块：`--params "only=terrain,water,yihong"` 或 `skip=...`（迭代时尽量用 only）。
- 试机位不改代码：`--params "cam4=px,py,pz,tx,ty,tz,fov"`（shots.js 末尾的开发参数）。
- 多个代理同时工作时，**务必**用各自的 `--out out/<你的代号>/...`；远端有 GPU 锁，渲染会排队。
- 颜色统计：`tools/remote.sh node tools/colorstats.mjs <shot>`；放大对比：`tools/remote.sh node tools/crop.mjs --cmp <shot> x y w h out/<你>/crop.png`（坐标基于 1672×941）。
- render.mjs 会打印页面日志（console.log / 报错 / GLSL 编译错误带行号）。**你引入的每个报错和警告都要修掉。**
- 需要 PNG 原图：`tools/remote.sh --get out/<你>/shot3.png`（尽量少用）。
- 模块文件不存在时会被跳过（`[world] module x: not present`）；文件在但加载失败（import 路径错等）会报错。
- 其他代理也在同时改代码：全世界渲染里看到别人的模块出错不用管，用 `only=` 隔离你自己的内容，并在报告里写明。

## 模块约定
每个世界模块在 `src/modules/<name>.js`，导出：
```js
export async function build(engine) { ... }   // 按 src/world/layout.js 填充完整世界
export async function test(engine) { ...; return { views: [{ pos, target, fov, sun? }] } }
```
`src/world/index.js` 按 MODULE_ORDER 运行模块；抛错会被捕获并记录（其余照常构建）。
景区模块的大块内容放在 `src/sites/<景区>/`（自己新建），`src/modules/<景区>.js` 只做组织。

引擎 API（src/core/engine.js）：`engine.scene`、`engine.camera`、`engine.renderer`、
`engine.quality`（preview/high/ultra：用 `.density`、`.detail`、`.terrainRes` 缩放工作量）、
`engine.add(obj, {castShadow, receiveShadow})`、`engine.onUpdate((t, dt) => …)`（时间是确定性的，
禁止 Date / Math.random）、`engine.rng(label)` 种子随机数、`engine.footprints`（占地：
addCircle/addRect/addPath/query/isFree）、`engine.slots`（挂点：lantern、lion、plaque、urn、specimen_tree、rock、boat…，
生产者 push `{pos:[x,y,z], facing:deg, size, tag}`，消费者读取）、`engine.registry`（自由共享数据）、
`engine.onShot(fn(shot))`。

地形：`import { heightAt, normalAt, slopeAt, waterSDF, isWater, sdPolygon, distPolyline, gardenSD } from '../world/heightfield.js'`。
布局：`import * as L from '../world/layout.js'`（`SITES` 各景区锚点、`WATERS` 水系、`HILLS`、`SCARPS`、`GARDEN`、`MANSIONS`、
`dirFromAzEl`、`headingToRotY(罗盘角)`、`offset`、`siteToWorld`）。
罗盘：-Z 为北，+X 为东；1 单位 = 1 m；常水位 0，园内地坪 +1.0。建筑 `heading` = 正立面朝向（坐北朝南为 180）。

### 景区放置工具（src/sites/common.js）
- `siteOf(engine, key, out)` → `CSite`：局部坐标原点 = `L.SITES[key].center`，+z = 景区正面（heading）。
  地坪 `S.y0`（范围内陆地 85% 分位高度），镜头可见距离 `S.view`，自动选的 `S.lod`/`S.detail`（< 80 m 全细节，< 260 m 中景，更远 far）。
- `S.hall / tower / pav / gate / paifang`（spec 直通 arch-cn；`n`+`bw` 简写开间）、`S.wall(pts, style)`、`S.corridor(pts)`、
  `S.court(x0,z0,x1,z1,mat)` 铺地、`S.clear()` 只登记占地、`S.courtyard({...})` 标准院落、
  挂点 `S.tree / urn / lantern / rock / slot`。
- `newOut(name)` / `finishOut(engine, out, name)`：一个模块的全部建筑按材质合并成一组加入场景。
- `bridgeBetween`、`shoreFrom`（从水中点找岸）、`waterBase`（水中亭榭的基座）、`farPaifang`、`plantGroves`、`siteTest`。
- 这个文件归 director；其他代理只能在**文件末尾追加**新函数，不改已有签名。

建筑构件库 `src/arch-cn/`：接口见 `src/arch-cn/API.md`（buildHall、buildTower、buildPavilion、buildCorridor、
buildWall、buildGardenWall、buildWaterGate、buildGate、buildPaifang、buildBridge、buildPavingPath、placeOnSite、mergeByMaterial…）。
叠石 `src/rockery/`、植被 `src/vegetation/`、花草 `src/flora/`、水面 `src/water/`、道具 `src/props/`。

## 材质与着色
- 用 `src/core/materials.js` 的 `proceduralMaterial()`（世界空间 GLSL 钩子；`NOISE_GLSL` 提供噪声函数）。
- 所有受光材质由 `engine.prepareScene()` 自动注入大气与级联阴影——不要自己调用 CSM，不要设置 scene.fog。
- 自定义 ShaderMaterial 需要大气时引入 `ATMO_GLSL` 和 `...atmoUniforms()`（core/atmosphere.js）；
  完全自控的网格设 `mesh.userData.noPatch = true`。
- 线性 HDR 光照；色调映射和调色在后处理（`src/core/pipeline.js`）。反照率要真实，见 `docs/ART_BIBLE.md`。
- Canvas 纹理（匾额文字、彩画纹样、叶片图集）可以，在代码里画，≤ 2048²。

## 性能预算
- 重复的东西一律实例化或合并几何。全世界 draw call ≤ ~4000；`high` 下三角形 ≤ ~40 M。
  每个模块在 `high` 下构建 ≤ ~15 s（打印你的耗时和三角形数）。
- 阶段 0 基线（preview）：整园构建 6.8 s，8.9 M 三角形，1363 次 draw call。
- 按 `engine.quality.density / detail` 缩放数量与分辨率；按到各镜头的距离做 LOD（`viewDistance()`）。
- 重型程序几何可以烘焙：`loadOrBuild(name, fn)`（src/core/cache.js）+ `src/bake/<name>.js` +
  `tools/remote.sh node tools/bake.mjs <name>` → 远端 generated/*.bin（generated/ 不参与 rsync；生成器变了就改名）。

## 协作
- 只改你简报里列出归属于你的文件。共享文件（`layout.js`、`heightfield.js`、`shots.js`、`looks.js`、`index.js`、
  `src/sites/common.js`、`engine.js`、`pipeline.js`）归 director（`looks.js` 在调色轮次归 look）；
  简报允许时，其他人只能做最小的追加式 Edit（修改前重新读文件，绝不整体重写）。
- 需要别人改东西：写进你的报告"给其他代理的请求"一节，由主会话在下一轮转达。
- 可复用 API 稳定后放一个标记文件（如 `src/vegetation/READY`）；之后保持导出签名向后兼容。
- 不要弄坏整个世界的构建：结束前跑一次全世界渲染（`--quality preview`，至少你相关的镜头）。
- 确定性：同样的代码 → 同样的图像。
- 依据原著：每处名物写在模块文件头的注释里（回目 + 原文短引），与 `docs/ART_BIBLE.md` 一致。
- 不提交 git（主会话在轮间统一提交）。
