// 中式木构库：门（垂花门、宫门、月洞门）与牌楼。
import * as THREE from 'three';
import { Kit } from './kit.js';
import { buildRoof } from './roof.js';
import { buildHall, asRng, tileKeyOf, gateLeaves, profAt } from './hall.js';
import { buildWall } from './wall.js';
import { column, paintedBeam, queti, platform, dougongGeometry, PI } from './parts.js';
import { box, lathe, clamp, extrudeXY, sweep, polygon, lerp } from './geom.js';
import { atlasRect } from '../materials/painted.js';
import { tileSpec } from '../materials/glazed.js';

/**
 * @param {object} o
 *   type: 'chuihua'（垂花门）| 'gongmen'（宫门：三/五开间门殿，明间实榻大门）| 'yuedong'（月洞门：一段带圆洞的墙）
 *         | 'menlou'（第 2 轮大观园：砖砌门楼 / 过街门，券门 + 里外石匾 + 砖仿木檐 + 硬山小屋顶，见 buildMenlou）
 *   width：开口宽（垂花门柱距，默认 3.2）；tiles；painting；wall: 月洞门墙样式 'white'|'grey'|'red'
 *   宫门可传 buildHall 的全部参数（bays、roof、dougong…）
 * @returns {THREE.Group} 局部原点 = 门中心地面，正面 +Z
 */
export function buildGate(o = {}) {
  const type = o.type || 'chuihua';
  if (type === 'gongmen') {
    const bays = o.bays || [4.2, 3.6];
    const n = bays.length * 2 - 1;
    return buildHall({
      roof: 'xieshan', tiles: 'yellow', dougong: 'sandou', painting: 'xuanzi', depth: 7.5, porch: 0,
      platform: { height: 0.9, material: 'bluestone', steps: 'both' }, ...o,
      bays, doors: { front: n <= 3 ? 'gate' : 'gatemid', back: 'open', sides: 'wall', ...(o.doors || {}) },
      name: o.name || 'gongmen',
    });
  }
  if (type === 'menlou') return buildMenlou(o);
  if (type === 'yuedong') {
    const w = o.width ?? 6;
    const g = buildWall([[-w / 2, 0], [w / 2, 0]], { style: o.wall || 'white', height: o.height, openings: [{ type: 'moon', at: w / 2, r: o.r ?? 1.1 }], detail: o.detail });
    g.userData.kind = 'gate';
    return g;
  }
  // ---------------- 垂花门（一殿一卷简化为卷棚悬山 + 前檐垂柱）
  const rng = asRng(o.rng ?? o.seed, 'chuihua');
  const det = o.detail ?? 1;
  const kit = new Kit(o.name || 'chuihua', { tileKey: tileKeyOf(o.tiles || 'grey') });
  const w = o.width ?? 3.2, d = o.depth ?? 2.6;
  const H = o.height ?? 3.0;
  const yP = 0.45;
  platform(kit, { x0: -w / 2 - 0.6, x1: w / 2 + 0.6, z0: -d / 2 - 0.4, z1: d / 2 + 0.6, h: yP, material: 'bluestone', steps: [{ side: 'front', width: w - 0.4 }, { side: 'back', width: w - 0.4 }], detail: det });
  const r = 0.13;
  const paint = o.painting || 'suzhi';
  // 后排落地柱（门在后柱间），前排垂柱（悬在檐下）
  const zb = -d / 2 + 0.3, zf = d / 2;
  for (const s of [-1, 1]) column(kit, s * w / 2, zb, yP, H, r, { color: 'red', detail: det });
  const yC = yP + H;
  // 麻叶抱头梁（前后贯通，挑出前檐承垂柱）
  for (const s of [-1, 1]) {
    const m = new THREE.Matrix4().makeRotationY(PI / 2).setPosition(s * w / 2, 0, 0);
    paintedBeam(kit, -d / 2 - 0.1, d / 2 + 0.35, yC - 0.3, yC, 0, 0.22, paint, 2, { matrix: m });
    // 垂柱 + 莲瓣垂头
    const red = kit.mb('green');
    red.push(); red.translate(s * w / 2, 0, zf);
    box(red, [-0.1, yC - 1.0, -0.1], [0.1, yC - 0.3, 0.1], { aux: [0, 0.3, 0, 0] });
    red.pop();
    const pt = kit.mb('painted');
    pt.push(); pt.translate(s * w / 2, yC - 1.0, zf);
    const rr = atlasRect('swatch', 'greenG', 4);
    const b0 = pt.count;
    lathe(pt, [[0.001, -0.42], [0.08, -0.4], [0.15, -0.3], [0.17, -0.18], [0.13, -0.06], [0.1, 0]], 10);
    for (let i = b0; i < pt.count; i++) { pt.U.a[i * 2] = (rr[0] + rr[2]) / 2; pt.U.a[i * 2 + 1] = (rr[1] + rr[3]) / 2; }
    pt.pop();
  }
  // 前檐檩垫枋 + 花罩（楣子），后檐枋
  const fr = new THREE.Matrix4().makeTranslation(0, 0, zf);
  paintedBeam(kit, -w / 2 - 0.15, w / 2 + 0.15, yC, yC + 0.28, 0, 0.26, paint, 0, { matrix: fr });
  paintedBeam(kit, -w / 2 + 0.1, w / 2 - 0.1, yC - 0.18, yC, 0, 0.1, paint, 1, { matrix: fr });
  paintedBeam(kit, -w / 2 + 0.1, w / 2 - 0.1, yC - 0.45, yC - 0.18, 0, 0.2, paint, 2, { matrix: fr });
  const mbP = kit.mb('painted');
  box(mbP, [-w / 2 + 0.1, yC - 0.95, zf - 0.025], [w / 2 - 0.1, yC - 0.45, zf + 0.025], { uv: (fi) => (fi <= 1 ? atlasRect('railing', 0, 2) : atlasRect('swatch', 'green', 4)) });
  queti(kit, -w / 2 + 0.1, yC - 0.95, zf, 1, 0.5, 0.35, 0.06, { swatch: 'greenG' });
  queti(kit, w / 2 - 0.1, yC - 0.95, zf, -1, 0.5, 0.35, 0.06, { swatch: 'greenG' });
  const br = new THREE.Matrix4().makeTranslation(0, 0, zb);
  paintedBeam(kit, -w / 2 - 0.15, w / 2 + 0.15, yC, yC + 0.28, 0, 0.26, paint, 0, { matrix: br });
  paintedBeam(kit, -w / 2 + r, w / 2 - r, yC - 0.45, yC, 0, 0.2, paint, 2, { matrix: br });
  // 门（攒边门：用实榻门近似，门钉少）
  gateLeaves(kit, br, -w / 2 + r, w / 2 - r, yP, yC - 0.45, det, 0);
  // 屋顶
  const ovh = 0.7;
  const hz = d / 2 + ovh, hx = w / 2 + 0.6;
  const k0 = 0.42, k1 = 0.75, p = 1.4, T = 0.12, b = 0.3;
  const prof = (dd) => { const t = clamp(dd / (hz - b), 0, 1.2); return dd * (k0 + (k1 - k0) * Math.pow(t, p) / (p + 1)); };
  const yEave = yC + 0.28 + T - prof(ovh);
  buildRoof(kit, { type: 'xuanshan', juanpeng: true, hx, hz, yEave, k0, k1, p, lift: 0, out: 0, tileSp: 0.19, tileR: 0.055, ridgeH: 0.3, beasts: 0, soffit: hz, thick: T, yWallTop: yC, gableZ: d / 2, bargeOut: 0.45, detail: det, rng });
  const g = kit.finalize();
  g.userData.footprint = { hw: w / 2 + 1.0, hd: d / 2 + 1.6 };
  g.userData.kind = 'gate';
  g.userData.slots = { lion: [{ pos: [-w / 2 - 0.9, 0, d / 2 + 1.4], facing: 0 }, { pos: [w / 2 + 0.9, 0, d / 2 + 1.4], facing: 0 }] };
  return g;
}

/**
 * 牌楼（三间四柱三楼 / 一间二柱一楼）。
 * @param {object} o bays: 1|3（默认 3）；width: 明间宽（默认 4.2）；sideWidth（默认 3.2）；height: 柱高（默认 5.5）
 *   tiles（默认 yellow）；painting（默认 hexi）；material: 'wood'（朱红木柱）|'stone'（石牌坊，汉白玉）；rng；detail；lod（'far' 第 5 轮）
 */
export function buildPaifang(o = {}) {
  const rng = asRng(o.rng ?? o.seed, 'paifang');
  // 第 5 轮：lod 'far'——斗拱退为一条彩画斗栱带、不出雀替与柱础细部，楼顶用远景屋面（无瓦垄实体、无走兽）
  const far = o.lod === 'far';
  const det = far ? Math.min(o.detail ?? 1, 0.4) : o.detail ?? 1;
  const kit = new Kit(o.name || 'paifang', { tileKey: tileKeyOf(o.tiles || 'yellow') });
  const nb = o.bays === 1 ? 1 : 3;
  const bw = o.width ?? 4.2, sw = o.sideWidth ?? 3.2;
  const H = o.height ?? 5.5;
  const stone = o.material === 'stone';
  const xs = nb === 1 ? [-bw / 2, bw / 2] : [-bw / 2 - sw, -bw / 2, bw / 2, bw / 2 + sw];
  const r = 0.26;
  const paint = o.painting || 'hexi';
  for (const x of xs) {
    if (stone) box(kit.mb('marble'), [x - r, 0, -r], [x + r, H + 0.4, r], { aux: [0.05, 0.8, 0.4, 0] });
    else column(kit, x, 0, 0, H + 0.4, r, { color: 'red', detail: det, base: false });
    // 夹杆石
    box(kit.mb('bluestone'), [x - r * 1.9, 0, -r * 1.9], [x + r * 1.9, 1.6, r * 1.9], { aux: [0.1, 0.8, 0.3, 3.04] });
    box(kit.mb('bluestone'), [x - r * 1.6, 1.6, -r * 1.6], [x + r * 1.6, 1.8, r * 1.6], { aux: [0.1, 0.8, 0.3, 0] });
  }
  const spec = tileSpec(o.tiles || 'yellow');
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1];
    const main = nb === 1 || i === 1;
    const top = main ? H + 0.9 : H;
    // 大小额枋 + 折柱花板（彩画）
    paintedBeam(kit, a + r, b - r, top - 1.5, top - 1.05, 0, 0.4, paint, 2);
    paintedBeam(kit, a + r, b - r, top - 1.05, top - 0.75, 0, 0.16, paint, 1);
    paintedBeam(kit, a + r, b - r, top - 0.75, top - 0.2, 0, 0.42, paint, 0);
    if (!far) {
      queti(kit, a + r, top - 1.5, 0, 1, Math.min(1.0, (b - a) * 0.2), 0.5, 0.16, { swatch: 'greenG' });
      queti(kit, b - r, top - 1.5, 0, -1, Math.min(1.0, (b - a) * 0.2), 0.5, 0.16, { swatch: 'greenG' });
    }
    if (main) {
      const pr = atlasRect('plaque');
      box(kit.mb('painted'), [-(b - a) * 0.22, top - 1.0, 0.18], [(b - a) * 0.22, top - 0.25, 0.26], { uv: (fi) => (fi === 0 || fi === 1 ? pr : atlasRect('swatch', 'gold', 4)) });
    }
    // 平板枋 + 斗拱
    const yD = top - 0.2;
    box(kit.mb('painted'), [a - 0.1, yD, -0.3], [b + 0.1, yD + 0.15, 0.3], { uv: () => atlasRect('swatch', 'blueG', 4) });
    const dk = 0.06;
    const n = Math.max(2, Math.round((b - a) / (11 * dk)));
    const gH = dougongGeometry('wucai', dk, 0, 'G');
    if (far) box(kit.mb('painted'), [a - 0.05, yD + 0.15, -gH.proj * 0.8], [b + 0.05, yD + 0.15 + gH.height, gH.proj * 0.8], { uv: () => atlasRect('swatch', 'blueG', 4) });
    else for (let k = 0; k <= n; k++) {
      const x = a + (k / n) * (b - a);
      for (const ang of [0, PI]) {
        const gi = dougongGeometry('wucai', dk, k % 2, 'G');
        const P = kit.mb('painted');
        P.push(); P.translate(x, yD + 0.15, 0); P.rotateY(ang); P.merge(gi.mb); P.pop();
      }
    }
    // 楼顶：庑殿
    const ovh = 0.55, hx = (b - a) / 2 + ovh + 0.2, hz = 0.5 + gH.proj + ovh;
    const k0 = 0.45, k1 = 1.1, p = 1.6, T = 0.14;
    const prof = (d) => { const t = clamp(d / hz, 0, 1.2); return d * (k0 + (k1 - k0) * Math.pow(t, p) / (p + 1)); };
    const yEave = yD + 0.15 + gH.height + T - prof(ovh);
    const sub = new Kit('lou', { tileKey: kit.tileKey });
    buildRoof(sub, { type: 'wudian', hx, hz, yEave, k0, k1, p, lift: 0.35, out: 0.3, liftLen: 1.2, tileSp: 0.18, tileR: 0.055, ridgeH: 0.45, beasts: spec.field === 'grey' ? 0 : 3, edgeW: spec.edge !== spec.field ? 0.5 : 0, soffit: hz, thick: T, detail: det, lod: far ? 'far' : undefined, rng });
    kit.absorb(sub, new THREE.Matrix4().makeTranslation((a + b) / 2, 0, 0));
  }
  // 戗杆（斜撑）
  if (!stone && o.braces) for (const x of [xs[0], xs[xs.length - 1]]) for (const s of [-1, 1]) {
    const mb = kit.mb('red');
    const A = [x, 0, s * 1.6], B = [x, H * 0.55, s * 0.25];
    const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2];
    const L = Math.hypot(dx, dy, dz);
    mb.push(); mb.translate(...A); mb.apply(new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), new THREE.Vector3(dx, dy, dz), new THREE.Vector3(1, 0, 0)));
    box(mb, [-0.045, -0.045, 0], [0.045, 0.045, -L], { aux: [0, 0.3, 0, 0] });
    mb.pop();
  }
  const g = kit.finalize();
  const W = xs[xs.length - 1] - xs[0];
  g.userData.footprint = { hw: W / 2 + 1.2, hd: 2.3 };
  g.userData.kind = 'paifang';
  g.userData.height = H + 3.5;
  void lathe;
  return g;
}

/**
 * 第 2 轮（大观园）：砖砌门楼（过街门）。第五十回暖香坞："进了门楼，入了夹道，东西两边皆是过街门，
 * 门楼上里外皆嵌着石头匾，如今进的是西门，向外的匾上凿着'穿云'二字，向里的凿着'度月'两字。"
 * 形制：清水磨砖门垛（下碱略出）、券门（或平口门过梁）、青石券脸；券上里外各嵌一方石匾（青石边框 + 汉白玉匾心，
 * 文字由道具代理按挂点画）；上为砖仿木：砖枋、砖椽一排、三层冰盘檐；顶为灰筒瓦硬山小屋顶，两山砖博缝。
 * @param {object} o
 *   width: 门洞宽（默认 1.8）；height: 门洞高（至券顶，默认 2.7）；span: 门楼通宽（默认 门洞 + 2×1.05）
 *   thickness: 墙厚（默认 0.8）；bodyH: 墙身高（地面到砖枋下皮，默认 门洞高 + 1.35）
 *   arch: 'round'（半圆券，默认）| 'flat'（平口，石过梁）；body: 'brick'（清水砖，默认）| 'white'（粉墙身 + 砖下碱、砖檐）
 *   tiles（默认 grey）；doors: false（默认无门扇，过街门）| true（两扇本色板门，开在墙中线）
 *   plaque: true（里外石匾）；plaqueText: ['外匾文字', '里匾文字']（写进挂点 text，可省）；rng；detail；lod
 * @returns {THREE.Group} 原点 = 门洞中心地面，正面（外）朝 +Z。userData.slots.plaque = [外, 里]（style 'stone'）；
 *   footprint {hw, hd}；height；kind 'gate'
 */
export function buildMenlou(o = {}) {
  const rng = asRng(o.rng ?? o.seed, 'menlou');
  const det = o.detail ?? 1, lod = o.lod || 'near';
  const far = lod === 'far';
  const kit = new Kit(o.name || 'menlou', { tileKey: tileKeyOf(o.tiles || 'grey') });
  const w = o.width ?? 1.8, hO = o.height ?? 2.7;
  const Wt = o.span ?? w + 2 * 1.05;
  const t = o.thickness ?? 0.8;
  const Hb = o.bodyH ?? hO + 1.35;
  const arch = o.arch === 'flat' ? 'flat' : 'round';
  const rA = arch === 'round' ? w / 2 : 0;
  const ySp = hO - rA;                       // 起券线
  const white = o.body === 'white';
  const bodyKey = white ? 'whitewall' : 'brick';
  const baseH = Math.min(0.95, ySp * 0.4);
  const aux = [0, 0.3, 0, 0];
  // ---- 下碱：两个门垛（略出 2 cm）
  const brick = kit.mb('brick');
  for (const sx of [-1, 1]) {
    const xa = sx < 0 ? -Wt / 2 - 0.02 : w / 2, xb = sx < 0 ? -w / 2 : Wt / 2 + 0.02;
    box(brick, [xa, 0, -t / 2 - 0.02], [xb, baseH, t / 2 + 0.02], { aux, faces: { bottom: false } });
  }
  // ---- 墙身：带券口缺口的轮廓（下碱以上），沿 z 挤出
  const nA = Math.max(10, Math.round(24 * det));
  const outline = [[-Wt / 2, baseH], [-w / 2, baseH]];
  if (arch === 'round') for (let k = 0; k <= nA; k++) { const a = PI - (k / nA) * PI; outline.push([Math.cos(a) * rA, ySp + Math.sin(a) * rA]); }
  else outline.push([-w / 2, hO], [w / 2, hO]);
  outline.push([w / 2, baseH], [Wt / 2, baseH], [Wt / 2, Hb], [-Wt / 2, Hb]);
  extrudeXY(kit.mb(bodyKey), outline, [], -t / 2, t / 2, { aux });
  // ---- 券脸石 / 过梁 + 门枕石（青石）
  const bs = kit.mb('bluestone');
  const yArchTop = arch === 'round' ? ySp + rA + 0.2 : hO + 0.3;
  for (const s of [-1, 1]) {
    if (arch === 'round') {
      const pts = [];
      const n = Math.max(8, Math.round(20 * det));
      for (let k = 0; k <= n; k++) { const a = PI - (k / n) * PI; pts.push([Math.cos(a) * (rA + 0.11), ySp + Math.sin(a) * (rA + 0.11), s * (t / 2 + 0.005)]); }
      pts.unshift([-(rA + 0.11), baseH, s * (t / 2 + 0.005)]); pts.push([rA + 0.11, baseH, s * (t / 2 + 0.005)]);
      sweep(bs, pts, [[-0.12, -0.025], [0.12, -0.025], [0.12, 0.035], [-0.12, 0.035]], { up: [0, 0, s], caps: true, aux: [0.1, 0.7, 0.3, 0] });
    } else {
      box(bs, [-w / 2 - 0.25, hO, s * t / 2 - 0.03], [w / 2 + 0.25, hO + 0.3, s * t / 2 + 0.035], { aux: [0.1, 0.7, 0.3, 0] });
    }
  }
  // 门洞内侧的过梁底 / 券底已由挤出侧壁给出；门槛石（贴地一条）
  box(bs, [-w / 2, 0, -t / 2], [w / 2, 0.06, t / 2], { aux: [0.1, 0.8, 0.2, 0], faces: { bottom: false } });
  // ---- 石匾（里外各一）：青石边框 + 汉白玉匾心，匾心略凹
  const slots = { plaque: [], lantern: [] };
  const pw = Math.min(Wt - 0.7, Math.max(1.1, w * 0.75)), ph = clamp(pw * 0.38, 0.36, 0.55);
  const yq = Math.min(Hb - 0.25 - ph / 2, yArchTop + 0.12 + ph / 2);
  if (o.plaque !== false) {
    const mk = kit.mb('marble');
    const txt = Array.isArray(o.plaqueText) ? o.plaqueText : [];
    for (const s of [-1, 1]) {
      const z0 = s * t / 2, fw = 0.07;
      const zf = (d) => z0 + s * d;
      const bx = (x0, y0, x1, y1, d0, d1, mb) => box(mb, [x0, y0, Math.min(zf(d0), zf(d1))], [x1, y1, Math.max(zf(d0), zf(d1))], { aux: [0.1, 0.8, 0.3, 0] });
      bx(-pw / 2 - fw, yq + ph / 2, pw / 2 + fw, yq + ph / 2 + fw, -0.01, 0.05, bs);
      bx(-pw / 2 - fw, yq - ph / 2 - fw, pw / 2 + fw, yq - ph / 2, -0.01, 0.05, bs);
      bx(-pw / 2 - fw, yq - ph / 2, -pw / 2, yq + ph / 2, -0.01, 0.05, bs);
      bx(pw / 2, yq - ph / 2, pw / 2 + fw, yq + ph / 2, -0.01, 0.05, bs);
      bx(-pw / 2, yq - ph / 2, pw / 2, yq + ph / 2, -0.01, 0.025, mk);
      slots.plaque.push({ pos: [0, yq, zf(0.03)], facing: s > 0 ? 0 : 180, size: [pw * 0.92, ph * 0.86], style: 'stone', inset: true, ...(txt[s > 0 ? 0 : 1] ? { text: txt[s > 0 ? 0 : 1] } : {}) });
    }
  }
  // ---- 砖仿木：砖枋（额枋）+ 两端砖雕垂柱头 + 砖椽一排 + 冰盘檐三层
  const bt = kit.mb('brick');
  const yF0 = Hb, yF1 = Hb + 0.26;
  box(bt, [-Wt / 2 - 0.03, yF0, -t / 2 - 0.05], [Wt / 2 + 0.03, yF1, t / 2 + 0.05], { aux: [0.05, 0.6, 0, 0] });
  if (!far && det > 0.35) for (const sx of [-1, 1]) for (const s of [-1, 1]) {
    // 垂柱头（砖雕垂莲：方柱 + 下端收圆）
    const x = sx * (Wt / 2 - 0.12), z = s * (t / 2 + 0.1);
    box(bt, [x - 0.07, yF0 - 0.3, z - 0.07], [x + 0.07, yF1, z + 0.07], { aux: [0.05, 0.6, 0, 0] });
    bt.push(); bt.translate(x, yF0 - 0.3, z);
    lathe(bt, [[0.001, -0.16], [0.05, -0.15], [0.085, -0.09], [0.08, -0.03], [0.07, 0]], det > 0.7 ? 8 : 6, { aux: [0.05, 0.6, 0, 0] });
    bt.pop();
  }
  let yC = yF1;
  // 砖椽（方椽头一排，前后两面）
  const ce = 0.13;
  if (!far) {
    const n = Math.max(4, Math.round((Wt + 0.1) / 0.2));
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      const x = lerp(-Wt / 2 + 0.06, Wt / 2 - 0.06, (i + 0.5) / n);
      box(bt, [x - 0.045, yC, Math.min(s * t / 2, s * (t / 2 + 0.05 + ce))], [x + 0.045, yC + 0.09, Math.max(s * t / 2, s * (t / 2 + 0.05 + ce))], { aux: [0.05, 0.6, 0, 0] });
    }
  }
  box(bt, [-Wt / 2 - 0.03, yC, -t / 2 - 0.05], [Wt / 2 + 0.03, yC + 0.09, t / 2 + 0.05], { aux: [0.05, 0.6, 0, 0] });
  yC += 0.09;
  // 冰盘檐：三层逐层挑出（头层方砖、二层半混、三层盖板）
  const steps = [[0.07, 0.2], [0.06, 0.27], [0.08, 0.34]];
  for (const [h, out] of steps) {
    box(bt, [-Wt / 2 - 0.03 - out * 0.3, yC, -t / 2 - out], [Wt / 2 + 0.03 + out * 0.3, yC + h, t / 2 + out], { aux: [0.05, 0.6, 0, 0] });
    yC += h;
  }
  // ---- 硬山小屋顶（灰筒瓦，正脊）
  const ovh = 0.5;
  const hx = Wt / 2 + 0.08, hz = t / 2 + ovh;
  const k0 = 0.45, k1 = 0.95, p = 1.5, T = 0.12;
  const yEave = yC + T - profAt(ovh - 0.3, hz, k0, k1, p);
  kit.roofWoodKey = 'brick'; kit.roofPaintKey = 'brick';   // 砖仿木：连檐、椽头都是砖
  const info = buildRoof(kit, { wen: false, type: 'yingshan', juanpeng: false, hx, hz, yEave, k0, k1, p, gableX: Wt / 2, lift: 0, out: 0, tileSp: 0.19, tileR: 0.055, ridgeH: 0.34, beasts: 0, edgeW: 0, soffit: hz, thick: T, yWallTop: yC, gableZ: t / 2 + 0.34, detail: det, lod, rng });
  // 两山：砖砌山尖（封住屋面两端）
  const S0 = info.slopes && info.slopes.find((q) => q.kind === 'main');
  if (S0) {
    const yU = (z) => info.height(S0, S0.eave - Math.abs(z)) - 0.06;
    const zE = t / 2 + 0.34;
    for (const sx of [-1, 1]) {
      const x = sx * (Wt / 2 + 0.035);
      const P = [[x, yC - 0.02, zE], [x, yC - 0.02, -zE]];
      const n = 12;
      for (let k = 0; k <= n; k++) { const z = lerp(-zE, zE, k / n); P.push([x, Math.max(yC, yU(z)), z]); }
      polygon(bt, P, [sx, 0, 0], null, [0.05, 0.5, 0, 0]);
    }
  }
  // ---- 第 3 轮（大观园 sites）：清水脊两端的蝎子尾——正脊端头一段斜向上挑的砖瓦翘尾（三节，逐节加陡），
  //   代替原来的平头正脊。o.ridgeTail === false 时不出；远景不出。
  if (o.ridgeTail !== false && lod !== 'far' && info.ridgeTop !== undefined) {
    const tb = kit.mb('tile');
    const yT = info.ridgeTop, w2 = 0.07;
    for (const sx of [-1, 1]) {
      let x = sx * ((info.ridgeHalf ?? hx) - 0.04), y = yT - 0.1;
      const segs = [[0.2, 0.2], [0.16, 0.45], [0.12, 0.75]];   // [长, 仰角 rad]
      for (const [len, a] of segs) {
        const M = new THREE.Matrix4().makeTranslation(x, y, 0).multiply(new THREE.Matrix4().makeRotationZ(sx * a));
        tb.push(); tb.apply(M);
        box(tb, sx > 0 ? [0, -0.06, -w2] : [-len, -0.06, -w2], sx > 0 ? [len + 0.02, 0.06, w2] : [0.02, 0.06, w2], { aux: [0.1, 0.3, 0, 2] });
        tb.pop();
        x += sx * Math.cos(a) * len; y += Math.sin(a) * len;
      }
    }
  }
  // ---- 门扇（可选）：两扇本色板门，开在墙中线、半掩
  if (o.doors) {
    const sk = new Kit('door', {}); sk.woodKey = 'wood';
    gateLeaves(sk, new THREE.Matrix4(), -w / 2 + 0.02, w / 2 - 0.02, 0.06, arch === 'round' ? ySp : hO, det, 0);
    kit.absorb(sk);
  }
  const g = kit.finalize();
  g.userData.footprint = { hw: Wt / 2 + 0.2, hd: t / 2 + 0.6 };
  g.userData.height = (info.ridgeTop ?? info.yRidge ?? yC + 1.2) + 0.4;
  g.userData.eaveY = yEave;
  g.userData.kind = 'gate';
  g.userData.slots = slots;
  g.userData.opening = { width: w, height: hO, span: Wt, thickness: t };
  return g;
}
