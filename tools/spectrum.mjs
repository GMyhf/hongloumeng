// 第 5 轮 look：画面频谱 / 高频能量测量（亮度的拉普拉斯金字塔逐倍频程能量）。
//   node tools/spectrum.mjs a.png [b.png ...]                 每张图一行：各倍频程 RMS、高频占比
//   node tools/spectrum.mjs --rect 0,0.4,1,1 a.png ...         只量矩形区域（画面比例 x0,y0,x1,y1；默认全幅 + 下 60% 两行）
//   node tools/spectrum.mjs --ref 1080 a.png ...               先按面积平均缩到 1080 行再量（4K 与 preview 同一角频率比较）
//   node tools/spectrum.mjs --temporal dir/                     连续帧：逐帧最细两个倍频程的能量及其帧间相对抖动（闪烁指标）
// 亮度 = sRGB 编码值的 Rec.709 加权（0..255，感知域）。金字塔用 5 抽头二项式核（1 4 6 4 1）/16 模糊 + 2 倍抽取，
// 第 k 层带通 = G_k − 上采样(G_{k+1})，能量取该层逐像素平方均值的平方根（8 位色阶）。
// b0 是最细一级（约 0.25–0.5 周/像素），b1 次之……；HF = b0² + b1² 占 b0…b5 总能量的比例。
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
let rect = null, ref = 0, temporal = false;
const files = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--rect') rect = argv[++i].split(',').map(Number);
  else if (argv[i] === '--ref') ref = Number(argv[++i]);
  else if (argv[i] === '--temporal') temporal = true;
  else files.push(argv[i]);
}

function lum(p) {
  const img = PNG.sync.read(fs.readFileSync(p));
  const { width: w, height: h, data } = img;
  const L = new Float32Array(w * h);
  for (let i = 0, j = 0; j < L.length; i += 4, j++) L[j] = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  return { w, h, L };
}
function crop(I, r) {
  if (!r) return I;
  const x0 = Math.round(r[0] * I.w), y0 = Math.round(r[1] * I.h), x1 = Math.round(r[2] * I.w), y1 = Math.round(r[3] * I.h);
  const w = x1 - x0, h = y1 - y0, L = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) L[y * w + x] = I.L[(y + y0) * I.w + x + x0];
  return { w, h, L };
}
// 面积平均缩放到 H 行（非整数倍：按覆盖面积加权）
function resizeTo(I, H) {
  if (!H || I.h <= H) return I;
  const s = I.h / H, W = Math.round(I.w / s);
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const ya = y * s, yb = ya + s;
    for (let x = 0; x < W; x++) {
      const xa = x * s, xb = xa + s;
      let acc = 0, wt = 0;
      for (let yy = Math.floor(ya); yy < Math.ceil(yb) && yy < I.h; yy++) {
        const wy = Math.min(yb, yy + 1) - Math.max(ya, yy);
        for (let xx = Math.floor(xa); xx < Math.ceil(xb) && xx < I.w; xx++) {
          const wx = Math.min(xb, xx + 1) - Math.max(xa, xx);
          acc += I.L[yy * I.w + xx] * wx * wy; wt += wx * wy;
        }
      }
      out[y * W + x] = acc / wt;
    }
  }
  return { w: W, h: H, L: out };
}
const K = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];
function blur(I) {
  const { w, h, L } = I, t = new Float32Array(w * h), o = new Float32Array(w * h);
  const cx = (x) => (x < 0 ? -x : x >= w ? 2 * w - 2 - x : x), cy = (y) => (y < 0 ? -y : y >= h ? 2 * h - 2 - y : y);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += K[k + 2] * L[y * w + cx(x + k)]; t[y * w + x] = s; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += K[k + 2] * t[cy(y + k) * w + x]; o[y * w + x] = s; }
  return { w, h, L: o };
}
function down(I) {
  const B = blur(I), w = Math.floor(I.w / 2), h = Math.floor(I.h / 2), L = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) L[y * w + x] = B.L[(2 * y) * I.w + 2 * x];
  return { w, h, L };
}
// 带通能量：b_k = G_k − blur(G_k)（与上采样后的 G_{k+1} 同一频带，省掉插值）
function bands(I, n = 6) {
  const out = [];
  let G = I;
  for (let k = 0; k < n && G.w > 8 && G.h > 8; k++) {
    const B = blur(G);
    let e = 0;
    for (let i = 0; i < G.L.length; i++) { const d = G.L[i] - B.L[i]; e += d * d; }
    out.push(Math.sqrt(e / G.L.length));
    G = down(G);
  }
  return out;
}
const fmt = (b) => b.map((v) => v.toFixed(2).padStart(6)).join(' ');
function report(name, I) {
  const b = bands(I);
  const E = b.map((v) => v * v), tot = E.reduce((a, c) => a + c, 0);
  const hf = (E[0] + E[1]) / tot;
  return { name, b, hf, line: `${name.padEnd(34)} ${I.w}x${I.h}  b0..b5 ${fmt(b)}   HF ${(hf * 100).toFixed(1)}%   b0/b3 ${(b[0] / b[3]).toFixed(3)}` };
}

if (temporal) {
  const dir = files[0];
  const fr = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
  const rows = [];
  for (const f of fr) {
    const I = crop(resizeTo(lum(path.join(dir, f)), ref), rect);
    const b = bands(I, 3);
    rows.push(b);
    console.log(`${f}  b0 ${b[0].toFixed(3)}  b1 ${b[1].toFixed(3)}  b2 ${b[2].toFixed(3)}`);
  }
  // 帧间相对抖动：|b_t − (b_{t−1} + b_{t+1})/2| / b_t 的均值（平滑运动下趋近 0；闪烁时变大）
  for (let k = 0; k < 2; k++) {
    let s = 0, n = 0, mean = 0;
    for (let i = 1; i < rows.length - 1; i++) { s += Math.abs(rows[i][k] - (rows[i - 1][k] + rows[i + 1][k]) / 2) / rows[i][k]; n++; }
    rows.forEach((r) => { mean += r[k] / rows.length; });
    console.log(`b${k}: mean ${mean.toFixed(3)}  jitter ${n ? ((s / n) * 100).toFixed(2) : '-'}%`);
  }
} else {
  for (const f of files) {
    const I0 = lum(f);
    const rs = rect ? [[rect, '']] : [[null, ''], [[0, 0.4, 1, 1], ' [下60%]']];
    const I1 = resizeTo(I0, ref);   // 先缩放再裁切：裁切区域与全幅同一像素尺度
    for (const [r, tag] of rs) console.log(report(path.basename(f) + tag, crop(I1, r)).line);
  }
}
