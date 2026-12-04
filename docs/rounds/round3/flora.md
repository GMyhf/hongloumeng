# 第 3 轮 · flora（植被 / 花草）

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
