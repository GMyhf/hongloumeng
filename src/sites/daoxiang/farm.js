// 稻香村的农家器物：柴门、青篱（桑榆槿柘编就）、土井与桔槔辘轳、酒幌"杏帘在望"。归属：hengwu。
// 几何写进景区合并输出的 kit（材质键 'wood' 'bluestone' 'dark' 'mud' 'thatch'），酒幌单独一个带 canvas 字的网格。
import * as THREE from 'three';
import { box, beamBetween, cylinder, lathe, disk } from '../../arch-cn/geom.js';

const PI = Math.PI;

/** 局部（景区）→ 世界的变换矩阵：平移到 (x, y, z)，绕 y 转 rotY */
export function placeM(x, y, z, rotY = 0) {
  return new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(rotY));
}

/** 竹/木竿：a → b（世界坐标），半径 r，竹节（det 高时加节环） */
export function pole(mb, a, b, r, det = 1, nodes = 0) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A), L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  const m = new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1));
  mb.push(); mb.apply(m);
  cylinder(mb, r, r * 0.8, 0, L, det > 0.5 ? 7 : 5, { aux: [0.1, 0.3, 0, 0] });
  if (nodes && det > 0.4) for (let k = 1; k < nodes; k++) cylinder(mb, r * 1.15, r * 1.15, (k / nodes) * L - 0.02, (k / nodes) * L + 0.02, 6, { aux: [0.2, 0.5, 0, 0] });
  mb.pop();
}

/**
 * 柴门：两根门柱 + 门楣 + 小茅草门罩 + 一扇半开的编条门扇。局部：门洞沿 x、中心在原点，正面 +z。
 */
export function chaiMen(kit, M, o = {}) {
  const w = o.width ?? 2.4, h = o.height ?? 2.3, det = o.detail ?? 1;
  const wood = kit.mb('wood');
  wood.push(); wood.apply(M);
  for (const s of [-1, 1]) {
    wood.push(); wood.translate(s * w / 2, 0, 0);
    cylinder(wood, 0.11, 0.09, -0.3, h + 0.25, 7, { aux: [0.2, 0.3, 0, 0] });
    wood.pop();
  }
  box(wood, [-w / 2 - 0.35, h, -0.08], [w / 2 + 0.35, h + 0.14, 0.08], { aux: [0.1, 0.5, 0, 0] });
  // 半开的门扇（编条：竖向枝条 + 三道横带），绕左柱转开约 60°
  const leafW = w * 0.5 - 0.04;
  const L = new THREE.Matrix4().makeTranslation(-w / 2 + 0.1, 0, 0.05).multiply(new THREE.Matrix4().makeRotationY(-1.05));
  wood.push(); wood.apply(L);
  const nS = det > 0.5 ? 9 : 5;
  for (let k = 0; k < nS; k++) { const x = ((k + 0.5) / nS) * leafW; box(wood, [x - 0.025, 0.08, -0.025], [x + 0.025, h - 0.25 - 0.05 * Math.sin(k * 1.7), 0.025], { aux: [0.1, 0.2, 0, 0] }); }
  for (const y of [0.35, 1.05, h - 0.45]) box(wood, [0, y, -0.035], [leafW, y + 0.07, 0.035], { aux: [0.1, 0.4, 0, 0] });
  wood.pop();
  // 另一扇关着
  wood.push(); wood.translate(w / 2 - 0.1 - leafW, 0, 0);
  for (let k = 0; k < nS; k++) { const x = ((k + 0.5) / nS) * leafW; box(wood, [x - 0.025, 0.08, -0.025], [x + 0.025, h - 0.25 - 0.05 * Math.sin(k * 2.3), 0.025], { aux: [0.1, 0.2, 0, 0] }); }
  for (const y of [0.35, 1.05, h - 0.45]) box(wood, [0, y, -0.035], [leafW, y + 0.07, 0.035], { aux: [0.1, 0.4, 0, 0] });
  wood.pop();
  wood.pop();
  // 门罩：两坡小茅草顶
  const th = kit.mb('thatch');
  th.push(); th.apply(M);
  const hx = w / 2 + 0.6, hz = 0.75, y0 = h + 0.12, yr = h + 0.75;
  for (const s of [-1, 1]) {
    const q = s > 0 ? [[-hx, y0, hz], [hx, y0, hz], [hx, yr, 0], [-hx, yr, 0]] : [[hx, y0, -hz], [-hx, y0, -hz], [-hx, yr, 0], [hx, yr, 0]];
    th.quad(q[0], q[1], q[2], q[3], [[-hx / 0.25, 0.75], [hx / 0.25, 0.75], [hx / 0.25, 0], [-hx / 0.25, 0]], [0, 0, 0, 0]);
    // 檐口厚度（草截面）
    const e = s > 0 ? [[hx, y0, hz], [-hx, y0, hz], [-hx, y0 - 0.16, hz + 0.02], [hx, y0 - 0.16, hz + 0.02]] : [[-hx, y0, -hz], [hx, y0, -hz], [hx, y0 - 0.16, -hz - 0.02], [-hx, y0 - 0.16, -hz - 0.02]];
    th.quad(e[0], e[3], e[2], e[1], null, [0, 0, 0, 4]);
  }
  th.pop();
}

/**
 * 青篱：沿折线（世界 [x, y, z]）的编篱——木桩 + 三道编条（随地面起伏），返回沿线每 step 米的点（供 shrub 挂点）。
 * "桑、榆、槿、柘，各色树稚新条，随其曲折，编就两溜青篱"：活枝编成，枝叶由 shrub 挂点长出。
 */
export function hedgeFence(kit, pts, o = {}) {
  const det = o.detail ?? 1, H = o.height ?? 1.15;
  const wood = kit.mb('wood');
  const marks = [];
  const step = o.step ?? 1.4;
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const A = pts[i], B = pts[i + 1];
    const L = Math.hypot(B[0] - A[0], B[2] - A[2]);
    // 密插的枝条（稚条新枝，高低参差、略有倾斜）
    const n = Math.max(1, Math.round(L / (det > 0.5 ? 0.22 : 0.32)));
    for (let k = 0; k <= n; k++) {
      if (k === 0 && i > 0) continue;
      const t = k / n, x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t, z = A[2] + (B[2] - A[2]) * t;
      const h1 = Math.sin(x * 3.1 + z * 2.3), h2 = Math.sin(x * 7.7 - z * 5.3);
      const hh = H * (0.8 + 0.35 * Math.abs(h1));
      beamBetween(wood, [x, y - 0.2, z], [x + 0.08 * h2, y + hh, z + 0.08 * h1], 0.035, 0.035, { aux: [0.1, 0.2, 0, 0] });
    }
    // 编条：三道，每道两根细枝上下交错（不是整齐的横板）
    for (const yy of [0.3, 0.62, 0.95]) for (let j = 0; j < 2; j++) {
      const dy = (j - 0.5) * 0.05, wob = 0.03 * Math.sin(i * 1.9 + j * 2.4);
      beamBetween(wood, [A[0], A[1] + yy * H + dy + wob, A[2]], [B[0], B[1] + yy * H + dy - wob, B[2]], 0.035, 0.035, { aux: [0.15, 0.3, 0, 0] });
    }
    // 沿线挂点
    while (acc <= L) {
      const t = acc / L;
      marks.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
      acc += step;
    }
    acc -= L;
  }
  return marks;
}

/**
 * 土井 + 辘轳 + 桔槔（局部：井心在原点，地面 y = 0；M 为放置矩阵）。
 * 井台：青石井圈；辘轳：两根立柱 + 横辘轳 + 曲柄 + 井绳水桶；桔槔：立柱上横担一根长杆，长端吊桶伸到井上，短端缚坠石。
 */
export function wellAndShadoof(kit, M, o = {}) {
  const det = o.detail ?? 1;
  const st = kit.mb('bluestone'), wood = kit.mb('wood'), dark = kit.mb('dark'), mud = kit.mb('mud');
  for (const mb of [st, wood, dark, mud]) { mb.push(); mb.apply(M); }
  // 井台（夯土）+ 井圈
  lathe(mud, [[1.7, -0.25], [1.7, 0.0], [1.3, 0.08], [0.8, 0.12]], det > 0.5 ? 20 : 12, { aux: [0.55, 0, 0, 0] });
  lathe(st, [[0.52, -0.6], [0.52, 0.6], [0.6, 0.66], [0.8, 0.66], [0.84, 0.6], [0.84, 0.1], [0.9, 0.0]], det > 0.5 ? 16 : 10, { aux: [0.2, 0.6, 0.3, 0] });
  disk(dark, 0.53, 0.32, 12, true, [1, 0, 0, 0]);                                      // 井口（深暗）
  // 辘轳：两立柱（x = ±1.0）+ 横木辘轳（沿 x）+ 曲柄
  for (const s of [-1, 1]) {
    wood.push(); wood.translate(s * 1.05, 0, 0);
    cylinder(wood, 0.09, 0.08, 0, 1.75, 7, { aux: [0.2, 0.3, 0, 0] });
    wood.pop();
  }
  wood.push(); wood.translate(0, 1.55, 0); wood.apply(new THREE.Matrix4().makeRotationZ(PI / 2));
  cylinder(wood, 0.16, 0.16, -1.12, 0.95, 10, { capTop: true, capBottom: true, aux: [0.1, 0.4, 0, 0] });
  wood.pop();
  box(wood, [1.12, 1.5, -0.04], [1.2, 1.6, 0.42], { aux: [0.1, 0.4, 0, 0] });         // 曲柄
  box(wood, [1.2, 1.53, 0.36], [1.46, 1.57, 0.4], { aux: [0.1, 0.4, 0, 0] });
  box(wood, [0.25, 0.75, -0.01], [0.27, 1.45, 0.01], { aux: [0.3, 0, 0, 0] });         // 井绳
  wood.push(); wood.translate(0.26, 0.5, 0);
  cylinder(wood, 0.17, 0.2, 0, 0.3, 8, { capBottom: true, aux: [0.2, 0.3, 0, 0] });    // 吊着的水桶
  wood.pop();
  // 桔槔：立柱在井东南 2.6 m，横杆长 6.4 m，长端到井上（抬起），短端坠石
  const px = 0.4, pz = 2.7, yP = 3.0;
  wood.push(); wood.translate(px, 0, pz);
  cylinder(wood, 0.13, 0.11, -0.3, yP + 0.1, 8, { aux: [0.2, 0.3, 0, 0] });
  wood.pop();
  for (const s of [-1, 1]) box(wood, [px - 0.05 + s * 0.12, yP - 0.1, pz - 0.05], [px + 0.05 + s * 0.12, yP + 0.35, pz + 0.05], { aux: [0.1, 0.4, 0, 0] });   // 杈
  const longEnd = [0.15, 4.3, -0.2], shortEnd = [px + 0.25, 1.35, pz + 2.1];
  beamBetween(wood, shortEnd, longEnd, 0.09, 0.09, { aux: [0.1, 0.4, 0, 0] });
  box(wood, [longEnd[0] - 0.012, 1.25, longEnd[2] - 0.012], [longEnd[0] + 0.012, longEnd[1], longEnd[2] + 0.012], { aux: [0.3, 0, 0, 0] });  // 吊竿绳
  wood.push(); wood.translate(longEnd[0], 0.95, longEnd[2]);
  cylinder(wood, 0.16, 0.19, 0, 0.3, 8, { capBottom: true, aux: [0.2, 0.3, 0, 0] });
  wood.pop();
  st.push(); st.translate(shortEnd[0], shortEnd[1] - 0.25, shortEnd[2]); st.scale(1, 0.75, 0.9);
  lathe(st, [[0.001, -0.25], [0.24, -0.18], [0.3, 0.0], [0.22, 0.2], [0.001, 0.26]], 8, { aux: [0.2, 0.6, 0.3, 0] });
  st.pop();
  for (const mb of [st, wood, dark, mud]) mb.pop();
}

/** 酒幌的布面贴图："杏帘在望"四字，青布白边（村庄酒帘式样，"不必华丽，就依外面村庄的式样"） */
function bannerTexture() {
  const W = 256, H = 768;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#e9e2cf'; g.fillRect(0, 0, W, H);                // 白布边
  g.fillStyle = '#2d4a63'; g.fillRect(18, 18, W - 36, H - 110);   // 青布心
  // 下摆三条飘带
  g.fillStyle = '#2d4a63';
  for (let k = 0; k < 3; k++) { g.beginPath(); const x = 20 + k * 74; g.moveTo(x, H - 92); g.lineTo(x + 66, H - 92); g.lineTo(x + 33, H - 4); g.closePath(); g.fill(); }
  // 旧布：斑驳
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,250,235' : '20,25,30'},${0.03 + rnd() * 0.05})`; g.fillRect(rnd() * W, rnd() * H, 3 + rnd() * 18, 2 + rnd() * 10); }
  g.fillStyle = '#f2ecd8';
  g.font = 'bold 132px "Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const txt = ['杏', '帘', '在', '望'];
  txt.forEach((ch, i) => g.fillText(ch, W / 2, 105 + i * 152));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * 酒幌："用竹竿挑在树梢"。竹竿从 base 斜挑到 tip（世界坐标），竿头横挑一小段，布幌垂下（略带风势的弧面）。
 * 竹竿写进 kit（'wood'），布幌单独网格加入场景。
 */
export function wineBanner(engine, kit, base, tip, o = {}) {
  const det = o.detail ?? 1;
  pole(kit.mb('wood'), base, tip, 0.06, det, 7);
  const dir = new THREE.Vector3(tip[0] - base[0], 0, tip[2] - base[2]).normalize();
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  // 横挑：竿头沿竿的水平方向再出 0.5 m，布幌挂在横挑下
  const top = new THREE.Vector3(...tip);
  const bw = 0.9, bh = 2.6;
  const geo = new THREE.PlaneGeometry(bw, bh, 6, 16);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const t = (bh / 2 - y) / bh;           // 0 顶 → 1 底
    p.setZ(i, 0.12 * Math.sin(t * 3.2 + x * 2.0) * t + 0.18 * t * t);
    p.setX(i, x + 0.05 * Math.sin(t * 4.0) * t);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: bannerTexture(), side: THREE.DoubleSide, roughness: 0.92, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'daoxiang-jiuhuang';
  const m = new THREE.Matrix4().makeBasis(dir, new THREE.Vector3(0, 1, 0), dir.clone().cross(new THREE.Vector3(0, 1, 0)).negate());
  void side;
  mesh.quaternion.setFromRotationMatrix(m);
  const hang = top.clone().add(dir.clone().multiplyScalar(0.05)).add(new THREE.Vector3(0, -bh / 2 - 0.12, 0));
  mesh.position.copy(hang);
  // 挂绳（两根）
  const wood = kit.mb('wood');
  for (const s of [-1, 1]) {
    const a = hang.clone().add(dir.clone().multiplyScalar(s * bw * 0.42)).add(new THREE.Vector3(0, bh / 2, 0));
    beamBetween(wood, [top.x, top.y, top.z], [a.x, a.y, a.z], 0.015, 0.015, { aux: [0.3, 0, 0, 0] });
  }
  beamBetween(wood, [hang.x - dir.x * bw * 0.55, hang.y + bh / 2, hang.z - dir.z * bw * 0.55], [hang.x + dir.x * bw * 0.55, hang.y + bh / 2, hang.z + dir.z * bw * 0.55], 0.035, 0.035, { aux: [0.1, 0.3, 0, 0] });
  engine.add(mesh, { castShadow: true, receiveShadow: true });
  return mesh;
}

/**
 * 第 2 轮（sites）：茅屋的土台 / 毛石台基（稻香村"数楹茅屋"、芦雪庵"茅檐土壁"——村居不用青石阶条）。
 * 写在建筑 g 的局部坐标里（g 已 placeOnSite，台面 = g 的原点高度；g 用 platform.height 0 建）：
 * 毛石台帮（材质 'tiger' 乱石虎皮）自地下 0.4 m 砌到台面下 6 cm，顶上一层夯土台面（'mud'），台前两三级毛石踏步。
 * hw/hd：台基半宽 / 半深；h：台高；o.steps：踏步宽（0 = 不出踏步）；o.yWorld：台面世界高（黄泥返潮用）。
 */
export function earthPlatform(kit, g, hw, hd, h, o = {}) {
  g.updateMatrixWorld(true);
  const M = g.matrixWorld;
  const yW = o.yWorld ?? g.position.y;
  const st = kit.mb('tiger'), mud = kit.mb('mud');
  st.push(); st.apply(M);
  box(st, [-hw, -h - 0.4, -hd], [hw, -0.06, hd], { aux: [0.25, 0.35, 0.4, 0], faces: { top: false, bottom: false } });
  // 台帮外几块略凸出的大块毛石（角石），打破直棱
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x0 = sx > 0 ? hw - 0.5 : -hw - 0.05, x1 = sx > 0 ? hw + 0.05 : -hw + 0.5;
    const z0 = sz > 0 ? hd - 0.5 : -hd - 0.05, z1 = sz > 0 ? hd + 0.05 : -hd + 0.5;
    box(st, [x0, -h - 0.2, z0], [x1, -0.1, z1], { aux: [0.3, 0.4, 0.5, 0] });
  }
  const sw = o.steps ?? 1.6;
  if (sw > 0) {
    const n = Math.max(2, Math.round(h / 0.16)), rise = h / n;
    for (let i = 0; i < n - 1; i++) {
      const y1 = -(i + 1) * rise, z0 = hd + i * 0.34, jw = (i % 2 ? 0.08 : -0.06);
      box(st, [-sw / 2 + jw, -h - 0.25, z0], [sw / 2 + jw, y1, z0 + 0.36], { aux: [0.3, 0.45, 0.6, 0] });
    }
  }
  st.pop();
  mud.push(); mud.apply(M);
  box(mud, [-hw - 0.02, -0.09, -hd - 0.02], [hw + 0.02, 0.0, hd + 0.02], { aux: [0.35, 0, yW - h, 0], faces: { bottom: false } });
  mud.pop();
}
