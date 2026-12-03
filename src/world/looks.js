// 每个镜头的光照与调色覆盖（与 shots.js 的构图分开）。
// 键：sun {azimuth, elevation, color?, intensity?}、grade {...GRADE}、atmo {...ATMO}、sky {...SKY}、envIntensity。
// 合并顺序（engine.applyShot）：默认值 → LOOKS[id] → shot 对象上的显式覆盖。
// 归属：lookdev。结构与基调移植自 yuanmingyuan 的 src/world/looks.js（第 3–6 轮 lookdev 的结论保留在 CN_GRADE 里）。
//
// 布光一律相对机位朝向（sunRel），导演改机位后光仍然成立：
//   sunRel(id, dAz, el)：dAz = 太阳方位 − 镜头朝向。0 = 正逆光（太阳在画面正前方），±180 = 顺光（太阳在身后），
//   -90 = 光从画面左侧来，+90 = 从右侧来。
// 物理约束（北京 40°N，四月下旬）：太阳方位只会在约 60°（日出 ENE）… 180°（正午 S，高度 73°）… 300°（日落 WNW）之间，
// 高度 35–40° 时方位约 95–105°（上午 9 点）或 255–265°（下午 3 点半）。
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

// 自动色调曲线目标（sRGB 亮度分位）
const LV = (p02, p10, p50, p90, p98, s = 1.0) => ({ uAutoLevels: s, uLevelTarget: [p02, p10, p50, p90, p98] });
// 初夏上午的阳光：略暖的白（按高度角推出的颜色在 35–45° 几乎是纯白，汉白玉会发灰）
const SUN_WARM = [1.0, 0.92, 0.8];
// 下午的光：再暖一点（镜头 11、西洋楼）
const SUN_PM = [1.0, 0.88, 0.72];
// 俯瞰：空气更通透一些、远处林带分层（低层霾负责近中景层次，远霾负责西山）
// 第 4 轮：uHazePlain 让园外 1–3 km 的平原、散树压低对比退成灰蓝（近—中—远三层）；uCloudShadow 积云在地面投影
const AERIAL_ATMO = { uHazeLow: [0.00008, 300], uHaze: [0.000012, 1500, 0], uHazePlain: [0.00045, 700, 900, 450], uCloudShadow: 0.8 };

// 色相带（OkLCh）：红 30、橙 65、黄 90、黄绿 115、绿 145、青 195、蓝 255、紫 315
// 四十景图镜头：初夏嫩绿（柳、槐偏黄绿，松柏深绿但不发蓝），水色由青收向墨绿
const CN_GRADE = {
  ...LV(9, 32, 104, 200, 236),
  uWhiteBalance: [1.025, 1.0, 0.96],
  uSaturation: 1.0,
  uVibrance: 0.16,
  uShadowTint: [-0.006, 0.0, 0.014],   // 阴影冷蓝（天光），不是暖褐
  uHighTint: [0.006, 0.006, -0.006],  // 高光只微暖：白石铺地的 R 通道不顶到 255（否则失去纹理、偏黄）
  uShoulder: [0.76, 0.95],
  uChanKnee: 0.92,                     // r4：白石铺地 R、地平线天空 B 软削顶（≤ 248）
  uLift: [0.014, 0.018, 0.028],
  // r4：黄绿带不再提饱和、色相少往黄偏（柳色由亮黄绿收为橄榄绿，与 vegetation 的柳叶反照率调整配合）
  uHueShift: [0, 3, -3, -2, -6, -4, 0, -8],
  uHueSat: [0.95, 0.94, 1.0, 0.97, 1.05, 0.9, 1.1, 0.75],
  uHueLum: [0, 0, 0, -0.035, -0.04, 0, 0, 0],
};

// 暮春上午：基调与 yuanmingyuan 四十景图镜头相同（CN_GRADE），第 2 轮 lookdev 按大观园逐镜头调。
// 园林镜头离主体近（30–150 m），不用圆明园俯瞰镜头那样强的平原霾；城内有轻微的烟尘感（uHazeLow 略高）。
const GARDEN_ATMO = { uHazeLow: [0.00012, 200], uHaze: [0.000012, 1500, 0], uCloudShadow: 0.6 };
// 阶段 0：太阳一律取绝对方位（东南 130°、高 44°，暮春上午 10 点）；镜头多是北望，光从右前方来。
// 第 2 轮 lookdev 可改用 sunRel 逐镜头布光（注意物理约束：方位只在约 60°…300° 之间）。
const cn = (az = 130, el = 44, extra = {}) => ({ sun: { azimuth: az, elevation: el, color: SUN_WARM }, atmo: GARDEN_ATMO, grade: { ...CN_GRADE }, ...extra });
export const LOOKS = {
  1: cn(), 2: cn(), 3: cn(), 4: cn(), 5: cn(), 6: cn(), 7: cn(), 8: cn(), 9: cn(), 10: cn(),
  // 11 全园鸟瞰：近正午高日，冠顶受光、影子短；远景西山与京城屋顶海由空气透视推远
  // r1 director：机位改为南面沿中轴北望后，太阳 170° 正在相机身后（顺光、无体积），改为午后 215°（光从左后方来，约下午 1 点半）
  11: { sun: { azimuth: 215, elevation: 52, color: SUN_WARM }, atmo: { ...AERIAL_ATMO, uHazeFar: [0.09, 15000], uHazePlain: [0.0004, 600, 900, 400], uCloudShadow: 0.4 },
    grade: { ...CN_GRADE, ...LV(12, 40, 112, 205, 236) } },
};
// 特殊光照方案（后续轮次）：栊翠庵红梅雪景、凹晶溪馆中秋月夜。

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
