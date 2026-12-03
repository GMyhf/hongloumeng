# 第 2 轮 · sites 代理报告

## 做了什么
1. **正门、茅屋不施朱粉**
   - 稻香村三座茅屋、芦雪庵三座茅屋的门窗改用 arch 的 `lattice:'wood'` / `woodColor:'wood'`。
   - 台基从青石改为毛石台帮加夯土台面，并配两三级毛石踏步。实现是 `src/sites/daoxiang/farm.js` 里新增的 `earthPlatform`，芦雪庵复用同一个函数。
   - 正门沿用第 1 轮的木色映射，本轮没改。
2. **潇湘馆**
   - 正房改为一明两暗：`doors.front` 逐间写成 `['windows','doors','windows']`。
   - 窗糊霞影纱，`gauze:'rose'`。
   - 后院两间小小退步合成一座两开间小屋（`bays:2`）。
   - 院内石沟登记进 `layout.DITCHES`（名为「潇湘馆引泉」，site 为 xiaoxiang），地形沿线下挖 0.2 m。石沟中线直接读这一项。石板桥按两岸取高，沟帮石落在沟沿上。
3. **省亲别墅**
   - 海棠改为玉兰。
   - 复道两端各退到阳台栏杆外 0.55 m。
4. **凹晶、凸碧、嘉荫、蹬道**
   - 凹晶溪馆前移到水边：台面高 2.2 m，前沿入水，前面和两侧装竹栏，西侧有阶梯下到岸径。
   - 凸碧山庄坐到 terrain-water 的 `PLATEAUS`「凸碧山顶」上，台面 14.3 m。
   - 嘉荫堂的槐、榆挪到山墙两侧和堂后。
   - 蹬道改为宽 1.2 m、每级高 0.18 m：凸碧—凹晶 64 级，凸碧—嘉荫 51 级，凸碧—园路 42 级，嘉荫—园路 17 级。
5. **暖香坞、藕香榭**
   - 暖香坞东西两座过街门改用 arch 的 `type:'menlou'`，里外石匾写进挂点文字（外匾「穿云」，里匾「度月」）。
   - 藕香榭南路：原来通南岸的竹桥改为曲廊。曲廊从岛西出发，在岛后折向西南上南岸。镜头 8 看不到这段，构图不变。
6. **稻香村、芦雪庵、北溪**
   - 村东、井两侧和东坡脚添了约 9 块稻畦、菜畦。镜头 6 下半已铺满；井台和机位附近留空。
   - 芦雪庵「穿芦度苇」：沿 `registry.terrain.luxuePath` 铺了 63 块踏石，其中水中段每步一块，滩上隔一步一块。芦苇挂点让开踏石，并登记了 footprints。
   - 在 `crossings.beixi` 处架北溪单孔青石拱桥，跨度 12.7 m，代码在 `src/sites/ouxiang/beixi.js`。
7. **全部景区**
   - 芭蕉高度限在 2.5–3.5 m（怡红院、潇湘馆、秋爽斋）。
   - 藤挂点改到墙面、石面外 0.25 m。柱上的藤：pos 取柱脚中心，size[0] 取柱径（怡红院花架、蘅芜苑檐柱与廊柱）。
   - 新增 `src/sites/gate/link.js` 的 `linkGate`：从院门铺石子甬路接到最近的园路端点。已接上潇湘馆、怡红院、秋爽斋、蘅芜苑、稻香村（稻香村用砖径，不设牙子）。
8. **滴翠亭**：亭身放大到面阔 8.2 m 量级。两侧游廊改成南北各三折、每段 2.6 m 一间，到岸即止。

## 接口
- `earthPlatform(kit, g, hw, hd, h, {steps, yWorld})`（daoxiang/farm.js）：在建筑局部坐标下做毛石台帮、夯土台面和踏步。建筑本身需用 `platform.height 0` 建，并取 `y = 台面`。
- `linkGate(engine, S, [lx, lz], {width, style, curb, maxD})`（gate/link.js）：铺门外甬路接到最近的园路端点。路线过水、或端点超出 `maxD`（默认 24 m）时不铺。
- `buildBeixiBridge(engine, out)`（ouxiang/beixi.js）：读 `crossings.beixi`。
- 在 `layout.DITCHES` 追加了一项「潇湘馆引泉」。这是 layout.js 中唯一的改动，属追加式小改。
- `reg.aojing.platformTop`：凹晶台面高，现为 2.2 m。

## 构建耗时与三角形（preview，全世界构建 20.9 s）
| 模块 | 三角形 | 耗时 |
|---|---|---|
| gate | 105 k | 79 ms |
| xingqin | 809 k | 288 ms |
| yihong | 381 k | 149 ms |
| xiaoxiang | 61 k | 46 ms |
| qiushuang | 116 k | 49 ms |
| hengwu | 122 k | 61 ms |
| daoxiang | 28 k | 15 ms |
| ouxiang | 370 k | 166 ms |
| longcui | 241 k | 115 ms |

- 全部模块无报错、无警告。
- 全景预览图：镜头 1、3–10，在 `out/jpg/r2-sites/full/`。

## 给其他代理或下一轮的请求
- **arch**：
  - `buildTower` 的阳台栏杆需要一个开口参数（例如 `balconyGap:{side, width}`）。有了它，大观楼的复道可以真正穿过栏杆接上阳台；现在复道止于栏杆外 0.55 m。
  - `platform.material` 能否加上 `'tiger'` / `'mud'`？这样就不必在外面另做 `earthPlatform`。
- **props**：本轮还没有石螭，牌坊柱顶仍用原来的兽件。需要一个石螭（或望天吼）道具。
- **director**：镜头 5 右前景的大树是 frame 层的槐，位置 (−107, −94)，不是 sites 的锚点，请自行斟酌是否移开。
- **terrain-water**：凹晶处的岸坡太陡，现在用 2.2 m 高的实心台基入水。若想让水馆更贴水面，可在凹晶加一个低平台（PLATEAU，顶面约 1.5 m）。

## 已知问题
- 藕香榭南曲廊只在镜头 8 的角度验证过。从南岸俯看时，它和岛西护栏的交接处可能显得生硬。
- `linkGate` 走的是直线加轻微摆动，不避树。暖香坞、栊翠庵、芦雪庵这三处没有接园路：暖香坞的门在夹道两端，栊翠庵、芦雪庵原本已有门前路。
- 正门本轮未改，仍是第 1 轮的木色映射，未换成 arch 的 `lattice` 参数。
- 新加的稻畦之间偶有 0.3 m 的小缝隙，是随机抖动造成的。
