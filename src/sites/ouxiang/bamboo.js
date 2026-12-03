// 竹作：竹竿（带竹节的圆管）、曲折竹桥（竹桩、竹梁、横铺竹面、竹栏）、竹篱（竹栏杆 / 编篱）、竹牖。
// 第三十八回藕香榭"后面又有曲折竹桥暗接"；凤姐"那竹桥……咯吱咯喳"（贾母走竹桥）；
// 第四十九回芦雪庵"槿篱竹牖"。全部写入 ARCH.MeshBuilder（aux.x = 沿竿距离，aux.y = 每竿随机数），
// 用 mats.js 的 bambooMaterial 着色（竹节在着色器里按 aux.x 画）。
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3();

/**
 * 一根竹竿：a → b（世界或当前变换下的局部坐标），半径 r（b 端可略细 r1），segs 边。
 * seed ∈ [0,1)：每竿颜色与节距；s0：竹节相位起点。cap：两端是否封口（竹桩顶）。
 */
export function culm(mb, a, b, r, seed, o = {}) {
  _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]);
  _d.subVectors(_b, _a);
  const L = _d.length();
  if (L < 1e-4) return;
  _d.divideScalar(L);
  const ref = Math.abs(_d.y) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  _s.set(ref[0], ref[1], ref[2]).cross(_d).normalize();
  _u.crossVectors(_d, _s).normalize();
  const segs = o.segs ?? 6, r1 = o.r1 ?? r, s0 = o.s0 ?? seed * 0.7;
  const base = mb.count;
  const auxA = [s0, seed, 0, 0], auxB = [s0 + L, seed, 0, 0];
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    const nx = _s.x * c + _u.x * s, ny = _s.y * c + _u.y * s, nz = _s.z * c + _u.z * s;
    mb.v(_a.x + nx * r, _a.y + ny * r, _a.z + nz * r, nx, ny, nz, i / segs, 0, auxA);
    mb.v(_b.x + nx * r1, _b.y + ny * r1, _b.z + nz * r1, nx, ny, nz, i / segs, L, auxB);
  }
  for (let i = 0; i < segs; i++) { const k = base + i * 2; mb.q(k, k + 2, k + 3, k + 1); }
  if (o.cap) {
    for (const [P, rr, sg, ax] of [[_b, r1, 1, auxB], [_a, r, -1, auxA]]) {
      if (o.cap === 'top' && sg < 0) continue;
      const c0 = mb.v(P.x, P.y, P.z, _d.x * sg, _d.y * sg, _d.z * sg, 0.5, 0.5, [ax[0] + 0.15, seed, 0, 0]);
      const b0 = mb.count;
      for (let i = 0; i <= segs; i++) {
        const t = (i / segs) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        mb.v(P.x + (_s.x * c + _u.x * s) * rr, P.y + (_s.y * c + _u.y * s) * rr, P.z + (_s.z * c + _u.z * s) * rr, _d.x * sg, _d.y * sg, _d.z * sg, 0, 0, [ax[0] + 0.15, seed, 0, 0]);
      }
      for (let i = 0; i < segs; i++) { if (sg > 0) mb.t(c0, b0 + i, b0 + i + 1); else mb.t(c0, b0 + i + 1, b0 + i); }
    }
  }
}

/** 折线按弧长取点：pts [[x,y,z]…] → 函数 at(s) → [x,y,z]，总长 L，以及各折点弧长 */
export function polyline(pts) {
  const S = [0];
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const L = S[S.length - 1];
  const at = (s) => {
    s = Math.max(0, Math.min(L, s));
    let i = 1; while (i < S.length - 1 && S[i] < s) i++;
    const t = (s - S[i - 1]) / Math.max(1e-6, S[i] - S[i - 1]);
    const a = pts[i - 1], b = pts[i];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  return { S, L, at };
}

/** 折线两侧的斜接偏移线（水平面内）：side = +1 右侧（沿行进方向），-1 左侧 */
export function offsetLine(pts, d) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let n0 = null, n1 = null;
    if (i > 0) { const dx = p[0] - a[0], dz = p[2] - a[2], l = Math.hypot(dx, dz) || 1; n0 = [-dz / l, dx / l]; }
    if (i < pts.length - 1) { const dx = b[0] - p[0], dz = b[2] - p[2], l = Math.hypot(dx, dz) || 1; n1 = [-dz / l, dx / l]; }
    let n = n0 && n1 ? [n0[0] + n1[0], n0[1] + n1[1]] : n0 || n1;
    const nl = Math.hypot(n[0], n[1]) || 1; n = [n[0] / nl, n[1] / nl];
    const k = n0 && n1 ? 1 / Math.max(0.5, n[0] * n0[0] + n[1] * n0[1]) : 1;
    out.push([p[0] + n[0] * d * k, p[1], p[2] + n[1] * d * k]);
  }
  return out;
}

/**
 * 曲折竹桥。pts：桥面中线 [[x, 桥面高, z]…]（世界坐标）；bed(x,z)：水底高。
 * o：width 1.5、railH 0.9、bay 1.9（桩距）、rng、detail。
 * 构造：两排竹桩（下端插入池底，上端伸出桥面作栏杆柱）→ 桩间横梁（双竿夹桩）→ 三道纵梁 → 横铺竹竿桥面 →
 *       两道竹扶手（上栏、腰栏）；隔间一组剪刀撑。
 */
export function bambooBridge(mb, pts, bed, o = {}) {
  const R = o.rng, det = o.detail ?? 1;
  const w = o.width ?? 1.5, railH = o.railH ?? 0.9, bay = o.bay ?? 1.9;
  const segs = det > 0.7 ? 6 : 5;
  const sd = () => R.random();
  const L = offsetLine(pts, -w / 2 - 0.04), Rr = offsetLine(pts, w / 2 + 0.04);
  const C = polyline(pts), PL = polyline(L), PR = polyline(Rr);
  // 桩位：每段按 bay 均分（含折点）
  const stations = [];
  for (let i = 1; i < pts.length; i++) {
    const n = Math.max(1, Math.round((C.S[i] - C.S[i - 1]) / bay));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) stations.push({ i, t: k / n });
  }
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const posts = stations.map(({ i, t }) => ({
    l: lerp3(L[i - 1], L[i], t), r: lerp3(Rr[i - 1], Rr[i], t), c: lerp3(pts[i - 1], pts[i], t),
  }));
  const jit = () => (sd() - 0.5) * 0.04;
  posts.forEach((p, k) => {
    for (const q of [p.l, p.r]) {
      const yb = bed(q[0], q[2]) - 0.3;
      // 桩：下粗上细，顶端封口（竹桩斜削的茬口简化为平口）
      culm(mb, [q[0] + jit(), yb, q[2] + jit()], [q[0], q[1] + railH + 0.06, q[2]], 0.055, sd(), { r1: 0.048, segs, cap: 'top' });
    }
    // 横梁：两根细竿夹住两桩（桥面下）
    const y = p.c[1] - 0.1;
    for (const dz of [-0.06, 0.06]) {
      const dir = [p.r[0] - p.l[0], 0, p.r[2] - p.l[2]], dl = Math.hypot(dir[0], dir[2]) || 1;
      const ex = (dir[0] / dl) * 0.18, ez = (dir[2] / dl) * 0.18;
      // 沿桥轴前后错开一点
      const ax = -dir[2] / dl * dz, az = dir[0] / dl * dz;
      culm(mb, [p.l[0] - ex + ax, y, p.l[2] - ez + az], [p.r[0] + ex + ax, y, p.r[2] + ez + az], 0.035, sd(), { segs: 5 });
    }
    // 剪刀撑：隔间一组，桥轴方向（左右两排各一）
    if (k > 0 && k % 2 === 0) {
      const p0 = posts[k - 1];
      for (const side of ['l', 'r']) {
        const a = p0[side], b = p[side];
        const yb = Math.max(bed(a[0], a[2]), bed(b[0], b[2]), -1.6) + 0.2;
        culm(mb, [a[0], yb, a[2]], [b[0], a[1] - 0.2, b[2]], 0.028, sd(), { segs: 4 });
        culm(mb, [b[0], yb, b[2]], [a[0], b[1] - 0.2, a[2]], 0.028, sd(), { segs: 4 });
      }
    }
  });
  // 纵梁三道（每段一根，端部略伸出）
  for (let i = 1; i < pts.length; i++) {
    for (const f of [-0.33, 0, 0.33]) {
      const a = offsetLine([pts[i - 1], pts[i]], f * w), y0 = pts[i - 1][1] - 0.06, y1 = pts[i][1] - 0.06;
      culm(mb, [a[0][0], y0, a[0][2]], [a[1][0], y1, a[1][2]], 0.045, sd(), { segs: 5 });
    }
  }
  // 桥面：横铺竹竿，直径约 7 cm，长短略参差
  const step = det > 0.7 ? 0.075 : 0.11;
  const rd = det > 0.7 ? 0.036 : 0.05;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
    const ux = dx / l, uz = dz / l, nx = -uz, nz = ux;
    const ext = i < pts.length - 1 ? w / 2 : 0, ext0 = i > 1 ? w / 2 : 0;
    const n = Math.floor((l + ext + ext0) / step);
    for (let k = 0; k <= n; k++) {
      const s = -ext0 + k * step + (sd() - 0.5) * 0.012;
      const t = Math.max(0, Math.min(1, s / l));
      const y = a[1] + (b[1] - a[1]) * t + 0.005 * sd();
      const cx = a[0] + ux * s, cz = a[2] + uz * s;
      const h0 = w / 2 + 0.06 + (sd() - 0.5) * 0.1, h1 = w / 2 + 0.06 + (sd() - 0.5) * 0.1;
      culm(mb, [cx - nx * h0, y, cz - nz * h0], [cx + nx * h1, y, cz + nz * h1], rd, sd(), { segs: det > 0.7 ? 5 : 4 });
    }
  }
  // 扶手：上栏、腰栏（沿两侧偏移线，在桩间分段，略带下垂与接头）
  for (const [line, P] of [[L, PL], [Rr, PR]]) {
    void P;
    for (let k = 1; k < posts.length; k++) {
      const side = line === L ? 'l' : 'r';
      const a = posts[k - 1][side], b = posts[k][side];
      for (const [h, r] of [[railH, 0.032], [railH * 0.5, 0.026]]) culm(mb, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], r, sd(), { segs: 5 });
    }
  }
  return { posts: posts.length, length: C.L };
}

/**
 * 竹篱 / 竹栏：沿折线 pts [[x, 地面 y, z]…]。
 * o.style：'rail' 竹栏（立柱 + 上下横竿 + 密排细竖竿，藕香榭岛上，ref8）| 'weave' 编篱（立柱 + 斜交细竹，槿篱的骨架）
 * o.height 0.9、o.post 1.6（柱距）、o.closed。
 */
export function bambooFence(mb, pts, o = {}) {
  const R = o.rng, det = o.detail ?? 1;
  const H = o.height ?? 0.9, post = o.post ?? 1.6, style = o.style ?? 'rail';
  const P = o.closed ? [...pts, pts[0]] : pts;
  const sd = () => R.random();
  let n = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const m = Math.max(1, Math.round(l / post));
    for (let k = 0; k < m; k++) {
      const t0 = k / m, t1 = (k + 1) / m;
      const p0 = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0, a[2] + (b[2] - a[2]) * t0];
      const p1 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1, a[2] + (b[2] - a[2]) * t1];
      culm(mb, [p0[0], p0[1] - 0.3, p0[2]], [p0[0], p0[1] + H + 0.08, p0[2]], 0.04, sd(), { r1: 0.036, segs: 5, cap: 'top' });
      // 横竿
      const rails = style === 'rail' ? [H, 0.16] : [H * 0.92, H * 0.45];
      for (const h of rails) culm(mb, [p0[0], p0[1] + h, p0[2]], [p1[0], p1[1] + h, p1[2]], 0.026, sd(), { segs: 4 });
      const sl = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
      if (style === 'rail') {
        // 密排细竖竿（ref8 的竹栏）
        const gap = det > 0.7 ? 0.13 : 0.2;
        const q = Math.max(1, Math.floor(sl / gap));
        for (let j = 1; j < q; j++) {
          const t = j / q, x = p0[0] + (p1[0] - p0[0]) * t, z = p0[2] + (p1[2] - p0[2]) * t, y = p0[1] + (p1[1] - p0[1]) * t;
          culm(mb, [x, y + 0.1, z], [x, y + H - 0.04 + (sd() - 0.5) * 0.02, z], 0.014, sd(), { segs: 4 });
        }
      } else {
        // 斜交编篱：两向斜竿成菱格（45°），按段裁剪
        const gap = det > 0.7 ? 0.32 : 0.5;
        const q = Math.max(1, Math.round(sl / gap));
        const hh = H * 0.9, span = hh / Math.max(0.1, sl);
        const X = (t) => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t];
        const jn = Math.ceil(span * q) + 1;
        for (let j = -jn; j <= q + jn; j++) {
          for (const dir of [1, -1]) {
            const tb = j / q, dt = dir * span;
            // u ∈ [0,1]：t = tb + dt·u，y = 0.05 + hh·u；裁到 t ∈ [0,1]
            let u0 = 0, u1 = 1;
            const ua = (0 - tb) / dt, ub = (1 - tb) / dt;
            u0 = Math.max(u0, Math.min(ua, ub)); u1 = Math.min(u1, Math.max(ua, ub));
            if (u1 - u0 < 0.02) continue;
            const A = X(tb + dt * u0), B = X(tb + dt * u1);
            culm(mb, [A[0], A[1] + 0.05 + hh * u0, A[2]], [B[0], B[1] + 0.05 + hh * u1, B[2]], 0.012, sd(), { segs: 3 });
          }
        }
      }
      n++;
    }
    if (!o.closed && i === P.length - 1) culm(mb, [b[0], b[1] - 0.3, b[2]], [b[0], b[1] + H + 0.08, b[2]], 0.04, sd(), { r1: 0.036, segs: 5, cap: 'top' });
  }
  return n;
}
