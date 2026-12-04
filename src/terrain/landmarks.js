// 园外远景：京城四合院的灰瓦屋顶海、内城城墙与城楼、钟鼓楼。
// 替换 yuanmingyuan 的 terrain/landmarks.js（万寿山、玉泉山地标剪影）。第 2 轮 city 代理重写。
//
// 平面（city-plan.js）：东西 70 m × 南北 48 m 一坊，坊间胡同约 7 m，每 5 坊一条南北大街、每 6 坊一条东西大街；
// 每坊 2–3 户四合院：北房（正房，硬山带正脊或卷棚）、倒座房、东西厢房，户与户之间、临胡同一面有院墙，
// 院中多有槐、榆、枣（ART_BIBLE"园外：京城四合院院中的槐、榆、枣树"）；临大街的一面是两层铺面房。
// 荣国府、宁国府、会芳园、园门前空场与夹道由 sites/mansions 负责（这里让开 plan.ESTATE_RECTS）。
// 城墙（高 11.5 m、外有护城河）与城楼（重檐歇山两层）、四角角楼、钟楼鼓楼是远景剪影：arch-cn lod 'far'。
//
// LOD（按镜头可见距离 shotView）：< 700 m 屋脊、院墙、铺面楼都画；更远只画两坡屋面与山墙；
// 镜头都看不到的坊只画屋面（自由机位兜底）。全部不投影；颜色是线性反照率（灰瓦 0.065–0.12）。
//   buildLandmarks(engine) → { group, tris }
//   cityOccupied(x, z, pad) → 该点是否压在房屋上（vegetation 在园外种树时查询；含府邸房屋）
import * as THREE from 'three';
import * as ARCH from '../arch-cn/index.js';
import { heightAt, gardenSD } from '../world/heightfield.js';
import { inEstate, mansionOccupied } from '../sites/mansions/plan.js';
import * as CP from './city-plan.js';
import { Buf, cityMaterial, house, wallSeg, crown, ROOF_TONES, WALL_GREY, WALL_PLASTER } from './city-geom.js';

const { BW, BD, OX, OZ } = CP;

function hash2(i, j, s = 0) {
  let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const glslHash12 = CP.glslHash12;   // 与 GLSL cgHash12 一致（city-ground.js 用它决定空坊、南北小巷）
const inRect = (x, z, r) => x > r[0] && x < r[2] && z > r[1] && z < r[3];

/** 一坊里的房屋与院墙（确定性）：{ houses:[{ x, z, w, d, h, ridgeX, roof, tone, unit }], walls:[[x0,z0,x1,z1,h]], yards:[[x,z,w,d,unit]] } */
const CACHE = new Map();
export function blockHouses(bi, bj) {
  const key = bi * 100003 + bj;
  if (CACHE.has(key)) return CACHE.get(key);
  const res = { houses: [], walls: [], yards: [] };
  CACHE.set(key, res);
  const x0 = OX + bi * BW, z0 = OZ + bj * BD;
  const ax = x0 + CP.halfX(bi, bj), bx = x0 + BW - CP.halfX(bi + 1, bj), az = z0 + CP.halfZ(bj), bz = z0 + BD - CP.halfZ(bj + 1);
  const cx = (ax + bx) / 2, cz = (az + bz) / 2;
  if (!CP.insideWall(cx, cz, -30)) return res;
  if (inRect(cx, cz, CP.PLAZA)) return res;
  // 空坊（菜园、空场、小寺的树林；与 city-ground.js 同一哈希）
  if (glslHash12(bi * 1.31 + 7.7, bj * 1.31 + 7.7) <= 0.1) {
    if (!inEstate(cx, cz, 30) && gardenSD(cx, cz) > 30) res.empty = [ax, az, bx, bz];
    return res;
  }
  const W = bx - ax, D = bz - az;
  const h = hash2(bi, bj, 1);
  const ok = (x, z, w, d) => gardenSD(x, z) >= Math.hypot(w, d) / 2 + 6 && !inEstate(x, z, Math.hypot(w, d) / 2 + 2) && CP.insideWall(x, z, -10);
  const push = (u, x, z, w, d, hh, ridgeX, roof, tone, extra) => {
    if (!ok(x, z, w, d)) return false;
    res.houses.push({ x, z, w, d, h: hh, ridgeX, roof, tone, unit: u, ...extra });
    return true;
  };
  // 寺庙（约 3%）：山门、正殿（悬山，高大）、两庑，红墙
  if (h > 0.97 && !inEstate(cx, cz, 40) && gardenSD(cx, cz) > 40) {
    const u = bi * 7 + bj * 100003, t = ROOF_TONES[0];
    const RED = [0.19, 0.06, 0.04];
    push(u, (ax + bx) / 2, az + 9, Math.min(26, W * 0.5), 14, 6.2, true, 'xuan', t, { wall: RED });
    push(u, (ax + bx) / 2, bz - 4, 13, 7, 4.2, true, 'ying', t, { wall: RED });
    push(u, ax + 5, (az + bz) / 2 + 3, 6, D * 0.4, 3.4, false, 'ying', t, { wall: RED });
    push(u, bx - 5, (az + bz) / 2 + 3, 6, D * 0.4, 3.4, false, 'ying', t, { wall: RED });
    res.temple = { wall: RED, rect: [ax + 0.5, az + 0.5, bx - 0.5, bz - 0.5] };
    res.yards.push([(ax + bx) / 2 - 8, (az + bz) / 2 + 3, 6, 8, u], [(ax + bx) / 2 + 8, (az + bz) / 2 + 3, 6, 8, u + 1]);
    return res;
  }
  // 户的划分：2–3 户，宽窄不等
  const n = h < 0.45 ? 3 : 2;
  const wts = []; for (let k = 0; k < n; k++) wts.push(0.7 + 0.6 * hash2(bi, bj * 5 + k, 2));
  const wsum = wts.reduce((a, b) => a + b, 0);
  let ux = ax;
  for (let k = 0; k < n; k++) {
    const uw = (W * wts[k]) / wsum, ucx = ux + uw / 2;
    const r = hash2(bi * 7 + k, bj, 3), r2 = hash2(bi * 7 + k, bj, 4), r3 = hash2(bi * 7 + k, bj, 5), r4 = hash2(bi * 7 + k, bj, 6);
    const u = bi * 7 + k + bj * 100003;
    // 户的屋瓦色调（同一户相近，户与户之间深浅不同）
    const ti = Math.min(ROOF_TONES.length - 1, Math.floor(r2 * ROOF_TONES.length));
    const base = ROOF_TONES[ti];
    const tone = (j) => base.map((v) => v * (0.9 + 0.2 * hash2(u, j, 9)));
    const rich = r3 > 0.8;                  // 大户：北房更高更深，两侧耳房，前院一道垂花门墙
    // 北房（正房）：三到五间，两侧耳房（户宽时）
    const northRoof = r < 0.7 ? 'ying' : 'juan';
    const nd = (rich ? 8.4 : 6.6 + 1.2 * r4), nh = (rich ? 4.2 : 3.3) + 0.5 * r;
    const mainW = Math.min(uw - 2.2, (rich ? 17 : 10.5 + 4 * r4));
    const nz = az + nd / 2 + 0.4 + 1.2 * hash2(u, 1, 12);
    const placedN = push(u, ucx, nz, mainW, nd, nh, true, northRoof, tone(0));
    const earW = (uw - 2.2 - mainW) / 2;
    if (earW > 3) for (const sx of [-1, 1]) push(u, ucx + sx * (mainW / 2 + earW / 2 + 0.1), nz - 0.4, earW - 0.2, nd - 1.6, nh - 0.7, true, 'ying', tone(4));
    // 倒座（临胡同）+ 东南角门楼
    const dw = (uw - 3) * (0.9 + 0.1 * r);
    push(u, ucx - 1.2, bz - 3.0, dw - 2.6, 5.4, 3.0, true, 'ying', tone(1));
    push(u, ucx - 1.2 + dw / 2 + 0.2, bz - 3.2, 2.8, 6.0, 3.5, true, 'ying', tone(5));
    // 厢房（偶有缺一侧、长短不一）
    const wingRoof = r2 < 0.5 ? 'ying' : 'juan';
    const wd = D * (0.28 + 0.12 * r4), wz = nz + nd / 2 + wd / 2 + 1.5 + 2 * hash2(u, 2, 13);
    if (uw > 18) {
      if (hash2(u, 3, 14) > 0.12) push(u, ux + 3.2, wz, 5.0 + r, wd, 3.0, false, wingRoof, tone(2));
      if (hash2(u, 4, 15) > 0.12) push(u, ux + uw - 3.2, wz, 5.0 + r, wd, 3.0, false, wingRoof, tone(3));
    } else if (r > 0.45) push(u, ux + uw - 3.0, wz, 4.8, wd * 0.9, 2.9, false, wingRoof, tone(2));
    ux += uw;
    if (!placedN) continue;
    // 院墙：户与户之间（东侧）；大户的垂花门一道
    const wallOk = (x0, z0, x1, z1) => [[x0, z0], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]].every(([x, z]) => !inEstate(x, z, 1) && gardenSD(x, z) > 4);
    if (k < n - 1 && wallOk(ux, az + 0.5, ux, bz - 0.5)) res.walls.push([ux, az + 0.5, ux, bz - 0.5, 2.8]);
    if (rich && wallOk(ux - uw + 1.2, bz - 9, ux - 1.2, bz - 9)) res.walls.push([ux - uw + 1.2, bz - 9, ux - 1.2, bz - 9, 2.6]);
    res.yards.push([ucx, (wz + nz) / 2 + 2, Math.max(3, uw - 12), D * 0.3, u]);
  }
  // 临南北大街的一面：两层铺面房（坊西缘，脊沿 z）
  if (CP.streetX(bi) && h > 0.25) {
    const nShops = 3 + Math.floor(h * 3);
    const len = D / nShops;
    for (let k = 0; k < nShops; k++) {
      const zc = az + len * (k + 0.5), rr = hash2(bi, bj * 13 + k, 11);
      if (rr < 0.3) continue;
      const x = ax - 0.5, w = 6.5, d = len - 0.8;
      if (!ok(x, zc, w, d)) continue;
      // 与院内厢房错开：铺面房贴着坊缘，进深 6.5 m
      res.houses.push({ x: x + w / 2 - 2.6, z: zc, w, d, h: 5.6 + 1.2 * rr, ridgeX: false, roof: 'ying', tone: ROOF_TONES[Math.floor(rr * 3)], unit: -1, shop: true });
    }
  }
  return res;
}

/** 点是否压在园外房屋上（pad = 额外外扩，米）；含府邸房屋 */
export function cityOccupied(x, z, pad = 0) {
  if (gardenSD(x, z) < 0) return false;
  if (mansionOccupied(x, z, pad)) return true;
  const bi = Math.floor((x - OX) / BW), bj = Math.floor((z - OZ) / BD);
  for (const H of blockHouses(bi, bj).houses) if (Math.abs(x - H.x) < H.w / 2 + pad && Math.abs(z - H.z) < H.d / 2 + pad) return true;
  return false;
}

// ------------------------------------------------------------------ 城墙
const WALL_C = [0.155, 0.152, 0.145], WALL_TOP = [0.12, 0.118, 0.112];
/** 城墙一面：梯形断面（外侧收分）+ 外侧垛墙；outN 指向城外 */
function cityWallRun(B, x0, z0, x1, z1, outN, y) {
  const W = CP.WALL;
  const L = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / L, tz = (z1 - z0) / L;
  const [nx, nz] = outN;
  const P = (s, o, yy) => [x0 + tx * s + nx * o, y + yy, z0 + tz * s + nz * o];
  const OUT = [nx, 0, nz], IN = [-nx, 0, -nz], UP = [0, 1, 0];
  const hb = W.base / 2, H = W.h, step = 150;
  for (let s = 0; s < L; s += step) {
    const e = Math.min(L, s + step);
    B.quadO(P(s, hb, -1), P(e, hb, -1), P(e, hb - 0.8, H), P(s, hb - 0.8, H), WALL_C, OUT);
    B.quadO(P(s, -hb, -1), P(e, -hb, -1), P(e, -hb + 0.5, H - 0.4), P(s, -hb + 0.5, H - 0.4), WALL_C.map((v) => v * 0.92), IN);
    B.quadO(P(s, hb - 0.8, H), P(e, hb - 0.8, H), P(e, -hb + 0.5, H - 0.4), P(s, -hb + 0.5, H - 0.4), WALL_TOP, UP);
    // 垛墙（外侧，高 1.8 m，厚 0.6 m）
    B.quadO(P(s, hb - 0.8, H), P(e, hb - 0.8, H), P(e, hb - 0.8, H + 1.8), P(s, hb - 0.8, H + 1.8), WALL_C.map((v) => v * 0.95), OUT);
    B.quadO(P(s, hb - 1.4, H), P(e, hb - 1.4, H), P(e, hb - 1.4, H + 1.8), P(s, hb - 1.4, H + 1.8), WALL_C.map((v) => v * 0.85), IN);
    B.quadO(P(s, hb - 0.8, H + 1.8), P(e, hb - 0.8, H + 1.8), P(e, hb - 1.4, H + 1.8), P(s, hb - 1.4, H + 1.8), WALL_TOP, UP);
  }
}
/** 实心砖台（城台、钟楼身）：四面 + 顶 */
function brickBlock(B, cx, cz, hw, hd, y0, y1, col, rotY = 0) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const P = (u, yy, v) => [cx + u * c + v * s, yy, cz - u * s + v * c];
  const D = (u, v) => [u * c + v * s, 0, -u * s + v * c];
  const k = (m) => col.map((v) => v * m);
  B.quadO(P(-hw, y0, hd), P(hw, y0, hd), P(hw, y1, hd), P(-hw, y1, hd), k(1), D(0, 1));
  B.quadO(P(hw, y0, -hd), P(-hw, y0, -hd), P(-hw, y1, -hd), P(hw, y1, -hd), k(0.95), D(0, -1));
  B.quadO(P(hw, y0, hd), P(hw, y0, -hd), P(hw, y1, -hd), P(hw, y1, hd), k(0.9), D(1, 0));
  B.quadO(P(-hw, y0, -hd), P(-hw, y0, hd), P(-hw, y1, hd), P(-hw, y1, -hd), k(0.9), D(-1, 0));
  B.quadO(P(-hw, y1, hd), P(hw, y1, hd), P(hw, y1, -hd), P(-hw, y1, -hd), k(0.8), [0, 1, 0]);
}
/** 门洞（暗色贴面，略凸出墙面） */
function archDoor(B, cx, cz, rotY, off, w, h, y) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const P = (u, yy, v) => [cx + u * c + v * s, y + yy, cz - u * s + v * c];
  const dir = [s, 0, c];
  const dark = [0.02, 0.02, 0.02];
  B.quadO(P(-w / 2, 0, off), P(w / 2, 0, off), P(w / 2, h, off), P(-w / 2, h, off), dark, dir);
  B.triO(P(-w / 2, h, off), P(w / 2, h, off), P(0, h + w * 0.45, off), dark, dir);
}

function cityWalls(engine, B, archGroups) {
  const W = CP.WALL;
  const y = 0.9;
  const C = [[W.x0, W.z0], [W.x1, W.z0], [W.x1, W.z1], [W.x0, W.z1]];
  // 每面墙在城门处断开（城台另画）
  const sides = [
    { a: C[0], b: C[1], n: [0, -1] }, { a: C[1], b: C[2], n: [1, 0] }, { a: C[2], b: C[3], n: [0, 1] }, { a: C[3], b: C[0], n: [-1, 0] },
  ];
  for (const S of sides) {
    // 墙中线向内收 base/2
    const ia = [S.a[0] - S.n[0] * W.base / 2, S.a[1] - S.n[1] * W.base / 2], ib = [S.b[0] - S.n[0] * W.base / 2, S.b[1] - S.n[1] * W.base / 2];
    const L = Math.hypot(ib[0] - ia[0], ib[1] - ia[1]);
    const tx = (ib[0] - ia[0]) / L, tz = (ib[1] - ia[1]) / L;
    const cuts = CP.GATES.filter((g) => Math.abs((g[0] - ia[0]) * S.n[0] + (g[1] - ia[1]) * S.n[1]) < W.base + 1)
      .map((g) => (g[0] - ia[0]) * tx + (g[1] - ia[1]) * tz).sort((p, q) => p - q);
    let s0 = 0;
    for (const sc of [...cuts, L + 22]) {
      const s1 = sc - 22;
      if (s1 > s0 + 1) cityWallRun(B, ia[0] + tx * s0, ia[1] + tz * s0, ia[0] + tx * s1, ia[1] + tz * s1, S.n, y);
      s0 = sc + 22;
    }
  }
  // 城门：城台 + 门洞 + 城楼（重檐歇山两层，灰筒瓦绿剪边）
  const towers = [];
  for (const [gx, gz, hd] of CP.GATES) {
    const n = [Math.sin((hd * Math.PI) / 180), -Math.cos((hd * Math.PI) / 180)];
    const cx = gx - n[0] * W.base / 2, cz = gz - n[1] * W.base / 2;
    const rotY = Math.PI - (hd * Math.PI) / 180;
    brickBlock(B, cx, cz, 23, W.base / 2 + 3, y - 1, y + W.h + 1, WALL_C, rotY);
    archDoor(B, cx, cz, rotY, W.base / 2 + 3.05, 6.5, 6.5, y);
    archDoor(B, cx, cz, rotY + Math.PI, W.base / 2 + 3.05, 6.5, 6.5, y);
    towers.push({ x: cx, z: cz, y: y + W.h + 1, heading: hd, kind: 'gate' });
  }
  for (const [x, z] of CP.CORNERS) {
    const cx = x + (x < 0 ? W.base / 2 : -W.base / 2), cz = z + (z < 0 ? W.base / 2 : -W.base / 2);
    brickBlock(B, cx, cz, 14, 14, y - 1, y + W.h + 0.5, WALL_C);
    towers.push({ x: cx, z: cz, y: y + W.h + 0.5, heading: x < 0 ? (z < 0 ? 315 : 225) : (z < 0 ? 45 : 135), kind: 'corner' });
  }
  // 鼓楼：砖砌城台（三券门）上起两层重檐楼；钟楼：通体砖石，重檐歇山
  const D = CP.DRUM, Bl = CP.BELL;
  const yd = heightAt(D.x, D.z), yb = heightAt(Bl.x, Bl.z);
  brickBlock(B, D.x, D.z, 28, 17, yd - 1, yd + 12, [0.17, 0.16, 0.15]);
  for (const k of [-9, 0, 9]) archDoor(B, D.x + k, D.z, 0, 17.05, 5, 5.5, yd);
  towers.push({ x: D.x, z: D.z, y: yd + 12, heading: 180, kind: 'drum' });
  brickBlock(B, Bl.x, Bl.z, 17, 17, yb - 1, yb + 14, [0.17, 0.165, 0.155]);
  brickBlock(B, Bl.x, Bl.z, 13, 13, yb + 14, yb + 26, [0.18, 0.172, 0.16]);
  archDoor(B, Bl.x, Bl.z, 0, 17.05, 5, 6, yb);
  archDoor(B, Bl.x, Bl.z, 0, 13.05, 3.5, 4.5, yb + 17);
  towers.push({ x: Bl.x, z: Bl.z, y: yb + 26, heading: 180, kind: 'bell' });

  let tris = 0;
  for (const T of towers) {
    const vd = CP.shotView(T.x, T.y + 10, T.z, 30);
    const det = 0.3;
    const rng = `city-${T.kind}-${Math.round(T.x)}-${Math.round(T.z)}`;
    let g;
    if (T.kind === 'gate') {
      g = ARCH.buildTower({ storeys: 2, bays: [4.6, 4.4, 4.2, 4.0], depth: 14, heights: [6.2, 5.0], lower: 'gallery', roof: 'xieshan',
        tiles: { field: 'grey', edge: 'green' }, painting: 'xuanzi', columnColor: 'red', platform: { height: 0.4, material: 'brick', steps: 'none' },
        plaque: false, rng, detail: det, lod: 'far' });
    } else if (T.kind === 'corner') {
      g = ARCH.buildTower({ storeys: 2, bays: [4.2, 4.0], depth: 12, heights: [5.4, 4.4], lower: 'closed', roof: 'xieshan',
        tiles: { field: 'grey', edge: 'green' }, painting: 'xuanzi', columnColor: 'red', platform: { height: 0.3, material: 'brick', steps: 'none' },
        plaque: false, rng, detail: det, lod: 'far' });
    } else if (T.kind === 'drum') {
      g = ARCH.buildTower({ storeys: 2, bays: [5.2, 5.0, 4.8], depth: 16, heights: [7.0, 5.6], lower: 'gallery', roof: 'xieshan',
        tiles: { field: 'grey', edge: 'green' }, painting: 'xuanzi', columnColor: 'red', platform: { height: 0.6, material: 'brick', steps: 'none' },
        plaque: false, rng, detail: det, lod: 'far' });
    } else {
      g = ARCH.buildHall({ bays: [4.2, 3.4], depth: 13, columnHeight: 5.2, porch: 0, roof: 'xieshan', tiers: 2,
        tiles: { field: 'grey', edge: 'green' }, painting: 'xuanzi', columnColor: 'red', platform: { height: 0.2, material: 'brick', steps: 'none' },
        doors: { front: 'wall', back: 'wall', sides: 'wall' }, plaque: false, rng, detail: det, lod: 'far' });
    }
    ARCH.placeOnSite(engine, g, [T.x, T.y, T.z], T.heading, { footprint: false, slots: false });
    g.userData.vd = vd;
    archGroups.push(g);
    tris += g.userData.triangles || 0;
  }
  return tris;
}

// ------------------------------------------------------------------ 构建
/** 离园墙多近以内不画简模树冠（交给 vegetation 的真树），米 */
const CROWN_NEAR = 260;
/**
 * @param {Engine} engine
 * @returns {{ group: THREE.Group, tris: number }}
 */
export function buildLandmarks(engine) {
  const t0 = performance.now();
  const Wl = CP.WALL;
  const i0 = Math.floor((Wl.x0 - OX) / BW), i1 = Math.ceil((Wl.x1 - OX) / BW);
  const j0 = Math.floor((Wl.z0 - OZ) / BD), j1 = Math.ceil((Wl.z1 - OZ) / BD);
  const TILE = 400, bufs = new Map();
  const getB = (x, z) => { const tk = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`; let B = bufs.get(tk); if (!B) bufs.set(tk, (B = new Buf())); return B; };
  let houses = 0, crowns = 0, walls = 0;
  const yardTree = [0.042, 0.06, 0.03];
  for (let bi = i0; bi <= i1; bi++) for (let bj = j0; bj <= j1; bj++) {
    const cx = OX + (bi + 0.5) * BW, cz = OZ + (bj + 0.5) * BD;
    const gs = gardenSD(cx, cz);
    if (gs < -BD) continue;
    const blk = blockHouses(bi, bj);
    if (!blk.houses.length && !blk.empty) continue;
    const B = getB(cx, cz);
    const y = heightAt(cx, cz);
    const vd = CP.shotView(cx, y + 4, cz, 45);
    const near = vd < 700, seen = Number.isFinite(vd);
    for (const H of blk.houses) {
      house(B, { ...H, wall: H.wall || (H.shop ? WALL_PLASTER.map((v) => v * 0.7) : WALL_GREY), ridge: near && H.roof !== 'juan' }, y);
      houses++;
    }
    if (near) for (const w of blk.walls) { wallSeg(B, w[0], w[1], w[2], w[3], y, w[4], 0.45, WALL_GREY, ROOF_TONES[1]); walls++; }
    if (blk.temple && seen) {
      const [x0, z0, x1, z1] = blk.temple.rect, C = blk.temple.wall, cap = ROOF_TONES[0];
      wallSeg(B, x0, z0, x1, z0, y, 3.4, 0.6, C, cap); wallSeg(B, x1, z0, x1, z1, y, 3.4, 0.6, C, cap);
      wallSeg(B, x1, z1, x0, z1, y, 3.4, 0.6, C, cap); wallSeg(B, x0, z1, x0, z0, y, 3.4, 0.6, C, cap);
      walls += 4;
    }
    if (!seen || gs < 30) continue;
    // 院中树（槐、榆、枣）；离园墙 30 m 内交给 vegetation 的真树
    // 第 3 轮（terrain-water）：离园墙 CROWN_NEAR 以内不再画二十面体树冠——vegetation 在园外 6 m 起已种真树（scatter.js 第 4 节），
    // 近处的二十面体又高又尖、棱面分明，镜头 6 园墙外读成一排低多边形的尖丘；树冠也压矮（高 / 半径 1.4–1.9 → 1.05–1.45），顶不再尖
    const tree = (u, k, x, z, rr) => {
      if (gardenSD(x, z) < CROWN_NEAR) return;
      const hh = rr * (1.05 + 0.4 * hash2(u, k, 25)), tint = 0.8 + 0.4 * hash2(u, k, 26);
      crown(B, x, y + 1.8 + 1.6 * hash2(u, k, 27), z, rr, hh, [yardTree[0] * tint, yardTree[1] * tint, yardTree[2] * (0.75 + 0.5 * hash2(u, k, 28))], (i) => hash2(u * 31 + k, i, 29), vd < 600);
      crowns++;
    };
    for (const [x, z, w, d, u] of blk.yards) {
      const r = hash2(u, 1, 21);
      if (r > 0.8) continue;
      const nT = r < 0.2 ? 3 : r < 0.45 ? 2 : 1;
      for (let k = 0; k < nT; k++) {
        const tx = x + (hash2(u, k, 22) - 0.5) * Math.max(2, w), tz = z + (hash2(u, k, 23) - 0.5) * Math.max(2, d);
        if (!inEstate(tx, tz, 4) && gardenSD(tx, tz) > 10) tree(u, k, tx, tz, 3.0 + 3.0 * hash2(u, k, 24));
      }
    }
    // 空坊：成片的树（小寺、私家小园、菜园边的榆柳）
    if (blk.empty) {
      const [x0, z0, x1, z1] = blk.empty, u = bi * 7919 + bj * 104729;
      const nT = 5 + Math.floor(hash2(u, 0, 30) * 9);
      for (let k = 0; k < nT; k++) tree(u, k, x0 + 3 + (x1 - x0 - 6) * hash2(u, k, 31), z0 + 3 + (z1 - z0 - 6) * hash2(u, k, 32), 3.5 + 3.0 * hash2(u, k, 33));
    }
    // 胡同里的行道树（坊南侧胡同，零星）
    const u0 = bi * 31 + bj * 7717;
    const lx = OX + bi * BW + BW * (0.15 + 0.7 * hash2(u0, 1, 41)), lz = OZ + (bj + 1) * BD - 1.8;
    if (hash2(u0, 0, 40) < 0.35 && !inEstate(lx, lz, 6) && gardenSD(lx, lz) > 8) tree(u0, 1, lx, lz, 3.2 + 2.2 * hash2(u0, 2, 42));
  }
  // 城墙、城楼、钟鼓楼
  const wallBuf = new Buf();
  const archGroups = [];
  let towerTris = 0;
  try { towerTris = cityWalls(engine, wallBuf, archGroups); } catch (e) { console.error('[terrain] 城墙/城楼构建失败', e.stack || e); }

  const group = new THREE.Group();
  group.name = 'cityRoofs';
  const mat = cityMaterial();
  let tris = 0;
  for (const [tk, B] of bufs) { group.add(B.mesh(mat, 'city:' + tk)); tris += B.tris; }
  if (wallBuf.tris) { group.add(wallBuf.mesh(mat, 'city:walls')); tris += wallBuf.tris; }
  if (archGroups.length) {
    const merged = ARCH.mergeByMaterial(archGroups, { name: 'city-towers' });
    merged.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.userData.castShadow = false; } });
    group.add(merged);
    tris += merged.userData.triangles || towerTris;
  }
  console.log(`[terrain] 京城：${houses} 座房屋、${walls} 段院墙、${crowns} 团院树，${bufs.size} 块；城墙 ${(wallBuf.tris / 1e3).toFixed(1)} k、` +
    `城楼钟鼓楼 ${archGroups.length} 座 ${(towerTris / 1e3).toFixed(0)} k；共 ${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
  return { group, tris };
}
