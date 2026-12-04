// 地面掩膜与岸线数据（纯 JS）：
//  - shores：waterSDF = 0 的岸线折线（每点带驳岸权重），供 rockery（驳岸石）、water（岸边泡沫）、vegetation（芦苇柳树）使用；
//  - revetments：需要青石驳岸的区段（三维点，y = 岸顶地坪高）；
//  - trails：池畔土路（自然缓坡岸后退约 4.5 m 的等值线，避开台地、土山与驳岸）；
// 移植自 yuanmingyuan 的 src/terrain/masks.js（范围与土路参数按大观园尺度调整）。
//  - 掩膜纹理数据（园区范围，约 1.5 m/像素）：R = 水体 SDF，G = 驳岸，B = 到土路的距离，A = 台地。
import { waterGrid, waterSDF, revetAt, padSD, hillsAt, groundAt, gardenSD, revetTop, distPolyline } from '../world/heightfield.js';
import { CUIZHANG, heightAt, SCARPS as HSCARPS, CROSSINGS, plateauSD } from '../world/heightfield.js';
import * as L from '../world/layout.js';
import { Simplex, smoothstep } from '../core/noise.js';
import { marchingSquares, simplify, polyLength } from './contours.js';

const nTrail = new Simplex(3301);
/** 土路离岸距离（米）
 *  第 3 轮：沁芳亭桥东南岸（镜头 2 前景，x −2…62、z 98…128）土路再离溪 3.5 m，溪与路之间留出叠石、桃树与框景松的位置 */
export function trailOffset(x, z) {
  const se = smoothstep(-10, -2, x) * (1 - smoothstep(62, 72, x)) * smoothstep(92, 98, z) * (1 - smoothstep(128, 136, z));
  return 4.5 + 1.5 * nTrail.fbm2(x / 40, z / 40, 2) + 3.5 * se;
}
/** 此处能否走土路：自然岸、离台地有距离、不在土山上、在园内 */
export function trailOK(x, z) {
  return revetAt(x, z) < 0.35 && padSD(x, z, 30) > 6 && hillsAt(x, z) < 1.5 && gardenSD(x, z) < -6;
}

/** 岸线与驳岸 */
export function buildShores() {
  const G = waterGrid();
  const f = (i, j) => G.data[j * G.nx + i];
  const raw = marchingSquares(f, G.nx, G.nz, G.x0, G.z0, G.cell);
  const shores = [], revetments = [];
  for (const l of raw) {
    if (polyLength(l.pts) < 12) continue;
    const pts = simplify(l.pts, 0.35);
    const revet = pts.map(([x, z]) => +revetAt(x, z).toFixed(3));
    shores.push({ pts: pts.map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]), closed: l.closed, revet });
    // 驳岸区段：revet > 0.5 的连续段
    let run = [];
    const flush = () => {
      if (run.length >= 2 && polyLength(run.map((p) => [p[0], p[2]])) > 3) revetments.push({ pts: run });
      run = [];
    };
    for (let i = 0; i < pts.length; i++) {
      if (revet[i] > 0.5) {
        const [x, z] = pts[i];
        run.push([+x.toFixed(2), +revetTop(groundAt(x, z)).toFixed(3), +z.toFixed(2)]); // r3：岸顶限高
      } else flush();
    }
    flush();
  }
  return { shores, revetments };
}

/** 湖滨土路折线 */
export function buildTrails() {
  const G = waterGrid();
  const off = new Float32Array(G.nx * G.nz);
  for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) {
    const s = G.data[j * G.nx + i];
    off[j * G.nx + i] = s > 40 || s < -5 ? s : s - trailOffset(G.x0 + i * G.cell, G.z0 + j * G.cell);
  }
  const raw = marchingSquares((i, j) => off[j * G.nx + i], G.nx, G.nz, G.x0, G.z0, G.cell);
  const trails = [];
  for (const l of raw) {
    let run = [];
    const flush = () => {
      if (run.length > 4 && polyLength(run) > 25) trails.push(simplify(run, 0.5).map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]));
      run = [];
    };
    for (const p of l.pts) { if (trailOK(p[0], p[1])) run.push(p); else flush(); }
    flush();
  }
  return trails;
}

// 掩膜范围：大观园园墙以内并外扩 40 m（与 heightfield.WATER_GRID 同量级）
export const MASK_BOX = [-260, -240, 260, 240];

/** 掩膜纹理数据 RGBA8，宽 w（高按比例） */
export function buildMaskData(w = 2048) {
  const [x0, z0, x1, z1] = MASK_BOX;
  const h = Math.round((w * (z1 - z0)) / (x1 - x0));
  const cx = (x1 - x0) / w, cz = (z1 - z0) / h;
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const z = z0 + (j + 0.5) * cz;
    for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * cx;
      const s = waterSDF(x, z);
      const o = (j * w + i) * 4;
      data[o] = Math.round(255 * Math.min(1, Math.max(0, (s + 16) / 64)));
      let rv = 0, tr = 255;
      if (s < 25) {
        rv = revetAt(x, z);
        if (s > 0 && s < 18) {
          const d = Math.abs(s - trailOffset(x, z));
          if (d < 8 && trailOK(x, z)) tr = Math.round((d / 8) * 255);
        }
      }
      data[o + 1] = Math.round(rv * 255);
      data[o + 2] = tr;
      const pd = padSD(x, z, 40);
      data[o + 3] = Math.round(255 * (1 - smoothstep(-4, 12, pd)));
    }
  }
  return { data, width: w, height: h, box: MASK_BOX };
}

// ------------------------------------------------------------------ 园路（第 1 轮 terrain-water）
// 第十七回贾政试才的游线：正门 → 翠嶂"曲径通幽"→ 沁芳亭桥 → 潇湘馆（"竹下石子漫成甬路"，第十七回）→ 稻香村 →
// 蘅芜苑（板桥）→ 省亲别墅（玉石牌坊）→ 怡红院 → 蜂腰桥 → 回到正门；另有通往秋爽斋、芦雪庵、凸碧山庄、
// 嘉荫堂、栊翠庵、暖香坞的支路。路线在 2 m 栅格上按代价寻路（绕开水面、院落台地、翠嶂石体，过水只走桥位，
// 上山按坡度加价），再平滑。路面由 terrain/material.js 画成石子甬路（两边青砖牙子，中间卵石漫地）。
/** 景区正门外的路口（台地外 5 m） */
function siteFront(key, extra = 5) {
  const s = L.SITES[key];
  if (!s) return null;
  const ez = (s.extent || [10, 10])[1];
  return L.siteToWorld(s, 0, ez + 4 + extra);
}
/** 过水的桥位：[a, b]（桥两头，世界坐标）——沁芳亭桥、蜂腰桥、蘅芜苑前折带朱栏板桥 */
function bridgeSpans() {
  const spans = [];
  for (const key of ['qinfangting', 'fengyao']) {
    const c = L.SITES[key]?.center;
    if (c) spans.push([[c[0], c[1] - 14], [c[0], c[1] + 14]]);
  }
  const h = L.SITES.hengwu;
  if (h) { const f = siteFront('hengwu', 3); spans.push([f, [f[0], f[1] + 26]]); }
  // 第 2 轮：北溪桥（heightfield.CROSSINGS.beixi，桥由景区代理做）
  for (const c of Object.values(CROSSINGS || {})) spans.push([c.a, c.b]);
  return spans;
}

const PATH_GRID = { x0: -206, z0: -181, cell: 2 };
function segDist(px, pz, a, b) {
  const ex = b[0] - a[0], ez = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * ex + (pz - a[1]) * ez) / (ex * ex + ez * ez)));
  return Math.hypot(px - a[0] - ex * t, pz - a[1] - ez * t);
}

/** 园路折线：[{ pts:[[x,z]…], width, kind:'pebble' }] */
export function buildPaths() {
  const G = PATH_GRID, nx = 207, nz = 182;
  const cost = new Float32Array(nx * nz);
  const spans = bridgeSpans();
  const CZ = CUIZHANG.center, E = CUIZHANG.extent;
  const HG = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) HG[j * nx + i] = heightAt(G.x0 + i * G.cell, G.z0 + j * G.cell);
  const hAt = (i, j) => HG[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = G.x0 + i * G.cell, z = G.z0 + j * G.cell;
    let c = 1;
    if (gardenSD(x, z) > -5) c = Infinity;
    const w = waterSDF(x, z);
    if (c < Infinity && w < 2.5) {
      const onBridge = spans.some(([a, b]) => segDist(x, z, a, b) < 1.6);
      c = onBridge ? 1.5 : Infinity;
    } else if (w < 5) c += 1.5;
    const pd = padSD(x, z, 20);
    if (pd < 0) c = Infinity; else if (pd < 3) c += 3;
    // 山顶平台（凸碧山庄台基与培土）：园路不上平台，蹬道由 longcui 自己做
    if (plateauSD(x, z) < 2) c = Infinity;
    // 翠嶂石体：只能走曲径
    const lx = x - CZ[0], lz = z - CZ[1];
    if (Math.abs(lx) < E.hx + 2 && lz > E.zn - 3 && lz < E.zs + 2 && distPolyline(x, z, CUIZHANG.path).d > 1.2) c = Infinity;
    // 陡坎石壁：绕开坎面（从两端上山）
    for (const S of HSCARPS) {
      const dx = x - S.c[0], dz = z - S.c[1];
      const u = dx * S.tx + dz * S.tz, v = dx * S.nx + dz * S.nz;
      if (Math.abs(u) < S.hl + 3 && v > -S.bend - 9 && v < 4) c = Infinity;
    }
    if (c < Infinity) {
      const gx = (hAt(i + 1, j) - hAt(i - 1, j)) / (2 * G.cell), gz = (hAt(i, j + 1) - hAt(i, j - 1)) / (2 * G.cell);
      const sl = Math.hypot(gx, gz);
      c += 30 * sl * sl + 0.15 * Math.max(0, hAt(i, j) - 1.5);
    }
    cost[j * nx + i] = c;
  }
  const idx = (x, z) => [Math.round((x - G.x0) / G.cell), Math.round((z - G.z0) / G.cell)];
  const used = new Uint8Array(nx * nz);
  const nearFree = (x, z) => {
    let [i, j] = idx(x, z);
    for (let r = 0; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
      if (cost[jj * nx + ii] < Infinity) return jj * nx + ii;
    }
    return -1;
  };
  // A*（8 邻域；已有路面的格子打折，鼓励并线）
  const route = (a, b) => {
    const s = nearFree(a[0], a[1]), t = nearFree(b[0], b[1]);
    if (s < 0 || t < 0) return null;
    const N = nx * nz, gS = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const ti = t % nx, tj = (t - ti) / nx;
    const h = (k) => { const i = k % nx, j = (k - i) / nx; return Math.hypot(i - ti, j - tj) * 0.9; };
    const heap = [];
    const push = (k, f) => { heap.push([f, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    gS[s] = 0; push(s, h(s));
    const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (heap.length) {
      const [, k] = pop();
      if (closed[k]) continue;
      closed[k] = 1;
      if (k === t) break;
      const i = k % nx, j = (k - i) / nx;
      for (const [di, dj, dl] of D) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const q = jj * nx + ii;
        const c = cost[q];
        if (c === Infinity || closed[q]) continue;
        const g = gS[k] + dl * (used[q] ? c * 0.45 : c);
        if (g < gS[q]) { gS[q] = g; from[q] = k; push(q, g + h(q)); }
      }
    }
    if (from[t] < 0 && s !== t) return null;
    const out = [];
    for (let k = t; k >= 0; k = from[k]) { out.push(k); if (k === s) break; }
    out.reverse();
    for (const k of out) used[k] = 1;
    return out.map((k) => { const i = k % nx; return [G.x0 + i * G.cell, G.z0 + ((k - i) / nx) * G.cell]; });
  };
  const F = (k) => siteFront(k);
  const czS = CUIZHANG.path[0], czN = CUIZHANG.path[CUIZHANG.path.length - 1];
  const qf = L.SITES.qinfangting.center, fy = L.SITES.fengyao.center;
  const legs = [
    [czN, [qf[0], qf[1] + 14]],                 // 翠嶂北口 → 沁芳亭桥南头
    [[qf[0], qf[1] + 14], [qf[0], qf[1] - 14]], // 过沁芳亭桥
    [[qf[0], qf[1] + 14], F('xiaoxiang')],       // → 潇湘馆
    [F('xiaoxiang'), F('daoxiang')],             // → 稻香村
    [F('daoxiang'), F('nuanxiang')],             // → 暖香坞
    [F('nuanxiang'), F('hengwu', 3)],            // → 蘅芜苑（过板桥）
    [F('hengwu', 3), F('luxue')],                // → 芦雪庵（"穿芦度苇"）
    [F('luxue'), F('tubi')],                     // → 凸碧山庄（上山）
    // 第 2 轮：凸碧 → 嘉荫一段删去（与 longcui 沿山脊的"凸碧—嘉荫"蹬道重复）；嘉荫路口仍接栊翠庵
    [F('jiayin'), F('longcui')],                 // → 栊翠庵
    // 第 2 轮：北溪桥（大池北岸 / 暖香坞 ↔ 主山南麓）
    ...(CROSSINGS?.beixi ? [[F('nuanxiang'), CROSSINGS.beixi.a], [CROSSINGS.beixi.b, F('tubi')]] : []),
    [[qf[0], qf[1] - 14], F('paifang')],         // 沁芳亭桥北头 → 玉石牌坊
    [F('paifang'), F('qiushuang')],              // → 秋爽斋
    [F('paifang'), F('yihong')],                 // → 怡红院
    [F('yihong'), [fy[0], fy[1] - 14]],          // → 蜂腰桥北头
    [[fy[0], fy[1] - 14], [fy[0], fy[1] + 14]],  // 过蜂腰桥
    [[fy[0], fy[1] + 14], czS],                  // → 翠嶂南口（正门内）
    [czS, [L.SITES.zhengmen.center[0], L.SITES.zhengmen.center[1] - 13]], // 翠嶂南口 → 正门
  ];
  const paths = [{ pts: CUIZHANG.path.map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]), width: CUIZHANG.width, kind: 'pebble', name: '曲径通幽' }];
  for (const [a, b] of legs) {
    if (!a || !b) continue;
    const r = route(a, b);
    if (!r || r.length < 3) continue;
    // 平滑（Chaikin 两次）→ 简化
    let p = [a, ...r.slice(1, -1), b];
    for (let it = 0; it < 3; it++) {
      const q = [p[0]];
      for (let k = 0; k < p.length - 1; k++) { const [x0, z0] = p[k], [x1, z1] = p[k + 1]; q.push([0.75 * x0 + 0.25 * x1, 0.75 * z0 + 0.25 * z1], [0.25 * x0 + 0.75 * x1, 0.25 * z0 + 0.75 * z1]); }
      q.push(p[p.length - 1]);
      p = q;
    }
    // 园路不走直线：按 25 m 尺度的噪声横向摆动（端点不动）
    const n = p.length;
    p = p.map(([x, z], k) => {
      if (k === 0 || k === n - 1) return [x, z];
      const kk = Math.min(k, n - 1 - k) / 6, f = Math.min(1, kk);
      const ox = 1.6 * nTrail.noise2(x / 25 + 3.3, z / 25), oz = 1.6 * nTrail.noise2(x / 25 - 7.1, z / 25 + 1.9);
      const q = [x + ox * f, z + oz * f];
      return waterSDF(q[0], q[1]) > 2.5 && padSD(q[0], q[1], 10) > 0.5 ? q : [x, z];
    });
    paths.push({ pts: simplify(p, 0.3).map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]), width: 1.8, kind: 'pebble' });
  }
  return paths;
}

/** 园路掩膜（RGBA8，与 buildMaskData 同范围）：R = 到园路中心线的距离（0..6 m），G = 路半宽（0..3 m） */
export function buildPathMask(paths, w = 2048) {
  const [x0, z0, x1, z1] = MASK_BOX;
  const h = Math.round((w * (z1 - z0)) / (x1 - x0));
  const cx = (x1 - x0) / w, cz = (z1 - z0) / h;
  const dist = new Float32Array(w * h).fill(6), half = new Float32Array(w * h).fill(0.9);
  for (const p of paths) {
    const hw = p.width / 2;
    for (let k = 0; k < p.pts.length - 1; k++) {
      const a = p.pts[k], b = p.pts[k + 1];
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - 6 - x0) / cx)), i1 = Math.min(w - 1, Math.ceil((Math.max(a[0], b[0]) + 6 - x0) / cx));
      const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - 6 - z0) / cz)), j1 = Math.min(h - 1, Math.ceil((Math.max(a[1], b[1]) + 6 - z0) / cz));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = segDist(x0 + (i + 0.5) * cx, z0 + (j + 0.5) * cz, a, b);
        const o = j * w + i;
        if (d - hw < dist[o] - half[o]) { dist[o] = d; half[o] = hw; }
      }
    }
  }
  const data = new Uint8Array(w * h * 4);
  for (let o = 0; o < w * h; o++) {
    data[o * 4] = Math.round(255 * Math.min(1, dist[o] / 6));
    data[o * 4 + 1] = Math.round(255 * Math.min(1, half[o] / 3));
    data[o * 4 + 3] = 255;
  }
  return { data, width: w, height: h, box: MASK_BOX };
}
