// 跳档检测（第 5 轮 lod）：读一个帧目录，按分块计算帧间差，找出"相对前后几帧局部突跳"的帧与位置。
// 归属：lod。纯 node + ffmpeg（解码、缩图、出对比小图），可在渲染节点上直接跑（PNG 不必回传）。
//
//   node tools/popcheck.mjs <帧目录> [选项]
//     --w 480          分析分辨率（宽，按源比例缩放；面积平均缩图，压掉颗粒与单像素噪点）
//     --block 12       分块边长（分析分辨率下的像素）
//     --thr 4          块内平均帧差（8 位灰度）至少这么大才算
//     --ratio 3        帧差 ≥ ratio × 邻近帧（前后各 --win 帧，取中位数）的帧差才算"突跳"
//     --floor 0.8      邻近帧帧差的下限（压低静止画面里的噪声比值）
//     --win 3          邻近帧窗口（前后各几帧）
//     --global 0.35    一帧里超过这个比例的块都跳 → 记为"整帧突变"（曝光、切镜），单独列出不计入跳档
//     --from N --to M  只分析文件序号 N..M（按文件名排序后的序号，含两端）
//     --top 40         列出前多少个跳档事件
//     --json <文件>    写全部事件（JSON）
//     --sheet <目录>   给前 --sheets 个事件各写一张对比小图（前一帧 | 本帧 | 差 ×4，彩色，裁到跳档区域附近）
//     --sheets 12
//     --mc 1           运动补偿（块匹配，默认开；--mc 0 用直接帧差）   --search 16  块匹配搜索半径（分析分辨率像素）
//     --edge 1         忽略画面边缘这么多圈块（从画外进入的新内容无从匹配）
//     --except <json>  去掉对照渲染（同一段、另一种设置）里同帧同位置也有的事件，只数本次独有的跳变
//     --fps 30         打印时间用（帧号 / fps）；文件名里的帧号（f0123.png → 123）优先
//
// 判据：d_f(b) = 第 f 帧块 b 在第 f−1 帧里块匹配（运动补偿）后的平均绝对灰度残差。相机平稳运动时 d 随时间平滑变化；
// LOD 换档 / 实例突然出现消失 / 阴影代理换档是阶跃：只有那一对帧的 d 突然变大。所以取邻近 2·win 对帧的
// 中位数 m 作基线，d ≥ thr 且 d ≥ ratio·max(m, floor) 的块记为突跳块；同一帧里相邻（8 邻域）的突跳块
// 聚成一个事件，事件得分 = Σ (d − m)（块数 × 平均超出量）。只闪一帧的（f 与 f+1 同处都跳）标为"闪烁"。
// 输出：按得分排序的事件表（帧号、时间、位置（画面百分比）、块数、得分、类型），以及汇总（事件数、得分 ≥ 阈值的事件数）。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = { mc: 1, search: 16, edge: 1, w: 480, block: 12, thr: 4, ratio: 3, floor: 0.8, win: 3, global: 0.35, top: 40, sheets: 12, fps: 30, json: null, sheet: null, except: null, from: 0, to: Infinity, minScore: 0 };
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith('--')) { pos.push(a); continue; }
  const k = a.slice(2), v = argv[i + 1];
  if (k === 'help') { pos.length = 0; break; }
  i++;
  opt[k] = ['json', 'sheet', 'except'].includes(k) ? v : Number(v);
}
if (pos.length !== 1) {
  console.error('用法: node tools/popcheck.mjs <帧目录> [--w 480] [--block 12] [--thr 4] [--ratio 3] [--win 3] [--top 40] [--json f] [--sheet dir] [--from n] [--to m]');
  process.exit(2);
}
const DIR = pos[0];
const FFMPEG = process.env.FFMPEG || ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'].find((p) => fs.existsSync(p)) || 'ffmpeg';
const FFPROBE = FFMPEG.replace(/ffmpeg$/, 'ffprobe');

let files = fs.readdirSync(DIR).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort();
files = files.slice(opt.from, Number.isFinite(opt.to) ? opt.to + 1 : undefined);
if (files.length < 3) { console.error(`[popcheck] ${DIR}: 帧太少（${files.length}）`); process.exit(2); }
const frameNo = (f, k) => { const m = f.match(/(\d+)\.(png|jpe?g)$/i); return m ? Number(m[1]) : k; };
const nums = files.map(frameNo);

// 源尺寸 → 分析尺寸（偶数）
const probe = spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path.join(DIR, files[0])], { encoding: 'utf8' });
const [W0, H0] = (probe.stdout || '').trim().split(',').map(Number);
if (!W0 || !H0) { console.error('[popcheck] ffprobe 读不出尺寸：' + probe.stderr); process.exit(2); }
const W = Math.min(opt.w, W0) & ~1, H = Math.round((W * H0) / W0 / 2) * 2;
const B = opt.block, BX = Math.floor(W / B), BY = Math.floor(H / B), NB = BX * BY;
const N = files.length;

// ------------------------------------------------------------------ 解码：concat 清单 → 灰度原始帧流
const listPath = path.join(os.tmpdir(), `popcheck_${process.pid}.txt`);
fs.writeFileSync(listPath, files.map((f) => `file '${path.resolve(DIR, f).replace(/'/g, "'\\''")}'\nduration 0.0333333`).join('\n') + '\n');
const t0 = Date.now();
const W2 = W >> 1, H2 = H >> 1, SR = Math.max(2, Math.round(opt.search / 2));
const downHalf = (a) => { const o = new Uint8Array(W2 * H2); for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const i = 2 * y * W + 2 * x; o[y * W2 + x] = (a[i] + a[i + 1] + a[i + W] + a[i + W + 1] + 2) >> 2; } return o; };
const D = new Float32Array(N * NB); // D[f*NB + b] = 第 f 帧与 f−1 帧在块 b 的平均绝对差（f = 0 处为 0）
await new Promise((resolve, reject) => {
  const ff = spawn(FFMPEG, ['-v', 'error', '-f', 'concat', '-safe', '0', '-i', listPath, '-fps_mode', 'passthrough',
    '-vf', `scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const FS = W * H;
  let buf = Buffer.alloc(0), prev = null, f = 0, err = '';
  ff.stderr.on('data', (d) => { err += d; });
  ff.stdout.on('data', (chunk) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    while (buf.length >= FS && f < N) {
      const cur = Buffer.from(buf.subarray(0, FS));
      buf = buf.subarray(FS);
      if (prev) {
        const o = f * NB;
        // 运动补偿：每块在前一帧里做块匹配（半分辨率 ±SR 粗搜 → 全分辨率 ±2 细搜），取最小平均绝对差。
        // 平移、视差造成的帧差被补偿掉；换档 / 突现的新内容在前一帧里找不到匹配，残差留下来。
        const half = downHalf(cur), halfP = downHalf(prev);
        for (let by = 0; by < BY; by++) for (let bx = 0; bx < BX; bx++) {
          const x0 = bx * B, y0 = by * B;
          let best = Infinity, bdx = 0, bdy = 0;
          if (opt.mc) {
            const hx = x0 >> 1, hy = y0 >> 1, hb = B >> 1;
            for (let dy = -SR; dy <= SR; dy++) {
              if (hy + dy < 0 || hy + dy + hb > H2) continue;
              for (let dx = -SR; dx <= SR; dx++) {
                if (hx + dx < 0 || hx + dx + hb > W2) continue;
                let s = 0;
                for (let y = 0; y < hb && s < best; y++) { const r = (hy + y) * W2 + hx, q = (hy + dy + y) * W2 + hx + dx; for (let x = 0; x < hb; x++) s += Math.abs(half[r + x] - halfP[q + x]); }
                if (s < best) { best = s; bdx = dx * 2; bdy = dy * 2; }
              }
            }
            best = Infinity;
            const cx = bdx, cy = bdy;
            for (let dy = cy - 2; dy <= cy + 2; dy++) {
              if (y0 + dy < 0 || y0 + dy + B > H) continue;
              for (let dx = cx - 2; dx <= cx + 2; dx++) {
                if (x0 + dx < 0 || x0 + dx + B > W) continue;
                let s = 0;
                for (let y = 0; y < B && s < best; y++) { const r = (y0 + y) * W + x0, q = (y0 + dy + y) * W + x0 + dx; for (let x = 0; x < B; x++) s += Math.abs(cur[r + x] - prev[q + x]); }
                if (s < best) best = s;
              }
            }
          }
          if (!Number.isFinite(best)) {
            best = 0;
            for (let y = y0; y < y0 + B; y++) { const r = y * W; for (let x = x0; x < x0 + B; x++) best += Math.abs(cur[r + x] - prev[r + x]); }
          }
          D[o + by * BX + bx] = best / (B * B);
        }
      }
      prev = cur; f++;
      if (f % 300 === 0) process.stderr.write(`\r[popcheck] 解码 ${f}/${N}`);
    }
  });
  ff.on('close', (code) => { process.stderr.write('\r'); if (f < N) reject(new Error(`ffmpeg 只解出 ${f}/${N} 帧（退出码 ${code}）${err}`)); else resolve(); });
});
try { fs.rmSync(listPath, { force: true }); } catch {}
const tDec = Date.now() - t0;

// ------------------------------------------------------------------ 突跳块与事件
const median = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n & 1 ? s[n >> 1] : 0.5 * (s[n / 2 - 1] + s[n / 2])) : 0; };
const flagged = new Uint8Array(N * NB), excess = new Float32Array(N * NB);
const events = [], globals = [];
const nb = [];
for (let f = 1; f < N; f++) {
  let nf = 0;
  for (let b = 0; b < NB; b++) {
    const d = D[f * NB + b];
    if (d < opt.thr) continue;
    if (opt.edge) { const bx = b % BX, by = (b / BX) | 0; if (bx < opt.edge || by < opt.edge || bx >= BX - opt.edge || by >= BY - opt.edge) continue; }
    nb.length = 0;
    for (let j = -opt.win; j <= opt.win; j++) { const g = f + j; if (j !== 0 && g >= 1 && g < N) nb.push(D[g * NB + b]); }
    const m = median(nb);
    if (d >= opt.ratio * Math.max(m, opt.floor)) { flagged[f * NB + b] = 1; excess[f * NB + b] = d - m; nf++; }
  }
  if (nf > opt.global * NB) { globals.push({ k: f, frame: nums[f], blocks: nf }); for (let b = 0; b < NB; b++) flagged[f * NB + b] = 0; continue; }
  if (!nf) continue;
  // 8 邻域连通分量
  const seen = new Uint8Array(NB);
  for (let b0 = 0; b0 < NB; b0++) {
    if (!flagged[f * NB + b0] || seen[b0]) continue;
    const st = [b0]; seen[b0] = 1;
    let n = 0, sc = 0, x0 = BX, y0 = BY, x1 = -1, y1 = -1, peak = 0;
    while (st.length) {
      const b = st.pop(); const bx = b % BX, by = (b / BX) | 0;
      n++; sc += excess[f * NB + b]; peak = Math.max(peak, D[f * NB + b]);
      x0 = Math.min(x0, bx); y0 = Math.min(y0, by); x1 = Math.max(x1, bx); y1 = Math.max(y1, by);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = bx + dx, ny = by + dy;
        if (nx < 0 || ny < 0 || nx >= BX || ny >= BY) continue;
        const q = ny * BX + nx;
        if (!seen[q] && flagged[f * NB + q]) { seen[q] = 1; st.push(q); }
      }
    }
    if (sc < opt.minScore) continue;
    events.push({ k: f, frame: nums[f], t: +(nums[f] / opt.fps).toFixed(2), blocks: n, score: +sc.toFixed(1), peak: +peak.toFixed(1),
      box: [x0 / BX, y0 / BY, (x1 + 1) / BX, (y1 + 1) / BY].map((v) => +v.toFixed(3)), type: 'step' });
  }
}
// 闪烁：下一帧同一位置也有事件（一帧出现、下一帧消失）
for (const e of events) {
  const nx = events.find((o) => o.k === e.k + 1 && o.score > 0.5 * e.score && o.score < 2 * e.score && o.box[0] < e.box[2] && o.box[2] > e.box[0] && o.box[1] < e.box[3] && o.box[3] > e.box[1]);
  if (nx) { e.type = 'flicker'; nx.type = 'flicker'; }
}
events.sort((a, b) => b.score - a.score);
// --except <另一次渲染的 pop.json>：去掉在对照渲染里同一帧、同一位置也出现的事件（风动、高光、采样噪声这类两边都有的变化），
// 只留下本次渲染独有的跳变——A/B 两种 LOD 策略渲同一段时用它数"哪一边多出来的跳档"
let excepted = 0;
if (opt.except) {
  const other = JSON.parse(fs.readFileSync(opt.except, 'utf8')).events || [];
  const byF = new Map(); for (const o of other) { if (!byF.has(o.frame)) byF.set(o.frame, []); byF.get(o.frame).push(o); }
  const pad = 0.01;
  const keep = events.filter((e) => !(byF.get(e.frame) || []).some((o) => o.box[0] < e.box[2] + pad && o.box[2] > e.box[0] - pad && o.box[1] < e.box[3] + pad && o.box[3] > e.box[1] - pad));
  excepted = events.length - keep.length;
  events.length = 0; events.push(...keep);
}

// ------------------------------------------------------------------ 输出
const pct = (b) => `x ${Math.round(b[0] * 100)}–${Math.round(b[2] * 100)}% y ${Math.round(b[1] * 100)}–${Math.round(b[3] * 100)}%`;
const frames = new Set(events.map((e) => e.k));
const big = events.filter((e) => e.score >= 40).length;
console.log(`[popcheck] ${DIR}: ${N} 帧（${W0}×${H0} → 分析 ${W}×${H}，${BX}×${BY} 块），解码 ${(tDec / 1000).toFixed(1)} s`);
console.log(`[popcheck] 跳档事件 ${events.length} 个（得分 ≥ 40 的 ${big} 个），涉及 ${frames.size} 帧；整帧突变 ${globals.length} 帧` +
  `；判据 thr ${opt.thr} ratio ${opt.ratio} win ±${opt.win} block ${B}` + (opt.except ? `；已去掉与对照（${opt.except}）重合的 ${excepted} 个` : ''));
if (globals.length) console.log(`[popcheck] 整帧突变：${globals.slice(0, 20).map((g) => `f${g.frame}(${g.blocks})`).join(' ')}${globals.length > 20 ? ' …' : ''}`);
for (const e of events.slice(0, opt.top)) {
  console.log(`  f${String(e.frame).padStart(4, '0')}  t ${e.t.toFixed(2).padStart(6)} s  得分 ${String(e.score).padStart(6)}  块 ${String(e.blocks).padStart(3)}  峰值 ${String(e.peak).padStart(5)}  ${pct(e.box)}  ${e.type === 'flicker' ? '闪烁' : '阶跃'}`);
}
// 每 10 秒的直方（看跳档集中在路线哪一段）
if (events.length) {
  const bins = new Map();
  for (const e of events) { const k = Math.floor(e.t / 10) * 10; bins.set(k, (bins.get(k) || 0) + 1); }
  console.log('[popcheck] 按时间（每 10 s）：' + [...bins.entries()].sort((a, b) => a[0] - b[0]).map(([k, n]) => `${k}s:${n}`).join('  '));
}
if (opt.json) {
  fs.mkdirSync(path.dirname(path.resolve(opt.json)), { recursive: true });
  fs.writeFileSync(opt.json, JSON.stringify({ dir: DIR, frames: N, size: [W0, H0], opt, events, globals }, null, 1));
  console.log(`[popcheck] 写出 ${opt.json}`);
}
if (opt.sheet) {
  fs.mkdirSync(opt.sheet, { recursive: true });
  for (const [i, e] of events.slice(0, opt.sheets).entries()) {
    // 裁剪框：事件框外扩，至少占画面 30% × 30%，按源像素
    const cx = (e.box[0] + e.box[2]) / 2, cy = (e.box[1] + e.box[3]) / 2;
    const bw = Math.min(1, Math.max(0.2, (e.box[2] - e.box[0]) * 2.5)), bh = Math.min(1, Math.max(0.2, (e.box[3] - e.box[1]) * 2.5));
    const x = Math.round(Math.min(1 - bw, Math.max(0, cx - bw / 2)) * W0) & ~1, y = Math.round(Math.min(1 - bh, Math.max(0, cy - bh / 2)) * H0) & ~1;
    const cw = Math.round(bw * W0) & ~1, ch = Math.round(bh * H0) & ~1;
    const a = path.join(DIR, files[e.k - 1]), b = path.join(DIR, files[e.k]);
    const out = path.join(opt.sheet, `pop${String(i + 1).padStart(2, '0')}_f${String(e.frame).padStart(4, '0')}.jpg`);
    // 事件框（红框，画在本帧与差图上）
    const ex = Math.round(e.box[0] * W0) - x, ey = Math.round(e.box[1] * H0) - y, ew = Math.round((e.box[2] - e.box[0]) * W0), eh = Math.round((e.box[3] - e.box[1]) * H0);
    const t = Math.max(2, Math.round(cw / 300)), dbx = `drawbox=x=${ex - t}:y=${ey - t}:w=${ew + 2 * t}:h=${eh + 2 * t}:color=red@0.9:t=${t}`;
    const fc = `[0]crop=${cw}:${ch}:${x}:${y},format=rgb24,split[a1][a2];[1]crop=${cw}:${ch}:${x}:${y},format=rgb24,split[b1][b2];` +
      `[a2][b2]blend=all_mode=difference,lutrgb=r=val*4:g=val*4:b=val*4,${dbx}[d];[b1]${dbx}[b3];[a1][b3][d]hstack=3,scale=1260:-2`;
    const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-i', a, '-i', b, '-filter_complex', fc, '-frames:v', '1', '-q:v', '3', out], { encoding: 'utf8' });
    if (r.status !== 0) console.log(`[popcheck] 对比图失败 ${out}: ${r.stderr}`);
  }
  console.log(`[popcheck] 对比图 ${Math.min(opt.sheets, events.length)} 张 → ${opt.sheet}（前一帧 | 本帧 | 差 ×4）`);
}
