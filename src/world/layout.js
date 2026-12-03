// 大观园世界布局：园界、各院落锚点、水系、土山、园外府邸与远景的世界坐标。
// 归属：director（导演）。其他模块只读；如需新增锚点，在本文件末尾做最小的追加式修改。
// 结构与接口沿用 yuanmingyuan 的 src/world/layout.js（GROUND / HILLS / FAR / SUN / dirFromAzEl / headingToRotY / offset）。
//
// 坐标约定：1 单位 = 1 米；-Z 为北，+X 为东，+Y 向上。原点 = 园心。地坪 GROUND，常水位 0。
// 罗盘角：0 = 北(-Z)，90 = 东(+X)，180 = 南(+Z)，270 = 西(-X)。建筑 heading = 正立面朝向。
//
// 依据（阶段 0 的近似值，第 1 轮由 director 按参考图与原著逐处校准，见 docs/COMPOSITION.md）：
//  · 第十六回：从东府会芳园借地，"转至北边，一共丈量准了，三里半大"（周长约 1.7–2 km → 约 420 × 370 m），
//    会芳园的活水从园墙下引入（沁芳闸在东北）。
//  · 第十七、十八回试才题对额的游览路线：正门 → 翠嶂（曲径通幽）→ 沁芳亭桥 → 潇湘馆 → 稻香村 → 蘅芜苑
//    → 正殿（省亲别墅，玉石牌坊）→ 怡红院 → 沁芳闸；元妃乘舟由沁芳溪至正殿。
//  · 各院方位参照红学界常见的复原平面图：潇湘馆在西南，怡红院在东南，稻香村在西，蘅芜苑在西北，
//    省亲别墅居中偏北，秋爽斋在其东，藕香榭、紫菱洲、暖香坞在西部水面一带，凸碧山庄在北面主山上、凹晶溪馆在山脚临水，
//    栊翠庵在东北。

export const WATER_LEVEL = 0;
export const GROUND = 1.0; // 一般地坪高出水面

// ------------------------------------------------------------------ 园界
// 大观园：东西约 420 m、南北约 370 m 的园墙矩形。正门在南墙正中。
export const GARDEN = {
  name: '大观园',
  half: [210, 185],      // 园墙内半边长 [x, z]
  center: [0, 0],
  wall: { height: 4.6, thickness: 0.9, style: 'white' }, // 粉墙灰瓦
};
/** 兼容 yuanmingyuan 的 GARDENS（单园） */
export const GARDENS = {
  daguanyuan: { name: '大观园', poly: [[-210, -185], [210, -185], [210, 185], [-210, 185]] },
};
export const AXIS_X = 0;

// ------------------------------------------------------------------ 园外府邸（第 2 轮"园墙与府邸远景"）
// 大观园在荣国府之后（北），东邻宁国府会芳园。园外是府邸与京城的灰瓦屋顶海。
export const MANSIONS = {
  rongguo: { name: '荣国府', rect: [-60, 300, 170, 110] },   // [cx, cz, 半宽, 半深]
  ningguo: { name: '宁国府', rect: [210, 310, 90, 120] },
  huifang: { name: '会芳园', rect: [300, -40, 85, 170] },    // 宁府花园（沁芳溪的水源）
};

// ------------------------------------------------------------------ 景区锚点
// center = 院落中心 [x, z]；heading = 正立面朝向；extent = 台地半尺寸 [局部 x, 局部 z]（局部 +Z 为正面）；
// pad: false = 不做平整台地（山上、水中的建筑由景区模块自己处理基座）。
// 第 1 轮（director）：省亲别墅 (32,−50)→(32,−38)、玉石牌坊 (30,0)→(32,12)，整组南移 12 m 并对齐中轴 x=32——
// 原北缘（大观楼）离凹晶池只有约 20 m，镜头 10 里大观楼伸进凹晶池一带；南移后台地北缘 z≈−80，离凹晶池 > 20 m、离主山坡脚 > 40 m。
// 其余锚点经核对（互不重叠、不压水、不压土山，符合第十七回游线的相对方位）不动。见 docs/COMPOSITION.md 第 5 节。
export const SITES = {
  zhengmen: { name: '正门', center: [0, 178], heading: 180, extent: [34, 9], note: '五间，筒瓦泥鳅脊，门栏窗槅皆细雕新鲜花样，白石台阶' },
  cuizhang: { name: '翠嶂', center: [0, 150], heading: 180, extent: [16, 6], pad: false, note: '一带翠嶂挡在面前；白石崚嶒，羊肠小径（曲径通幽）' },
  qinfangting: { name: '沁芳亭', center: [0, 106], heading: 180, extent: [10, 8], pad: false, note: '石桥三港，兽面衔吐；桥上有亭' },
  qinfangzha: { name: '沁芳闸', center: [204, -122], heading: 270, extent: [10, 8], pad: false, note: '会芳园活水由此入园' },
  xiaoxiang: { name: '潇湘馆', center: [-96, 124], heading: 180, extent: [26, 22], residents: '林黛玉', note: '一带粉垣，千百竿翠竹；数楹修舍，后院梨花芭蕉' },
  yihong: { name: '怡红院', center: [128, 60], heading: 180, extent: [32, 26], residents: '贾宝玉', note: '粉垣环护，绿柳周垂；蕉棠两植；抱厦五间' },
  daoxiang: { name: '稻香村', center: [-168, 82], heading: 180, extent: [26, 22], residents: '李纨', note: '黄泥矮墙，稻茎掩护；数楹茅屋；杏花，桔槔辘轳；佳蔬菜花' },
  hengwu: { name: '蘅芜苑', center: [-132, -118], heading: 180, extent: [28, 22], residents: '薛宝钗', note: '清凉瓦舍，水磨砖墙；一块大玲珑山石；异草藤萝' },
  xingqin: { name: '省亲别墅', center: [32, -38], heading: 180, extent: [46, 38], note: '正殿顾恩思义；玉石牌坊"天仙宝境"；崇阁巍峨，层楼高起' },
  paifang: { name: '玉石牌坊', center: [32, 12], heading: 180, extent: [12, 4], pad: false },
  qiushuang: { name: '秋爽斋', center: [112, -56], heading: 180, extent: [26, 22], residents: '贾探春', note: '晓翠堂；梧桐芭蕉；三间不曾隔断' },
  ouxiang: { name: '藕香榭', center: [-88, 10], heading: 90, extent: [10, 8], pad: false, note: '盖在池中，四面有窗，左右曲廊，竹桥暗接' },
  zilingzhou: { name: '紫菱洲', center: [-162, 6], heading: 90, extent: [18, 18], residents: '贾迎春', note: '缀锦楼' },
  nuanxiang: { name: '暖香坞', center: [-170, -52], heading: 90, extent: [18, 18], residents: '贾惜春', note: '蓼风轩' },
  luxue: { name: '芦雪庵', center: [-66, -117], heading: 180, extent: [14, 10], note: '傍山临水，茅檐土壁，槿篱竹牖；四面芦苇' },
  longcui: { name: '栊翠庵', center: [146, -138], heading: 180, extent: [24, 22], residents: '妙玉', note: '红梅十数株' },
  tubi: { name: '凸碧山庄', center: [30, -152], heading: 180, extent: [12, 9], pad: false, note: '主山顶上，中秋赏月处' },
  aojing: { name: '凹晶溪馆', center: [-6, -124], heading: 180, extent: [10, 7], pad: false, note: '山脚近水，卷棚，临溪' },
  jiayin: { name: '嘉荫堂', center: [78, -140], heading: 180, extent: [14, 10], pad: false },
  dicui: { name: '滴翠亭', center: [70, 30], heading: 180, extent: [5, 5], pad: false, note: '四面俱是游廊曲栏，盖在池中水上' },
  fengyao: { name: '蜂腰桥', center: [84, 102], heading: 180, extent: [6, 3], pad: false },
};

// ------------------------------------------------------------------ 水系
// 归属：terrain-water（第 1 轮）。形状：ellipse [cx, cz, rx, rz]；poly [[x,z]…]；stream 折线 + 宽度。
// widths：stream 各折点处的水面宽（米，沿程线性插值；缺省用 width）。depth：常水位下的名义水深（米）。
// islands：[[x, z, r]…] 从水体中扣掉的小岛。riffles：石矶（溪中横卧的一道石、水"泻于石隙之下"）[{ at:[x,z], len }]。
// regular: true = 石砌规整岸（不加岸线噪声）；shoreNoise：岸线摆动倍率（缺省 1，细渠取小值）。
// 依据：第十七回"一带清流，从花木深处曲折泻于石隙之下"、"清溪泻雪，石磴穿云，白石为栏，环抱池沿，石桥三港"；
// 第十六回会芳园"引其水入园"（沁芳闸）；第七十六回凹晶馆"直通着园中池子"、"山坳里近水"；
// 第四十九回芦雪庵"盖在傍山临水河滩之上……四面都是芦苇掩覆"；第十七回"荇叶渚"。
export const WATERS = [
  // 沁芳溪（清浅活水）：东北沁芳闸入园 → 沿东部南下 → 怡红院东南绕向西 → 过蜂腰桥（窄）、石矶、沁芳亭桥（宽，三港）→ 折北入大池
  { name: '沁芳溪', type: 'stream', width: 10, depth: 0.55,
    points: [[214, -122], [196, -114], [184, -104], [168, -80], [170, -54], [178, -30], [184, 20], [182, 74], [164, 102], [138, 106], [112, 104], [84, 102], [60, 98], [44, 97], [20, 103], [0, 106], [-20, 103], [-36, 98], [-62, 80], [-76, 62]],
    widths: [6, 7, 9, 13, 9, 8, 11, 9, 11, 9, 8, 5.5, 8, 10, 12, 13, 12, 9, 12, 14],
    riffles: [{ at: [13, 104.5], len: 4.5 }, { at: [40, 97.5], len: 4 }, { at: [64, 98.6], len: 3.5 }, { at: [190, -111], len: 4 }] },
  // 西部大池：藕香榭在池中偏西，紫菱洲在西岸；东北一处小渚（"荇叶渚"）
  { name: '大池', type: 'poly', depth: 1.4,
    points: [[-140, 2], [-136, -12], [-128, -24], [-114, -28], [-100, -33], [-84, -29], [-70, -31], [-58, -26], [-46, -20], [-38, -10], [-31, 0], [-28, 14], [-33, 26], [-38, 38], [-46, 46], [-58, 52], [-70, 62], [-84, 60], [-96, 54], [-110, 58], [-122, 50], [-132, 38], [-138, 24], [-143, 12]],
    islands: [[-57, -4, 4.5]] },
  // 北溪：大池北出 → 凹晶池（凸碧山脚）
  { name: '北溪', type: 'stream', width: 9, depth: 0.6, points: [[-52, -24], [-44, -58], [-32, -88], [-22, -100]], widths: [9, 7, 8, 10] },
  // 凹晶池：贴主山南麓，北岸凹进山坳（凹晶溪馆临水），东端抵凸碧南坎石壁之下
  { name: '凹晶池', type: 'poly', depth: 1.1,
    points: [[-38, -101], [-24, -97], [-6, -98], [10, -103], [22, -110], [26, -118], [18, -122], [6, -119], [-2, -117], [-10, -119], [-20, -116], [-30, -112], [-40, -106]] },
  // 芦雪溪：凹晶池向西 → 芦雪庵前放宽成苇滩浅水 → 蘅芜苑南（"清溪前阻"）
  { name: '芦雪溪', type: 'stream', width: 8, depth: 0.45,
    points: [[-30, -104], [-48, -98], [-62, -93], [-80, -89], [-96, -84], [-114, -79], [-132, -76], [-150, -79], [-168, -84]],
    widths: [8, 10, 13, 14, 11, 9, 8, 8, 7] },
  // 潇湘馆引泉：沁芳溪分出一道细渠，至潇湘馆后院墙下（第十七回"后院墙下忽开一隙，得泉一派，开沟仅尺许，灌入墙内，
  // 绕阶缘屋至前院，盘旋竹下而出"）。墙外这段由 terrain-water 挖；墙内"尺许"的小沟由 xiaoxiang 自己做（接口见报告）。
  { name: '潇湘馆引泉', type: 'stream', width: 1.6, depth: 0.3, shoreNoise: 0.1, points: [[-48, 93], [-64, 96.5], [-80, 100], [-92, 101.5]], widths: [2.4, 1.8, 1.5, 1.3] },
  // 滴翠亭池（东部，与沁芳溪相通）
  { name: '滴翠池', type: 'ellipse', depth: 1.0, shape: [70, 30, 20, 13] },
  { name: '滴翠渠', type: 'stream', width: 6, depth: 0.5, points: [[88, 26], [130, 16], [184, 18]], widths: [6, 5, 7] },
];
/** 兼容 yuanmingyuan：CANALS（河道折线 + 宽度） */
export const CANALS = WATERS.filter((w) => w.type === 'stream').map((w) => ({ name: w.name, points: w.points, width: w.width, regular: !!w.regular }));

// ------------------------------------------------------------------ 土山与叠石山
// [x, z, 半径, 名义高, 拉长倍数=1, 走向(罗盘度)=0, 贴台地=0]。实际高度约为名义高 × 0.6–0.7。
// 园内是土山叠石：主山（凸碧）实高约 12 m，其余 4–8 m。
// 翠嶂三项跟随 SITES.cuizhang（导演移动锚点时一起移动）；翠嶂本体的叠石由 rockery/cuizhang.js 用 SDF 叠成，
// 土山只作山芯（石隙间露出的土坡），中间被"曲径通幽"的蹬道山洞切开（heightfield.CUIZHANG）。
const _CZ = SITES.cuizhang.center;
export const HILLS = [
  [_CZ[0], _CZ[1] - 3, 11, 10, 2.4, 90],             // 翠嶂山芯（正门内的叠石假山，挡住园景；土坡藏在叠石后）
  [_CZ[0] - 44, _CZ[1] + 1, 16, 8, 1.6, 100],         // 翠嶂西翼
  [_CZ[0] + 48, _CZ[1], 16, 8, 1.6, 80],              // 翠嶂东翼
  [30, -152, 30, 18, 1.9, 92],      // 主山（凸碧山庄所在）
  [-26, -162, 20, 10, 1.5, 120],    // 主山西支
  [96, -162, 20, 10, 1.6, 70],      // 主山东支（嘉荫堂背山）
  [-140, -164, 22, 9, 1.8, 80],    // 蘅芜苑后山
  [-128, 70, 14, 7, 1.5, 160],      // 稻香村东侧山坡（"转过山坡"）
  [178, -166, 18, 8, 1.5, 60],     // 栊翠庵背山
  [-192, -10, 22, 7, 2.4, 0],       // 西园墙内长岗
  [190, 140, 22, 6, 1.8, 0],        // 东南角土阜
  [-40, 66, 14, 5, 1.6, 40],        // 大池东南小岗（沁芳溪北岸）
];

// 叠山陡坎（rockery 沿坎脚线垒石壁）：c 坎脚中点；az 坎面朝向；hl 半长；H 坎高；bend 弧度；stone 石种
// （第 1 轮：翠嶂南坎取消——翠嶂整体改为 SDF 叠石山，石壁本身就是南面；凸碧南坎西移贴近凹晶池东端）
export const SCARPS = [
  { name: '凸碧南坎', c: [12, -129], az: 190, hl: 16, H: 4.5, bend: 3.5 },
];

// ------------------------------------------------------------------ 远景（园外）
// 大观园在京城内：近处是府邸与民居的灰瓦屋顶海（terrain/landmarks.js 生成），远处只有西山的淡影。
export const FAR = {
  // 西山：城西约 18–25 km，南北走向；高 300–900 m（空气透视下呈灰蓝剪影）
  xishan: { height: [300, 900], width: 3600, waves: 5, seed: 0.0,
    spine: [[-21000, 22000], [-19000, 6000], [-20500, -8000], [-24000, -20000]] },
  // 城市屋顶海的范围：园外 [内半径, 外半径]（m）；府邸区密、外围民居稀
  city: { inner: 30, outer: 1600, seed: 7 },
};

// ------------------------------------------------------------------ 太阳
// 暮春晴朗上午（约四月下旬 10 点，北京 40°N）：太阳东南，高度约 45°。各镜头在 looks.js 中按画面方向覆盖。
export const SUN = { azimuth: 130, elevation: 44 };

/** 罗盘方位角/高度角（度）→ 指向太阳的单位向量。az 0 = 北(-Z)，90 = 东(+X) */
export function dirFromAzEl(azDeg, elDeg) {
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)];
}
/** 罗盘朝向（度）→ 本地正面为 +Z 的物体的 rotation.y */
export function headingToRotY(deg) { return Math.PI - (deg * Math.PI) / 180; }
/** 从锚点出发沿罗盘方向走 d 米 */
export function offset([x, z], bearingDeg, d) {
  const a = (bearingDeg * Math.PI) / 180;
  return [x + Math.sin(a) * d, z - Math.cos(a) * d];
}
/** 景区局部坐标 [lx, lz]（局部 +Z 为正面）→ 世界 [x, z] */
export function siteToWorld(site, lx, lz) {
  const r = headingToRotY(site.heading ?? 180), c = Math.cos(r), s = Math.sin(r);
  return [site.center[0] + lx * c + lz * s, site.center[1] - lx * s + lz * c];
}
