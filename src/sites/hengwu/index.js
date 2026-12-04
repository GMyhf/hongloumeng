// 蘅芜苑（薛宝钗）景区内容。归属：hengwu。由 src/modules/hengwu.js 调用。
// 名物依据见 src/modules/hengwu.js 文件头（第十七回、第四十回）。
//
// 局部坐标（siteOf）：原点 = L.SITES.hengwu.center，+z = 正面（朝南，门在 +z），+x = 正面朝向的左手侧。
// 院落 46 × 36 m：后（-z）为五间清凉瓦舍，前（+z）为三间门屋；两边超手游廊由正房两山绕到门屋；
// 一色水磨砖墙（青砖），墙上一溜清瓦花堵（漏窗）；进门迎面一座插天的大玲珑山石（rock 挂点，高 7.5 m）
// 与四面群绕的石块（rockery 消费）；院内一株花木也无，只有异草：vine 挂点（墙面、石面、柱上）+ herb 挂点（香草）。
// 门前跨芦雪溪的"折带朱栏板桥"（bridge.js），桥头柳阴。
import { crossing } from '../common.js';
import { waterSDF } from '../../world/heightfield.js';
import { zheDaiBridge } from './bridge.js';
import { linkGate } from '../gate/link.js';
import { publishSlots } from '../../arch-cn/site.js';

const W = 46, D = 36;            // 院落外包
const HW = W / 2, HD = D / 2;
const WALL_H = 3.4;

export function buildHengwu(engine, S, out) {
  const R = engine.rng('hengwu-site');
  const st = { vine: 0, herb: 0, rock: 0 };
  const vine = (lx, lz, face, w, h, host, y) => { S.slot('vine', lx, lz, { face, size: [w, h], tag: 'vine', host, y: y ?? S.y0 }); st.vine++; };
  const herb = (lx, lz, r, kind = 'fragrant') => { S.slot('herb', lx, lz, { size: r, tag: 'herb', kind, y: S.y0 }); st.herb++; };

  // ---------------------------------------------------------------- 正房：五间清凉瓦舍
  const main = { n: 5, bw: 3.6, depth: 8.5, columnHeight: 3.6, roof: 'juanpeng_yingshan', tiles: 'grey', painting: 'suzhi', columnColor: 'green', lattice: 'green', porch: 1.4,
    platform: { height: 0.6, material: 'bluestone', steps: 'front' }, doors: { front: 'mixed', back: 'windows', sides: 'wall' }, plaque: 'outer', wallMat: 'brick' };
  const mz = -HD + main.depth / 2 + 2.4;                 // 正房中心 z
  S.hall(0, mz, 'S', main, { slots: true, text: '蘅芷清芬', name: '蘅芷清芬' });
  const mFront = mz + main.depth / 2;                    // 前檐柱 z
  // ---------------------------------------------------------------- 门屋（三间，卷棚硬山）
  const gz = HD;
  S.hall(0, gz, 'S', { n: 3, bw: 3.4, depth: 5.6, roof: 'juanpeng_yingshan', tiles: 'grey', painting: 'suzhi', columnColor: 'green',
    doors: { front: 'gatemid', back: 'open', sides: 'wall' }, wallMat: 'brick', platform: { height: 0.6, material: 'bluestone', steps: 'both' } });
  linkGate(engine, S, [0, gz + 4.2]);   // 第 2 轮：门屋外甬路接园路端点

  // ---------------------------------------------------------------- 一色水磨砖墙 + 清瓦花堵
  const gw = 6.2;  // 门屋两侧墙接点
  const pts = [[-gw, gz], [-HW, gz], [-HW, -HD], [HW, -HD], [HW, gz], [gw, gz]];
  const openings = [];
  const segLen = pts.slice(0, -1).map((p, i) => Math.hypot(pts[i + 1][0] - p[0], pts[i + 1][1] - p[1]));
  segLen.forEach((L, seg) => {
    // 花堵：每 3.6 m 一个漏窗（方、圆相间），离墙角、门 1.5 m 以上
    const n = Math.floor((L - 3) / 3.6);
    for (let k = 0; k < n; k++) {
      const at = (L - (n - 1) * 3.6) / 2 + k * 3.6;
      openings.push({ seg, at, type: 'window', shape: (k + seg) % 2 ? 'round' : 'square', width: 1.0, height: 1.0, y: 2.15 });
    }
  });
  S.wall(pts, 'grey', { height: WALL_H, openings });

  // ---------------------------------------------------------------- 两边超手游廊（正房两山 → 沿东西院墙 → 门屋两侧）
  const cx = HW - 2.5, cz = gz - 3.3;
  for (const s of [-1, 1]) {
    publishSlots(S.engine, S.corridor([[s * 9.6, mz], [s * cx, mz], [s * cx, cz], [s * 6.9, cz]], { seats: 'inner', wall: 'none', columnColor: 'green' }));   // r3：发布廊下灯位
  }

  const PX = 15;   // 绕石甬路的 x
  // ---------------------------------------------------------------- 院面：院子只登记占地（异草地面），甬路绕石而行
  S.clear(-HW + 0.6, -HD + 0.6, HW - 0.6, HD - 0.6);
  S.court(-7.5, mFront + 0.8, 7.5, mFront + 3.2, 'paving', { fp: false });                    // 月台前
  for (const s of [-1, 1]) {
    S.court(s * PX - 1.0, mFront + 2.2, s * PX + 1.0, gz - 4.6, 'path', { fp: false });        // 绕石的两条甬路
  }
  S.court(-PX - 1, mFront + 2.2, PX + 1, mFront + 3.5, 'path', { fp: false });
  S.court(-PX - 1, gz - 5.8, PX + 1, gz - 4.4, 'path', { fp: false });                       // 进门横路
  S.court(-1.4, gz - 4.4, 1.4, gz - 2.2, 'path', { fp: false });

  // ---------------------------------------------------------------- 插天的大玲珑山石 + 四面群绕的石块
  const rz = gz - 10.5;                                   // 主峰离门约 10 m（进门迎面）
  const rock = (lx, lz, size, kind, comp) => { S.slot('rock', lx, lz, { kind, size, tag: 'rock', companions: comp, face: R.range(0, 360) }); st.rock++; };
  // 主峰居中，左右各两座次峰排成一道石屏（宽约 24 m），前后再散置群石——自门内看把正房整个挡住
  const ROCKS = [
    [0, rz, 8.2, 'peak', 5], [-4.0, rz + 1.3, 5.8, 'peak', 2], [4.4, rz - 0.5, 6.4, 'peak', 2],
    [-8.4, rz - 0.8, 4.4, 'peak', 2], [8.6, rz + 0.9, 4.8, 'peak', 2], [-1.8, rz - 3.8, 4.0, 'group', 3],
    [2.2, rz + 3.6, 3.2, 'group', 2], [-11.6, rz + 1.6, 2.8, 'group', 2], [11.8, rz - 1.8, 3.0, 'group', 2],
  ];
  for (const [x, z, h, k, c] of ROCKS) rock(x, z, h, k, c);
  for (const [x, z, h] of [[-6.2, rz + 4.6, 1.8], [6.4, rz - 4.6, 2.2], [-9.8, rz - 4.4, 1.6], [10.2, rz + 4.2, 1.7]]) rock(x, z, h, 'lump');
  // 院角、廊前点石
  for (const [lx, lz, h] of [[-16, mFront + 3.5, 2.2], [15.5, mFront + 5, 2.6], [-16, gz - 7, 1.8], [16, gz - 8, 1.6]]) rock(lx, lz, h, 'lump');

  // ---------------------------------------------------------------- 异草：藤萝薜荔（vine 挂点）
  // 约定：pos = 附着面底边中点（y = 地坪/石脚），facing = 附着面朝向（罗盘角），size = [宽, 高]
  const wallOff = 0.3;     // 青砖墙厚 0.55：挂点贴墙面外皮（不在墙中线）
  // 院墙内侧（廊后墙面只在廊柱之间露出，照样挂）与外侧
  const faceRun = (x0, z0, x1, z1, faceIn, faceOut, offIn, step, inside = true, outside = true) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / step));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5 + R.range(-0.25, 0.25)) / n;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const w = R.range(1.6, 3.2), h = R.range(1.8, WALL_H + 0.3);
      if (inside) vine(x + offIn[0], z + offIn[1], faceIn, w, h, 'wall');
      if (outside && R.chance(0.6)) vine(x - offIn[0], z - offIn[1], faceOut, R.range(1.4, 3.4), R.range(1.4, WALL_H + 0.4), 'wall');
    }
  };
  faceRun(-HW, -HD + 2, -HW, gz - 1, 'E', 'W', [wallOff, 0], 4.2);
  faceRun(HW, -HD + 2, HW, gz - 1, 'W', 'E', [-wallOff, 0], 4.2);
  faceRun(-HW + 2, -HD, HW - 2, -HD, 'S', 'N', [0, wallOff], 4.6);
  faceRun(-HW + 1.5, gz, -gw - 1, gz, 'N', 'S', [0, -wallOff], 3.4);
  faceRun(gw + 1, gz, HW - 1.5, gz, 'N', 'S', [0, -wallOff], 3.4);
  // 石面：主峰与群石四周，或垂山巅、或穿石隙
  const rocksV = ROCKS.map(([x, z, h]) => [x, z, h, Math.max(1.2, h * 0.32)]);
  for (const [x, z, h, r] of rocksV) {
    const n = Math.round(h * 0.9);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + R.range(-0.3, 0.3);
      const rel = (-Math.atan2(Math.cos(a), Math.sin(a)) * 180) / Math.PI;   // 局部朝外方向 → 相对正面的角（S.head 转罗盘）
      const yb = S.y0 + R.range(0, h * 0.45);
      vine(x + Math.cos(a) * r, z + Math.sin(a) * r, rel, R.range(1.0, 2.0), R.range(1.4, h * 0.6), 'rock', yb);
    }
  }
  // 柱上：正房前檐柱、游廊院内一侧柱（或绕柱）
  const bw = [3.6, 3.33, 3.06];
  const colX = [-(bw[0] / 2 + bw[1] + bw[2]), -(bw[0] / 2 + bw[1]), -bw[0] / 2, bw[0] / 2, bw[0] / 2 + bw[1], bw[0] / 2 + bw[1] + bw[2]];
  // 柱：pos = 柱脚中心（台明 / 廊基面），size[0] = 柱径（flora 约定）；檐柱径 ≈ 柱高/10，游廊柱径 = 2·clamp(H/24)
  for (const x of colX) if (R.chance(0.7)) vine(x, mFront, 'S', 0.36, R.range(2.2, 3.4), 'column', S.top + 0.6);
  for (const s of [-1, 1]) {
    // 游廊纵段的柱位：buildCorridor 每段按 round(L/bay) 等分（S.corridor bay 3.2、宽 2.6 → 内侧柱列 cx − 1.3）
    const L = cz - mz, nb = Math.max(1, Math.round(L / 3.2));
    for (let k = 1; k < nb; k += 2) vine(s * (cx - 1.3), mz + (k * L) / nb, s > 0 ? 'W' : 'E', 0.22, R.range(1.8, 2.6), 'column', S.top + 0.3);
  }

  // ---------------------------------------------------------------- 异草：杜若蘅芜、紫芸青芷（herb 挂点）
  // 石脚一圈
  for (const [x, z, h, r] of rocksV) {
    const n = Math.round(4 + h * 1.6);
    for (let k = 0; k < n; k++) {
      const a = R.range(0, Math.PI * 2), d = r * R.range(1.0, 1.9);
      herb(x + Math.cos(a) * d, z + Math.sin(a) * d, R.range(0.7, 1.4), R.chance(0.3) ? 'fern' : 'fragrant');
    }
  }
  // 墙脚、廊外、阶前
  for (let x = -HW + 3; x < HW - 2; x += R.range(2.4, 3.6)) herb(x, -HD + 1.1, R.range(0.6, 1.1));
  for (const s of [-1, 1]) for (let z = mFront + 4; z < gz - 6.5; z += R.range(2.6, 3.8)) herb(s * (cx - 2.9), z, R.range(0.6, 1.2));
  for (const x of [-7.8, -5.2, 5.2, 7.8]) herb(x, mFront + 1.0, R.range(0.5, 0.8));       // 盘阶
  // 院中异草地被：甬路之间的空地（避开甬路与石峰主体）
  for (let x = -18; x <= 18; x += 3.0) for (let z = mFront + 4.6; z <= gz - 7; z += 3.0) {
    const px = x + R.range(-1, 1), pz = z + R.range(-1, 1);
    if (Math.abs(Math.abs(px) - PX) < 1.8 || Math.abs(px) > HW - 4.5) continue;            // 甬路、游廊
    if (ROCKS.some(([x2, z2, h]) => Math.hypot(px - x2, pz - z2) < h * 0.3)) continue;      // 石峰主体
    herb(px, pz, R.range(0.8, 1.6), R.chance(0.15) ? 'fern' : 'fragrant');
  }

  // ---------------------------------------------------------------- 门前：折带朱栏板桥（跨芦雪溪）+ 柳阴
  let bridge = null;
  const [gx0, gz0] = S.w(0, gz + 3.6);
  const cr = crossing([gx0, gz0], S.head('S'), 60);
  if (cr) {
    const [p0, p1] = cr;
    bridge = zheDaiBridge(engine, out, p0, p1, { rng: R, detail: S.detail, lod: S.lod, name: '折带朱栏板桥' });
    // 门屋 → 桥头 甬路（局部）
    const l0 = toLocal(S, p0), l1 = toLocal(S, p1);
    const zA = gz + 3.9, zB = l0[1] + 0.4;
    if (zB > zA + 0.5) S.court(l0[0] - 1.0, zA, l0[0] + 1.0, zB, 'path', { fp: true });
    // 柳阴：桥南头两侧与北岸东西
    for (const [dx, dz, sz] of [[-9, 5, 11], [-11, -5.5, 10.5], [-17, -3, 9]]) {   // 只种在桥西（镜头 5 自东南看，桥东留空）
      const [lx, lz] = dz > 0 ? [l1[0] + dx, l1[1] + dz] : [l0[0] + dx, l0[1] + dz];
      const [wx, wz] = S.w(lx, lz);
      if (waterSDF(wx, wz) > 1.5 && waterSDF(wx, wz) < 9) S.tree(lx, lz, 'willow', sz);
    }
  }
  return { mz, gz, rz, stats: st, bridge };
}

/** 世界 [x, z] → 景区局部 [lx, lz]（CSite.w 的逆） */
export function toLocal(S, p) {
  const dx = p[0] - S.cx, dz = p[1] - S.cz;
  return [dx * S.c - dz * S.s, dx * S.s + dz * S.c];
}
