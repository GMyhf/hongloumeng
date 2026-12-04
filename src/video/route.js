// 大观园漫游路线（第 3 轮 director）：按第十七回"大观园试才题对额"贾政一行的游览顺序，一条连续的飞行镜头。
//
// 依据（第十七回）：
//   · 正门："只见正门五间，上面桶瓦泥鳅脊……"；"开门，只见一带翠嶂挡在前面"——机位从门外南望正门（镜头 1 构图）起，
//     升过门楼与翠嶂（"非此一山，一进来园中所有之景悉入目中，则有何趣"：越过翠嶂，园景才一下子展开）；
//   · 沁芳亭桥："进入石洞来，只见佳木茏葱，奇花闪灼，一带清流……俯而视之，则清溪泻雪，石磴穿云，白石为栏，
//     环抱池沿，石桥三港，兽面衔吐。桥上有亭"——落在桥南、俯看三孔桥与桥亭；
//   · 潇湘馆："忽抬头看见前面一带粉垣，里面数楹修舍，有千百竿翠竹遮映"——自南墙内高处北望粉垣竹林（镜头 4 构图）；
//   · 稻香村："转过山坡……隐隐露出一带黄泥筑就矮墙……里面数楹茅屋。外面却是桑、榆、槿、柘……下面分畦列亩，
//     佳蔬菜花"——自东南望黄泥墙茅屋杏花（镜头 6 构图）；
//   · 蘅芜苑：途中"贾政与众人进了……忽闻水声潺湲……"——低飞掠过大池西半（藕香榭在右）北去，
//     "因而步入门时，忽迎面突出插天的大玲珑山石来"——溪南高处北望板桥、院门与瓦舍（镜头 5 构图）；
//   · 省亲别墅："行不多远，则见崇阁巍峨，层楼高起……面前一带正殿，玉石牌坊"——转到中轴南面（镜头 7 构图）缓推向牌坊，
//     再拔高后拉，收于全园鸟瞰（同 ref11 孙温全景的视向）。全程白天方案（暮春上午）。
//
// 结构：WAYPOINTS 是机位与视点的关键点；位置走 centripetal Catmull-Rom 样条（不打圈、不过冲），
// 视点同一参数走另一条样条；时间按弧长重排：每点给速度上限 v（米/秒），前后两遍限加速度 ACC，再平滑一次，
// 相机速度与加速度都连续、有界。停留 = 两个相距几米的关键点之间用很低的上限"蠕行"（不完全停死）。
// 校验（离地高度、净空、角速度）：node tools/render-video.mjs --plan（纯 node）与 --check（在页面里做近处遮挡检测）。
// 纯 JS（不依赖 three），node 与浏览器都能用。
import { heightAt } from '../world/heightfield.js';

export const ACC = 2.4;        // 切向加速度上限（米/秒²）
export const VMIN = 0.35;      // 最低速度（停留时的蠕行）
export const LOOK_SIGMA = 0.9; // 视线方向的时间平滑（秒）

// p: 机位 [x, y, z]（y 为世界高度）；t: 视点；fov: 垂直视场角；v: 经过此点时的速度上限；stop: 停留名（只作标注）
// 停留段：stop 点与下一点之间是蠕行（v 取两点距离 / 停留秒数）
export const WAYPOINTS = [
  // ---- 正门（镜头 1 构图）：门外南望，缓推
  { p: [8.6, 13.4, 228], t: [-5.4, 9.2, 168.5], fov: 40, v: 1.4, stop: '正门' },
  { p: [8.0, 13.0, 224], t: [-6.0, 9.0, 166], fov: 40, v: 1.4 },
  // ---- 升过门楼与翠嶂，园景展开
  { p: [5.0, 19.0, 202], t: [-2.0, 11.0, 152], fov: 42, v: 9.0 },
  { p: [1.5, 26.5, 172], t: [0.0, 8.0, 124], fov: 44, v: 10.0 },
  { p: [2.0, 28.5, 150], t: [-2.0, 3.0, 106], fov: 44, v: 8.0 },
  // ---- 沁芳亭桥：落到桥东的溪面上，侧看三孔桥与桥亭（"石桥三港，兽面衔吐。桥上有亭"）
  { p: [16.0, 18.0, 121], t: [-2.0, 4.0, 104], fov: 44, v: 5.0 },
  { p: [25.0, 8.6, 106], t: [0.0, 4.5, 104.5], fov: 44, v: 1.5, stop: '沁芳亭桥' },
  { p: [23.0, 8.4, 103.8], t: [-2.0, 4.5, 104.5], fov: 44, v: 1.5 },
  // ---- 西去潇湘馆：拔高越过桥亭，过翠嶂西翼上空
  { p: [6.0, 18.0, 116], t: [-40.0, 4.0, 118], fov: 44, v: 7.0 },
  { p: [-20.0, 27.5, 136], t: [-70.0, 4.0, 122], fov: 44, v: 10.0 },
  { p: [-46.0, 26.0, 154], t: [-97.0, 3.0, 126], fov: 44, v: 11.0 },
  { p: [-66.0, 17.5, 164], t: [-99.0, 3.0, 122], fov: 44, v: 7.0 },
  // 潇湘馆（镜头 4 构图）：南粉垣、千竿翠竹、修舍屋顶
  { p: [-79.0, 15.2, 167], t: [-99.0, 3.0, 121], fov: 44, v: 1.5, stop: '潇湘馆' },
  { p: [-82.2, 15.2, 164.6], t: [-101.5, 3.0, 118.5], fov: 44, v: 1.5 },
  // ---- 转过山坡去稻香村
  { p: [-104.0, 24.0, 142], t: [-150.0, 4.0, 96], fov: 44, v: 10.0 },
  { p: [-127.0, 15.5, 118.5], t: [-167.0, 3.5, 87], fov: 44, v: 5.0 },
  // 稻香村（镜头 6 构图）：黄泥矮墙、茅屋、杏花
  { p: [-134.0, 10.0, 112.5], t: [-168.0, 3.5, 84], fov: 44, v: 1.5, stop: '稻香村' },
  { p: [-136.8, 10.4, 109.3], t: [-168.0, 4.0, 79], fov: 44, v: 1.5 },
  // ---- 北去蘅芜苑：先拔高过村东土坡，再低掠大池西半（藕香榭在右），水面上无树
  { p: [-137.0, 21.0, 92], t: [-140.0, 5.0, 36], fov: 45, v: 8.0 },
  { p: [-130.0, 25.0, 66], t: [-118.0, 6.0, 0], fov: 46, v: 13.0 },
  { p: [-118.0, 12.0, 28], t: [-112.0, 4.0, -36], fov: 46, v: 14.0 },
  { p: [-112.0, 12.5, -12], t: [-124.0, 4.0, -82], fov: 46, v: 11.0 },
  // 蘅芜苑（镜头 5 构图）：溪水与折带朱栏板桥、院门与大玲珑石、清凉瓦舍
  { p: [-112.0, 16.0, -48], t: [-132.0, 3.0, -103], fov: 44, v: 1.5, stop: '蘅芜苑' },
  { p: [-112.4, 16.4, -52], t: [-128.5, 3.0, -105.5], fov: 44, v: 1.5 },
  // ---- 东去（左望芦雪庵、凹晶池与主山），再南折绕到省亲别墅中轴之南
  { p: [-100.0, 21.0, -56], t: [-70.0, 4.0, -112], fov: 44, v: 7.0 },
  { p: [-76.0, 25.0, -46], t: [-20.0, 6.0, -100], fov: 44, v: 12.0 },
  { p: [-40.0, 29.5, -10], t: [20.0, 8.0, -40], fov: 42, v: 14.0 },
  { p: [0.0, 32.0, 46], t: [38.0, 6.0, -8], fov: 40, v: 11.0 },
  // 省亲别墅（镜头 7 构图）：中轴正视牌坊、宫门红墙、正殿与大观楼，缓推
  { p: [30.5, 30.0, 75], t: [32.0, 5.0, -30], fov: 38, v: 2.0, stop: '省亲别墅' },
  { p: [32.0, 29.2, 68], t: [32.0, 5.0, -32], fov: 38, v: 2.0 },
  // ---- 拔高后拉，收于全园鸟瞰
  { p: [32.0, 36.0, 57], t: [32.0, 4.0, -34], fov: 40, v: 5.0 },
  { p: [32.0, 58.0, 70], t: [28.0, 0.0, -30], fov: 41, v: 12.0 },
  { p: [31.0, 84.0, 116], t: [12.0, -6.0, -30], fov: 42, v: 14.0 },
  { p: [30.0, 106.0, 160], t: [5.0, -9.0, -32], fov: 44, v: 2.0, stop: '鸟瞰' },
  { p: [30.0, 108.5, 165.5], t: [4.0, -9.5, -32], fov: 44, v: 2.0 },
];

// ------------------------------------------------------------------ centripetal Catmull-Rom（Barry–Goldman）
function crPoint(P0, P1, P2, P3, u, alpha = 0.5) {
  const d = (a, b) => Math.max(1e-4, Math.pow(Math.hypot(...a.map((v, i) => v - b[i])), alpha));
  const t0 = 0, t1 = t0 + d(P0, P1), t2 = t1 + d(P1, P2), t3 = t2 + d(P2, P3);
  const t = t1 + (t2 - t1) * u;
  const L = (A, B, ta, tb) => A.map((v, i) => ((tb - t) * v + (t - ta) * B[i]) / (tb - ta));
  const A1 = L(P0, P1, t0, t1), A2 = L(P1, P2, t1, t2), A3 = L(P2, P3, t2, t3);
  const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
  return L(B1, B2, t1, t2);
}
/** 折线 pts 的样条在 (段 i, 局部 u) 处的值；两端补外推点 */
function splineAt(pts, i, u) {
  const n = pts.length;
  const ext = (a, b) => a.map((v, k) => 2 * v - b[k]);
  const P0 = i > 0 ? pts[i - 1] : ext(pts[0], pts[1]);
  const P3 = i + 2 < n ? pts[i + 2] : ext(pts[n - 1], pts[n - 2]);
  return crPoint(P0, pts[i], pts[i + 1], P3, u);
}
const smooth = (x) => x * x * (3 - 2 * x);

/** 构建时间化的路线：{ duration, at(time) → { pos, target, fov }, stops: [{ name, time }] } */
export function buildTour(W = WAYPOINTS, { acc = ACC, ds = 0.05, look = LOOK_SIGMA } = {}) {
  const P = W.map((w) => w.p), T = W.map((w) => w.t);
  // 1) 弧长表：每段按 u 细分
  const tab = [];   // { s, i, u }
  let s = 0, prev = P[0];
  for (let i = 0; i < W.length - 1; i++) {
    const len0 = Math.hypot(...P[i + 1].map((v, k) => v - P[i][k]));
    const n = Math.max(8, Math.ceil((len0 * 1.3) / ds));
    for (let j = i === 0 ? 0 : 1; j <= n; j++) {
      const u = j / n, q = splineAt(P, i, u);
      s += Math.hypot(q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]);
      prev = q;
      tab.push({ s, i, u });
    }
  }
  const N = tab.length;
  // 2) 速度上限：关键点处 = 该点的 v；段内取两端较大者（过渡交给加速度限制）；停留段（stop 点 → 下一点）整段蠕行
  const cap = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const { i, u } = tab[k];
    const a = W[i].v, b = W[i + 1].v;
    cap[k] = W[i].stop ? Math.min(a, b) : u === 0 ? a : u === 1 ? b : Math.max(a, b);
  }
  // 3) 前后两遍限加速度（v² ≤ v0² + 2·a·Δs），平滑后再限一次
  const limit = (v) => {
    for (let k = 1; k < N; k++) v[k] = Math.min(v[k], Math.sqrt(v[k - 1] ** 2 + 2 * acc * (tab[k].s - tab[k - 1].s)));
    for (let k = N - 2; k >= 0; k--) v[k] = Math.min(v[k], Math.sqrt(v[k + 1] ** 2 + 2 * acc * (tab[k + 1].s - tab[k].s)));
    return v;
  };
  let v = limit(Float64Array.from(cap, (c) => Math.max(VMIN, c)));
  v[0] = Math.min(v[0], cap[0]);
  {
    // 平滑（按弧长窗口 ±5 m 的三角核），去掉加速度的跳变（限 jerk）
    const out = new Float64Array(N), win = 5;
    let lo = 0, hi = 0;
    for (let k = 0; k < N; k++) {
      while (tab[lo].s < tab[k].s - win) lo++;
      while (hi + 1 < N && tab[hi + 1].s <= tab[k].s + win) hi++;
      let sw = 0, sv = 0;
      for (let j = lo; j <= hi; j += 4) { const w = 1 - Math.abs(tab[j].s - tab[k].s) / win; sw += w; sv += w * v[j]; }
      out[k] = sv / sw;
    }
    v = limit(Float64Array.from(out, (x, k) => Math.max(VMIN, Math.min(x, Math.max(VMIN, cap[k])))));
  }
  // 4) 时间：t = ∫ ds / v
  const time = new Float64Array(N);
  for (let k = 1; k < N; k++) time[k] = time[k - 1] + (tab[k].s - tab[k - 1].s) / (0.5 * (v[k] + v[k - 1]));
  const duration = time[N - 1];
  const stops = [];
  for (let k = 0; k < N; k++) if (tab[k].u === 1 || k === 0) { const wi = k === 0 ? 0 : tab[k].i + 1; if (W[wi].stop) stops.push({ name: W[wi].stop, time: +time[k].toFixed(2) }); }
  // 时间 → (段, u)
  const param = (t) => {
    t = Math.min(duration, Math.max(0, t));
    let lo = 0, hi = N - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (time[m] <= t) lo = m; else hi = m; }
    const f = time[hi] > time[lo] ? (t - time[lo]) / (time[hi] - time[lo]) : 0;
    // 同一段内插 u；跨段时（前一点 u = 1）在后一段 [0, u] 内插
    const A = tab[lo], B = tab[hi];
    return B.i === A.i ? { i: A.i, u: A.u + (B.u - A.u) * f, f, lo, hi } : { i: B.i, u: B.u * f, f, lo, hi };
  };
  // 5) 视线方向在时间上做高斯平滑（σ = look 秒），把转向的角速度峰值摊开；停留处方向几乎不变，构图不受影响
  const DT = 1 / 30, M = Math.ceil(duration / DT) + 1;
  const raw = [];
  for (let k = 0; k < M; k++) {
    const { i, u } = param(k * DT);
    const p = splineAt(P, i, u), q = splineAt(T, i, u);
    const d = q.map((x, j) => x - p[j]), l = Math.hypot(...d);
    raw.push([d[0] / l, d[1] / l, d[2] / l, l]);
  }
  const sig = look / DT, R = Math.ceil(sig * 2.5);
  const dirs = raw.map((_, k) => {
    const o = [0, 0, 0, 0]; let sw = 0;
    for (let j = -R; j <= R; j++) {
      const m = Math.min(M - 1, Math.max(0, k + j)), w = Math.exp(-0.5 * (j / sig) ** 2);
      for (let c = 0; c < 4; c++) o[c] += w * raw[m][c];
      sw += w;
    }
    const l = Math.hypot(o[0], o[1], o[2]);
    return [o[0] / l, o[1] / l, o[2] / l, o[3] / sw];
  });
  const at = (t) => {
    t = Math.min(duration, Math.max(0, t));
    const { i, u, f, lo, hi } = param(t);
    const pos = splineAt(P, i, u);
    const x = t / DT, k0 = Math.min(M - 1, Math.floor(x)), k1 = Math.min(M - 1, k0 + 1), g = x - k0;
    const d = [0, 1, 2, 3].map((c) => dirs[k0][c] + (dirs[k1][c] - dirs[k0][c]) * g);
    const target = [pos[0] + d[0] * d[3], pos[1] + d[1] * d[3], pos[2] + d[2] * d[3]];
    const fov = W[i].fov + (W[i + 1].fov - W[i].fov) * smooth(u);
    return { pos, target, fov, speed: v[lo] + (v[hi] - v[lo]) * f };
  };
  return { duration, at, stops, length: tab[N - 1].s };
}

/** 纯 node 的校验：离地 / 离水高度、速度、加速度、视线角速度（每 dt 秒采样） */
export function planReport(tour, dt = 0.1) {
  const rows = [];
  let prev = null, prevDir = null, prevV = null;
  for (let t = 0; t <= tour.duration + 1e-6; t += dt) {
    const c = tour.at(t);
    const [x, y, z] = c.pos;
    const g = heightAt(x, z), agl = y - Math.max(g, 0);
    const d = c.target.map((v, k) => v - c.pos[k]); const dl = Math.hypot(...d); const dir = d.map((v) => v / dl);
    const vel = prev ? Math.hypot(x - prev[0], y - prev[1], z - prev[2]) / dt : 0;
    const acc = prevV != null ? (vel - prevV) / dt : 0;
    const ang = prevDir ? (Math.acos(Math.min(1, dir[0] * prevDir[0] + dir[1] * prevDir[1] + dir[2] * prevDir[2])) * 180) / Math.PI / dt : 0;
    rows.push({ t: +t.toFixed(2), x, y, z, agl, vel, acc, ang, fov: c.fov });
    prev = c.pos; prevDir = dir; prevV = vel;
  }
  return rows;
}
