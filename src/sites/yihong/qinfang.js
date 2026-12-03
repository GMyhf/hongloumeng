// 沁芳亭桥（第十七回）与蜂腰桥（第二十四、二十六回）。归属：yihong。
// 第十七回："俯而视之，则清溪泻雪，石磴穿云，白石为栏，环抱池沼，石桥三港，兽面衔吐。桥上有亭。"
//   贾政题"沁芳"（宝玉拟，"新雅"），对联"绕堤柳借三篙翠，隔岸花分一脉香"。
// 形制：汉白玉三孔石拱桥（"三港"），中孔大、两边小孔；桥心加宽为方台，上建六角攒尖亭（孙温图为六角亭，
//   原著只说"有亭"，取六角）；各孔券顶两面雕兽面（"兽面衔吐"：兽口衔环、口下吐水的石雕）；
//   两侧白石望柱栏板（"白石为栏"），桥头抱鼓石。桥面两坡为条石礓磋，桥心平台铺方石。
// 蜂腰桥（第二十四回"走至蜂腰桥门前"、第二十六回小红在蜂腰桥边遇贾芸）：沁芳溪上的单孔小石桥，桥身窄。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import * as L from '../../world/layout.js';
import { box, extrudeXY, sweep } from '../../arch-cn/geom.js';
import { atlasRect } from '../../materials/painted.js';
import { heightAt } from '../../world/heightfield.js';
import { shoreFrom, viewDistance } from '../common.js';

const PI = Math.PI;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/**
 * 兽面（券顶石雕）：局部 +z 朝外，原点在券顶石外皮中心。宽约 0.7 m。
 * 额、双目、隆鼻、张口衔环；口下一道吐水的石槽。
 */
function beastFace(mb, s, det) {
  box(mb, [-0.36 * s, -0.42 * s, 0], [0.36 * s, 0.34 * s, 0.1 * s], { aux: [0.2, 0.7, 0.4, 0] });
  if (det < 0.45) return;
  // 额（眉棱）与双角
  box(mb, [-0.3 * s, 0.12 * s, 0.1 * s], [0.3 * s, 0.24 * s, 0.2 * s], { aux: [0.1, 0.9, 0.3, 0] });
  for (const sx of [-1, 1]) {
    box(mb, [sx * 0.16 * s - 0.06 * s, 0.24 * s, 0.06 * s], [sx * 0.16 * s + 0.06 * s, 0.4 * s, 0.14 * s], { aux: [0.1, 0.9, 0.3, 0] });
    // 目（凸出的眼珠）
    box(mb, [sx * 0.15 * s - 0.07 * s, 0.0, 0.1 * s], [sx * 0.15 * s + 0.07 * s, 0.11 * s, 0.24 * s], { aux: [0.05, 1.0, 0.2, 0] });
    // 腮（两侧卷毛）
    box(mb, [sx * 0.3 * s - 0.06 * s, -0.3 * s, 0.08 * s], [sx * 0.3 * s + 0.06 * s, 0.06 * s, 0.17 * s], { aux: [0.2, 0.8, 0.3, 0] });
  }
  // 隆鼻
  box(mb, [-0.09 * s, -0.12 * s, 0.1 * s], [0.09 * s, 0.06 * s, 0.32 * s], { aux: [0.05, 1.0, 0.2, 0] });
  // 上下颚（张口，中间凹进）
  box(mb, [-0.22 * s, -0.2 * s, 0.1 * s], [0.22 * s, -0.13 * s, 0.26 * s], { aux: [0.1, 0.9, 0.3, 0] });
  box(mb, [-0.18 * s, -0.36 * s, 0.1 * s], [0.18 * s, -0.29 * s, 0.22 * s], { aux: [0.1, 0.9, 0.3, 0] });
  // 衔环：口中垂下的石环（八段）
  if (det >= 0.7) {
    const pts = [];
    const R = 0.12 * s;
    for (let k = 0; k <= 10; k++) { const a = (k / 10) * 2 * PI; pts.push([Math.sin(a) * R, -0.34 * s - R - Math.cos(a) * R, 0.2 * s]); }
    sweep(mb, pts, [[-0.025 * s, -0.025 * s], [0.025 * s, -0.025 * s], [0.025 * s, 0.025 * s], [-0.025 * s, 0.025 * s]], { up: [0, 0, 1], aux: [0.1, 0.9, 0.3, 0] });
  }
}

/**
 * 沁芳亭桥本体（局部：桥轴 x，y = 0 为两岸地坪，水面 y = wY，正面 +z）。
 * o: { L 总长, W 桥面宽, W2 桥心台宽, P 桥心台半长, H 桥心台面高, wY, det, lod }
 * 返回 { group, deckY(x), H, P, W2 }
 */
export function buildPavilionBridge(o) {
  const Lb = o.L, W = o.W ?? 4.6, W2 = o.W2 ?? 7.8, P = o.P ?? 3.9, H = o.H ?? 2.0;
  const wY = o.wY ?? -1.0, det = o.det ?? 1, lod = o.lod || 'near';
  const kit = new ARCH.Kit('沁芳桥', {});
  const st = kit.mb('marble');
  const hl = Lb / 2;
  const sm = (t) => t * t * (3 - 2 * t);
  const deckY = (x) => { const a = Math.abs(x); if (a <= P) return H; const t = clamp((a - P) / (hl - P), 0, 1); return H * (1 - sm(t)); };
  const yb = wY - 1.3, ys = wY + 0.22;
  const rc = Math.min(P - 1.2, H - 0.62 - ys);
  const rs = Math.min(1.35, deckY(P + 1.8) - 0.62 - ys);
  const xs = P + 0.35 + rs;
  const arches = [[-xs, rs], [0, rc], [xs, rs]];
  const nA = Math.max(10, Math.round(26 * det));
  const archPts = (xc, r) => { const a = [[xc - r, yb], [xc - r, ys]]; for (let k = 1; k < nA; k++) { const t = PI - (k / nA) * PI; a.push([xc + Math.cos(t) * r, ys + Math.sin(t) * r]); } a.push([xc + r, ys], [xc + r, yb]); return a; };
  // ---- 桥身（全长，宽 W）
  const outline = [[-hl, yb]];
  for (const [xc, r] of arches) outline.push(...archPts(xc, r));
  outline.push([hl, yb]);
  const nd = Math.max(16, Math.round(48 * det));
  for (let k = 0; k <= nd; k++) { const x = hl - (k / nd) * Lb; outline.push([x, deckY(x)]); }
  extrudeXY(st, outline, [], -W / 2, W / 2, { aux: [0.12, 0.45, 0.5, 3.045] });
  // ---- 桥心加宽方台（中孔穿过，宽 W2）
  const mid = [[-P, yb], ...archPts(0, rc), [P, yb], [P, H], [-P, H]];
  extrudeXY(st, mid, [], -W2 / 2, W2 / 2, { aux: [0.12, 0.45, 0.5, 3.045] });
  // 桥心台面压面石（略出沿）
  box(st, [-P - 0.12, H - 0.16, -W2 / 2 - 0.12], [P + 0.12, H + 0.02, W2 / 2 + 0.12], { aux: [0.05, 0.95, 0.2, 0], faces: { bottom: false } });
  // ---- 券脸石 + 兽面（每孔两面）
  for (const [xc, r] of arches) {
    const half = xc === 0 ? W2 / 2 : W / 2;
    for (const s of [-1, 1]) {
      const pts = [];
      for (let k = 0; k <= 24; k++) { const a = PI - (k / 24) * PI; pts.push([xc + Math.cos(a) * (r + 0.24), ys + Math.sin(a) * (r + 0.24), s * (half + 0.03)]); }
      sweep(st, pts, [[-0.24, -0.04], [0.24, -0.04], [0.24, 0.05], [-0.24, 0.05]], { up: [0, 0, s], caps: true, aux: [0.15, 0.75, 0.4, 0] });
      st.push();
      st.apply(new THREE.Matrix4().makeTranslation(xc, ys + r + 0.18, s * (half + 0.05)).multiply(new THREE.Matrix4().makeRotationY(s > 0 ? 0 : PI)));
      beastFace(st, xc === 0 ? 1.15 : 0.85, det);
      st.pop();
    }
  }
  // ---- 仰天石（坡道两侧压边）
  for (const s of [-1, 1]) {
    for (const [x0, x1] of [[-hl, -P], [P, hl]]) {
      const pts = []; const n = Math.max(6, Math.round(nd / 3));
      for (let k = 0; k <= n; k++) { const x = x0 + (k / n) * (x1 - x0); pts.push([x, deckY(x), s * (W / 2 - 0.15)]); }
      sweep(st, pts, [[-0.18, -0.05], [0.18, -0.05], [0.18, 0.1], [-0.18, 0.1]], { up: [0, 1, 0], caps: true, aux: [0.05, 0.9, 0.2, 0] });
    }
  }
  // ---- 桥面礓磋（坡道上的横条石，防滑）
  if (det >= 0.5 && lod !== 'far') {
    const bs = kit.mb('bluestone');
    for (const sx of [-1, 1]) {
      const n = Math.round((hl - P) / 0.45);
      for (let k = 1; k < n; k++) {
        const x = sx * (P + (k / n) * (hl - P)), y = deckY(x);
        box(bs, [x - 0.06, y - 0.02, -W / 2 + 0.34], [x + 0.06, y + 0.025, W / 2 - 0.34], { aux: [0.1, 0.8, 0.2, 0], faces: { bottom: false } });
      }
    }
  }
  // ---- 雁翅（桥头斜出护墙）
  for (const sx of [-1, 1]) for (const s of [-1, 1]) {
    const A = [sx * hl, 0, s * W / 2], B = [sx * (hl + 2.0), 0, s * (W / 2 + 1.3)];
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(-(B[2] - A[2]), B[0] - A[0])).setPosition(...A);
    const Lw = Math.hypot(B[0] - A[0], B[2] - A[2]);
    st.push(); st.apply(m);
    box(st, [0, yb, -0.3], [Lw, 0.05, 0.3], { aux: [0.1, 0.5, 0.4, 3.04] });
    st.pop();
  }
  // ---- 白石栏杆：坡道两侧 → 绕桥心方台外沿 → 另一坡道；桥头抱鼓石
  const bo = { matKey: 'marble', detail: det, postSp: 1.55, lod };
  const zi = W / 2 - 0.15, zo = W2 / 2 - 0.15;
  for (const s of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const pts = [];
      const n = Math.max(3, Math.round((hl - P) / 1.55));
      for (let k = 0; k <= n; k++) { const x = sx * (P + 0.05 + (k / n) * (hl - 0.4 - P)); pts.push([x, deckY(x) + 0.05, s * zi]); }
      pts.push([sx * (hl + 1.5), 0.02, s * (zi + 0.95)]);
      ARCH.balustrade(kit, pts.slice(0, pts.length - 1), bo);
      ARCH.balustrade(kit, pts.slice(pts.length - 2), { ...bo, drum: true });
    }
    // 方台外沿：两条短边（自坡道栏杆端折出）+ 长边
    const yT = H + 0.02;
    ARCH.balustrade(kit, [[-P + 0.05, yT, s * zi], [-P + 0.05, yT, s * zo], [P - 0.05, yT, s * zo], [P - 0.05, yT, s * zi]], bo);
  }
  const g = kit.finalize();
  g.userData.footprint = { path: [[-hl - 2, 0], [hl + 2, 0]], width: W2 };
  g.userData.kind = 'bridge';
  return { group: g, deckY, H, P, W2 };
}

/** 六角亭的坐凳栏杆（buildPavilion 只留 +z 一个入口；桥亭要前后贯通 → 亭本身 seats:false，四条斜边在这里补） */
function hexSeats(kit, size, yP, cc) {
  const Rc = size / 2, r = 0.15;
  const L = 2 * Rc * Math.sin(PI / 6), ap = Rc * Math.cos(PI / 6);
  const P = kit.mb('painted');
  const red = kit.mb(cc);
  const sr = atlasRect('railing', 1, 2);
  for (let k = 0; k < 6; k++) {
    const ang = ((k + 1) * 2 * PI) / 6;
    const c = Math.round(((ang % (2 * PI)) / PI) * 3) % 6; // 0 = +z 边，3 = -z 边
    if (c === 0 || c === 3) continue;
    const m = new THREE.Matrix4().makeRotationY(ang);
    const ys = yP + 0.45;
    P.push(); P.apply(m);
    box(P, [-L / 2 + r, yP, ap - 0.03], [L / 2 - r, ys - 0.06, ap + 0.03], { uv: (fi) => (fi <= 1 ? sr : atlasRect('swatch', 'red', 4)) });
    P.pop();
    red.push(); red.apply(m);
    box(red, [-L / 2 + r, ys - 0.06, ap - 0.2], [L / 2 - r, ys, ap + 0.08], { aux: [0.05, 0.6, 0, 0] });
    red.pop();
  }
}

/**
 * 在沁芳溪上建沁芳亭桥（L.SITES.qinfangting）：返回 { bridge, pavilion } 两个 Group（世界坐标，已登记占地），并推"沁芳"匾挂点。
 */
export function buildQinfang(engine, out) {
  const qp = L.SITES.qinfangting.center;
  // 桥轴南北：从溪心向南、向北找水边
  const n0 = shoreFrom(qp, 0, 0.3), s0 = shoreFrom(qp, 180, 0.3);
  if (!n0 || !s0) { console.warn('[yihong] 沁芳亭：找不到两岸'); return null; }
  const wl = Math.hypot(n0[0] - s0[0], n0[1] - s0[1]);
  const Lb = wl + 7.5;
  const ax = (n0[0] - s0[0]) / wl, az = (n0[1] - s0[1]) / wl;
  const mid = [(n0[0] + s0[0]) / 2, (n0[1] + s0[1]) / 2];
  const pS = [mid[0] - ax * Lb / 2, mid[1] - az * Lb / 2], pN = [mid[0] + ax * Lb / 2, mid[1] + az * Lb / 2];
  const y = Math.max(heightAt(...pS), heightAt(...pN), L.GROUND);
  const view = viewDistance(mid[0], mid[1], 16);
  const q = engine.quality.detail;
  const det = view < 90 ? q : view < 260 ? Math.min(q, 0.6) : Math.min(q, 0.35);
  const lod = view < 260 ? 'near' : 'far';
  const H = clamp(Lb * 0.1, 1.8, 2.3);
  const { group: g } = buildPavilionBridge({ L: Lb, W: 4.6, W2: 7.8, P: 3.9, H, wY: L.WATER_LEVEL - y, det, lod });
  const ang = Math.atan2(-az, ax);
  g.position.set(mid[0], y, mid[1]);
  g.rotation.y = ang;
  g.name = '沁芳桥';
  g.updateMatrixWorld(true);
  ARCH.footprintTo(engine, g);
  out.groups.push(g);
  out.stats.bridges++;
  // ---- 桥亭：六角攒尖，正面（匾）朝南迎来路；前后两边贯通
  const size = 4.8, colH = 3.0, yP = 0.15;
  const pv = ARCH.buildPavilion({ shape: 'hex', size, columnHeight: colH, tiles: 'grey', painting: 'suzhi', columnColor: 'red', seats: false, platform: { height: yP, material: 'marble', steps: 0 }, finial: 'tile', rng: engine.rng('qinfangting'), detail: det, lod });
  const sk = new ARCH.Kit('沁芳亭坐凳', {});
  hexSeats(sk, size, yP, 'red');
  const sg = sk.finalize();
  pv.add(sg);
  // 局部 +z → 桥轴 -x（朝南）
  const rotP = ang - PI / 2;
  pv.position.set(mid[0], y + H + 0.02, mid[1]);
  pv.rotation.y = rotP;
  pv.name = '沁芳亭';
  pv.updateMatrixWorld(true);
  out.groups.push(pv);
  out.stats.buildings++;
  // 匾"沁芳"：挂在正面额枋下
  const ap = (size / 2) * Math.cos(PI / 6);
  const v = new THREE.Vector3(0, yP + colH - 0.42, ap + 0.12).applyMatrix4(pv.matrixWorld);
  const face = (((Math.atan2(Math.sin(rotP), -Math.cos(rotP)) * 180) / PI) + 360) % 360;
  (engine.slots.plaque ||= []).push({ pos: [v.x, v.y, v.z], facing: face, size: [1.3, 0.5], tag: '沁芳亭', text: '沁芳' });
  return { bridge: g, pavilion: pv, len: Lb };
}

/** 蜂腰桥：沁芳溪上的单孔小石桥（青白石，桥面窄） */
export function buildFengyao(engine, out) {
  const fy = L.SITES.fengyao.center;
  // 溪在此处东西走向：桥轴取南北；按溪的实际走向求垂线
  const n0 = shoreFrom(fy, 0, 0.3), s0 = shoreFrom(fy, 180, 0.3);
  if (!n0 || !s0) return null;
  const wl = Math.hypot(n0[0] - s0[0], n0[1] - s0[1]);
  const Lb = wl + 4;
  const ax = (n0[0] - s0[0]) / wl, az = (n0[1] - s0[1]) / wl;
  const mid = [(n0[0] + s0[0]) / 2, (n0[1] + s0[1]) / 2];
  const pS = [mid[0] - ax * Lb / 2, mid[1] - az * Lb / 2], pN = [mid[0] + ax * Lb / 2, mid[1] + az * Lb / 2];
  const y = Math.max(heightAt(...pS), heightAt(...pN), L.GROUND);
  const view = viewDistance(mid[0], mid[1], 10);
  const q = engine.quality.detail;
  const det = view < 90 ? q : Math.min(q, 0.45);
  const g = ARCH.buildBridge({ type: 'arch1', span: Lb, width: 2.4, rise: clamp(Lb * 0.17, 1.6, 2.6), material: 'bluestone', waterY: L.WATER_LEVEL - y, detail: det, lod: view < 260 ? 'near' : 'far', rng: engine.rng('fengyao') });
  g.position.set(mid[0], y, mid[1]);
  g.rotation.y = Math.atan2(-az, ax);
  g.name = '蜂腰桥';
  g.updateMatrixWorld(true);
  ARCH.footprintTo(engine, g);
  out.groups.push(g);
  out.stats.bridges++;
  return g;
}
