# 第 1 轮 · longcui（栊翠庵、凸碧山庄、凹晶溪馆、嘉荫堂、主山蹬道）

渲染：`out/jpg/longcui/full/shot10_cmp.jpg`、`out/jpg/longcui/full/shot11.jpg`（全世界 preview）；
近景：`out/jpg/longcui/g/shot10.jpg`（凹晶临水平台）、`out/jpg/longcui/f/shot11.jpg`（凸碧山庄，机位覆盖）、`out/jpg/longcui/f/shot7.jpg`（栊翠庵俯视，机位覆盖）。

## 做了什么
`src/modules/longcui.js` 只负责组织和统计，内容放在新建的 `src/sites/longcui/`：

| 文件 | 内容 |
|---|---|
| `util.js` | 山地选址 `findPad`、台地 `terrace`（虎皮石芯 + 黄石块石逐层错缝的挡土面 + 青石压面 + 方砖铺面）、培土 `addFill/ground/buildFillMeshes`、临水石平台 `waterDeck`、石栏 `stoneRail`、踏跺 `stair`、蹬道 `findTrail`（A* 按坡度找线）+ `stoneTrail`（黄石踏步）、竹栏 `bambooRail`（湘妃竹色材质） |
| `an.js` | 栊翠庵：三间歇山山门（匾"栊翠庵"），三间歇山正殿（一斗三升、旋子彩画、0.85 m 台基、殿前青石月台），东西耳房（卷棚硬山，第四十一回钗黛"在耳房内"吃茶），五间硬山禅堂；红墙配灰瓦墙帽，殿后有隔墙并开门；院中梅 14 株（前院 10、后院 4），殿前一对柏，墙外松柏 9 株，殿前一座香炉 |
| `tubi.js` | 凸碧山庄：在锚点 24 m 范围内找"高而平"的山脊，选在主山最高处 (14, −152)。三间歇山厅，前檐全是槅扇（对应"明""高"），台基顶面取占地内最高的地面；厅前月台顺着山脊向南、低一级，三面石栏，正前和西侧各留一个口下山；台基四周培土，块石只露出约 1 m。厅后和两侧种松柏 |
| `aojing.js` | 凹晶溪馆：退进山坳，台基前沿落在岸顶（离水 ≥ 2 m）。三间卷棚歇山，绿柱，柱高 3.0（"矮""暗"）；石阶下岸，接一座伸进池中的临水石平台（青石板面，下有方石墩、墩间透空，按 ref10 的凭栏水轩做），平台三面围竹栏；池岸竹栏往西相接，内侧是卵石小径（"沿上一带竹栏相接，直通着那边藕香榭的路径"）；馆后东侧一株梧桐（ref10），西侧几丛竹，近水有柳 |
| `jiayin.js` | 嘉荫堂：在锚点 16 m 内找坡上较平处，选在主山东支山肩 (65, −148)。五间歇山堂，前有月台和石栏，月台下有踏跺落到坡上；槐、榆 7 株（"大树浓荫"） |
| `trails.js` | 主山蹬道 4 条：凸碧—凹晶（西坡下山，绕开凸碧南坎）、凸碧—嘉荫（沿山脊）、凸碧—园路、嘉荫—园路 |

依据原著：模块和各文件头注释都写了回目和原文短引（第十七、十八、四十一、四十九、五十、七十五、七十六回）。

处理山顶：CSite 的 y0 取 85% 分位高度，放在尖山顶上会被地形顶穿。第一版把台基顶面设成占地内的最高地面，结果镜头 10 里看到 4–5 m 高的挡土墙，像一座城堡。现在改为在台基四周**培土**：土坡顶面比台面低约 1 m，按约 0.6 的坡度落回原地形，用 `registry.terrain.material`（地形材质，世界空间着色，和周围草坡一致）画成网格。所以只露出约 1 m 的块石台帮，挡土块石、蹬道、树挂点也都按培土后的地面取高。

## 接口（给其他代理用的）
`engine.registry.longcui`：
- `tubi / aojing / jiayin`：`hall`（世界 [x,z]）、`floor`（室内地坪）、`terraceTop`、`moonTerraceTop` / `platformTop`、各蹬道端点（`trailWest / trailEast / trailSouth / trailEnd`，以及对应的 `…Y` 高度）。
  - 凹晶另有 `platform`（临水平台两角）和 `shorePathWest`（沿池卵石小径的西端，世界 [x,z]）。
- `an`：`gate / hall / chantang`（世界坐标）。
- `trails`：`[{ name, from, to, steps, length, ends:[[x,y,z],[x,y,z]] }]`。蹬道占地登记为 tag `'longcui-trail'`（半宽 1.15 m），沿池小径为 `'longcui-path'`，台地为 `'tubi-terrace' / 'aojing-terrace' / 'jiayin-terrace'`。
- `plum`：`{ bloom, color:[0.62,0.05,0.09], count:14, slots }`。**雪景开关**：URL 带 `?snow=1` 或 `?scheme=snow` 时 `bloom = true`。梅的挂点是 `specimen_tree`，`species:'plum'`，并带 `bloom:'red'`（雪景时开红花；基调暮春只有新叶）。
- `stats`、`fillTris`。

挂点（flora / rockery 消费）：
- `vine`：凸碧、嘉荫挡土墙露出 > 0.8 m 的面，`{ pos:[墙脚 x, 地面 y, z], facing:墙面朝向, size:[宽, 墙高], host:'wall', site }`。
- `herb`：凸碧（fern、fragrant）、凹晶（馆后 fern、平台两侧 reed）。
- `rock`：凸碧台基外高差 > 1.8 m 处，`kind:'yellow'`（黄石堆）。
- `plaque`：凸碧山庄、凹晶溪馆、嘉荫堂、栊翠庵（山门）。

**与 terrain-water 的蹬道衔接约定**：
- terrain-water 的园路（`terrain/masks.js buildPaths`）在景区前设路口，位置是 `siteToWorld(site, 0, extent[1] + 9)`。本模块的"凸碧—园路""嘉荫—园路"两条蹬道就终止在 `tubi`、`jiayin` 的这个路口（用同一个公式算），所以锚点变了也能接上。
- 主山上的蹬道和台地都登记了占地，rockery 的土山蹬道和黄石石面会自动避开（`occupied()`）。

## 构建耗时与三角形
- preview：8 座建筑，250 k 三角形（其中蹬道块石、竹栏、挡土块石、培土约 16 k + 9 k），构建 160–235 ms。
- high：388 k 三角形，279 ms。
- draw call：合并后按材质约 15 个，另有自有材质（黄石、竹、培土）3 个。
- 全世界 preview（镜头 10、11）：构建 9.3 s，11.1 M 三角形，2374 次 draw call（含其他代理的模块）。

## 给其他代理或下一轮的请求
- **director**：
  - 镜头 10 的 `hero` 有 `[30, −152, 4]`，这是 tubi 锚点；但凸碧堂实际建在主山最高处 **(14.0, −152.0)**，台面 14.7 m。请把这个 hero 点改成 `[14, −152, 17]`，或者直接读 `registry.longcui.tubi.hall`，否则植被保护的视线没对准厅。
  - 嘉荫堂实际位置是 **(65, −148)**（锚点 (78, −140) 一带坡太陡）。是否要把 `SITES.jiayin.center` 改过去，请你决定；不改的话 terrain-water 的嘉荫路口仍按锚点算，本模块已经接上。
  - 凹晶溪馆在 (−6, −125.8)。
- **terrain-water**：
  - 主山顶尖而窄（脊宽约 6 m），厅的台基只能靠培土解决。如果下一轮能在 `heightfield` 里给 tubi 做一个山顶平台（在 (14, −152) 附近、约 16 × 20 m、高约 14 m 的平顶，不压到 GROUND），本模块的培土会自动变小。
  - 园路 `tubi → jiayin` 这一段和本模块沿山脊的蹬道是平行的两条线，可以考虑去掉，或者改接 `registry.longcui.trails` 的端点。
  - rockery 日志显示 `scarps [凸碧南坎 0/33]`：凸碧南坎石壁一块也没垒。原因看起来是凹晶池东段太贴近坎脚（`waterSDF > 3` 这项过滤），不是本模块的占地造成的，请核对。
- **flora / vegetation**：
  - 梅（plum）在 `registry.longcui.plum.bloom === true` 时开红花（色 `[0.62,0.05,0.09]`），挂点上带 `bloom:'red'`。
  - vine 挂点的 `pos.y` 是墙脚地面，`size[1]` 是墙高。

## 已知问题
- 蹬道在陡坡上的踏步块较大（宽 1.5 m，块高最多 0.85 m），近看有些"积木感"；下一轮可以改成更薄、轮廓不规则的石板，两侧多加护石。
- 嘉荫堂近看被自己种的大槐树挡住大半（"浓荫"本就如此）。全园鸟瞰里看得到，镜头 7 / 9 里几乎看不到。
- 凹晶溪馆馆台的地坪取占地 80% 分位，馆后东北角的山坡会略高于院面（被馆后墙挡住，镜头 10 看不到）。
- 栊翠庵在镜头 10、11 之外没有专门的镜头，只用机位覆盖做了俯视检查；红墙的配色沿用 arch-cn 的 `redwall`。
- 地形（terrain-water）本轮一直在改，本模块的选址、台面高度、蹬道线路都在构建时按当前 heightfield 计算，没有写死高度。
