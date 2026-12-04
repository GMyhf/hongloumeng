// 逐像素比较两组 PNG（确定性排查用；perf 第 3 轮建议、director 第 4 轮做成正式工具）。归属：director。
// 用法（在渲染节点上跑，PNG 不必拉回本地）：
//   tools/remote.sh node tools/pxdiff.mjs out/a out/b            比较两个目录里的同名 PNG（不递归）
//   tools/remote.sh node tools/pxdiff.mjs out/a/shot3.png out/b/shot3.png    比较两个文件
//   选项：--tol <n>   每通道差值 ≤ n 视为相同（默认 0，逐字节）
//         --map <dir> 为有差异的图写差异图 <dir>/<名>_diff.png（差异像素按最大通道差放大成红色，其余为原图灰度的 1/4）
//         --quiet     只打印有差异的文件与汇总
// 输出：每个文件一行 —— 差异像素数（占比）、最大通道差、差异包围盒；只在一边有的文件、尺寸不同的文件单独列出。
// 退出码：全部相同 0；有差异 / 缺文件 / 尺寸不同 1；参数错误 2。
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
const opt = { tol: 0, map: null, quiet: false };
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--tol') opt.tol = Number(argv[++i]);
  else if (a === '--map') opt.map = argv[++i];
  else if (a === '--quiet') opt.quiet = true;
  else if (a === '-h' || a === '--help') { pos.length = 0; break; }
  else pos.push(a);
}
if (pos.length !== 2 || !Number.isFinite(opt.tol)) {
  console.error('用法: node tools/pxdiff.mjs <目录A|文件A> <目录B|文件B> [--tol n] [--map 差异图目录] [--quiet]');
  process.exit(2);
}
const [A, B] = pos;
const isDir = (p) => fs.existsSync(p) && fs.statSync(p).isDirectory();
let pairs;
const onlyA = [], onlyB = [];
if (isDir(A) && isDir(B)) {
  const list = (d) => new Set(fs.readdirSync(d).filter((f) => f.toLowerCase().endsWith('.png')));
  const la = list(A), lb = list(B);
  pairs = [...la].filter((f) => lb.has(f)).sort().map((f) => [f, path.join(A, f), path.join(B, f)]);
  for (const f of la) if (!lb.has(f)) onlyA.push(f);
  for (const f of lb) if (!la.has(f)) onlyB.push(f);
} else if (!isDir(A) && !isDir(B) && fs.existsSync(A) && fs.existsSync(B)) {
  pairs = [[path.basename(A), A, B]];
} else {
  console.error(`[pxdiff] 两个参数须同为目录或同为文件：${A} | ${B}`);
  process.exit(2);
}
if (opt.map) fs.mkdirSync(opt.map, { recursive: true });

const read = (p) => PNG.sync.read(fs.readFileSync(p));
let nSame = 0, nDiff = 0, nSize = 0;
for (const [name, pa, pb] of pairs) {
  const a = read(pa), b = read(pb);
  if (a.width !== b.width || a.height !== b.height) {
    console.log(`${name}: 尺寸不同 ${a.width}x${a.height} vs ${b.width}x${b.height}`);
    nSize++; continue;
  }
  const { width: w, height: h } = a, da = a.data, db = b.data;
  let count = 0, maxd = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
  const perPx = opt.map ? new Uint8Array(w * h) : null;
  for (let i = 0, p = 0; p < w * h; p++, i += 4) {
    const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]), Math.abs(da[i + 3] - db[i + 3]));
    if (d > maxd) maxd = d;
    if (d > opt.tol) {
      count++;
      const x = p % w, y = (p - x) / w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (perPx) perPx[p] = d;
    }
  }
  if (count === 0) {
    nSame++;
    if (!opt.quiet) console.log(`${name}: 相同${maxd ? `（容差内，最大差 ${maxd}）` : ''}`);
    continue;
  }
  nDiff++;
  console.log(`${name}: ${count} 像素不同（${(100 * count / (w * h)).toFixed(4)}%），最大通道差 ${maxd}，范围 x ${x0}–${x1} y ${y0}–${y1}`);
  if (opt.map) {
    const out = new PNG({ width: w, height: h });
    for (let i = 0, p = 0; p < w * h; p++, i += 4) {
      if (perPx[p]) { out.data[i] = 255; out.data[i + 1] = out.data[i + 2] = Math.max(0, 255 - perPx[p] * 32); }
      else { const g = (da[i] * 0.3 + da[i + 1] * 0.59 + da[i + 2] * 0.11) / 4; out.data[i] = out.data[i + 1] = out.data[i + 2] = g; }
      out.data[i + 3] = 255;
    }
    const mp = path.join(opt.map, name.replace(/\.png$/i, '') + '_diff.png');
    fs.writeFileSync(mp, PNG.sync.write(out));
  }
}
for (const f of onlyA) console.log(`${f}: 只在 ${A}`);
for (const f of onlyB) console.log(`${f}: 只在 ${B}`);
console.log(`[pxdiff] ${pairs.length} 对：${nSame} 相同，${nDiff} 不同，${nSize} 尺寸不同；缺对 ${onlyA.length + onlyB.length}${opt.tol ? `（容差 ${opt.tol}）` : ''}`);
process.exit(nDiff || nSize || onlyA.length || onlyB.length ? 1 : 0);
