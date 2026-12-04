// 匾额与对联：canvas 图集里逐块写字（金字蓝地 / 金字黑地；横匾自右向左横书，对联 / 竖匾自上而下竖书），
// 横匾四周斗形边框；对联是贴柱的弧形抱柱联（无斗框，金线边）。
// 第 6 轮（圆明园）：边框改为斗匾式——四条斜面边板（外沿凸出、内沿退向匾心），正面贴图集底部的纹带：
//   蓝地匾（殿宇正匾）：云龙纹带（贴金行龙、火珠、如意云，蓝地）
//   黑地匾（配殿、书屋）：回纹带（贴金回纹，朱地）
// 纹样与字一样按金色检测做金属度，并由金色遮罩的屏幕导数做浮雕法线（约 4 mm 起伏）。
// 每块匾的文字不同 → 不做实例化，所有匾合并成两块网格（匾心 + 纹板、边框侧面），共 2 个 draw call。
// 大观园第 2 轮（props）：
//   · 竖写：slot.vertical = true，或 size 高 > 宽 时自动竖写；图集格可横跨 1–4 列（长联用长格，字不挤）。
//   · 对联：slot.kind = 'couplet'，{ pos: 柱轴上对联中心, facing, size: [宽(弧弦), 高], wrapR: 柱半径, text, style }；
//     wrapR 缺省时做平板对联（贴墙 / 贴方柱）。文字里的标点自动去掉（逗号处留半字空）。
//   · 第 3 轮：style 'pearl' = 黑漆嵌蚌（螺钿）：黑漆地，字为乳白带虹彩的蚌片拼嵌（片与片之间细缝），
//     平嵌无浮雕；侧沿黑漆不贴金。依据第三十八回藕香榭"柱上挂的黑漆嵌蚌的对子"。
//   · 石刻：slot.kind = 'stone' 不在这里画，见 buildStoneInscriptions（阴刻填朱，透明贴花，1 个 draw call）。
//   const P = buildPlaques(slots)  → { group, count, tris, texts }
//   const T = buildStoneInscriptions(slots) → { group, count, tris }
import * as THREE from 'three';
import { proceduralMaterial, cached } from '../core/materials.js';
import { PB, M } from './geo.js';
import { paint, C } from './mats.js';
import { headingToRotY } from '../world/layout.js';

const FONT = '"Kaiti SC", "STKaiti", "KaiTi", "BiauKai", "Kai", "Songti SC", "STSong", "SimSun", "Noto Serif CJK SC", serif';

// 无名或不宜写字的建筑（东路0正房、西值房……）改用园居常见的匾名
const POOL = ['澹怀堂', '涵德书屋', '静鉴', '春雨轩', '清晖', '含韵', '翠交', '知不足', '韵松轩', '恬澹', '怡然', '养素书屋',
  '澄怀', '观妙', '德馨', '清华', '福寿', '延春', '含清', '听雨', '自得', '蔚藻', '凝晖', '涵秋', '鉴远', '敬胜斋', '虚明',
  '洞天深处', '天光云影', '长春', '静香', '惠风'];

export function plaqueText(s, i) {
  if (isVertical(s) && s.text) return String(s.text);
  let t = s.text || s.name || s.building || '';
  t = String(t).replace(/(东|西|南|北)?(正殿|正房|配殿)$/, (m0) => (m0.length === String(t).length ? m0 : ''));
  const bad = !t || /\d|值房|朝房|厢|hall|plaque|[A-Za-z]/.test(t) || t.length > 5;
  return bad ? POOL[(i * 7 + 3) % POOL.length] : t;
}

/** 竖写：对联、显式 vertical，或 size 高 > 宽 */
export function isVertical(s) { return s.kind === 'couplet' || !!s.vertical || (Array.isArray(s.size) && s.size[1] > s.size[0] * 1.05); }

/** 图集：每格 512×160（约 3.2:1），2048×2048 → 4 列 × 12 行 = 48 格 */
const CW = 512, CH = 160, COLS = 4, ROWS = 12, AS = 2048;
// 图集底部（字格以下的 128 px）放两条边框纹带：每条 2048 × 64
const BH = 64, BAND_DRAGON = ROWS * CH, BAND_FRET = ROWS * CH + BH;

/**
 * 螺钿字：在离屏小画布上写字（乳白底 + 粉 / 绿 / 蓝的虹彩斑 + 蚌片拼缝），再贴回图集。
 * ctx 已平移到字心、并按需缩放 / 旋转；F = 字号（与调用处 fillText 的字号相同）。
 */
let _pearlCv = null;
function pearlGlyph(ctx, ch, F, seed) {
  const N = 192;
  const cv = (_pearlCv ||= document.createElement('canvas'));
  cv.width = N; cv.height = N;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, N, N);
  c.font = `bold ${Math.round(N * 0.82)}px ${FONT}`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const g = c.createLinearGradient(0, 0, N, N);
  g.addColorStop(0, '#efeae0'); g.addColorStop(0.3, '#e3ecec'); g.addColorStop(0.55, '#f0e2e6');
  g.addColorStop(0.8, '#e5eedf'); g.addColorStop(1, '#ebe6dc');
  c.fillStyle = g;
  c.fillText(ch, N / 2, N / 2);
  c.globalCompositeOperation = 'source-atop';
  let h = (seed * 7919 + 17) % 233280;
  const rnd = () => { h = (h * 9301 + 49297) % 233280; return h / 233280; };
  // 虹彩斑：不同蚌片的底色略异
  const tints = ['rgba(246,196,214,0.45)', 'rgba(190,236,214,0.45)', 'rgba(196,214,246,0.5)', 'rgba(250,240,205,0.4)'];
  for (let i = 0; i < 14; i++) {
    c.fillStyle = tints[i % tints.length];
    c.beginPath();
    c.ellipse(rnd() * N, rnd() * N, 10 + rnd() * 26, 6 + rnd() * 16, rnd() * 3.14, 0, Math.PI * 2);
    c.fill();
  }
  // 蚌片拼缝：几道折线
  c.strokeStyle = 'rgba(30,26,22,0.55)'; c.lineWidth = 1.6;
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    let x = rnd() * N, y = rnd() * N;
    c.moveTo(x, y);
    for (let k = 0; k < 3; k++) { x += (rnd() - 0.5) * 70; y += (rnd() - 0.5) * 70; c.lineTo(x, y); }
    c.stroke();
  }
  c.globalCompositeOperation = 'source-over';
  // 嵌口：字外一圈极细的暗缝（平嵌，无投影）
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillText(ch, 0.8, 1.0);
  ctx.drawImage(cv, -F * (N / 2) / (N * 0.82), -F * (N / 2) / (N * 0.82), F / 0.82, F / 0.82);
}

function drawCell(ctx, x0, y0, text, style, seed) {
  const blue = style === 'blue';
  // 地：蓝（青金）或黑漆，带细微刷纹
  const g = ctx.createLinearGradient(x0, y0, x0, y0 + CH);
  if (blue) { g.addColorStop(0, '#152c5e'); g.addColorStop(1, '#0f2350'); } else if (style === 'pearl') { g.addColorStop(0, '#0e0c0b'); g.addColorStop(1, '#080706'); } else { g.addColorStop(0, '#1a1714'); g.addColorStop(1, '#100e0c'); }
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, CW, CH);
  let h = seed * 9301 + 49297;
  const rnd = () => { h = (h * 9301 + 49297) % 233280; return h / 233280; };
  ctx.globalAlpha = 0.06;
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = rnd() < 0.5 ? '#000' : '#fff';
    ctx.fillRect(x0 + rnd() * CW, y0 + rnd() * CH, 20 + rnd() * 120, 1);
  }
  ctx.globalAlpha = 1;
  // 字：自右向左，楷书，金色带立体感（阴影 + 高光）
  const chars = [...text].reverse();
  const n = chars.length;
  const pad = CH * 0.06;
  const cell = Math.min((CW - pad * 2) / n, CH * 0.95);
  const fs = Math.floor(Math.min(cell * 0.94, CH * 0.8)); // r5：字放大（原 0.86 / 0.74），4K 近看字占匾心约七成高
  ctx.font = `bold ${fs}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const total = cell * n;
  const xs = x0 + (CW - total) / 2 + cell / 2;
  for (let i = 0; i < n; i++) {
    const cx = xs + i * cell, cy = y0 + CH / 2 + fs * 0.03;
    if (style === 'pearl') { ctx.save(); ctx.translate(cx, cy); pearlGlyph(ctx, chars[i], fs, seed * 31 + i); ctx.restore(); continue; }
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(chars[i], cx + 2.5, cy + 3);
    const gg = ctx.createLinearGradient(cx, cy - fs / 2, cx, cy + fs / 2);
    gg.addColorStop(0, '#f6dd92'); gg.addColorStop(0.45, '#e0b45a'); gg.addColorStop(1, '#a8772c');
    ctx.fillStyle = gg;
    ctx.fillText(chars[i], cx, cy);
  }
}

/**
 * 竖写格：图集里横放一条 cw × CH 的格，字沿格长（canvas +x）自左向右 = 板面自上而下排；每个字旋转 -90°，
 * 贴到板上时（UV 旋转 90°）字是正的。len / wid = 板面长、宽（米），用来补偿非等比的 UV，字在板上是方的。
 */
function drawVCell(ctx, x0, y0, cw, text, style, seed, len, wid) {
  const blue = style === 'blue';
  const g = ctx.createLinearGradient(x0, y0, x0, y0 + CH);
  if (blue) { g.addColorStop(0, '#152c5e'); g.addColorStop(1, '#0f2350'); } else if (style === 'pearl') { g.addColorStop(0, '#0d0b0a'); g.addColorStop(1, '#070605'); } else { g.addColorStop(0, '#16130f'); g.addColorStop(1, '#0e0c0a'); }
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, cw, CH);
  let h = seed * 9301 + 49297;
  const rnd = () => { h = (h * 9301 + 49297) % 233280; return h / 233280; };
  ctx.globalAlpha = 0.06;
  for (let i = 0; i < 70; i++) { ctx.fillStyle = rnd() < 0.5 ? '#000' : '#fff'; ctx.fillRect(x0 + rnd() * cw, y0 + rnd() * CH, 30 + rnd() * 160, 1); }
  ctx.globalAlpha = 1;
  // 金线边（四周一圈细线）
  const gold = style === 'pearl' ? 'rgba(214,210,200,0.75)' : goldGrad(ctx, y0, y0 + CH);   // 嵌蚌联：边线也是蚌片细线
  ctx.strokeStyle = gold; ctx.lineWidth = style === 'pearl' ? 3 : 5;
  ctx.strokeRect(x0 + 7, y0 + 7, cw - 14, CH - 14);
  // 字：标点处留半字空
  const toks = [];
  for (const ch of [...text]) { if (/[，,。；;、：:\s／/]/.test(ch)) { if (toks.length) toks[toks.length - 1].gap = true; } else toks.push({ ch, gap: false }); }
  const n = toks.length;
  if (!n) return;
  const units = n + toks.filter((t, i) => t.gap && i < n - 1).length * 0.5;
  const pxL = cw / len, pxW = CH / wid;               // 每米像素：沿板长 / 沿板宽
  const padL = 0.06 * len;
  const step = Math.min((len - padL * 2) / units, wid * 1.25);   // 每字占的板长（米）
  const gsz = Math.min(step * 0.86, wid * 0.74);                  // 字的大小（米）
  const F = 100;
  ctx.font = `bold ${F}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const total = step * units;
  let s0 = (len - total) / 2 + step / 2;
  for (let i = 0; i < n; i++) {
    const cx = x0 + s0 * pxL, cy = y0 + CH / 2;
    s0 += step * (toks[i].gap ? 1.5 : 1);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 2);
    // 旋转后：字的 x（右）→ 板宽方向（canvas -y），字的 y（下）→ 板长方向（canvas +x）
    ctx.scale((gsz * pxW) / F, (gsz * pxL) / F);
    if (style === 'pearl') { pearlGlyph(ctx, toks[i].ch, F, seed * 31 + i); ctx.restore(); continue; }
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(toks[i].ch, 2.5, 3);
    const gg = ctx.createLinearGradient(0, -F / 2, 0, F / 2);
    gg.addColorStop(0, '#f6dd92'); gg.addColorStop(0.45, '#e0b45a'); gg.addColorStop(1, '#a8772c');
    ctx.fillStyle = gg;
    ctx.fillText(toks[i].ch, 0, 0);
    ctx.restore();
  }
}

/** 金色描边 / 填充（与字同一套金色渐变） */
function goldGrad(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#f2d184'); g.addColorStop(0.5, '#d6a64e'); g.addColorStop(1, '#9c6c28');
  return g;
}

/** 如意云：两个相切的卷涡 + 一条云尾 */
function cloud(ctx, x, y, r, dir = 1) {
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI * 0.1, Math.PI * 1.9);
  ctx.moveTo(x + r * 1.9, y);
  ctx.arc(x + r * 1.15, y - r * 0.1, r * 0.75, 0, Math.PI * 1.8);
  ctx.moveTo(x - r, y + r * 0.35);
  ctx.quadraticCurveTo(x - r * 2.2 * dir, y + r * 1.1, x - r * 3.4 * dir, y + r * 0.4);
  ctx.stroke();
}

/**
 * 云龙纹带（蓝地贴金）：行龙一条接一条，龙身为起伏的粗曲线（鳞片用暗线点出），每段一首一火珠，
 * 空处补如意云；上下两道贴金线脚。周期 PER px，整条 2048 px。
 */
function drawDragonBand(ctx, y0) {
  const H = BH, PER = 288;
  const g = ctx.createLinearGradient(0, y0, 0, y0 + H);
  g.addColorStop(0, '#13285a'); g.addColorStop(1, '#0d1d46');
  ctx.fillStyle = g; ctx.fillRect(0, y0, AS, H);
  const gold = goldGrad(ctx, y0, y0 + H);
  // 线脚
  ctx.fillStyle = gold;
  ctx.fillRect(0, y0, AS, 6); ctx.fillRect(0, y0 + H - 6, AS, 6);
  ctx.fillStyle = 'rgba(60,35,10,0.8)';
  ctx.fillRect(0, y0 + 6, AS, 1.5); ctx.fillRect(0, y0 + H - 7.5, AS, 1.5);
  const mid = y0 + H / 2, A = H * 0.12;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let x0 = 0; x0 < AS; x0 += PER) {
    const yb = (x) => mid + A * Math.sin(((x - x0) / PER) * Math.PI * 3);
    // 云（先画，龙身压在上面）
    ctx.strokeStyle = gold; ctx.lineWidth = 3.4;
    cloud(ctx, x0 + PER * 0.2, y0 + 15, 5, 1);
    cloud(ctx, x0 + PER * 0.52, y0 + H - 15, 5, -1);
    cloud(ctx, x0 + PER * 0.36, y0 + 14, 4, -1);
    cloud(ctx, x0 + PER * 0.86, y0 + H - 15, 4.5, 1);
    // 龙身：粗金线 + 腹甲暗线 + 鳞点
    const xa = x0 + PER * 0.04, xb = x0 + PER * 0.72;
    ctx.beginPath();
    for (let x = xa; x <= xb; x += 3) { const w = x === xa ? 'moveTo' : 'lineTo'; ctx[w](x, yb(x)); }
    ctx.strokeStyle = gold; ctx.lineWidth = 14; ctx.stroke();
    ctx.strokeStyle = 'rgba(70,40,10,0.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = xa; x <= xb; x += 3) { const w = x === xa ? 'moveTo' : 'lineTo'; ctx[w](x, yb(x) + 3.6); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(80,45,12,0.55)';
    for (let x = xa + 4; x < xb - 6; x += 5) ctx.fillRect(x, yb(x) - 3.5 + ((x / 5) % 2) * 2.5, 2, 2);
    // 背鳍：短刺
    ctx.strokeStyle = gold; ctx.lineWidth = 1.8;
    for (let x = xa + 8; x < xb - 10; x += 9) { const y = yb(x); ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x - 3, y - 11); ctx.stroke(); }
    // 四足：自身向外伸、三爪
    ctx.lineWidth = 3.6;
    for (const [f, s] of [[0.14, 1], [0.3, -1], [0.48, 1], [0.62, -1]]) {
      const x = x0 + PER * f, y = yb(x), ex = x + 7, ey = y + s * 14;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 3, y + s * 7, ex, ey); ctx.stroke();
      for (const a of [-0.7, 0, 0.7]) { ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + 4 * Math.cos(a), ey + s * 3 + 3 * Math.sin(a)); ctx.stroke(); }
    }
    // 尾：分叉火焰尾
    ctx.lineWidth = 2;
    for (const d of [-5, 0, 5]) { ctx.beginPath(); ctx.moveTo(xa, yb(xa)); ctx.quadraticCurveTo(xa - 6, yb(xa) + d, xa - 10, yb(xa) + d * 1.6 - 3); ctx.stroke(); }
    // 龙首：头、吻、角、须
    const hx = xb + 7, hy = yb(xb) - 1;
    ctx.fillStyle = gold;
    ctx.beginPath(); ctx.ellipse(hx, hy, 10.5, 8, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx + 10, hy + 1.5, 7, 4.6, 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(hx - 2, hy - 5); ctx.quadraticCurveTo(hx - 8, hy - 14, hx - 15, hy - 15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx + 2, hy - 5); ctx.quadraticCurveTo(hx - 2, hy - 15, hx - 8, hy - 18); ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(hx + 12, hy + 3); ctx.quadraticCurveTo(hx + 18, hy + 8, hx + 14, hy + 14); ctx.stroke();
    ctx.fillStyle = '#2a1606';
    ctx.beginPath(); ctx.arc(hx + 2, hy - 1.5, 1.4, 0, Math.PI * 2); ctx.fill();
    // 火珠：朱红珠 + 金焰
    const px = x0 + PER * 0.94, py = mid - 2;
    ctx.strokeStyle = gold; ctx.lineWidth = 1.6;
    for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.42; ctx.beginPath(); ctx.moveTo(px + Math.cos(a) * 6, py + Math.sin(a) * 6); ctx.quadraticCurveTo(px + Math.cos(a + 0.3) * 10, py + Math.sin(a + 0.3) * 10, px + Math.cos(a) * 13, py + Math.sin(a) * 13); ctx.stroke(); }
    ctx.fillStyle = '#b8401c';
    ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = gold; ctx.lineWidth = 1.4; ctx.stroke();
  }
}

/** 回纹带（朱地贴金）：连续方折回纹，上下线脚 */
function drawFretBand(ctx, y0) {
  const H = BH;
  ctx.fillStyle = '#4a1209'; ctx.fillRect(0, y0, AS, H);
  const gold = goldGrad(ctx, y0, y0 + H);
  ctx.fillStyle = gold;
  ctx.fillRect(0, y0, AS, 6); ctx.fillRect(0, y0 + H - 6, AS, 6);
  ctx.strokeStyle = gold; ctx.lineWidth = 4; ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
  const u = H - 22, t = y0 + 11;
  for (let x = 4; x < AS; x += u + 6) {
    // 一个回字单元：外框三边 + 内螺旋
    ctx.beginPath();
    ctx.moveTo(x, t + u); ctx.lineTo(x, t); ctx.lineTo(x + u, t); ctx.lineTo(x + u, t + u); ctx.lineTo(x + u * 0.3, t + u);
    ctx.lineTo(x + u * 0.3, t + u * 0.3); ctx.lineTo(x + u * 0.7, t + u * 0.3); ctx.lineTo(x + u * 0.7, t + u * 0.68);
    ctx.moveTo(x + u, t + u); ctx.lineTo(x + u + 6, t + u);
    ctx.stroke();
  }
}

function fieldMaterial(tex) {
  return proceduralMaterial({
    name: 'props-plaque-field',
    params: { color: 0xffffff, map: tex, roughness: 0.45, metalness: 0 },
    // 螺钿（style 'pearl'）：乳白字面（线性 min(rgb) > 0.45，金字、色地都到不了）——随视角泛粉绿蓝虹彩、更光滑
    color: /* glsl */ `
      diffuseColor.a = 1.0;
      float pearl = smoothstep(0.42, 0.6, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
      if (pearl > 0.0) {
        float ndv = clamp(dot(cgN, cgV), 0.0, 1.0);
        float ph = ndv * 3.2 + cgVnoise3(cgP * 37.0) * 1.6;
        vec3 irid = 0.86 + 0.16 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + ph));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * irid, pearl);
      }
    `,
    roughness: /* glsl */ `
      float gold = smoothstep(0.08, 0.2, diffuseColor.r - diffuseColor.b);
      float pearlR = smoothstep(0.42, 0.6, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
      roughnessFactor = mix(mix(0.38, 0.32, gold), 0.2, pearlR);
    `,
    metalness: /* glsl */ `
      float goldM = smoothstep(0.08, 0.2, diffuseColor.r - diffuseColor.b);
      metalnessFactor = goldM;
    `,
    // 浮雕：金色遮罩当作高度（字、龙纹凸起约 4 mm），用屏幕导数求表面梯度（Mikkelsen 导数凹凸）
    normal: /* glsl */ `
      float hgt = smoothstep(0.08, 0.2, diffuseColor.r - diffuseColor.b) * 0.004;
      vec3 dpx = dFdx(cgP), dpy = dFdy(cgP);
      vec3 r1 = cross(dpy, cgN), r2 = cross(cgN, dpx);
      float det = dot(dpx, r1);
      vec3 sg = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
      cgBump = -sg / max(abs(det), 1e-8);
      cgBump = clamp(cgBump, vec3(-0.8), vec3(0.8));
    `,
    ao: /* glsl */ `cgAO = 1.0 + 0.5 * metalnessFactor;`,
  });
}

/**
 * slots: [{pos, facing, size:[w,h]|number, text, style?, vertical?, kind?('couplet'), wrapR?}]；返回 { group, count, tris, texts }
 * 横匾 / 竖匾：匾背面贴在 slot.pos 处（arch-cn 的匾板前表面），向 facing 方向凸出 ~0.1 m。
 * 对联（kind 'couplet'）：slot.pos = 柱轴上的对联中心；wrapR = 柱半径时贴柱成弧（抱柱联），否则平板贴在 pos 处。
 * kind 'stone' 的挂点跳过（见 buildStoneInscriptions）。
 */
export function buildPlaques(slots) {
  const group = new THREE.Group();
  group.name = 'props-plaques';
  slots = slots.filter((s) => s.kind !== 'stone');
  if (!slots.length) return { group, count: 0, tris: 0, texts: [] };
  const canvas = document.createElement('canvas');
  canvas.width = AS; canvas.height = AS;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101010'; ctx.fillRect(0, 0, AS, AS);
  drawDragonBand(ctx, BAND_DRAGON);
  drawFretBand(ctx, BAND_FRET);
  const cells = new Map();
  const texts = [];
  // 图集分配：横匾占 1 格；竖写按板面长宽比占 1–4 格（同一行内连续）
  let cur = 0;
  const alloc = (span) => {
    let r = Math.floor(cur / COLS), c = cur % COLS;
    if (c + span > COLS) { r++; c = 0; }
    if (r >= ROWS) return null;
    cur = r * COLS + c + span;
    return { x: c * CW, y: r * CH, w: span * CW };
  };
  const list = slots.slice(0, COLS * ROWS * 3);
  const F = new PB(), Fr = new PB();
  let count = 0;
  list.forEach((s, i) => {
    const text = plaqueText(s, i);
    texts.push(text);
    const vert = isVertical(s);
    const style = (s.style) || (/顾恩思义|天仙宝境|省亲别墅|大观楼|缀锦阁|含芳阁|大观园/.test(text) ? 'blue' : (i % 3 === 1 ? 'black' : 'blue'));
    let w, h;
    if (Array.isArray(s.size)) { w = s.size[0]; h = s.size[1]; } else { w = Math.max(0.8, s.size || 1.6); h = vert ? w * 3.5 : w * 0.36; }
    const n = [...text].length;
    // 横匾字多时加宽一点
    if (!vert && n >= 4 && w / h < 3.0) w = h * 3.0;
    const couplet = s.kind === 'couplet';
    const fw = couplet ? 0 : style === 'blue' ? Math.min(0.17 * Math.min(w, h) + 0.02, 0.26) : Math.min(0.13 * Math.min(w, h) + 0.02, 0.18);
    // 匾心（字面）尺寸：竖写时 len = 板长（高）、wid = 板宽
    const len = vert ? h - fw * 2 : w - fw * 2, wid = vert ? w - fw * 2 : h - fw * 2;
    const span = vert ? Math.max(1, Math.min(COLS, Math.round((len / wid) * CH / CW))) : 1;
    const key = text + '|' + style + '|' + (vert ? `v${span}|${(len / wid).toFixed(1)}` : 'h');
    let cell = cells.get(key);
    if (!cell) {
      cell = alloc(span);
      if (cell) {
        cells.set(key, cell);
        if (vert) drawVCell(ctx, cell.x, cell.y, cell.w, text, style, cells.size, len, wid);
        else drawCell(ctx, cell.x, cell.y, text, style, cells.size);
      } else cell = { x: 0, y: 0, w: CW };
    }
    const u0 = cell.x / AS, u1 = (cell.x + cell.w) / AS, v1 = 1 - cell.y / AS, v0 = v1 - CH / AS;
    // 匾心四角 UV（BL, BR, TR, TL）：横写直接贴；竖写旋转 90°（板上 = 格左，板右 = 格上）
    const fieldUV = vert ? [[u1, v0], [u1, v1], [u0, v1], [u0, v0]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    const rotY = headingToRotY(s.facing ?? 180);
    const m = M(s.pos[0], s.pos[1], s.pos[2], rotY);
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const W3 = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m).toArray();
    // 局部四边形（逆时针，从正面看）→ 世界；法线按面算
    const quadL = (B, q, uv) => {
      const [a, b, , d] = q.map((v) => new THREE.Vector3(...v));
      const nrm = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize().applyMatrix3(nm).normalize().toArray();
      const base = B.n;
      B.quad(...q.map((v) => W3(...v)), nrm);
      if (uv) for (let k = 0; k < 4; k++) { B.U[(base + k) * 2] = uv[k][0]; B.U[(base + k) * 2 + 1] = uv[k][1]; }
    };
    count++;
    if (couplet) {
      // ---------------- 对联：抱柱弧板（wrapR）或平板，厚 1.5 cm，侧边贴金
      const oh = h / 2;
      const R = s.wrapR;
      if (style === 'pearl') Fr.set({ col: C.black, z: 0.25, w: 0, ao: 1, cav: 0, edge: 0.5 });   // 黑漆侧沿
      else Fr.set({ col: [0.8, 0.52, 0.17], z: 0.32, w: 1, ao: 1, cav: 0, edge: 0.5 });
      if (R) {
        const rr = R + 0.015, half = Math.asin(Math.min(0.97, w / 2 / rr));
        const K = 6;
        const P = (a, y, r = rr) => [Math.sin(a) * r, y, Math.cos(a) * r];
        for (let k = 0; k < K; k++) {
          const a0 = -half + (2 * half * k) / K, a1 = -half + (2 * half * (k + 1)) / K;
          const t0 = k / K, t1 = (k + 1) / K;
          // 板面上 s ∈ [0,1] 自左向右：UV 按竖写的旋转映射插值
          const lerpUV = (sv, tv) => [u1 + (u0 - u1) * tv, v0 + (v1 - v0) * sv];
          quadL(F, [P(a0, -oh), P(a1, -oh), P(a1, oh), P(a0, oh)], [lerpUV(t0, 0), lerpUV(t1, 0), lerpUV(t1, 1), lerpUV(t0, 1)]);
          // 上下沿
          quadL(Fr, [P(a0, oh), P(a1, oh), P(a1, oh, R), P(a0, oh, R)]);
          quadL(Fr, [P(a1, -oh), P(a0, -oh), P(a0, -oh, R), P(a1, -oh, R)]);
        }
        // 左右侧边
        quadL(Fr, [P(-half, -oh, R), P(-half, -oh), P(-half, oh), P(-half, oh, R)]);
        quadL(Fr, [P(half, -oh), P(half, -oh, R), P(half, oh, R), P(half, oh)]);
      } else {
        const ow = w / 2, zF = 0.02;
        quadL(F, [[-ow, -oh, zF], [ow, -oh, zF], [ow, oh, zF], [-ow, oh, zF]], fieldUV);
        quadL(Fr, [[-ow, oh, zF], [ow, oh, zF], [ow, oh, 0], [-ow, oh, 0]]);
        quadL(Fr, [[ow, -oh, zF], [-ow, -oh, zF], [-ow, -oh, 0], [ow, -oh, 0]]);
        quadL(Fr, [[ow, oh, zF], [ow, -oh, zF], [ow, -oh, 0], [ow, oh, 0]]);
        quadL(Fr, [[-ow, -oh, zF], [-ow, oh, zF], [-ow, oh, 0], [-ow, -oh, 0]]);
      }
      return;
    }
    const dragon = style === 'blue';
    // 斗形：外沿在 zO（最凸），内沿退到 zI，匾心在 zF
    const zO = 0.11, zI = 0.075, zF = 0.06;
    const ow = w / 2, oh = h / 2, iw0 = ow - fw, ih0 = oh - fw;
    // 外框侧面（贴金，Fr）：四周一圈从背板到外沿
    Fr.set({ col: [0.8, 0.52, 0.17], z: 0.32, w: 1, ao: 1, cav: 0, edge: 0.5 });
    quadL(Fr, [[-ow, oh, zO], [ow, oh, zO], [ow, oh, 0], [-ow, oh, 0]]);       // 顶
    quadL(Fr, [[ow, -oh, zO], [-ow, -oh, zO], [-ow, -oh, 0], [ow, -oh, 0]]);   // 底
    quadL(Fr, [[ow, oh, zO], [ow, -oh, zO], [ow, -oh, 0], [ow, oh, 0]]);       // 右
    quadL(Fr, [[-ow, -oh, zO], [-ow, oh, zO], [-ow, oh, 0], [-ow, -oh, 0]]);   // 左
    // 内沿立面（边板内沿到匾心的一圈贴金线脚）
    quadL(Fr, [[-iw0, -ih0, zI], [iw0, -ih0, zI], [iw0, -ih0, zF], [-iw0, -ih0, zF]]);
    quadL(Fr, [[iw0, ih0, zI], [-iw0, ih0, zI], [-iw0, ih0, zF], [iw0, ih0, zF]]);
    quadL(Fr, [[-iw0, ih0, zI], [-iw0, -ih0, zI], [-iw0, -ih0, zF], [-iw0, ih0, zF]]);
    quadL(Fr, [[iw0, -ih0, zI], [iw0, ih0, zI], [iw0, ih0, zF], [iw0, -ih0, zF]]);
    // 背板（挡住后面的 arch-cn 匾）
    Fr.set({ col: C.darkWood, z: 0.7, w: 0, ao: 0.6 });
    Fr.box(w, h, 0.02, m.clone().multiply(M(0, 0, 0.005)));
    // 四条斜面边板（F，贴纹带）：v 外沿 → 内沿；u 沿板长按纹带的长宽比展开（纹样不拉伸）
    const band = dragon ? BAND_DRAGON : BAND_FRET;
    const bvO = 1 - band / AS, bvI = 1 - (band + BH) / AS;   // 纹带上沿（外沿）/ 下沿（内沿）
    const r = (x) => (x / fw) * (BH / AS);
    // o0 → i0 → i1 → o1（逆时针）；flip：底板的纹样转正（外沿取纹带下沿、u 反向）
    const board = (o0, i0, i1, o1, L, k, flip = false) => {
      let spanU = r(L);
      const sc = spanU > 0.98 ? 0.98 / spanU : 1;
      spanU *= sc;
      const uA = ((i * 0.29 + k * 0.23) % 1) * (1 - spanU);
      const ui = r(fw) * sc;
      let us = [uA, uA + ui, uA + spanU - ui, uA + spanU];
      if (flip) us = us.map((u) => 2 * uA + spanU - u);
      const vO = flip ? bvI : bvO, vI = flip ? bvO : bvI;
      quadL(F, [o0, i0, i1, o1], [[us[0], vO], [us[1], vI], [us[2], vI], [us[3], vO]]);
    };
    board([-ow, oh, zO], [-iw0, ih0, zI], [iw0, ih0, zI], [ow, oh, zO], w, 0);
    board([ow, oh, zO], [iw0, ih0, zI], [iw0, -ih0, zI], [ow, -oh, zO], h, 1);
    board([ow, -oh, zO], [iw0, -ih0, zI], [-iw0, -ih0, zI], [-ow, -oh, zO], w, 2, true);
    board([-ow, -oh, zO], [-iw0, -ih0, zI], [-iw0, ih0, zI], [-ow, oh, zO], h, 3);
    // 匾心：图集中的一格
    quadL(F, [[-iw0, -ih0, zF], [iw0, -ih0, zF], [iw0, ih0, zF], [-iw0, ih0, zF]], fieldUV);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const fieldMat = cached('props-plaque-field', () => fieldMaterial(tex));
  const mf = new THREE.Mesh(F.build(), fieldMat);
  mf.name = 'props-plaque-field';
  const mr = new THREE.Mesh(Fr.build(), paint());
  mr.name = 'props-plaque-frame';
  for (const o of [mf, mr]) { o.castShadow = true; o.receiveShadow = true; group.add(o); }
  return { group, count, tris: F.tris + Fr.tris, texts, canvas };
}

// ------------------------------------------------------------------ 石刻（阴刻填朱）
// 第十七回："贾政……见白石崚嶒……上面苔藓成斑，藤萝掩映"；"宝玉道：'……莫若直书"曲径通幽处"这旧句在上，倒还大方气派。'"
// 后元妃省亲时此处题"曲径通幽"（ART_BIBLE）。做法：透明贴花（alphaTest），字口内为朱色，
// 字口上沿与左沿一圈暗影（阴刻的槽壁背光，日光自上方来），字口粗糙度略高于石面。
const SW = 1024, SH = 512;
function stoneMaterial(tex) {
  return proceduralMaterial({
    name: 'props-stone-inscription',
    params: { color: 0xffffff, map: tex, roughness: 0.85, metalness: 0, transparent: false, alphaTest: 0.5 },
    color: /* glsl */ `
      if (diffuseColor.a < 0.5) discard;
      diffuseColor.a = 1.0;
    `,
  });
}

/**
 * 石面刻字：slots 里 kind === 'stone' 的挂点。pos = 石面上的字面中心（facing 朝外），size = [宽, 高]。
 * 横写自右向左；高 > 宽时竖写。贴花离石面 6 mm（polygonOffset 防闪烁）。
 */
export function buildStoneInscriptions(slots) {
  const group = new THREE.Group();
  group.name = 'props-stone-inscriptions';
  const list = slots.filter((s) => s.kind === 'stone');
  if (!list.length) return { group, count: 0, tris: 0 };
  const rows = list.length;
  const canvas = document.createElement('canvas');
  canvas.width = SW; canvas.height = SH * rows;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, SW, SH * rows);
  const B = new PB();
  list.forEach((s, i) => {
    const [w, h] = Array.isArray(s.size) ? s.size : [s.size || 2, (s.size || 2) * 0.5];
    const text = String(s.text || '');
    const chars = [...text];
    const vert = h > w * 1.05;
    const n = chars.length || 1;
    const y0 = i * SH;
    // 每米像素（横、竖可能不等）
    const px = SW / w, py = SH / h;
    const step = vert ? (h * 0.88) / n : (w * 0.9) / n;
    const g = Math.min(step * 0.94, (vert ? w : h) * 0.8);
    const F = 100;
    ctx.font = `${F}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 0; k < n; k++) {
      // 横写：自右向左；竖写：自上而下
      const cxm = vert ? w / 2 : w / 2 + (step * (n - 1)) / 2 - k * step;
      const cym = vert ? (h - step * n) / 2 + step * (k + 0.5) : h / 2;
      ctx.save();
      ctx.translate(cxm * px, y0 + cym * py);
      ctx.scale((g * px) / F, (g * py) / F);
      // 底：槽壁暗影（整字），再在右下错开处填朱：只覆盖字内 → 左上沿留一圈暗边
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgb(40,18,12)';
      ctx.fillText(chars[k], 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgb(172,50,30)';
      ctx.fillText(chars[k], 3.2, 4.0);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    const m = M(s.pos[0], s.pos[1], s.pos[2], headingToRotY(s.facing ?? 180));
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const W3 = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m).toArray();
    const va = 1 - (i + 1) / rows, vb = 1 - i / rows;
    // 字面网格：有 depth（石面深度网格）时逐点贴着石面（离面 1.2 cm），否则是一块平板
    const D = s.depth;
    const NX = D ? D.nx : 1, NY = D ? D.ny : 1;
    const zAt = (a, b) => (D ? D.z[b * (NX + 1) + a] + 0.012 : 0.006);
    const P = (a, b) => [-w / 2 + (w * a) / NX, -h / 2 + (h * b) / NY, zAt(a, b)];
    B.set({ col: [1, 1, 1], ao: 1 });
    for (let b = 0; b < NY; b++) for (let a = 0; a < NX; a++) {
      const q = [P(a, b), P(a + 1, b), P(a + 1, b + 1), P(a, b + 1)];
      const e1 = new THREE.Vector3(...q[2]).sub(new THREE.Vector3(...q[0])), e2 = new THREE.Vector3(...q[3]).sub(new THREE.Vector3(...q[1]));
      const n = new THREE.Vector3().crossVectors(new THREE.Vector3(...q[1]).sub(new THREE.Vector3(...q[3])), e1).normalize();
      if (n.z < 0) n.negate();
      void e2;
      const base = B.n;
      B.quad(...q.map((p) => W3(...p)), n.applyMatrix3(nm).normalize().toArray());
      const uv = [[a / NX, b / NY], [(a + 1) / NX, b / NY], [(a + 1) / NX, (b + 1) / NY], [a / NX, (b + 1) / NY]];
      for (let k = 0; k < 4; k++) { B.U[(base + k) * 2] = uv[k][0]; B.U[(base + k) * 2 + 1] = va + (vb - va) * uv[k][1]; }
    }
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = cached('props-stone-inscription', () => stoneMaterial(tex));
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;
  const mesh = new THREE.Mesh(B.build(), mat);
  mesh.name = 'props-stone-inscription';
  mesh.castShadow = false; mesh.receiveShadow = true;
  group.add(mesh);
  return { group, count: list.length, tris: B.tris };
}
