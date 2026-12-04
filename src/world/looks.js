// 每个镜头的光照与调色覆盖（与 shots.js 的构图分开）。
// 键：sun {azimuth, elevation, color?, intensity?}、grade {...GRADE}、atmo {...ATMO}、sky {...SKY}、envIntensity。
// 合并顺序（engine.applyShot）：默认值 → LOOKS[id] → shot 对象上的显式覆盖。
// 归属：lookdev。结构与基调移植自 yuanmingyuan 的 src/world/looks.js（第 3–6 轮 lookdev 的结论保留在 CN_GRADE 里）。
//
// 布光一律相对机位朝向（sunRel），导演改机位后光仍然成立：
//   sunRel(id, dAz, el)：dAz = 太阳方位 − 镜头朝向。0 = 正逆光（太阳在画面正前方），±180 = 顺光（太阳在身后），
//   -90 = 光从画面左侧来，+90 = 从右侧来。
// 物理约束（北京 40°N，四月下旬）：太阳方位只会在约 75°（日出 ENE）… 180°（正午 S，高度 63°）… 285°（日落 WNW）之间。
// 第 2 轮 look 起白天镜头一律用 amSun()（相对机位 + 夹在同一上午 8:30–11:00，高度由太阳视运动推出），见下文 SUN_PLAN。
//
// 调色：LV() 打开自动色调曲线，把 sRGB 亮度分位推向美术圣经目标（p02 5–15，p10 25–40，p50 95–115，
// p90 195–205，p98 230–242）；不模仿参考图（绢本、铜版画）的颜色。
//
import { SHOTS } from './shots.js';

/** 镜头朝向（罗盘角） */
export function heading(id) {
  const s = SHOTS.find((x) => x.id === id);
  if (!s) return 0;
  const dx = s.target[0] - s.pos[0], dz = s.target[2] - s.pos[2];
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}
/** 相对镜头朝向布光：dAz < 0 = 光从画面左侧来 */
export const sunRel = (id, dAz, el, extra = {}) => ({ azimuth: (heading(id) + dAz + 720) % 360, elevation: el, ...extra });

// ---- 第 2 轮 look：同一个暮春上午的太阳（北京 40°N，谷雨前后赤纬约 +13°，真太阳时）
// 各镜头都朝北（罗盘 287°–38°），上午太阳在东—东南，物理上不可能逆光；能做到的最好是侧光 / 侧后光。
// amSun(id, dAz)：先按相对机位的 dAz 求想要的方位，再夹到"上午窗口"AM（8:30–11:00，方位约 105°–150°，跨度 45°），
// 高度角按太阳视运动推出，不单独给，保证全园是同一个上午。导演改机位后光仍相对成立；越出窗口时贴边。
const DEG = Math.PI / 180, LAT = 40 * DEG, DECL = 13 * DEG;
/** 真太阳时 t（时）→ { azimuth 罗盘角, elevation } */
export function solarAt(t) {
  const H = 15 * (t - 12) * DEG;
  const el = Math.asin(Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H));
  const az = (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DECL) * Math.cos(LAT)) / DEG + 540) % 360;
  return { azimuth: az, elevation: el / DEG };
}
export const AM = [8.5, 11.0];
/** 上午窗口内方位 az 对应的时刻（方位随时间单调增加，二分） */
function hourForAz(az) {
  const a0 = solarAt(AM[0]).azimuth, a1 = solarAt(AM[1]).azimuth;
  if (!(az >= a0)) az = a0;           // 含 az 在北半圈（> 300° 绕回）的情况
  if (az > a1) az = az > 300 ? a0 : a1;
  let lo = AM[0], hi = AM[1];
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (solarAt(m).azimuth < az) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** 相对机位布光、夹在同一上午：dAz 同 sunRel（+90 = 光从画面右侧来） */
export const amSun = (id, dAz, extra = {}) => ({ ...solarAt(hourForAz((heading(id) + dAz + 720) % 360)), color: SUN_WARM, ...extra });

// 自动色调曲线目标（sRGB 亮度分位）
const LV = (p02, p10, p50, p90, p98, s = 1.0) => ({ uAutoLevels: s, uLevelTarget: [p02, p10, p50, p90, p98] });
// 初夏上午的阳光：略暖的白（按高度角推出的颜色在 35–45° 几乎是纯白，汉白玉会发灰）
const SUN_WARM = [1.0, 0.93, 0.84];   // r2 look：0.92/0.80 → 0.93/0.84（灰瓦回到冷灰，白石不发奶油黄）
// 下午的光：再暖一点（镜头 11、西洋楼）
const SUN_PM = [1.0, 0.88, 0.72];
// 俯瞰：空气更通透一些、远处林带分层（低层霾负责近中景层次，远霾负责西山）
// 第 4 轮：uHazePlain 让园外 1–3 km 的平原、散树压低对比退成灰蓝（近—中—远三层）；uCloudShadow 积云在地面投影
const AERIAL_ATMO = { uHazeLow: [0.00008, 300], uHaze: [0.000012, 1500, 0], uHazePlain: [0.00045, 700, 900, 450], uCloudShadow: 0.8 };

// 色相带（OkLCh）：红 30、橙 65、黄 90、黄绿 115、绿 145、青 195、蓝 255、紫 315
// 四十景图镜头：初夏嫩绿（柳、槐偏黄绿，松柏深绿但不发蓝），水色由青收向墨绿
const CN_GRADE = {
  ...LV(9, 32, 104, 200, 236),
  uWhiteBalance: [1.015, 1.0, 0.975],  // r2 look：略收暖（灰瓦冷灰；粉墙仍是暖白，不发青）
  uSaturation: 1.0,
  uVibrance: 0.16,
  uShadowTint: [-0.002, 0.002, 0.006], // 阴影冷蓝灰（天光），不是暖褐；r2 look：-0.006/0/0.014 → 减半，地面影子由靛蓝收成蓝灰
  uHighTint: [0.006, 0.006, -0.006],  // 高光只微暖：白石铺地的 R 通道不顶到 255（否则失去纹理、偏黄）
  uShoulder: [0.76, 0.95],
  uChanKnee: 0.92,                     // r4：白石铺地 R、地平线天空 B 软削顶（≤ 248）
  uLift: [0.018, 0.02, 0.024],         // r2 look：黑位略抬、少带蓝（影子不死黑也不发靛）
  // r4：黄绿带不再提饱和、色相少往黄偏（柳色由亮黄绿收为橄榄绿，与 vegetation 的柳叶反照率调整配合）
  // r2 look（大观园暮春）：草地由橄榄绿推回嫩绿——黄绿带色相 +5°（往绿）、饱和 ×1.14、不再压暗；绿带 ×1.1
  uHueShift: [0, 3, -3, 5, -2, -4, 0, -8],
  uHueSat: [0.95, 0.94, 1.0, 1.14, 1.1, 0.9, 1.1, 0.75],
  uHueLum: [0, 0, 0, 0, -0.03, 0, 0, 0],
};

// 暮春上午：基调与 yuanmingyuan 四十景图镜头相同（CN_GRADE），第 2 轮 lookdev 按大观园逐镜头调。
// 园林镜头离主体近（30–150 m），不用圆明园俯瞰镜头那样强的平原霾；城内有轻微的烟尘感（uHazeLow 略高）。
const GARDEN_ATMO = { uHazeLow: [0.00012, 200], uHaze: [0.000012, 1500, 0], uCloudShadow: 0.6 };
// r2 look：天光补光 ×1.35、IBL 去饱和 0.5、少偏天顶蓝 —— 影子是"天光照亮的冷蓝灰"（地面阴影约 rgb 28,34,44），不死黑、不发靛
const GARDEN_SKY = { uEnvSat: 0.5, uEnvBlue: 0.05 };
const cn = (az = 130, el = 44, extra = {}) => ({ sun: { azimuth: az, elevation: el, color: SUN_WARM }, atmo: GARDEN_ATMO, sky: { ...GARDEN_SKY }, envIntensity: 1.35, grade: { ...CN_GRADE }, ...extra });
// 第 2 轮 look：逐镜头相对机位布光（amSun 夹在 8:30–11:00 的同一上午）。
// 表中 dAz 是"想要的"相对方位；实际结果（方位 / 高度 / 实际 dAz）写在行尾。北望镜头想要的侧光都落在窗口东端（8:30），
// 所以多数镜头是同一个太阳：方位 105°、高 37°，光从画面右后方斜照，屋檐、树冠右侧受光、左侧落影。
const SUN_PLAN = [
  [1, 135],   // 正门·翠嶂（346°）→ 121° / 49°，dAz +135：门面不至于掠射发灰，柱影斜落在门前
  [2, -140],  // 沁芳亭桥（r2 director 改为西北望 297°）→ 150° / 60°，dAz −147：同镜头 8，取近午高日避开平板顺光
  [3, 75],    // 怡红院（39°）→ 114° / 44°，dAz +75：侧前光，屋面与院心花木都有轮廓光
  [4, 120],   // 潇湘馆（337°）→ 105° / 37°，dAz +129
  [5, 125],   // 蘅芜苑（340°）→ 105° / 37°，dAz +125
  [6, 150],   // 稻香村（309°）→ 105° / 37°，dAz +156（西北望，上午只能近顺光；杏花顺光反而亮）
  [7, 110],   // 省亲别墅（0°）→ 110° / 41°，dAz +110：黄瓦殿顶右坡受光、左坡落阴，层次最好
  [8, -137],  // 藕香榭（284°）→ 147° / 59°，dAz −137：西望，改取近午高日（光从左后上方来，顶面受光，不平板顺光）
  [9, 125],   // 秋爽斋（334°）→ 105° / 37°，dAz +131
  [10, 120],  // 凸碧·凹晶（338°）→ 105° / 37°，dAz +127
  [11, 110],  // 全园鸟瞰（356°）→ 106° / 38°，dAz +110：与园中同一个上午（不再用午后 215°），东来侧光拉长树影
];
export const LOOKS = {
  1: cn(), 2: cn(), 3: cn(), 4: cn(), 5: cn(), 6: cn(), 7: cn(), 8: cn(), 9: cn(), 10: cn(),
  // 11 全园鸟瞰：远景京城屋顶海由空气透视推远（r2 look：平原霾 0.0004 → 0.0007，1–3 km 的城退成灰蓝）
  // r3 look：京城屋顶海明暗偏硬偏冷 → 平原霾 0.0007 → 0.0013、起始 600 → 550 m，霾色少一点蓝（1.28/1.55/2.0 → 1.42/1.55/1.78）；
  //   阴影不再加蓝、中尺度局部对比减弱（屋面瓦垄与阴面不再一格一格地跳），白平衡略回暖
  11: cn(0, 0, { atmo: { ...AERIAL_ATMO, uHazeFar: [0.09, 15000], uHazePlain: [0.0013, 550, 600, 420], uHazeColor: [1.42, 1.55, 1.78], uCloudShadow: 0.4 },
    grade: { ...CN_GRADE, ...LV(12, 40, 112, 205, 236), uShadowTint: [0.002, 0.002, 0.0], uLtmMid: 0.2, uLtmLarge: 0.12, uWhiteBalance: [1.025, 1.0, 0.965] } }),
};
for (const [id, dAz] of SUN_PLAN) LOOKS[id].sun = amSun(id, dAz);
// 自动色调曲线到不了 p98 目标的镜头：画面上部大块是地平线的亮天，曲线之前的肩部（uShoulder）把 p90…p98 挤在几个色阶里，
// 曲线段斜率上限（uLevelSlope 2.8）拉不开，p98 停在 ≈ 220。这几个镜头把斜率上限放到 4.5（同圆明园 r6 镜头 3 的做法）。
Object.assign(LOOKS[3].grade, LV(10, 34, 104, 198, 240), { uLevelSlope: 4.5 });
for (const id of [4, 5, 7, 9]) Object.assign(LOOKS[id].grade, LV(10, 33, 104, 196, 238), { uLevelSlope: 4.5 });
// r3 look：镜头 9（及 4）的 p98 仍只有 226–229（上方大片积云与粉墙被肩部压在一起）→ 斜率上限 6、肩部后移、p98 目标 242（实测 ≈ 232）
for (const id of [4, 9]) Object.assign(LOOKS[id].grade, LV(10, 33, 104, 197, 242), { uLevelSlope: 6, uShoulder: [0.8, 0.98] });

// ---- 特殊光照方案（第 3 轮完成；本轮只搭入口与初调）。镜头 12、13 的机位由 director 追加到 shots.js。
// 其他模块按方案切换内容（屋面积雪、红梅开花、灯笼点亮等）用 schemeOf(shot.id)：
//   import { schemeOf } from '../world/looks.js';  engine.onShot((s) => { const sc = schemeOf(s.id); … });
// 返回 'day' | 'snow' | 'moon'（与 shots.js 的 scheme 字段同名；镜头上的标注优先）。
/** 镜头 id 的光照方案 */
export const schemeOf = (id) => SHOTS.find((x) => x.id === id)?.scheme || LOOKS[id]?.scheme || 'day';

// 12 雪景（第四十九、五十回：芦雪庵赏雪、栊翠庵红梅"如胭脂一般，映着雪色"）：
//   阴天散射光——几乎没有直射（太阳只剩 1/8、冷白，影子很淡），天光补光加倍；天空是均匀的亮灰（无积云、无卷云），
//   近地雪霾把中远景推成灰白；整体去饱和，只保留红带（红梅、红墙）的饱和度。曲线把雪推到 p90 ≈ 215。
// r3 look：太阳派生量跟随本镜头（阴天弱光）；红带饱和 1.25 → 1.4（"如胭脂一般，映着雪色"）；加屏幕空间细雪（GRADE.uSnowfall）。
//   导演意图里的"左侧光"（sunRel(12, −60…−90)）方位约 330°–350°，北京冬日太阳不可能在北方，保留 150°/28° 的阴天淡影。
LOOKS[12] = {
  scheme: 'snow',
  sun: { azimuth: 150, elevation: 28, color: [0.86, 0.9, 1.0], intensity: 0.8 },   // 云后的日轮方位只决定淡影的走向
  envIntensity: 2.6,
  sky: { uZenith: [0.42, 0.45, 0.5], uSkyFalloff: 1.6, uCloudCover: 0, uCirrus: [0, 8500, 0.6], uSunDisk: 0, uSkyAureole: [0.05, 0.05, 0], uEnvSat: 0.25, uEnvBlue: 0 },
  // 注：engine._restoreDefaults 把 ATMO.uSunColor 复位成快照值（不跟随 sun.color），特殊方案要显式给出
  atmo: { uHazeLow: [0.0012, 260], uHaze: [0.00004, 1500, 0], uHazeColor: [1.55, 1.62, 1.72], uSunColor: [0.3, 0.31, 0.34], uCloudShadow: 0 },
  grade: {
    ...CN_GRADE, ...LV(14, 48, 128, 219, 242),   // r4 look：p90 目标 214 → 219（园中内容变化后实测 209，回到 ≈ 215）
    uWhiteBalance: [0.98, 1.0, 1.03], uSaturation: 0.82, uVibrance: 0.05,
    uShadowTint: [-0.004, 0.0, 0.008], uHighTint: [0, 0, 0],
    uHueSat: [1.4, 0.8, 0.7, 0.7, 0.72, 0.8, 0.9, 0.8], uHueShift: [0, 0, 0, 0, 0, 0, 0, 0], uHueLum: [0, 0, 0, 0, 0, 0, 0, 0],
    uLensGlare: 0, uLensRays: 0,
    uSnowfall: [0.3, 1.7, 1.0],   // r3：细雪飘落（屏幕空间，确定性）
  },
};

// 13 中秋月夜（第七十六回：凹晶溪馆联诗，"一轮皓月""池中水影"）：
//   "太阳"当月亮用：冷蓝白、强度约白天的 1/14，方位高度取 shots.js 镜头 13 的 moon（director：255° / 16°，四更西沉之月，
//   画面左上、池中有月影）；天顶深靛、地平线微亮；曝光整体抬高、曲线压低中调（p50 ≈ 52），留出灯笼暖黄的余地
//  （灯笼自发光由 props 在 schemeOf(id) === 'moon' 时点亮）。
// r3 look：engine.applyShot 在复位后调用 lighting._syncSkyUniforms()，云的 uSunIrr、水体散射随月光降到月光量级（云不再有亮银边）；
//   月盘 uMoon（盘面"月海"暗斑）、uSunSize 0.012；月旁辉光只留一小圈（uMie.y 0.006、uSkyAureole 去掉宽项），天空深靛带星（uStars）；
//   Purkinje 蓝移（GRADE.uPurkinje，曝光后线性亮度 < 0.6 的部分向视杆响应的冷蓝灰过渡：植物不再发绿，暖窗、灯笼保留本色）；
//   亮处加饱和（uHighSat 0.7）让"冷月暖灯"对得上。曲线 p50 ≈ 42、p90 ≈ 118，暗部不死黑（p02 ≈ 4）。
const MOON = SHOTS.find((x) => x.id === 13)?.moon || { azimuth: 255, elevation: 16 };
LOOKS[13] = {
  scheme: 'moon',
  // r4 look：天光 1.6 → 1.25、月光 0.85 → 1.0——背月一面（馆的正立面、逆光的树干、右岸）更暗，受月一侧留出冷边，"冷月、暗景、暖灯"
  sun: { azimuth: MOON.azimuth, elevation: MOON.elevation, color: [0.72, 0.82, 1.0], intensity: 1.0 },
  envIntensity: 1.25,
  sky: { uZenith: [0.004, 0.008, 0.024], uSkyFalloff: 3.0, uCloudCover: 0.06, uCloudBright: 0.3, uCloudAmbient: 0.6, uCirrus: [0, 8500, 0.6],
    uSunDisk: 500, uSunSize: 0.012, uMoon: 1, uSkyAureole: [0, 0.012, 1.5], uStars: [0.2, 0.05, 260], uEnvSat: 0.6, uEnvBlue: 0.2,
    // r4 look：云的天气图平移 (1.2, −1.4) km——原先月盘正贴在一朵积云下缘；现在月旁一圈干净夜空，两朵淡云退到左侧、两小朵压在树梢
    uCloudOffset: [1.2, -1.4] },
  // 霾的散射项与日晕都乘 ATMO.uSunColor（= 月光色，不含强度），月夜要把它压到月光量级，否则满天灰白
  atmo: { uHazeLow: [0.0002, 200], uHaze: [0.000012, 1500, 0], uHazeColor: [0.02, 0.03, 0.055], uMistColor: [0.02, 0.028, 0.045],
    uSunColor: [0.05, 0.058, 0.075], uMie: [0.92, 0.006, 0.05], uCloudShadow: 0,
    // r4 look：左岸草坡一片灰白不是积雪（积雪变体在月夜不编译），是低月逆光下 GGX 在草地 / 湿泥岸上的近镜面掠射高光
    //（约为漫反射的 10 倍，sun az 90 顺光对照时消失）。粗糙度 ≥ 0.6 的表面直射镜面压掉 90%，0.3 以下（水、漆、琉璃）不动
    uDirSpecRough: [0.9, 0.3, 0.6] },
  grade: {
    ...CN_GRADE, ...LV(3, 9, 42, 118, 200),
    uExposure: 2.0, uAutoExpo: 0.3,
    uWhiteBalance: [0.92, 1.0, 1.1], uSaturation: 0.85, uVibrance: 0,
    uShadowTint: [-0.004, 0.0, 0.012], uHighTint: [0.004, 0.002, -0.002], uLift: [0.006, 0.009, 0.018],
    uHueShift: [0, 0, 0, 0, 0, 0, 0, 0], uHueSat: [1.2, 1.5, 1.2, 0.7, 0.7, 0.9, 1.0, 0.8], uHueLum: [0, 0, 0, 0, 0, 0, 0, 0],
    uHighSat: 0.7,   // 亮处加饱和：AgX 把暖窗、灯笼漂成奶白，冷月暖灯的对比要靠它
    uPurkinje: [0.75, 0.12, 0.6],
    uBloom: 0.03, uLensGlare: 0, uLensRays: 0, uVignette: [0.4, 0.7],
    uBloomTail: 1,   // 第 5 轮 look：月夜保持第 4 轮的月旁辉光（7 级等权），不随白天收窄
  },
};

// 开发用：URL 参数 lookN=<JSON> 临时覆盖镜头 N 的观感（与 LOOKS[N] 逐键合并），一次构建试多组参数。
// 例：--params 'look4={"grade":{"uLtmBase":0}}'。node 端（无 location）不生效。
{
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  // lookcopyK=N：先把镜头 N 的观感整体复制到槽位 K（配合 shots.js 的 camK=<镜头 N 机位>，一次构建扫描 5 组参数）
  if (q) for (const s of SHOTS) {
    const src = Number(q.get('lookcopy' + s.id));
    if (src && LOOKS[src]) LOOKS[s.id] = JSON.parse(JSON.stringify(LOOKS[src]));
  }
  if (q) for (const s of SHOTS) {
    const v = q.get('look' + s.id) || q.get('lookall');
    if (!v) continue;
    try {
      const o = JSON.parse(v);
      const L = (LOOKS[s.id] ||= {});
      for (const k of Object.keys(o)) L[k] = (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) ? { ...(L[k] || {}), ...o[k] } : o[k];
    } catch (e) { console.warn('[looks] bad look param', s.id, e.message); }
  }
}
