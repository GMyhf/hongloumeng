# 第 1 轮 · flora（植被与花草）

## 做了什么
1. **树种别名先行**（`src/vegetation/scatter.js` ALIAS）：apricot/杏、plum/梅/红梅、crabapple/海棠/西府海棠、pear/梨、banana/芭蕉、osmanthus/桂花、magnolia/玉兰，另有 jujube/枣、mulberry/桑（→ elm）。库里缺树种时按 `ALIAS_FALLBACK` 顶替（芭蕉退回灌木，不顶替成乔木）。`plant()` 统一走 `resolveSp`，任何代码路径都不会因未知树种出错。
2. **新树种**（各 2–4 个变体，4 级几何 LOD + billboard，风动沿用 foliage 材质）：
   - 花木图集 `bloomAtlas()`（`src/vegetation/atlas.js`，2048²，16 格）：海棠（长梗下垂的伞房花序、胭脂蕾粉白花）、梨（白花簇、紫红花药）、杏（粉白到粉红、红萼、偶有落瓣，花叶各半）、梅/玉兰新叶、红梅（雪景）、桂花对生革质叶、芭蕉叶片（平行侧脉、沿脉撕裂透明），及各自密实面。
   - `trees.js` 新 SPEC：crabapple（主枝斜上、冠如伞，4–6 m）、pear（大株 6–8 m）、apricot（开展圆冠 5–6 m）、plum（虬曲疏朗 3–4 m）、osmanthus（基部多干、浓密圆冠，常绿）、magnolia（直立卵圆，暮春只有叶）。`buildTree(sp, seed, { spec })` 可覆盖参数。
   - `banana.js`：芭蕉 2–5 本假茎（青绿带褐色叶鞘纹），每本 5–8 片叶螺旋着生，老叶外展下垂，叶片中脉 V 折、两缘下垂、绕中脉扭转；新叶卷筒直立。LOD0 每叶 12 段，LOD1 6 段，LOD2 3 段平叶 + 叶团，LOD3 叶团。
   - 材质（`src/materials/foliage.js` 末尾追加）：各树种 SPECIES/BARK/BB_SHAPES。花色画在图集里，材质色近中性灰。
   - 花期按 ART_BIBLE 暮春：海棠盛花、梨白、杏将谢（粉霞 + 新叶）、梅只有新叶、玉兰只有叶、桂常绿。雪景开关 `engine.registry.plumBloom` / `?plumBloom=1` → 梅变满枝红梅无叶。
3. **挂点消费**（`src/modules/flora.js` 的 `gardenSlots`，几何在 `src/flora/garden.js`、`src/flora/fields.js`，全部实例化、按投影像素分 LOD）：
   - `slots.vine`：wall → 1.5 m 单元铺满挂点宽高（上排参差缺块、部分带垂缕）；rock → 单元退进石面 0.1 m、叶片前后错落、多垂缕（"或垂山巅，或穿石隙"）；column → 按柱径即时生成螺旋绕柱藤。
   - `slots.herb`：fragrant（带状叶丛 + 杜衡心形叶 + 紫/白/金/红小花穗，"红的自然是紫芸"）、fern（拱垂羽状蕨）、reed（青绿新苇，无花穗）。铺地、院心、叠石上都可以长，只避开房屋墙廊；高度取 flora 顶面图（石顶上也能长）。
   - `slots.field`：rice → 台田 + 田埂（内部隔埂）+ 灌水的田面（补回天光镜面反射，"水光"）+ 秧苗（近处 26 m 内实例化 0.25×0.2 m 穴距；远处着色器按屏幕导数淡成平均覆盖色）；veg → 0.6 m 垄沟，每 1–3 垄一种：白菜、葱、韭、油菜花（菜花）；flower → 芍药、牡丹、野花。远处垄上作物由顶点色接替。
4. **全园散布**（`scatter.js`）：院内配景改为新树种（稻香村杏 70%、潇湘馆竹 + 梨 + 芭蕉、秋爽斋梧桐芭蕉、栊翠庵梅、省亲别墅加玉兰、暖香坞梅），怡红院不再随机种海棠（"一树"由挂点给）；**院落中心留空**：台地内只在离边缘 7 m 环带配景（潇湘馆、稻香村例外）；铺地 / 甬路本来就按占地（court、paving、path）挡树冠。沿岸柳桃改 70% 柳，被占时退后 3.5–5.5 m 再试一次。土山加少量杏、梅。花木偏色收窄。**镜头保护**扩展：机位 < 150 m 的俯视镜头，前景 0.6 视距内中间约 45% 画幅不种随机树。
5. 测试：`--test vegetation --view 8|9|10|11`（花木一排、芭蕉近景、花木远景、四张图集 `?atlas=1`）；`--test flora --view 5..9`（藤萝墙/柱/石、异草、田畦俯瞰、秧田近景、田畦远景）。

## 接口（给其他代理用的）
- 树：`S.tree(lx, lz, species, size)`，species 取 pine、baipi、bai、willow、huai、elm、wutong、peach、apricot、plum、crabapple、pear、banana、osmanthus、magnolia、bamboo、shrub（中文名也可）。size ≥ 3 视为树高（米）；**banana、shrub ≥ 1.2 即视为高度**（芭蕉一般给 2.5–3.5）。
- 藤：`engine.slots.vine.push({ pos:[x,y,z], facing, size:[宽,高], tag:'vine', host })`——pos = 藤片**下缘中点、贴在墙面/石面上**（柱：柱脚中心，size[0] = 柱径）；facing = 叶面朝向（墙面外法线，罗盘度）。
- 草：`engine.slots.herb.push({ pos, size: 半径, tag:'herb', kind:'fragrant'|'fern'|'reed' })`，每个挂点最多 220 丛，密度 fragrant 2.6、fern 1.6、reed 2.2 丛/m²（× quality.density）。
- 田：`engine.slots.field.push({ pos: 中心（地坪高）, facing, size:[宽,深], tag:'field', kind:'rice'|'veg'|'flower' })`；田块自带土坎，坡地上像台田。
- 雪景：`engine.registry.plumBloom = true`（vegetation 构建前）。
- API 汇总见 `src/vegetation/READY`。

## 构建耗时与三角形
- preview 全世界（镜头 3–6）：vegetation 构建 1.4–1.7 s（图集 4 张 1.4 s，其中花木图集 0.5 s），flora 0.84 s；全世界 9.6 s、10.8 M 三角形、1687 draw call。
- 植被各镜头三角形（preview）：镜头 3 0.74 M、镜头 4 1.71 M、镜头 5 0.52 M、镜头 6 0.83 M。
- high（镜头 6，only=terrain,water,daoxiang,hengwu,vegetation,flora）：vegetation 1.8 s、5096 株，镜头 1.73 M 三角形；flora 0.64 s。
- 新树种 LOD0 三角形：apricot 9.1k、plum 4.9–6.9k、crabapple 10.6k、pear 9.4k、osmanthus 5.3k、magnolia 14k、banana 2.8k。

## 给其他代理或下一轮的请求
- director / hengwu：镜头 5 右前景有一株大阔叶树（挂点树，不受散布的镜头保护）挡住蘅芜苑东半，请查是 `plantGroves` 还是蘅芜苑的挂点，移开或给 `registry.vegetationHero`。
- 景区代理：芭蕉挂点 size 给高度（2.5–3.5），别给 < 1.2 的相对倍数；藤挂点 pos 请放在墙面/石面上（不是墙中线），否则藤片会埋进墙里。
- terrain-water：水中的芦苇归 water/plants.js；flora 的 reed 只服务 herb 挂点。目前 aojing/紫菱洲/芦雪庵的 herb reed 挂点合计约 3600 丛，如与水里的芦苇重复请协调。
- 下一轮：雪景方案时梅的密实面暂借海棠粉色面（红梅图集格无不透明密实面），需要时补一格红梅密实面。

## 已知问题
- 藤萝攀石用平面单元近似，石面起伏大处会有叶片悬空或埋入；精确贴石需要对叠石做射线投射，本轮未做。
- 秧田在 20–30 m 距离仍有少量细叶闪点（preview 无多重采样），high/spp 下减轻。
- 海棠近看花量偏大、偏一片粉，暮春盛花尚可，后续可再多露新叶。
- 树皮：海棠树皮的 Voronoi 片状纹已压淡，近景仍略规则。
- 世界里 magnolia 目前 0–9 株（只在省亲别墅院内随机配景，没有景区挂点用它）。
