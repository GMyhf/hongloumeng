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
import { pillow } from '../../arch-cn/beasts.js';
import { heightAt } from '../../world/heightfield.js';
import { shoreFrom, viewDistance } from '../common.js';

const PI = Math.PI;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/**
 * 兽面（券顶石雕）：局部 +z 朝外，原点在券顶石外皮中心。宽约 0.72·s m。
 * 第 2 轮（arch）：改用 arch-cn 的圆边挤出（pillow）——圆润的如意形兽面板、弯月眉棱、半球眼珠、蒜头鼻、
 * 张口（上唇卷、下颚托）、口衔圆环、两侧卷鬃与短角，口下一道吐水的圆唇石槽（"兽面衔吐"）。
 * 原来是一组方盒子，镜头 2 里读成积木。
 */
const ell = (cx, cy, rx, ry, n = 14, a0 = 0, a1 = 2 * PI) => { const o = []; const full = Math.abs(a1 - a0 - 2 * PI) < 1e-6; const m = full ? n : n + 1; for (let k = 0; k < m; k++) { const a = a0 + (k / n) * (a1 - a0); o.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return o; };
function beastFace(mb, s, det) {
  const aux = [0.18, 0.85, 0.35, 0];
  const S = (pts) => pts.map(([x, y]) => [x * s, y * s]);
  const P = (pts, t, r, segs, zc, o = {}) => pillow(mb, S(pts), t * s, r * s, segs, { zc: zc * s, aux, ...o });
  const lo = det < 0.45;
  // 面板：上宽下收的如意形（额头两角圆鼓，下颌收成圆尖），浅浮雕底
  const cp = [[0, 0.34], [0.2, 0.34], [0.32, 0.28], [0.36, 0.14], [0.34, -0.04], [0.28, -0.22], [0.17, -0.36], [0.06, -0.43], [0, -0.44]];
  const plate = [...cp]; for (let i = cp.length - 2; i >= 1; i--) plate.push([-cp[i][0], cp[i][1]]);
  P(plate, 0.05, 0.04, lo ? 1 : 2, 0.04);
  if (lo) return;
  for (const sx of [-1, 1]) {
    // 鬃：沿面板两侧向外甩出的火焰形卷鬃（水滴形，尖朝外下）
    for (const [cx, cy, r, ang] of [[0.3, 0.24, 0.06, 0.6], [0.36, 0.08, 0.065, 0.15], [0.35, -0.1, 0.06, -0.3], [0.27, -0.27, 0.05, -0.75]]) {
      // 圆头卷鬃：圆 + 圆钝的短尾（尾端再用两点收圆，法线全平滑，不出尖刺）
      const drop = []; const a0 = ang + PI * 0.5, n = 9;
      for (let k = 0; k <= n; k++) { const a = a0 + (k / n) * PI; drop.push([sx * (cx + Math.cos(a) * r), cy + Math.sin(a) * r]); }
      const tx = cx + Math.cos(ang) * r * 1.65, ty = cy + Math.sin(ang) * r * 1.65, nx = -Math.sin(ang) * r * 0.35, ny = Math.cos(ang) * r * 0.35;
      drop.push([sx * (tx - nx), ty - ny], [sx * (tx + Math.cos(ang) * r * 0.2), ty + Math.sin(ang) * r * 0.2], [sx * (tx + nx), ty + ny]);
      P(drop, 0.03, 0.028, 2, 0.06, { sharp: -1 });
    }
    // 短角：自额角向上后弯
    P([[sx * 0.1, 0.3], [sx * 0.2, 0.31], [sx * 0.25, 0.42], [sx * 0.2, 0.49], [sx * 0.15, 0.42]], 0.032, 0.028, 2, 0.06);
    // 怒眉：内低外高的粗眉，外端上卷
    P([[sx * 0.04, 0.12], [sx * 0.14, 0.17], [sx * 0.27, 0.23], [sx * 0.31, 0.29], [sx * 0.25, 0.3], [sx * 0.13, 0.23], [sx * 0.03, 0.17]], 0.035, 0.03, 2, 0.1);
    // 眼：杏核形眼眶（低穹）+ 凸起的眼珠
    P(ell(sx * 0.155, 0.075, 0.08, 0.048, 14), 0.03, 0.029, 2, 0.1);
    P(ell(sx * 0.15, 0.075, 0.032, 0.032, 10), 0.03, 0.029, 2, 0.13);
  }
  // 鼻：宽扁的如意形鼻（两鼻翼外翻）
  P([[-0.12, -0.05], [-0.07, 0.05], [0, 0.0], [0.07, 0.05], [0.12, -0.05], [0.08, -0.12], [0, -0.1], [-0.08, -0.12]], 0.045, 0.04, 3, 0.12);
  // 张口：口内暗凹 + 上唇（两端下撇的弧带）+ 獠牙 + 下颚
  P(ell(0, -0.24, 0.17, 0.065, 14), 0.015, 0.012, 1, 0.06, { aux: [0.9, 0.3, 0.6, 0] });
  const lipU = [...ell(0, -0.27, 0.22, 0.1, 12, 0.15, PI - 0.15), ...ell(0, -0.27, 0.18, 0.065, 12, 0.15, PI - 0.15).reverse()];
  P(lipU, 0.035, 0.03, 2, 0.1);
  for (const sx of [-1, 1]) P([[sx * 0.07, -0.19], [sx * 0.12, -0.19], [sx * 0.1, -0.27]], 0.025, 0.012, 1, 0.1, { sharp: 0.9 });
  const lipD = [...ell(0, -0.25, 0.18, 0.1, 12, PI + 0.3, 2 * PI - 0.3), ...ell(0, -0.25, 0.14, 0.065, 12, PI + 0.3, 2 * PI - 0.3).reverse()];
  P(lipD, 0.035, 0.03, 2, 0.09);
  // 衔环：口中垂下的圆截面石环（压在下颚前）
  if (det >= 0.6) {
    const pts = [], R = 0.12 * s, rr = 0.024 * s;
    const nR = det >= 0.85 ? 18 : 12;
    for (let k = 0; k <= nR; k++) { const a = (k / nR) * 2 * PI; pts.push([Math.sin(a) * R, -0.21 * s - R - Math.cos(a) * R, 0.17 * s]); }
    const prof = []; for (let q = 0; q < 6; q++) { const a = (q / 6) * 2 * PI; prof.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    sweep(mb, pts, prof, { up: [0, 0, 1], aux });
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
  // 第 2 轮（arch）：清式望柱栏板——寻杖、荷叶净瓶、华板起框、望柱头仰莲宝珠。原来 preview（detail 0.5）走
  // balustrade 的中景简化版（整块栏板 + 方柱），镜头 2 里读成城垛；桥是镜头 2 的主体，近景一律用完整栏板（detail ≥ 0.86：平滑净瓶、华板双层起框）。
  const bo = { matKey: 'marble', detail: lod === 'far' ? det : Math.max(det, 0.86), postSp: 1.55, lod };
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
  const pv = ARCH.buildPavilion({ shape: 'hex', size, columnHeight: colH, tiles: 'grey', painting: 'suzhi', columnColor: 'red', entrances: [0, 180], platform: { height: yP, material: 'marble', steps: 0 }, finial: 'tile', rng: engine.rng('qinfangting'), detail: det, lod });
  // 第 2 轮（arch）：前后对穿入口用 buildPavilion 的 entrances（原来 seats:false 后在这里补四条斜边坐凳）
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
