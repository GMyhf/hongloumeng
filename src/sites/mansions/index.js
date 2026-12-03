// 园外府邸：荣国府、宁国府、会芳园（平面与名物依据见 ./plan.js 文件头）。
// 归属：city（第 2 轮）。按镜头可见距离分三档：
//   近（< 150 m，镜头 1 的园门前空场）：arch-cn 中景细度；
//   中远（镜头 11 鸟瞰下缘、右缘的会芳园，250–650 m）：arch-cn lod 'far'；
//   看不见（两府南半部、宁荣街）：terrain/city-geom 的廉价两坡房（不投影）。
// 院落地面（砖墁、甬路、夹道土路、会芳园草地）由 terrain/city-ground.js 在地形着色里画。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { CSite, bays } from '../common.js';
import { heightAt } from '../../world/heightfield.js';
import { shotView } from '../../terrain/city-plan.js';
import { createPoolWater } from '../../water/surface.js';
import { Buf, cityMaterial, house, wallSeg, ROOF_TONES, WALL_GREY, WALL_PLASTER } from '../../terrain/city-geom.js';
import * as P from './plan.js';

const lodOf = (engine, vd) => {
  const q = engine.quality.detail;
  if (vd < 150) return { tier: 'near', lod: 'near', detail: Math.min(q, 0.55) };
  if (vd < 1400) return { tier: 'mid', lod: 'far', detail: Math.min(q, 0.35) };
  return { tier: 'hidden' };
};

function hash(i, s = 0) { let h = (i * 374761393 + s * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function hstr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** 廉价房：plan 的建筑矩形 → city-geom 两坡房 */
function cheapHouse(B, b, y, name) {
  const t = hash(hstr(name), 3);
  const rot = b.heading === 90 || b.heading === 270;
  const n = b.spec?.n ?? 3;
  const roof = /juanpeng/.test(b.spec?.roof || '') ? 'juan' : 'ying';
  const big = b.role === 'main' || b.role === 'gate';
  house(B, {
    x: b.x, z: b.z, w: b.w - 1.2, d: b.d - 1.4, h: big ? 4.6 + 0.15 * n : 3.6, ridgeX: !rot, roof,
    tone: ROOF_TONES[Math.floor(t * 3)].map((v) => v * 0.95), wall: WALL_GREY, ridge: roof !== 'juan',
  }, y);
}

export async function buildMansions(engine, out) {
  const st = { near: 0, mid: 0, hidden: 0, walls: 0, trees: 0, slots: 0 };
  const cheap = new Buf();
  const groups = out.groups;
  const yOf = (x, z) => heightAt(x, z) + 0.05;

  // ---------------------------------------------------------------- 院落
  for (const Y of P.YARDS) {
    const bl = P.yardLayout(Y);
    const vd = shotView(Y.x, 6, Y.z, Math.hypot(Y.w, Y.d) / 2);
    const L = lodOf(engine, vd);
    if (L.tier === 'hidden') {
      for (const b of bl) if (b.role !== 'chuihua') cheapHouse(cheap, b, yOf(b.x, b.z), Y.name + b.role + b.x);
      // 院墙（东、西、南三面；北面与上一进共用）
      if (Y.wall) {
        const x0 = Y.x - Y.w / 2, x1 = Y.x + Y.w / 2, z0 = Y.z - Y.d / 2, z1 = Y.z + Y.d / 2, y = yOf(Y.x, Y.z);
        const col = Y.wall === 'white' ? WALL_PLASTER : WALL_GREY;
        wallSeg(cheap, x0, z0, x0, z1, y, 3.2, 0.5, col, ROOF_TONES[1]);
        wallSeg(cheap, x1, z1, x1, z0, y, 3.2, 0.5, col, ROOF_TONES[1]);
        wallSeg(cheap, x0, z1, Y.x - 2.4, z1, y, 3.2, 0.5, col, ROOF_TONES[1]);
        wallSeg(cheap, Y.x + 2.4, z1, x1, z1, y, 3.2, 0.5, col, ROOF_TONES[1]);
      }
      st.hidden++;
    } else {
      const S = new CSite(engine, { name: Y.name, center: [Y.x, Y.z], heading: 180, extent: [Y.w / 2 - 2, Y.d / 2 - 2], lod: L.lod, detail: L.detail }, out);
      for (const b of bl) {
        const lx = b.x - Y.x, lz = b.z - Y.z;
        const face = b.heading === 180 ? 'S' : b.heading === 90 ? 'E' : b.heading === 270 ? 'W' : 'N';
        const sp = b.spec;
        if (b.role === 'chuihua') { S.gate(lx, lz, 'S', { type: 'chuihua', width: 3.2, depth: 2.6, height: 3.0, tiles: 'grey' }); continue; }
        if (b.role === 'gate') {
          S.hall(lx, lz, 'S', { n: 3, bw: 4.0, depth: 6, roof: 'yingshan', doors: { front: 'gatemid', back: 'open', sides: 'wall' }, platform: { height: 0.6, material: 'bluestone', steps: 'both' } });
          continue;
        }
        const spec = { bays: bays(sp.n, sp.bw), depth: sp.depth, roof: sp.roof, columnColor: b.role === 'main' || b.role === 'ear' ? 'red' : 'green',
          platform: { height: b.role === 'main' ? 0.75 : 0.45, material: 'bluestone', steps: 'front' } };
        const o = { slots: !!(Y.slots && b.role === 'main'), text: Y.text, name: b.role === 'main' ? Y.name : b.role === 'ear' ? `${Y.name}耳房` : `${Y.name}厢房`, lanterns: false };
        if (sp.storeys === 2) S.tower(lx, lz, face, { ...spec, storeys: 2, lower: 'closed', setback: 0 }, o);
        else S.hall(lx, lz, face, spec, o);
      }
      if (Y.wall) {
        const hw = Y.w / 2, hd = Y.d / 2, gw = Y.gate === 'hall' ? 8 : Y.gate === 'chuihua' ? 2.3 : 0;
        const lines = [[[-gw, hd], [-hw, hd], [-hw, -hd]], [[hw, -hd], [hw, hd], [gw, hd]]];
        for (const pts of lines) S.wall(pts, Y.wall, { height: 3.2 });
        st.walls += 2;
      }
      st[L.tier]++;
    }
    // 院中对植（挂点；vegetation 第 1 节按挂点定点种）
    const main = bl[0];
    const front = main.z + main.d / 2 + 1.5, gz = Y.z + Y.d / 2 - 2;
    const tr = Y.trees || [];
    for (let i = 0; i < tr.length; i++) {
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), rows = Math.ceil(tr.length / 2);
      const tz = rows > 1 ? front + (gz - front) * (0.25 + 0.5 * row / (rows - 1)) : (front + gz) / 2;
      const tx = Y.x + side * Math.min(Y.w * 0.26, main.w * 0.3 + 2);
      const big = tr[i] === 'pine' || tr[i] === 'huai' || tr[i] === 'elm' || tr[i] === 'bai';
      (engine.slots.specimen_tree ||= []).push({ pos: [tx, yOf(tx, tz) - 0.05, tz], facing: 180, species: tr[i], tag: tr[i], size: big ? 9 + 3 * hash(i, hstr(Y.name)) : 6 });
      st.trees++;
    }
  }

  // ---------------------------------------------------------------- 单体（群房、大门、会芳园楼阁）
  for (const Sg of P.SINGLES) {
    const r = P.singleRect(Sg);
    const vd = shotView(Sg.x, 5, Sg.z, Math.hypot(r.w, r.d) / 2);
    const L = lodOf(engine, vd);
    const sp = Sg.spec;
    if (L.tier === 'hidden') {
      if (Sg.kind === 'pav') continue;
      cheapHouse(cheap, { x: r.x, z: r.z, w: r.w, d: r.d, heading: Sg.heading, role: Sg.slots ? 'gate' : 'row', spec: sp }, yOf(r.x, r.z), Sg.name + Sg.x + Sg.z);
      st.hidden++;
      // 大门：石狮挂点仍发布（门前空场的陈设），供第 3 轮机位/视频用
      continue;
    }
    const S = new CSite(engine, { name: Sg.name, center: [Sg.x, Sg.z], heading: Sg.heading, extent: [r.w / 2, r.d / 2], lod: L.lod, detail: L.detail }, out);
    const o = { slots: !!Sg.slots, text: Sg.text, name: Sg.name, lanterns: false };
    if (Sg.kind === 'pav') S.pav(0, 0, 'S', { tiles: 'grey', ...sp });
    else if (Sg.kind === 'tower') { const { n, bw, ...rest } = sp; S.tower(0, 0, 'S', { ...rest, bays: bays(n, bw) }, o); }
    else {
      const { n, bw, uniform, ...rest } = sp;
      const bh = uniform ? new Array((n + 1) / 2).fill(bw) : bays(n, bw);
      S.hall(0, 0, 'S', { ...rest, bays: bh, columnColor: rest.columnColor || 'red', platform: rest.platform || { height: 0.4, material: 'bluestone', steps: 'front' } }, o);
    }
    st[L.tier]++;
  }

  // ---------------------------------------------------------------- 府墙、会芳园粉墙
  const wallGroups = [];
  for (const W of P.WALLS) {
    // 逐段按可见性：看得见的用 arch-cn 园墙（墙帽瓦垄由着色器画），看不见的用廉价墙
    const pts = W.pts;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const L = Math.hypot(x1 - x0, z1 - z0);
      const vd = shotView((x0 + x1) / 2, 2, (z0 + z1) / 2, L / 2);
      if (!Number.isFinite(vd)) {
        const n = Math.max(1, Math.ceil(L / 30));
        for (let k = 0; k < n; k++) {
          const a = k / n, b = (k + 1) / n;
          const xa = x0 + (x1 - x0) * a, za = z0 + (z1 - z0) * a, xb = x0 + (x1 - x0) * b, zb = z0 + (z1 - z0) * b;
          wallSeg(cheap, xa, za, xb, zb, Math.min(yOf(xa, za), yOf(xb, zb)) - 0.1, W.h, 0.8, W.style === 'white' ? WALL_PLASTER : WALL_GREY, ROOF_TONES[1]);
        }
        continue;
      }
      const n = Math.max(1, Math.ceil(L / 6));
      const P3 = [];
      for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; P3.push([x, heightAt(x, z) - 0.05, z]); }
      const g = ARCH.buildGardenWall(P3, { style: W.style, height: W.h, thickness: 0.8, capTiles: 'greyDark', chunk: 200, step: 6, detail: vd < 150 ? 0.5 : 0.35, lod: vd < 150 ? 'near' : 'far', rng: `${W.name}${i}` });
      g.name = W.name;
      if (engine.footprints) for (const R of g.userData.runs || []) engine.footprints.addPath(R, 0.6, 'mansionwall');
      wallGroups.push(g);
      st.walls++;
    }
  }
  if (wallGroups.length) groups.push(...wallGroups);

  // ---------------------------------------------------------------- 门前石狮、上马石挂点
  for (const s of P.GATE_SLOTS) {
    const [x, z] = s.pos;
    (engine.slots[s.kind] ||= []).push({ pos: [x, yOf(x, z) + (s.kind === 'lion' ? 0.0 : 0), z], facing: s.facing, size: s.kind === 'lion' ? 1.1 : 1, tag: s.tag, site: s.site, kind: s.kind });
    st.slots++;
  }

  // ---------------------------------------------------------------- 会芳园：树、水
  const trees = huifangTrees(engine);
  st.trees += trees;
  const water = await huifangWater(engine);

  // 廉价房 → 一个网格（不投影）
  let cheapMesh = null;
  if (cheap.tris) cheapMesh = cheap.mesh(cityMaterial(), 'mansions:far');
  return { st, cheapMesh, water, cheapTris: cheap.tris };
}

// ------------------------------------------------------------------ 会芳园
// 第十一回"黄花满地，白柳横坡……石中清流激湍，篱落飘香；树头红叶翩翻，疏林如画"：溪池两岸垂柳，土坡上松柏杂树成丛，楼阁四周桃、海棠。
function huifangTrees(engine) {
  const [hx0, hz0, hx1] = [211, -210, 385], hz1 = P.HF_S;
  const R = (i, s) => hash(i, s + 911);
  const slot = (sp, x, z, size) => (engine.slots.specimen_tree ||= []).push({ pos: [x, heightAt(x, z), z], facing: 180, species: sp, tag: sp, size });
  const blocked = (x, z, pad) => P.mansionOccupied(x, z, pad) || waterDist(x, z) < 2.5 || x < hx0 + 3 || x > hx1 - 3 || z < hz0 + 3 || z > hz1 - 3;
  let n = 0;
  const taken = [];
  const free = (x, z, r) => taken.every(([a, b, c]) => Math.hypot(a - x, b - z) > c + r);
  // 1. 岸柳：沿溪、绕池
  const shore = [];
  const along = (pts, step) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < L; t += step) shore.push([ax + (bx - ax) * t / L, az + (bz - az) * t / L, -(bz - az) / L, (bx - ax) / L]);
    }
  };
  along(P.HF_STREAM.pts, 11); along(P.HF_OUT.pts, 10);
  for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; shore.push([P.HF_POND.center[0] + Math.cos(a) * P.HF_POND.r[0], P.HF_POND.center[1] + Math.sin(a) * P.HF_POND.r[1], Math.cos(a), Math.sin(a) * 1.6]); }
  shore.forEach(([x, z, nx, nz], i) => {
    const l = Math.hypot(nx, nz) || 1, side = i % 2 ? 1 : -1, off = 5.5 + 3 * R(i, 1);
    const px = x + (nx / l) * off * side, pz = z + (nz / l) * off * side;
    if (R(i, 2) < 0.25 || blocked(px, pz, 2) || !free(px, pz, 4)) return;
    const sp = R(i, 3) < 0.7 ? 'willow' : R(i, 3) < 0.85 ? 'peach' : 'crabapple';
    slot(sp, px, pz, sp === 'willow' ? 9 + 3 * R(i, 4) : 5.5); taken.push([px, pz, 4]); n++;
  });
  // 2. 林丛：松柏、槐、榆、银杏成团（坡上"疏林如画"）
  const CL = [[236, -190, 18], [330, -196, 14], [362, -120, 20], [240, -100, 16], [300, -20, 22], [364, 60, 20], [230, 100, 14], [318, 96, 16], [270, 20, 12], [356, -40, 14]];
  CL.forEach(([cx, cz, rr], c) => {
    const k = 6 + Math.floor(R(c, 5) * 6);
    for (let j = 0; j < k * 2 && j < 30; j++) {
      const a = R(c * 50 + j, 6) * Math.PI * 2, d = Math.sqrt(R(c * 50 + j, 7)) * rr;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (blocked(x, z, 3) || !free(x, z, 3.6)) continue;
      const r = R(c * 50 + j, 8);
      const sp = c % 3 === 0 ? (r < 0.6 ? 'pine' : 'bai') : r < 0.35 ? 'huai' : r < 0.6 ? 'elm' : r < 0.75 ? 'ginkgo' : r < 0.88 ? 'pine' : 'peach';
      slot(sp, x, z, sp === 'peach' ? 5.5 : 9 + 5 * R(c * 50 + j, 9)); taken.push([x, z, 3.6]); n++;
    }
  });
  // 2b. 满园散植（成团处密、空处疏，园路上不种）
  const onPath = (x, z) => P.HF_PATHS.some((p) => segDist(x, z, p) < 2.6);
  for (let gx = hx0 + 6; gx < hx1 - 4; gx += 11) for (let gz = hz0 + 6; gz < hz1 - 4; gz += 11) {
    const i = Math.round(gx * 7 + gz * 131);
    const x = gx + (R(i, 40) - 0.5) * 9, z = gz + (R(i, 41) - 0.5) * 9;
    const nearCl = CL.some(([cx, cz, rr]) => Math.hypot(x - cx, z - cz) < rr * 1.8);
    if (R(i, 42) > (nearCl ? 0.7 : 0.34)) continue;
    if (blocked(x, z, 3) || onPath(x, z) || !free(x, z, 3.4)) continue;
    const r = R(i, 43);
    const sp = r < 0.28 ? 'huai' : r < 0.46 ? 'elm' : r < 0.6 ? 'pine' : r < 0.7 ? 'bai' : r < 0.78 ? 'ginkgo' : r < 0.88 ? 'willow' : r < 0.95 ? 'peach' : 'crabapple';
    slot(sp, x, z, sp === 'peach' || sp === 'crabapple' ? 5.5 : 8 + 6 * R(i, 44)); taken.push([x, z, 3.4]); n++;
  }
  // 3. 楼阁四周花木（桃、海棠、玉兰）
  for (const Sg of P.SINGLES) {
    if (Sg.x < hx0 || Sg.z > hz1) continue;
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * Math.PI * 2 + 0.7, d = 11 + 3 * R(j, hstr(Sg.name) % 997);
      const x = Sg.x + Math.cos(a) * d, z = Sg.z + Math.sin(a) * d;
      if (blocked(x, z, 2) || !free(x, z, 2.5)) continue;
      const sp = ['peach', 'crabapple', 'magnolia', 'peach'][j];
      slot(sp, x, z, 5 + R(j, 77)); taken.push([x, z, 2.5]); n++;
    }
  }
  return n;
}

function segDist(x, z, pts) {
  let best = 1e9;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
    best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return best;
}
/** 到会芳园溪池水面的距离（负 = 水中） */
export function waterDist(x, z) {
  const [cx, cz] = P.HF_POND.center, [rx, rz] = P.HF_POND.r;
  const e = (Math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * Math.min(rx, rz);
  return Math.min(e, segDist(x, z, P.HF_STREAM.pts) - 2.6, segDist(x, z, P.HF_OUT.pts) - 3);
}

/** 带状水面：折线按逐点宽度向两侧偏移 */
function ribbon(pts, widths) {
  const L = [], Rr = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l, nz = dx / l, w = widths[i] / 2;
    L.push([pts[i][0] + nx * w, pts[i][1] + nz * w]); Rr.push([pts[i][0] - nx * w, pts[i][1] - nz * w]);
  }
  return [...L, ...Rr.reverse()];
}
async function huifangWater(engine) {
  const parts = [];
  const lvl = (poly) => { let m = -1e9; for (const [x, z] of poly) m = Math.max(m, heightAt(x, z)); return m + 0.06; };
  const [cx, cz] = P.HF_POND.center, [rx, rz] = P.HF_POND.r;
  const pond = []; for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; pond.push([cx + Math.cos(a) * rx * (1 + 0.08 * Math.sin(3 * a)), cz + Math.sin(a) * rz * (1 + 0.06 * Math.cos(2 * a))]); }
  // 溪流并入池（首尾各伸进池里 4 m，水位与池同）
  const s1 = ribbon([...P.HF_STREAM.pts, [cx + 14, cz - 6]], [...P.HF_STREAM.widths, 7]);
  const s2 = ribbon([[cx - 18, cz + 4], ...P.HF_OUT.pts], [7, ...P.HF_OUT.widths]);
  const level = Math.max(lvl(pond), lvl(s1), lvl(s2.filter(([x]) => x > 222)));
  for (const shape of [pond, s1, s2]) {
    try {
      const g = await createPoolWater({ shape, level, depth: 0.6, calm: 0.3, engine, reflect: false, tint: [0.01, 0.03, 0.022] });
      g.name = 'huifang-water';
      parts.push(g);
    } catch (e) { console.error('[mansions] 会芳园水面失败', e.stack || e); }
  }
  return { parts, level };
}
