// 省亲别墅宫门：红墙三券门（第 1 轮 xingqin）。
// 依据：孙温《全本红楼梦图》大观园全景（refs/ref7.png）——玉石牌坊之后一道红墙，墙上开三座券门（朱红板门），
// 门上黄琉璃顶；第十八回元妃"入门"、"进入行宫"。皇家规制：红墙、汉白玉下碱与券脸、和玺枋、斗栱、黄琉璃歇山顶。
// 局部：正面 +Z，原点 = 门座中心地面。门座通面阔 W，厚 T。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { box, sweep, extrudeXY } from '../../arch-cn/geom.js';
import { asRng, gateLeaves } from '../../arch-cn/hall.js';
import { atlasRect } from '../../materials/painted.js';

const PI = Math.PI;

/**
 * @param {object} o { width 22, depth 3.4, height 6.2（墙身顶）, yWorld（地面世界高，浮雕带用）, detail, lod, rng }
 * @returns {THREE.Group} userData: footprint, slots(lion), triangles, height, openings
 */
export function buildSanquanGate(o = {}) {
  const far = o.lod === 'far';
  const det = o.detail ?? 0.5;
  const rng = asRng(o.rng, 'hlm-sanquan');
  const Y = o.yWorld ?? 0;
  const W = o.width ?? 22, T = o.depth ?? 3.4, HB = o.height ?? 6.2;
  const kit = new ARCH.Kit('宫门', { tileKey: 'tile:yellow:yellow' });
  const red = kit.mb('redwall'), mar = kit.mb('marble');
  // 三券：明间大、两侧小
  const ops = [{ cx: -6.9, w: 3.0, ys: 2.9 }, { cx: 0, w: 3.8, ys: 3.5 }, { cx: 6.9, w: 3.0, ys: 2.9 }];
  const seg = far ? 8 : det > 0.6 ? 18 : 12;
  // ---- 墙身轮廓（底边开券口），沿 z 挤出
  const outl = [[-W / 2, 0]];
  for (const op of ops) {
    const r = op.w / 2;
    outl.push([op.cx - r, 0], [op.cx - r, op.ys]);
    for (let k = 1; k < seg; k++) { const a = PI - (k / seg) * PI; outl.push([op.cx + Math.cos(a) * r, op.ys + Math.sin(a) * r]); }
    outl.push([op.cx + r, op.ys], [op.cx + r, 0]);
  }
  outl.push([W / 2, 0], [W / 2, HB], [-W / 2, HB]);
  extrudeXY(red, outl, [], -T / 2, T / 2, { aux: [0, 0.2, 0, 0], skipEdge: (p, q) => p[1] === 0 && q[1] === 0 });
  // ---- 汉白玉下碱（券口之间的墙段，略凸出；正背面卷草/回纹镶板浮雕带）
  const BH = 1.15;
  const xsSeg = [-W / 2];
  for (const op of ops) xsSeg.push(op.cx - op.w / 2, op.cx + op.w / 2);
  xsSeg.push(W / 2);
  for (let i = 0; i < xsSeg.length; i += 2) {
    const xa = xsSeg[i] - (i === 0 ? 0.05 : 0), xb = xsSeg[i + 1] + (i === xsSeg.length - 2 ? 0.05 : 0);
    box(mar, [xa, -0.2, -T / 2 - 0.05], [xb, BH, T / 2 + 0.05], { aux: !far && det >= 0.3 ? [0.1, 0.62, Y + 0.28, 7.0] : [0.1, 0.8, 0.3, 0], faces: { bottom: false } });
    box(mar, [xa - 0.02, BH, -T / 2 - 0.09], [xb + 0.02, BH + 0.14, T / 2 + 0.09], { aux: [0.05, 0.9, 0.3, 0] });
  }
  // ---- 券脸石（前后各一圈：两侧立石 + 半圆券）、门槛石
  for (const op of ops) {
    const r = op.w / 2 + 0.17;
    const ring = [[op.cx - r, BH + 0.14, 0]];
    const n = far ? 8 : 16;
    for (let k = 0; k <= n; k++) { const a = PI - (k / n) * PI; ring.push([op.cx + Math.cos(a) * r, op.ys + Math.sin(a) * r, 0]); }
    ring.push([op.cx + r, BH + 0.14, 0]);
    for (const s of [-1, 1]) {
      const pts = ring.map(([x, y]) => [x, y, s * (T / 2)]);
      sweep(mar, pts, [[-0.19, -0.02], [0.19, -0.02], [0.19, 0.07], [-0.19, 0.07]], { up: [0, 0, s], caps: true, aux: [0.1, 0.85, 0.3, 0] });
    }
    box(mar, [op.cx - op.w / 2, -0.1, -T / 2 - 0.02], [op.cx + op.w / 2, 0.16, T / 2 + 0.02], { aux: [0.1, 0.9, 0.3, 0] });
    // 门：门洞中线上的实榻大门（朱红 + 门钉）与券顶的红色余塞板
    gateLeaves(kit, new THREE.Matrix4(), op.cx - op.w / 2 + 0.04, op.cx + op.w / 2 - 0.04, 0.16, op.ys, det, op.w > 3.5 ? 9 : 7);
    const tym = [];
    const rr = op.w / 2 - 0.04;
    for (let k = 0; k <= 12; k++) { const a = (k / 12) * PI; tym.push([op.cx + Math.cos(a) * rr, op.ys + Math.sin(a) * rr]); }
    extrudeXY(kit.mb('red'), tym, [], -0.08, 0.06, { aux: [0.1, 0.3, 0, 0] });
  }
  // ---- 墙顶：和玺额枋（琉璃仿木）+ 平板枋 + 斗栱 + 黄琉璃歇山顶
  ARCH.paintedBeam(kit, -W / 2 - 0.04, W / 2 + 0.04, HB, HB + 0.62, 0, T + 0.14, 'hexi', 2);
  box(kit.mb('painted'), [-W / 2 - 0.12, HB + 0.62, -T / 2 - 0.14], [W / 2 + 0.12, HB + 0.78, T / 2 + 0.14], { uv: () => atlasRect('swatch', 'blueG', 4) });
  const yD = HB + 0.78;
  const dk = 0.08;
  const gH = ARCH.dougongGeometry('wucai', dk, 0, 'G');
  if (far || det < 0.4) {
    box(kit.mb('painted'), [-W / 2 - 0.05, yD, -T / 2 - gH.proj * 0.8], [W / 2 + 0.05, yD + gH.height, T / 2 + gH.proj * 0.8], { uv: () => atlasRect('swatch', 'blueG', 4) });
  } else {
    const n = Math.max(4, Math.round(W / (11 * dk)));
    const P = kit.mb('painted');
    for (let k = 0; k <= n; k++) {
      const x = -W / 2 + (k / n) * W;
      const gi = ARCH.dougongGeometry('wucai', dk, k % 2, 'G', false, det > 0.75 ? true : 'lo');
      for (const s of [-1, 1]) { P.push(); P.translate(x, yD, s * (T / 2 - 0.1)); P.rotateY(s > 0 ? 0 : PI); P.merge(gi.mb); P.pop(); }
    }
    // 斗栱之间的拱垫板（暗）
    box(kit.mb('painted'), [-W / 2, yD, -T / 2 + 0.05], [W / 2, yD + gH.height, T / 2 - 0.05], { uv: () => atlasRect('swatch', 'red', 4) });
  }
  const ovh = 1.0, hx = W / 2 + gH.proj + ovh, hz = T / 2 + gH.proj + ovh;
  const k0 = 0.42, k1 = 0.98, p = 1.6, Th = 0.18;
  const prof = (d) => { const t = Math.min(1.2, Math.max(0, d / hz)); return d * (k0 + (k1 - k0) * Math.pow(t, p) / (p + 1)); };
  const yEave = yD + gH.height + Th - prof(ovh + gH.proj * 0.5);
  const ri = ARCH.buildRoof(kit, { type: 'xieshan', hx, hz, yEave, k0, k1, p, gableX: W / 2 - 0.6, lift: 0.45, out: 0.4, tileSp: 0.24, tileR: 0.075, ridgeH: 0.75, beasts: 5, edgeW: 0, soffit: hz, thick: Th, detail: det, lod: far ? 'far' : undefined, rng });
  const g = kit.finalize();
  g.userData.footprint = { hw: W / 2 + 0.6, hd: T / 2 + 1.0 };
  g.userData.kind = 'gate';
  g.userData.height = (ri?.ridgeTop ?? ri?.yRidge ?? yEave + 3) + 0.8;
  g.userData.openings = ops.map((op) => ({ cx: op.cx, w: op.w }));
  g.userData.slots = { lion: [-1, 1].map((s) => ({ pos: [s * (ops[1].w / 2 + 1.6), 0, T / 2 + 1.8], facing: 0 })) };
  return g;
}
