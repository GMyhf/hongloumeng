# 第 2 轮 · terrain-water（地形 / 水 / 叠石）

## 做了什么

**主山与凸碧山庄（镜头 10）**
- `layout.PLATEAUS`（新）加上 `heightfield.applyPlateaus`：在 (14,-150) 处做出约 16×20 m、标高 14.2 m 的山顶平台，四周 2.5 m 软过渡，不再压平到 GROUND。寻路在平台内部（plateauSD<2）不可通行。
- 凸碧南坎的石头之前只放上 0/33：rockery 自己的 SDF 山体 'rockface' 占地挡住了全部挂点（已把该标签加入 MY_TAGS）。现在全世界构建时为 27/33，原因见已知问题。
- 秃山加料（`rockery/world.js mainHillStones`）：
  - 13 处等高线露头（黄石带）和 3 处黄石堆；
  - 噪声成团的灌木，以及 63 个 specimen_tree（灌木）和 herb 挂点，供 flora 使用。
- 删掉 tubi→jiayin 的小路段。改为 暖香坞 → 北溪桥 a 端、北溪桥 b 端 → 凸碧，与 longcui.trails 衔接。

**翠嶂 / 曲径通幽（镜头 1、4）**
- `cuizhang.js` 升到 cz6，翠嶂变高变满：
  - extent 改为 hx 28 / top 19；
  - 峰脊加主峰、次峰、中峰三瓣；
  - 新增第四排峰、更多裙石，梁增至 22 根；
  - 小路切口坡度从 1.8 降到 1.2，路两侧加石衬（lining），不再露出土壁；
  - 洞壁和峡壁的切面加噪声扰动，洞顶用 smax 揉开。
- **根因修复：`rockery/gen.js meshRock` 改为把采样网格对齐到 mesher 块大小（8 格）的整数倍。** 原先当格数不是 8 的倍数时，`sculpt/mesher.js` 的末排块越界，cellKey 串到下一行，生成横贯整个包围盒的长三角形。洞里的"横管"、薄片和平切面都来自这个问题。修复后翠嶂 SDF 山体和三块大峰的长三角形都是 0。所有叠石库因此重烘，版本 v4。

**沁芳亭桥东南岸（镜头 2）**
- 新增 `world.js` 2b 段：北岸 4 组太湖石、南岸水边 2 组，加岸边石簇、1 堆黄石，以及灌木和桃树挂点。
- 石组已避开湖滨土路的 'trail' 占地。
- 驳岸继续被桥占地（±(hl+2)）挡开，桥台埋进岸坡约 3.7 m 的部分没有被石头压住。

**蘅芜苑（镜头 5）**
- 新增库组 `taihuGrand`："玲珑"大峰，孔洞数 3–5，porosity 1.75。
- 挂点 H≥5 时用它，配 5–8 块小石和 subPeaks。
- 'group' 挂点改为 4–7 块配石，尺度 0.26–0.55，再加 1–2 座小峰。

**稻香村（镜头 6）**
- 新增 HILLS「稻香村北坡」(-172,41)，加高「稻香村东」，北侧和东侧坡起到 5–6 m。

**水**
- 藕香榭四周荷叶加密：
  - 新增 4 片 LOTUS_PATCHES；
  - 强度 ≥0.95 的片区空隙更少，叶面放大 45%；
  - 仍不开花。
- 芦苇协调：`plants.cullReedsBySlots(engine.slots.herb)` 在第一次 onShot 时删掉与 flora 芦苇挂点重叠的水中苇丛。
- 沁芳闸跌水：
  - 沁芳溪 riffles 增加一项 `{at:[201.5,-116.4], len:2.6, fall:0.42}`；
  - 新文件 `water/weir.js`：弧形水帘（weirCurtain 材质，竖向流动条纹）和闸内高水（createPoolWater，水位 +0.42）；
  - 槛下白沫加强；
  - rockery 配套 `weirSill`：青石槛、承水卧石和两侧黄石。
- 北溪桥渡口：`heightfield.CROSSINGS.beixi` 记录桥位，已暴露在 registry 中。
- 芦雪庵"穿芦度苇"：`heightfield.LUXUE_PATH` 定路线，`fordBed` 把路经过处的溪床抬到 -0.18 m，作为浅水踏步段。路线写入 registry 并登记 'luxue-path' 占地。

**浅沟 API**：新增 `layout.DITCHES` 和 `heightfield.ditchAt`，地形按 DITCHES 下挖约 0.2 m，供潇湘馆石沟使用。

**原著依据**：已写入各文件头注释。主要出处：
- 第十七回：「一带翠嶂挡在前面」「曲径通幽」「沁芳闸」「清溪泻雪」；
- 第三十八回：藕香榭「荷叶」；
- 第五十回：芦雪庵「穿芦度苇」；
- 第七十六回：凸碧山庄在山脊上。

## 接口

- `heightfield.CROSSINGS.beixi`：`{ c:[-40.77,-66.09], a:[-46.68,-68.45], b:[-34.85,-63.72], heading:111.8, water:7.54, span:12.74 }`，坐标为世界 xz。`masks.bridgeSpans` 已包含它。
- `registry.terrain.crossings`：同上。
- `registry.terrain.luxuePath`：`{ name, width:1.1, pts:[[x,y,z]…] (0.8 m 步距), wet:[0|1…] }`。wet=1 的段落在浅水里（水深约 0.18 m）。
- `registry.terrain.plateaus` / `layout.PLATEAUS`：`{ name, c, half:[hx,hz], top, r, edge }`。`heightfield.plateauSD(x,z)` 在平台内为负。
- `layout.DITCHES` / `registry.terrain.ditches`：`{ name, pts:[[x,z]…] (若带 site 则为该景区局部坐标), site?, width=0.8, depth=0.2, smooth:'catmull'|'none' }`。地形沿中线下挖 depth，边缘 smoothstep。
- `layout.WATERS[*].riffles[*].fall`：大于 0 表示跌水。water 会生成水帘和闸内高水，rockery 会放石槛。
- 叠石库 `taihuGrand`（版本 v4）。`compose.taihuGroup(o)` 新增参数：
  - `o.set`：库组名；
  - `o.compScale: [a,b]`：配石尺度区间；
  - `o.subPeaks: n`：0.38–0.62 H 的小峰数。
- `plants.cullReedsBySlots(slots)`：water 内部使用。

## 构建耗时与三角形

全世界 preview（final 渲染）：
- world built 7530 ms：terrain 1629 ms，water 106 ms，rockery 78 ms。
- 烘焙：翠嶂和凸碧南坎的 SDF 山体已烘焙（cz6），库 v4 已烘焙。未烘焙时 rockery 需要约 13 s。

三角形：
- 叠石：实例总量 3.32 M，单镜头 LOD 后约 0.3–0.5 M；
- SDF 山体：407 k；
- 水生植物：0.13 M；
- 水面网格：5146。

## 给其他代理或下一轮的请求

- **xiaoxiang**：把潇湘馆石沟的中线追加到 `layout.DITCHES`（`site:'xiaoxiang'`，局部坐标）。地形会自动下挖。沟里的水面请用 `registry.water.createPoolWater`，水位取沟底 +0.12 左右。
- **sites / longcui / ouxiang**：
  - 北溪桥请建在 `registry.terrain.crossings.beixi` 上（a→b，跨度 12.74 m，朝向 111.8°）；
  - 芦雪庵请沿 `registry.terrain.luxuePath` 铺路，wet=1 段做汀步或木栈。
- **longcui**：凸碧山庄建筑请落在 PLATEAUS「凸碧山顶」上（标高 14.2，平台 x 6..22、z -160..-142）。山路接到平台边缘即可。
- **flora**：
  - 主山上新增 63 个灌木 / herb 挂点，请铺灌木和野草，南坡仍略秃；
  - 芦苇挂点会自动剔除水中苇丛，请继续用 herb 挂点的 kind 'reed*' 表示芦苇。
- **director**：镜头 2 的石组按新机位 (44,6.5,122)→(8,3.5,94) 摆放。如果再改机位，请告知。
- **city / mansions**：镜头 6 远处园墙外出现低多边形的尖丘，看上去来自城市地形，不是 terrain 改的 HILLS，请检查。

## 已知问题

- 凸碧南坎在全世界构建时只放上 27/33（单独 rockery 时为 33/33），推测是被主山的新灌木或小路占地挤掉了几处，影响不大。
- 镜头 6 的稻香村北坡、东坡已经起来，但在该机位下大多被杏林挡住，不太明显。
- 主山南坡仍偏秃，需要 flora 用新挂点补灌木。
- 闸内高水用的是四边形，岸坡处靠地形遮挡。如果以后从低机位近看，可能露出水面边缘。
- 藕香榭荷叶已加密，但镜头 8 的近水面仍可见大片空白水面（离亭较近的区域受建筑占地剔除）。
- 叠石库升到 v4、翠嶂升到 cz6：别的机器需要重新运行 `node tools/bake.mjs cuizhang` 和 `node tools/bake.mjs rockery`，否则首次构建约多 13 s。
