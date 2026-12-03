// 园外远景：京城府邸与民居的灰瓦屋顶海（大观园四面皆是城市）。
// 替换 yuanmingyuan 的 terrain/landmarks.js（万寿山、玉泉山地标剪影）；Bucket 思路沿用其做法。
//
// 街坊网格与园墙对齐：东西 70 m × 南北 48 m 一坊，坊间胡同约 7 m，每隔几坊一条大街。
// 每坊分 2–3 个四合院：北房（正房）、倒座房、东西厢房，硬山灰瓦两坡顶；
// 荣国府、宁国府、会芳园范围（layout.MANSIONS）内是大一号的府邸殿堂或园林（会芳园只种树、不盖房）。
// 每座房子十几个三角形，按 400 m 分块成网格（视锥剔除），不投影；颜色用真实反照率（灰瓦约 0.1）。
//   buildLandmarks(engine) → { group, tris }
//   cityOccupied(x, z, pad) → 该点是否压在房屋上（vegetation 在园外种树时查询，不登记上万个占地矩形）
// 第 2 轮"园墙与府邸远景"代理可以整体替换成更细的版本（registry.terrain.landmarks）。
import * as THREE from 'three';
import * as L from '../world/layout.js';
import { heightAt, gardenSD } from '../world/heightfield.js';

const BW = 70, BD = 48;                       // 街坊尺寸
const OX = -L.GARDEN.half[0] + L.GARDEN.center[0], OZ = -L.GARDEN.half[1] + L.GARDEN.center[1]; // 网格原点与园墙对齐
const LANE = 3.5, STREET = 8;                 // 坊内退让（胡同半宽）、大街半宽

function hash2(i, j, s = 0) {
  let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function inRect(x, z, r, m = 0) { return Math.abs(x - r[0]) < r[2] + m && Math.abs(z - r[1]) < r[3] + m; }
function mansionAt(x, z) {
  for (const [k, M] of Object.entries(L.MANSIONS || {})) if (inRect(x, z, M.rect)) return k;
  return null;
}

/** 一坊里的房屋：[{ x, z, w, d, h, ridgeX（脊沿 x）, kind }]（确定性） */
const CACHE = new Map();
export function blockHouses(bi, bj) {
  const key = bi * 100003 + bj;
  if (CACHE.has(key)) return CACHE.get(key);
  const out = [];
  CACHE.set(key, out);
  const x0 = OX + bi * BW, z0 = OZ + bj * BD;
  const cx = x0 + BW / 2, cz = z0 + BD / 2;
  const mx = bi % 5 === 0 ? STREET : LANE, mz = bj % 6 === 0 ? STREET : LANE;
  const ax = x0 + mx, bx = x0 + BW - LANE, az = z0 + mz, bz = z0 + BD - LANE;
  const W = bx - ax, D = bz - az;
  const ms = mansionAt(cx, cz);
  const h = hash2(bi, bj, 1);
  if (ms === 'huifang') return out;                 // 会芳园：园林（地形着色 + 树）
  if (!ms && h < 0.1) return out;                   // 空地、小园、寺庙空院
  const push = (x, z, w, d, hh, ridgeX, kind = 'house') => {
    if (gardenSD(x, z) < Math.hypot(w, d) / 2 + 6) return;  // 离园墙至少 6 m（夹道）
    out.push({ x, z, w, d, h: hh, ridgeX, kind, t: hash2(Math.round(x * 3), Math.round(z * 3), 7) });
  };
  if (ms) {
    // 府邸：每坊一进大院——正殿（五间，进深 11 m）+ 东西配房 + 南面过厅
    push(cx, az + 7, W * 0.62, 11, 4.6, true, 'hall');
    push(ax + 4, cz + 3, 7, D * 0.42, 3.6, false);
    push(bx - 4, cz + 3, 7, D * 0.42, 3.6, false);
    push(cx, bz - 4.5, W * 0.5, 7, 3.8, true);
    return out;
  }
  const n = h < 0.45 ? 3 : 2;
  const uw = W / n;
  for (let k = 0; k < n; k++) {
    const ux = ax + uw * k, ucx = ux + uw / 2;
    const r = hash2(bi * 7 + k, bj, 3);
    const s = 0.92 + 0.12 * r;
    push(ucx, az + 3.8, (uw - 2.5) * s, 7.2, 3.4 + 0.5 * r, true);                 // 北房
    push(ucx, bz - 3.0, (uw - 3) * s, 5.6, 3.0, true);                             // 倒座
    if (uw > 18) {
      push(ux + 3.2, cz + 1, 5.2, D * 0.36, 3.0, false);                            // 西厢
      push(ux + uw - 3.2, cz + 1, 5.2, D * 0.36, 3.0, false);                       // 东厢
    } else if (r > 0.5) push(ux + uw - 3.0, cz + 1, 4.8, D * 0.34, 2.9, false);
  }
  return out;
}

/** 点是否压在园外房屋上（pad = 额外外扩，米） */
export function cityOccupied(x, z, pad = 0) {
  if (gardenSD(x, z) < 0) return false;
  const bi = Math.floor((x - OX) / BW), bj = Math.floor((z - OZ) / BD);
  for (const H of blockHouses(bi, bj)) if (Math.abs(x - H.x) < H.w / 2 + pad && Math.abs(z - H.z) < H.d / 2 + pad) return true;
  return false;
}

// ------------------------------------------------------------------ 几何
const ROOF = [0.095, 0.097, 0.10], WALL = [0.17, 0.168, 0.16], HALL_ROOF = [0.09, 0.092, 0.095];
class Buf {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.c.push(...col); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
}
/** 硬山两坡房：墙身（四面）+ 两坡屋面 + 山墙三角。ridgeX：脊沿 x 方向 */
function house(B, H, y) {
  const j = 0.86 + 0.28 * H.t;
  const roofC = (H.kind === 'hall' ? HALL_ROOF : ROOF).map((v) => v * j);
  const wallC = WALL.map((v) => v * (0.9 + 0.2 * H.t));
  const w = H.w, d = H.d;
  const rx = H.ridgeX;
  // 局部：沿脊方向长 a，跨度 b
  const a = rx ? w : d, b = rx ? d : w;
  // 脊沿 z 时把局部 (u, v) 旋转 90°（真旋转，不是镜像，保持三角形绕向）
  const P = (u, yy, v) => (rx ? [H.x + u, y + yy, H.z + v] : [H.x - v, y + yy, H.z + u]);
  const hw = a / 2, hb = b / 2, wh = H.h, rise = b * 0.36, o = 0.6;
  // 墙身（不画底面）
  const q = (u0, v0, u1, v1) => B.quad(P(u0, 0, v0), P(u1, 0, v1), P(u1, wh, v1), P(u0, wh, v0), wallC);
  q(-hw, hb, hw, hb); q(hw, -hb, -hw, -hb); q(hw, hb, hw, -hb); q(-hw, -hb, -hw, hb);
  // 屋面两坡（出檐 o）
  B.quad(P(-hw - 0.15, wh - 0.25, hb + o), P(hw + 0.15, wh - 0.25, hb + o), P(hw + 0.15, wh + rise, 0), P(-hw - 0.15, wh + rise, 0), roofC);
  B.quad(P(hw + 0.15, wh - 0.25, -hb - o), P(-hw - 0.15, wh - 0.25, -hb - o), P(-hw - 0.15, wh + rise, 0), P(hw + 0.15, wh + rise, 0), roofC);
  // 山墙
  B.tri(P(hw, wh, hb), P(hw, wh, -hb), P(hw, wh + rise, 0), wallC);
  B.tri(P(-hw, wh, -hb), P(-hw, wh, hb), P(-hw, wh + rise, 0), wallC);
}

/**
 * @param {Engine} engine
 * @returns {{ group: THREE.Group, tris: number }}
 */
export function buildLandmarks(engine) {
  const t0 = performance.now();
  const outer = L.FAR.city?.outer ?? 1600;
  const G = L.GARDEN;
  const i0 = Math.floor((G.center[0] - G.half[0] - outer - OX) / BW), i1 = Math.ceil((G.center[0] + G.half[0] + outer - OX) / BW);
  const j0 = Math.floor((G.center[1] - G.half[1] - outer - OZ) / BD), j1 = Math.ceil((G.center[1] + G.half[1] + outer - OZ) / BD);
  const TILE = 400, bufs = new Map();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  mat.name = 'cityRoofs';
  let houses = 0;
  for (let bi = i0; bi <= i1; bi++) for (let bj = j0; bj <= j1; bj++) {
    const cx = OX + (bi + 0.5) * BW, cz = OZ + (bj + 0.5) * BD;
    const gs = gardenSD(cx, cz);
    if (gs > outer || gs < -BD) continue;
    // 越远越稀疏一点（城边的空地、菜园）
    if (gs > outer * 0.6 && hash2(bi, bj, 9) < (gs - outer * 0.6) / (outer * 0.4) * 0.5) continue;
    const list = blockHouses(bi, bj);
    if (!list.length) continue;
    const tk = `${Math.floor(cx / TILE)},${Math.floor(cz / TILE)}`;
    let B = bufs.get(tk); if (!B) bufs.set(tk, (B = new Buf()));
    const y = heightAt(cx, cz);
    for (const H of list) { house(B, H, y); houses++; }
  }
  const group = new THREE.Group();
  group.name = 'cityRoofs';
  let tris = 0;
  for (const [tk, B] of bufs) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mat);
    m.name = 'city:' + tk;
    m.castShadow = false; m.receiveShadow = true;
    m.userData.castShadow = false; m.userData.receiveShadow = true;
    group.add(m);
    tris += B.p.length / 9;
  }
  console.log(`[terrain] 京城屋顶：${houses} 座房屋，${bufs.size} 块，${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
  return { group, tris };
}
