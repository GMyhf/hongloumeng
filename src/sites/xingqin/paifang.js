// 省亲别墅前的玉石牌坊"天仙宝境"（第 1 轮 xingqin）。
// 第十七回："又见一座玉石牌坊，上面龙蟠螭护，玲珑凿就。"（贾政问题何字，宝玉暂未题）；
// 第十八回：元妃下舆，"石牌坊上明显'天仙宝境'四大字，贾妃忙命换'省亲别墅'四字"。
// 形制（孙温全景图）：四柱三间三楼冲天式——四根方柱出头，柱顶云冠、蹲坐石螭（"螭护"）；三座小庑殿楼顶；
// 全部汉白玉：额枋、花板、雀替、斗栱、楼顶都是石雕仿木（"玲珑凿就"）。
// "龙蟠"：两根明间柱身各盘一条石龙（螺旋龙身 + 龙首），明间花板二龙戏珠、次间花板单龙浮雕；
// 额枋、夹杆石用 marble.js 的浮雕带（aux.w 7.0 卷草/回纹镶板、7.1 卷草）只改法线。
// 局部：正面 +Z，原点 = 台基中心地面。三角形约 2–6 万（随 detail）。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { box, sweep, extrudeXY, lathe, cylinder } from '../../arch-cn/geom.js';
import { beastMesh } from '../../arch-cn/beasts.js';
import { asRng } from '../../arch-cn/hall.js';

const PI = Math.PI;

/** 把 sub kit 的所有材质并入 dst 的 marble（石雕仿木：瓦、望板、椽头都是汉白玉） */
function absorbAsMarble(dst, sub, matrix) {
  const M = dst.mb('marble');
  for (const [, src] of sub.builders) { M.push(); if (matrix) M.apply(matrix); M.merge(src); M.pop(); }
}

/** 浮雕龙身：沿 x 从 xa 到 xb（龙首在 xb），在 z = zf 平面前凸；yc 中线、amp 振幅 */
function reliefDragon(M, xa, xb, yc, zf, amp, det, dir = 1) {
  const n = det > 0.6 ? 36 : 22;
  const path = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    path.push([xa + (xb - xa) * t, yc + amp * Math.sin(t * PI * 3 + 0.6) * (1 - 0.35 * t), zf + 0.05 + 0.02 * Math.cos(t * PI * 3)]);
  }
  const R = 0.085;
  const prof = []; const ns = det > 0.6 ? 6 : 4;
  for (let k = 0; k < ns; k++) { const a = (k / ns) * PI * 2; prof.push([Math.cos(a) * R, Math.sin(a) * R]); }
  sweep(M, path, prof, { up: [0, 0, 1], caps: true, scale: (i) => 0.35 + 0.75 * Math.sin(Math.min(1, (i / n) * 1.4) * PI / 2), aux: [0.3, 0.6, 0.2, 0] });
  // 龙首（沿前进方向的纺锤体）与四足（短爪）
  const H = path[n];
  M.push(); M.translate(H[0], H[1], H[2] + 0.02); M.rotateZ(-PI / 2 * dir);
  lathe(M, [[0.001, -0.04], [0.09, 0.0], [0.11, 0.12], [0.08, 0.24], [0.05, 0.3], [0.001, 0.33]], ns, { aux: [0.3, 0.6, 0.2, 0] });
  M.pop();
  for (const t of [0.28, 0.62]) {
    const i = Math.round(t * n), p = path[i];
    for (const s of [-1, 1]) sweep(M, [[p[0], p[1], p[2]], [p[0] + s * 0.14, p[1] - 0.17, p[2] + 0.02]], [[-0.025, -0.025], [0.025, -0.025], [0.025, 0.025], [-0.025, 0.025]], { up: [0, 0, 1], caps: true, aux: [0.3, 0.6, 0.2, 0] });
  }
}

/** 柱身盘龙：螺旋龙身绕方柱（中心 x, 0），y0 → y1 */
function coiledDragon(M, x, y0, y1, R, turns, det, phase) {
  const n = det > 0.6 ? 84 : 48;
  const path = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = phase + t * turns * PI * 2;
    const rr = R + 0.05 * Math.sin(t * PI * 9);
    path.push([x + Math.cos(a) * rr, y0 + (y1 - y0) * t, Math.sin(a) * rr]);
  }
  const ns = det > 0.6 ? 7 : 5, prof = [];
  for (let k = 0; k < ns; k++) { const a = (k / ns) * PI * 2; prof.push([Math.cos(a) * 0.13, Math.sin(a) * 0.13]); }
  sweep(M, path, prof, { up: [0, 1, 0], caps: true, scale: (i) => 0.3 + 0.8 * Math.sin(Math.min(1, (i / n) * 1.25) * PI / 2), aux: [0.3, 0.6, 0.2, 0] });
  // 龙首：昂向外上方
  const H = path[n], a = phase + turns * PI * 2;
  M.push(); M.translate(H[0], H[1], H[2]); M.rotateY(-a); M.rotateZ(-PI / 2 + 0.5);
  lathe(M, [[0.001, -0.05], [0.13, 0.0], [0.15, 0.16], [0.11, 0.32], [0.07, 0.42], [0.001, 0.46]], ns, { aux: [0.3, 0.6, 0.2, 0] });
  M.pop();
  // 爪：沿龙身四处向外伸出的短爪
  for (const t of [0.35, 0.55, 0.75, 0.88]) {
    const i = Math.round(t * n), p = path[i], aa = phase + t * turns * PI * 2;
    const o = [Math.cos(aa) * 0.2, -0.12, Math.sin(aa) * 0.2];
    sweep(M, [p, [p[0] + o[0], p[1] + o[1], p[2] + o[2]]], [[-0.03, -0.03], [0.03, -0.03], [0.03, 0.03], [-0.03, 0.03]], { up: [0, 1, 0], caps: true, aux: [0.3, 0.6, 0.2, 0] });
  }
}

/**
 * @param {object} o { yWorld（地面世界高，浮雕带用）, detail, lod, rng }
 */
export function buildJadePaifang(o = {}) {
  const far = o.lod === 'far';
  const det = far ? Math.min(o.detail ?? 0.4, 0.4) : o.detail ?? 0.6;
  const Y = o.yWorld ?? 0;
  const kit = new ARCH.Kit('天仙宝境', { tileKey: 'marble' });
  const M = kit.mb('marble');
  const bw = 5.4, sw = 3.9, pr = 0.33;
  const xs = [-bw / 2 - sw, -bw / 2, bw / 2, bw / 2 + sw];
  const PH = 0.32;                                   // 石台
  const rel = !far && det >= 0.3;                    // 浮雕带
  // ---- 石台（前后各两级）
  box(M, [xs[0] - 1.9, -0.4, -2.0], [xs[3] + 1.9, PH, 2.0], { aux: [0.2, 0.7, 0.3, 3.03], faces: { bottom: false } });
  for (const s of [-1, 1]) box(M, [-bw / 2 + 0.4, -0.4, s > 0 ? 2.0 : -2.36], [bw / 2 - 0.4, PH * 0.5, s > 0 ? 2.36 : -2.0], { aux: [0.2, 0.7, 0.3, 3.03], faces: { bottom: false } });
  // ---- 柱、夹杆石、抱鼓石、柱顶云冠与石螭
  const postH = [9.6, 11.4, 11.4, 9.6];
  const drumSeg = far ? 8 : det > 0.6 ? 18 : 12;
  for (let i = 0; i < 4; i++) {
    const x = xs[i], H = postH[i];
    box(M, [x - pr, PH, -pr], [x + pr, PH + H, pr], { aux: [0.05, 0.8, 0.4, 0], faces: { bottom: false } });
    // 夹杆石（四面卷草/回纹镶板）+ 压面
    box(M, [x - 0.64, PH, -0.64], [x + 0.64, PH + 2.0, 0.64], { aux: rel ? [0.1, 1.3, Y + PH + 0.35, 7.0] : [0.1, 0.8, 0.3, 0], faces: { bottom: false } });
    box(M, [x - 0.7, PH + 2.0, -0.7], [x + 0.7, PH + 2.16, 0.7], { aux: [0.05, 0.9, 0.3, 0], faces: { bottom: false } });
    // 抱鼓石（前后）：须弥座形底座 + 圆鼓（轴向 x）
    for (const s of [-1, 1]) {
      box(M, [x - 0.26, PH, s > 0 ? 0.64 : -1.7], [x + 0.26, PH + 0.86, s > 0 ? 1.7 : -0.64], { aux: [0.1, 0.8, 0.3, 0], faces: { bottom: false } });
      M.push(); M.translate(x, PH + 0.86 + 0.6, s * 1.08); M.rotateZ(PI / 2);
      cylinder(M, 0.6, 0.6, -0.23, 0.23, drumSeg, { capTop: true, capBottom: true, aux: [0.15, 0.8, 0.3, 0] });
      if (!far) cylinder(M, 0.42, 0.42, -0.27, 0.27, drumSeg, { capTop: true, capBottom: true, aux: [0.25, 0.6, 0.3, 0] });
      M.pop();
    }
    // 云冠：正视为卷云轮廓的石冠
    const cloud = [[-0.44, 0], [0.44, 0], [0.48, 0.22], [0.36, 0.4], [0.46, 0.6], [0.3, 0.76], [0.14, 0.84], [0, 0.98], [-0.14, 0.84], [-0.3, 0.76], [-0.46, 0.6], [-0.36, 0.4], [-0.48, 0.22]];
    M.push(); M.translate(x, PH + H, 0);
    box(M, [-pr - 0.07, -0.05, -pr - 0.07], [pr + 0.07, 0.12, pr + 0.07], { aux: [0.05, 0.9, 0.3, 0] });
    extrudeXY(M, cloud.map(([a, b]) => [a, 0.12 + b]), [], -pr - 0.02, pr + 0.02, { aux: [0.2, 0.8, 0.3, 0] });
    M.pop();
    // 石螭蹲坐冠顶（"螭护"），面朝外侧与正面之间
    if (!far || det > 0.3) {
      const bm = beastMesh('long', det > 0.65 ? 1 : 0);
      M.push(); M.translate(x, PH + H + 1.02, 0); M.rotateY(i < 2 ? -0.35 : 0.35); M.scale(0.95); M.merge(bm); M.pop();
    }
  }
  // ---- 各间：小额枋、花板、大额枋、（明间）字牌、平板枋、斗栱、楼顶
  const rng = asRng(o.rng, 'hlm-paifang');
  for (let i = 0; i < 3; i++) {
    const a = xs[i] + pr, b = xs[i + 1] - pr, mid = i === 1, cx = (a + b) / 2;
    const yb = PH + (mid ? 6.0 : 4.9);
    // 小额枋
    box(M, [a, yb, -0.24], [b, yb + 0.46, 0.24], { aux: rel ? [0.05, 0.36, Y + yb + 0.05, 7.1] : [0.05, 0.8, 0.3, 0] });
    // 花板（凹进，前后浮雕龙）
    box(M, [a, yb + 0.46, -0.14], [b, yb + 1.1, 0.14], { aux: [0.3, 0.5, 0.3, 0] });
    for (let k = 0; k < 2; k++) box(M, [a, yb + (k ? 1.02 : 0.46), -0.2], [b, yb + (k ? 1.1 : 0.54), 0.2], { aux: [0.1, 0.8, 0.3, 0] });
    if (!far && det >= 0.3) {
      for (const s of [1, -1]) {
        M.push(); if (s < 0) M.rotateY(PI);
        const xa = s > 0 ? a : -b, xb = s > 0 ? b : -a;   // 旋转后的局部 x 区间
        const yc = yb + 0.78;
        if (mid) {
          const c = (xa + xb) / 2;
          reliefDragon(M, xa + 0.25, c - 0.32, yc, 0.14, 0.13, det, 1);
          M.push(); M.translate(2 * c, 0, 0); M.scale(-1, 1, 1);
          reliefDragon(M, xa + 0.25, c - 0.32, yc, 0.14, 0.13, det, 1);
          M.pop();
          // 火焰珠
          M.push(); M.translate(c, yc, 0.2);
          lathe(M, [[0.001, -0.13], [0.1, -0.08], [0.13, 0], [0.1, 0.08], [0.001, 0.13]], det > 0.6 ? 8 : 6, { aux: [0.2, 0.7, 0.2, 0] });
          M.pop();
        } else reliefDragon(M, xa + 0.3, xb - 0.45, yc, 0.14, 0.12, det, 1);
        M.pop();
      }
    }
    // 大额枋
    box(M, [a, yb + 1.1, -0.27], [b, yb + 1.72, 0.27], { aux: rel ? [0.05, 0.5, Y + yb + 1.16, 7.0] : [0.05, 0.8, 0.3, 0] });
    // 雀替（柱两侧，小额枋下）
    if (!far) {
      const len = Math.min(1.05, (b - a) * 0.22);
      const prof = [[0, 0], [len, 0], [len * 0.86, -0.1], [len * 0.62, -0.16], [len * 0.42, -0.3], [len * 0.2, -0.38], [0.06, -0.58], [0, -0.62]];
      for (const [x0, dir] of [[a, 1], [b, -1]]) {
        M.push(); M.translate(x0, yb, 0); M.scale(dir, 1, 1);
        extrudeXY(M, prof, [], -0.11, 0.11, { aux: [0.15, 0.7, 0.3, 0] });
        M.pop();
      }
    }
    let yT = yb + 1.72;
    if (mid) {
      // 字牌：起框的匾心（"天仙宝境"挂点在正面），两侧折柱花板
      const pw = 1.45, y0 = yT, y1 = yT + 1.35;
      box(M, [-pw, y0, -0.18], [pw, y1, 0.18], { aux: [0.1, 0.6, 0.3, 0] });
      for (const s of [-1, 1]) {
        const zz = s * 0.18;
        box(M, [-pw, y0, Math.min(zz, zz + s * 0.08)], [pw, y0 + 0.12, Math.max(zz, zz + s * 0.08)], { aux: [0.05, 0.9, 0.3, 0] });
        box(M, [-pw, y1 - 0.12, Math.min(zz, zz + s * 0.08)], [pw, y1, Math.max(zz, zz + s * 0.08)], { aux: [0.05, 0.9, 0.3, 0] });
        box(M, [-pw, y0, Math.min(zz, zz + s * 0.08)], [-pw + 0.12, y1, Math.max(zz, zz + s * 0.08)], { aux: [0.05, 0.9, 0.3, 0] });
        box(M, [pw - 0.12, y0, Math.min(zz, zz + s * 0.08)], [pw, y1, Math.max(zz, zz + s * 0.08)], { aux: [0.05, 0.9, 0.3, 0] });
      }
      for (const [xa, xb] of [[a, -pw], [pw, b]]) box(M, [xa, y0, -0.12], [xb, y1, 0.12], { aux: rel ? [0.2, y1 - y0 - 0.2, Y + y0 + 0.1, 7.0] : [0.2, 0.6, 0.3, 0] });
      yT = y1;
    }
    // 平板枋
    box(M, [a - 0.12, yT, -0.4], [b + 0.12, yT + 0.16, 0.4], { aux: [0.05, 0.9, 0.3, 0] });
    const yD = yT + 0.16;
    // 斗栱：石雕（arch-cn 斗栱几何并入汉白玉）；远景为一道凸出的石带
    const dk = 0.06;
    const gH = ARCH.dougongGeometry('wucai', dk, 0, 'G');
    if (far || det < 0.4) box(M, [a - 0.08, yD, -gH.proj * 0.8], [b + 0.08, yD + gH.height, gH.proj * 0.8], { aux: [0.3, 0.6, 0.3, 0] });
    else {
      const n = Math.max(2, Math.round((b - a) / (11 * dk)));
      for (let k = 0; k <= n; k++) {
        const x = a + (k / n) * (b - a);
        const gi = ARCH.dougongGeometry('wucai', dk, k % 2, 'G', false, det > 0.75 ? true : 'lo');
        for (const ang of [0, PI]) { M.push(); M.translate(x, yD, 0); M.rotateY(ang); M.merge(gi.mb); M.pop(); }
      }
    }
    // 楼顶：石雕庑殿
    const ovh = 0.6, hx = (b - a) / 2 + pr + ovh + 0.15, hz = 0.42 + gH.proj + ovh;
    const k0 = 0.45, k1 = 1.1, p = 1.6, T = 0.15;
    const prof = (d) => { const t = Math.min(1.2, Math.max(0, d / hz)); return d * (k0 + (k1 - k0) * Math.pow(t, p) / (p + 1)); };
    const yEave = yD + gH.height + T - prof(ovh);
    const sub = new ARCH.Kit('lou', { tileKey: 'marble' });
    ARCH.buildRoof(sub, { type: 'wudian', hx, hz, yEave, k0, k1, p, lift: 0.32, out: 0.28, liftLen: 1.1, tileSp: 0.2, tileR: 0.06, ridgeH: 0.42, beasts: 0, edgeW: 0, soffit: hz, thick: T, detail: det, lod: far ? 'far' : undefined, rng });
    absorbAsMarble(kit, sub, new THREE.Matrix4().makeTranslation(cx, 0, 0));
  }
  // ---- 明间两柱盘龙（"龙蟠"）
  if (!far && det >= 0.3) {
    coiledDragon(M, xs[1], PH + 2.25, PH + 5.75, pr * 1.3 + 0.06, 2.1, det, 0.4);
    coiledDragon(M, xs[2], PH + 2.25, PH + 5.75, pr * 1.3 + 0.06, 2.1, det, PI - 0.4);
  }
  const g = kit.finalize();
  const yPlaque = PH + 6.0 + 1.72 + 0.675;
  g.userData.slots = { plaque: [{ pos: [0, yPlaque, 0.27], facing: 0, size: [2.5, 1.0] }] };
  g.userData.footprint = { hw: (xs[3] - xs[0]) / 2 + 2.0, hd: 2.4 };
  g.userData.kind = 'paifang';
  g.userData.height = PH + 11.4 + 2.1;
  return g;
}
