// 《红楼梦》通识课课件生成器：src/LNN.json → LNN-<标题>.pptx（pptxgenjs，13.33×7.5 英寸宽屏）
// 用法：node build.js            全部讲次
//       node build.js L03 L04    指定讲次
// 版式统一：深色"黛"底做封面、章节页、讨论页；白底做内容页；母题是胭脂色圆形"印章"（一个汉字）。
// 文字自动适配字号（不低于 14 pt），放不下时打印 [WARN]，由内容作者删字或拆页，不得忽略。
'use strict';
const fs = require('fs');
const path = require('path');
const pptxgen = require('pptxgenjs');

const ROOT = __dirname;
const ASSETS = path.join(ROOT, '..', 'assets');

// —— 配色（黛、胭脂、石绿、赭、墨）——
const COL = {
  dai: '1E2A2F',      // 黛：深色页底
  dai2: '2C3B41',     // 黛浅一级：深色页上的卡片
  rouge: 'A62C2B',    // 胭脂：印章、强调
  green: '3E6B5A',    // 石绿：次强调
  ochre: '9C7A4B',    // 赭：年代、编号
  ink: '222222',      // 墨：正文
  muted: '6B6B6B',    // 灰：注释、出处
  tint: 'F3F1ED',     // 卡片浅底
  line: 'D9D4CC',     // 细线
  white: 'FFFFFF',
  paper: 'EDE3CF',    // 深色页上的浅字
};
const FONT = 'Microsoft YaHei';   // 标题与正文
const KAI = 'KaiTi';              // 原文引文（楷体）
const W = 13.333, H = 7.5, MX = 0.6;

const warnings = [];
function warn(deck, idx, msg) { warnings.push(`[WARN] ${deck} 第 ${idx} 页：${msg}`); }

// —— 文字宽度估计：汉字与全角符号记 1 个字宽，ASCII 记 0.55 ——
function textWidth(s) {
  let w = 0;
  for (const ch of String(s)) w += ch.charCodeAt(0) < 0x2000 ? 0.55 : 1;
  return w;
}
// 估计一段文字在宽 wIn 英寸、字号 pt 时的行数
function lines(s, wIn, pt) {
  const perLine = Math.max(1, (wIn * 72) / pt - 0.6);
  return String(s).split('\n').reduce((n, seg) => n + Math.max(1, Math.ceil(textWidth(seg) / perLine)), 0);
}
// 给一组段落（[{text, pt缩放, indent}]）找出能放进框里的最大字号
function fitSize(paras, wIn, hIn, maxPt, minPt = 14, lineK = 1.32, gapK = 0.45) {
  for (let pt = maxPt; pt >= minPt; pt -= 1) {
    let h = 0;
    for (const p of paras) {
      const ppt = pt * (p.k || 1);
      h += lines(p.text, wIn - (p.indent || 0) - 0.15, ppt) * ppt * lineK / 72 + ppt * gapK / 72;
    }
    if (h <= hIn - 0.1) return { pt, ok: true };
  }
  return { pt: minPt, ok: false };
}

function img(p) {
  const f = path.join(ASSETS, p);
  if (!fs.existsSync(f)) throw new Error(`找不到图片 ${p}`);
  return f;
}

// 图片尺寸（只读 JPEG/PNG 头），用于 contain 排版
function imageSize(file) {
  const b = fs.readFileSync(file);
  if (b[0] === 0x89) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  return { w: 16, h: 9 };
}

// 印章：胭脂圆 + 一个白字
function seal(slide, ch, x, y, d, opts = {}) {
  slide.addShape('ellipse', { x, y, w: d, h: d, fill: { color: opts.fill || COL.rouge }, line: { color: opts.fill || COL.rouge }, objectName: `印章 ${ch}` });
  slide.addText(ch, { x, y, w: d, h: d, align: 'center', valign: 'middle', fontFace: FONT, fontSize: Math.round(d * 72 * 0.5), bold: true, color: COL.white, margin: 0, isTextBox: true });
}

// 带说明的图片：cover 裁切到框内；caption 在下方
function figure(slide, p, x, y, w, h, caption, dark = false) {
  slide.addImage({ path: img(p), x, y, w, h, sizing: { type: 'cover', w, h }, altText: caption || p, objectName: `图 ${path.basename(p)}` });
  if (caption) slide.addText(caption, { x, y: y + h + 0.06, w, h: 0.36, fontFace: FONT, fontSize: 11, color: dark ? COL.paper : COL.muted, margin: 0, isTextBox: true, valign: 'top' });
}

// 要点列表 → pptxgenjs 文本数组
function bulletRuns(items, pt, color) {
  const runs = [];
  items.forEach((it, i) => {
    const t = typeof it === 'string' ? it : it.t;
    const sub = typeof it === 'string' ? [] : (it.sub || []);
    const last = i === items.length - 1 && !sub.length;
    runs.push({ text: t, options: { bullet: { code: '25A0' }, fontSize: pt, color, paraSpaceAfter: Math.round(pt * 0.45), breakLine: !last } });
    sub.forEach((s, j) => runs.push({ text: s, options: { bullet: { code: '2013' }, indentLevel: 1, fontSize: Math.round(pt * 0.85), color: COL.muted, paraSpaceAfter: Math.round(pt * 0.35), breakLine: !(last || (i === items.length - 1 && j === sub.length - 1)) } }));
  });
  return runs;
}
function bulletParas(items) {
  const ps = [];
  for (const it of items) {
    ps.push({ text: typeof it === 'string' ? it : it.t, indent: 0.35 });
    if (typeof it !== 'string') for (const s of it.sub || []) ps.push({ text: s, k: 0.85, indent: 0.75 });
  }
  return ps;
}

function buildDeck(spec) {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE';
  pres.author = '《红楼梦》通识课';
  pres.title = `第${spec.cn}讲 ${spec.title}`;
  pres.subject = '《红楼梦》通识课';
  pres.theme = { headFontFace: FONT, bodyFontFace: FONT };
  const deckName = spec.id;
  const footer = `《红楼梦》通识课 · 第${spec.cn}讲 ${spec.title}`;

  pres.defineSlideMaster({
    title: 'CONTENT', background: { color: COL.white },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: MX, y: 0.38, w: W - 2 * MX, h: 0.8, fontFace: FONT, fontSize: 30, bold: true, color: COL.dai, align: 'left', valign: 'middle', margin: 0 }, text: '' } },
      { text: { text: footer, options: { x: MX, y: H - 0.42, w: 8, h: 0.3, fontFace: FONT, fontSize: 10, color: COL.muted, margin: 0 } } },
    ],
    slideNumber: { x: W - MX - 0.8, y: H - 0.42, w: 0.8, h: 0.3, fontFace: FONT, fontSize: 10, color: COL.muted, align: 'right' },
  });
  pres.defineSlideMaster({
    title: 'DARK', background: { color: COL.dai },
    slideNumber: { x: W - MX - 0.8, y: H - 0.42, w: 0.8, h: 0.3, fontFace: FONT, fontSize: 10, color: '8FA0A6', align: 'right' },
  });
  pres.defineSlideMaster({ title: 'BLANK', background: { color: COL.dai } });

  let section = '开篇';
  pres.addSection({ title: section });
  const TOP = 1.4, BOTTOM = H - 0.65;   // 内容页可用区域

  spec.slides.forEach((s, k) => {
    const idx = k + 1;
    if (s.type === 'section') { section = s.title; pres.addSection({ title: section }); }
    const content = (master = 'CONTENT') => {
      const sl = pres.addSlide({ masterName: master, sectionTitle: section });
      if (master === 'CONTENT') {
        sl.addText(s.title || '', { placeholder: 'title' });
        if (textWidth(s.title || '') > 26) warn(deckName, idx, `标题过长（${s.title}）`);
      }
      return sl;
    };
    let sl;
    switch (s.type) {
      case 'cover': {
        sl = pres.addSlide({ masterName: 'BLANK', sectionTitle: section });
        sl.addImage({ path: img(s.image), x: 0, y: 0, w: W, h: H, sizing: { type: 'cover', w: W, h: H }, altText: s.imageAlt || spec.title });
        sl.addShape('rect', { x: 0, y: 0, w: 7.7, h: H, fill: { color: COL.dai, transparency: 18 }, line: { color: COL.dai, transparency: 100 } });
        seal(sl, spec.cn.slice(-1), MX, 0.9, 0.95);
        sl.addText(`《红楼梦》通识课 · 第${spec.cn}讲`, { x: MX, y: 2.2, w: 6.4, h: 0.5, fontFace: FONT, fontSize: 18, color: COL.paper, margin: 0, isTextBox: true });
        let tf = fitSize([{ text: spec.title }], 6.6, 0.95, 44, 34, 1.2, 0);
        if (!tf.ok) tf = fitSize([{ text: spec.title }], 6.6, 1.9, 40, 30, 1.2, 0);
        sl.addText(spec.title, { x: MX, y: 2.8, w: 6.6, h: 1.9, fontFace: FONT, fontSize: tf.pt, bold: true, color: COL.white, margin: 0, valign: 'top', isTextBox: true });
        if (s.subtitle) sl.addText(s.subtitle, { x: MX, y: 4.8, w: 6.4, h: 1.2, fontFace: FONT, fontSize: 18, color: COL.paper, margin: 0, valign: 'top', isTextBox: true });
        if (s.caption) sl.addText(s.caption, { x: MX, y: H - 0.7, w: 6.4, h: 0.35, fontFace: FONT, fontSize: 11, color: 'B8C2C5', margin: 0, isTextBox: true });
        break;
      }
      case 'section': {
        sl = pres.addSlide({ masterName: 'DARK', sectionTitle: section });
        const right = s.image ? 6.2 : 0;
        if (s.image) sl.addImage({ path: img(s.image), x: W - right, y: 0, w: right, h: H, sizing: { type: 'cover', w: right, h: H }, altText: s.caption || s.title });
        seal(sl, s.seal || String(s.no || '').slice(-1) || '章', MX, 2.2, 1.1);
        sl.addText(s.title, { x: MX, y: 3.55, w: W - right - 2 * MX, h: 1.1, fontFace: FONT, fontSize: 36, bold: true, color: COL.white, margin: 0, valign: 'top', isTextBox: true });
        if (s.subtitle) sl.addText(s.subtitle, { x: MX, y: 4.7, w: W - right - 2 * MX, h: 1.4, fontFace: FONT, fontSize: 18, color: COL.paper, margin: 0, valign: 'top', isTextBox: true });
        if (s.caption && s.image) {
          const cw2 = Math.min(right - 0.4, textWidth(s.caption) * 11 / 72 + 0.4);
          sl.addShape('rect', { x: W - right + 0.2, y: H - 0.62, w: cw2, h: 0.36, fill: { color: COL.dai, transparency: 25 }, line: { color: COL.dai, transparency: 100 } });
          sl.addText(s.caption, { x: W - right + 0.35, y: H - 0.6, w: cw2 - 0.2, h: 0.32, fontFace: FONT, fontSize: 11, color: COL.white, margin: 0, valign: 'middle', isTextBox: true });
        }
        if (textWidth(s.title) * 36 / 72 > (W - right - 2 * MX) * 1.9) warn(deckName, idx, '章节标题过长');
        break;
      }
      case 'bullets': {
        sl = content();
        const hasImg = !!s.image;
        const tw = hasImg ? 6.3 : W - 2 * MX;
        const f = fitSize(bulletParas(s.bullets), tw, BOTTOM - TOP, hasImg ? 20 : 22);
        if (!f.ok) warn(deckName, idx, `要点放不下（${s.title}）`);
        sl.addText(bulletRuns(s.bullets, f.pt, COL.ink), { x: MX, y: TOP, w: tw, h: BOTTOM - TOP, fontFace: FONT, valign: 'top', margin: [0, 4, 0, 0], isTextBox: true });
        if (hasImg) {
          const iw = W - MX - (MX + tw + 0.4), ih = Math.min(iw * 9 / 16 * (s.imageTall ? 1.35 : 1), BOTTOM - TOP - 0.45);
          figure(sl, s.image, MX + tw + 0.4, TOP + 0.05, iw, ih, s.caption);
        }
        break;
      }
      case 'image': {
        sl = pres.addSlide({ masterName: 'BLANK', sectionTitle: section });
        const fit = s.fit === 'contain';
        if (fit) {
          const sz = imageSize(img(s.image)); const r = sz.w / sz.h;
          let iw = W, ih = W / r; if (ih > H) { ih = H; iw = H * r; }
          sl.addImage({ path: img(s.image), x: (W - iw) / 2, y: (H - ih) / 2, w: iw, h: ih, altText: s.caption || s.title });
        } else sl.addImage({ path: img(s.image), x: 0, y: 0, w: W, h: H, sizing: { type: 'cover', w: W, h: H }, altText: s.caption || s.title });
        const capW = 6.2;
        const lines2 = s.caption ? lines(s.caption, capW - 0.4, 15) : 0;
        const boxH = 0.75 + lines2 * 15 * 1.35 / 72 + 0.25;
        sl.addShape('rect', { x: MX, y: H - 0.5 - boxH, w: capW, h: boxH, fill: { color: COL.dai, transparency: 15 }, line: { color: COL.dai, transparency: 100 } });
        sl.addText(s.title, { x: MX + 0.2, y: H - 0.5 - boxH + 0.15, w: capW - 0.4, h: 0.5, fontFace: FONT, fontSize: 22, bold: true, color: COL.white, margin: 0, isTextBox: true });
        if (s.caption) sl.addText(s.caption, { x: MX + 0.2, y: H - 0.5 - boxH + 0.7, w: capW - 0.4, h: lines2 * 15 * 1.35 / 72 + 0.1, fontFace: FONT, fontSize: 15, color: COL.paper, margin: 0, valign: 'top', isTextBox: true });
        if (lines2 > 5) warn(deckName, idx, '图片说明过长');
        break;
      }
      case 'quote': {
        sl = content();
        const hasImg = !!s.image;
        const tw = hasImg ? 7.2 : W - 2 * MX - 1.0;
        sl.addText('「', { x: MX - 0.05, y: TOP - 0.15, w: 0.8, h: 0.9, fontFace: KAI, fontSize: 54, color: COL.rouge, margin: 0, isTextBox: true });
        // 模板自带「，引文本身首尾若是成对引号就去掉，免得叠成两重
        const qt = String(s.text).replace(/^[“「](.*)[”」]$/s, (m, inner) => (/[“”「」]/.test(inner) ? m : inner));
        s.text = qt;
        const f = fitSize([{ text: s.text }], tw, BOTTOM - TOP - 1.0, 30, 16, 1.55, 0);
        if (!f.ok) warn(deckName, idx, `引文放不下（${s.title}）`);
        sl.addText(s.text, { x: MX + 0.8, y: TOP + 0.1, w: tw, h: BOTTOM - TOP - 1.0, fontFace: KAI, fontSize: f.pt, color: COL.ink, lineSpacingMultiple: 1.25, margin: 0, valign: 'top', isTextBox: true });
        if (s.source) sl.addText(`—— ${s.source}`, { x: MX + 0.8, y: BOTTOM - 0.8, w: tw, h: 0.4, fontFace: FONT, fontSize: 14, color: COL.muted, align: 'right', margin: 0, isTextBox: true });
        if (s.note) sl.addText(s.note, { x: MX + 0.8, y: BOTTOM - 0.4, w: tw, h: 0.4, fontFace: FONT, fontSize: 14, color: COL.green, margin: 0, isTextBox: true });
        if (hasImg) figure(sl, s.image, MX + 0.8 + tw + 0.4, TOP + 0.1, W - MX - (MX + 0.8 + tw + 0.4), 3.6, s.caption);
        break;
      }
      case 'cards': {
        sl = content();
        const n = s.cards.length, gap = 0.3;
        const cw = (W - 2 * MX - gap * (n - 1)) / n;
        const hasImg = s.cards.some((c) => c.image);
        const ih = hasImg ? Math.min(cw * 9 / 16, 2.2) : 0;
        s.cards.forEach((c, i) => {
          const x = MX + i * (cw + gap);
          sl.addShape('rect', { x, y: TOP, w: cw, h: BOTTOM - TOP, fill: { color: COL.tint }, line: { color: COL.tint }, objectName: `卡片 ${i + 1}` });
          let y = TOP;
          if (c.image) { sl.addImage({ path: img(c.image), x, y, w: cw, h: ih, sizing: { type: 'cover', w: cw, h: ih }, altText: c.head }); y += ih; }
          y += 0.25;
          if (c.seal) seal(sl, c.seal, x + 0.25, y, 0.6);
          const hx = c.seal ? x + 1.0 : x + 0.25;
          sl.addText(c.head, { x: hx, y, w: x + cw - 0.2 - hx, h: 0.6, fontFace: FONT, fontSize: 19, bold: true, color: COL.dai, margin: 0, valign: 'middle', isTextBox: true });
          y += 0.8;
          const bh = BOTTOM - 0.2 - y;
          const body = Array.isArray(c.body) ? c.body : [c.body];
          const f = fitSize(body.map((t) => ({ text: t })), cw - 0.5, bh, 19, 14, 1.32, 0.35);
          if (!f.ok) warn(deckName, idx, `卡片「${c.head}」放不下`);
          sl.addText(body.map((t, j) => ({ text: t, options: { breakLine: j < body.length - 1, paraSpaceAfter: 6 } })), { x: x + 0.25, y, w: cw - 0.5, h: bh, fontFace: FONT, fontSize: f.pt, color: COL.ink, margin: 0, valign: 'top', isTextBox: true });
        });
        if (n > 4) warn(deckName, idx, '卡片超过 4 张');
        break;
      }
      case 'compare': {
        sl = content();
        const cw = (W - 2 * MX - 0.4) / 2;
        [s.left, s.right].forEach((c, i) => {
          const x = MX + i * (cw + 0.4);
          let y = TOP;
          if (c.image) { const ih = Math.min(cw * 9 / 16, 2.9); figure(sl, c.image, x, y, cw, ih, c.caption); y += ih + 0.45; }
          sl.addText(c.head, { x, y, w: cw, h: 0.5, fontFace: FONT, fontSize: 20, bold: true, color: i ? COL.green : COL.rouge, margin: 0, isTextBox: true });
          y += 0.6;
          const f = fitSize(bulletParas(c.bullets || []), cw, BOTTOM - y, 18);
          if (!f.ok) warn(deckName, idx, `对比栏「${c.head}」放不下`);
          if (c.bullets && c.bullets.length) sl.addText(bulletRuns(c.bullets, f.pt, COL.ink), { x, y, w: cw, h: BOTTOM - y, fontFace: FONT, valign: 'top', margin: 0, isTextBox: true });
        });
        break;
      }
      case 'gallery': {
        sl = content();
        const n = s.images.length, gap = 0.3, capH = 0.42;
        const boxes = [];
        if (n === 3) {
          const bh = BOTTOM - TOP - capH, bw = Math.min(bh * 16 / 9, (W - 2 * MX - gap) * 0.64);
          const sh = (BOTTOM - TOP - gap) / 2 - capH, sw = W - 2 * MX - gap - bw;
          boxes.push([MX, TOP, bw, Math.min(bh, bw * 9 / 16)], [MX + bw + gap, TOP, sw, Math.min(sh, sw * 9 / 16)], [MX + bw + gap, TOP + sh + capH + gap, sw, Math.min(sh, sw * 9 / 16)]);
        } else {
          const cols = n <= 2 ? n : 2, rows = Math.ceil(n / cols);
          let cw = (W - 2 * MX - gap * (cols - 1)) / cols, ch = cw * 9 / 16;
          const maxH = (BOTTOM - TOP - (rows - 1) * gap) / rows - capH;
          if (ch > maxH) { ch = maxH; cw = ch * 16 / 9; }
          const x0 = (W - (cols * cw + (cols - 1) * gap)) / 2;
          for (let i = 0; i < n; i++) boxes.push([x0 + (i % cols) * (cw + gap), TOP + Math.floor(i / cols) * (ch + capH + gap), cw, ch]);
        }
        s.images.forEach((g, i) => {
          const [x, y, w, h] = boxes[i];
          figure(sl, g.image, x, y, w, h, g.caption);
          if (lines(g.caption || '', w, 11) > 1) warn(deckName, idx, `图注过长（${g.caption}）`);
        });
        if (n > 4) warn(deckName, idx, '画廊超过 4 张');
        break;
      }
      case 'table': {
        sl = content();
        const ncol = s.header.length;
        const widths = s.colW || Array(ncol).fill((W - 2 * MX) / ncol);
        const scale = (W - 2 * MX) / widths.reduce((a, b) => a + b, 0);
        const cw = widths.map((v) => v * scale);
        const pt = s.fontSize || (s.rows.length > 7 ? 14 : 16);
        const rowsH = s.rows.map((row) => Math.max(...row.map((cell, j) => lines(cell, cw[j] - 0.2, pt))) * pt * 1.3 / 72 + 0.16);
        const tot = rowsH.reduce((a, b) => a + b, 0) + 0.5;
        if (tot > BOTTOM - TOP) warn(deckName, idx, `表格过高（约 ${tot.toFixed(1)} 英寸）`);
        const rows = [s.header.map((h) => ({ text: h, options: { bold: true, fontSize: pt, color: COL.white, fill: { color: COL.dai } } }))]
          .concat(s.rows.map((row, i) => row.map((cell, j) => ({ text: cell, options: { fontSize: pt, color: COL.ink, bold: j === 0, fill: { color: i % 2 ? COL.white : COL.tint } } }))));
        sl.addTable(rows, { x: MX, y: TOP, w: W - 2 * MX, colW: cw, fontFace: FONT, fontSize: pt, valign: 'middle', border: { type: 'solid', pt: 0.5, color: COL.line }, margin: [4, 6, 4, 6] });
        if (s.note) sl.addText(s.note, { x: MX, y: BOTTOM - 0.35, w: W - 2 * MX, h: 0.35, fontFace: FONT, fontSize: 12, color: COL.muted, margin: 0, isTextBox: true });
        break;
      }
      case 'timeline': {
        sl = content();
        const n = s.items.length, y = TOP + (BOTTOM - TOP) * 0.4;
        const step = (W - 2 * MX) / n;
        sl.addShape('line', { x: MX, y, w: W - 2 * MX, h: 0, line: { color: COL.line, width: 2 } });
        s.items.forEach((it, i) => {
          const cx = MX + step * (i + 0.5);
          sl.addShape('ellipse', { x: cx - 0.13, y: y - 0.13, w: 0.26, h: 0.26, fill: { color: i === s.highlight ? COL.rouge : COL.ochre }, line: { color: COL.white, width: 2 } });
          sl.addText(it.k, { x: cx - step / 2 + 0.05, y: y - 1.15, w: step - 0.1, h: 0.9, fontFace: FONT, fontSize: 18, bold: true, color: i === s.highlight ? COL.rouge : COL.dai, align: 'center', valign: 'bottom', margin: 0, isTextBox: true });
          const f = fitSize([{ text: it.v }], step - 0.15, BOTTOM - y - 0.35, 17, 12, 1.3, 0);
          if (!f.ok) warn(deckName, idx, `时间线「${it.k}」说明过长`);
          sl.addText(it.v, { x: cx - step / 2 + 0.05, y: y + 0.3, w: step - 0.1, h: BOTTOM - y - 0.35, fontFace: FONT, fontSize: f.pt, color: COL.ink, align: 'center', valign: 'top', margin: 0, isTextBox: true });
        });
        if (n > 7) warn(deckName, idx, '时间线超过 7 项');
        break;
      }
      case 'stats': {
        sl = content();
        const n = s.items.length, cw = (W - 2 * MX) / n;
        const hasImg = !!s.image;
        s.items.forEach((it, i) => {
          const x = MX + i * cw;
          sl.addText(it.value, { x, y: TOP + 0.2, w: cw - 0.2, h: 1.3, fontFace: FONT, fontSize: 54, bold: true, color: i % 2 ? COL.green : COL.rouge, margin: 0, valign: 'bottom', isTextBox: true });
          sl.addText(it.label, { x, y: TOP + 1.6, w: cw - 0.3, h: 1.2, fontFace: FONT, fontSize: 15, color: COL.ink, margin: 0, valign: 'top', isTextBox: true });
          if (textWidth(it.value) * 1.1 * 54 / 72 > cw - 0.2) warn(deckName, idx, `数字「${it.value}」过宽`);
        });
        if (hasImg) figure(sl, s.image, MX, TOP + 3.0, W - 2 * MX, BOTTOM - TOP - 3.45, s.caption);
        else if (s.text) {
          const f = fitSize([{ text: s.text }], W - 2 * MX, BOTTOM - TOP - 3.1, 18);
          sl.addText(s.text, { x: MX, y: TOP + 3.0, w: W - 2 * MX, h: BOTTOM - TOP - 3.1, fontFace: FONT, fontSize: f.pt, color: COL.ink, margin: 0, valign: 'top', isTextBox: true });
        }
        break;
      }
      case 'discuss': {
        sl = pres.addSlide({ masterName: 'DARK', sectionTitle: section });
        seal(sl, s.seal || '问', MX, 0.55, 0.8);
        sl.addText(s.title || '思考与讨论', { x: MX + 1.05, y: 0.55, w: 10, h: 0.8, fontFace: FONT, fontSize: 30, bold: true, color: COL.white, margin: 0, valign: 'middle', isTextBox: true });
        const paras = s.questions.map((q) => ({ text: q, indent: 0.5 }));
        const f = fitSize(paras, W - 2 * MX, BOTTOM - 1.8, 22, 15, 1.35, 0.7);
        if (!f.ok) warn(deckName, idx, '讨论题放不下');
        sl.addText(s.questions.map((q, i) => ({ text: q, options: { bullet: { type: 'number' }, color: COL.paper, fontSize: f.pt, paraSpaceAfter: Math.round(f.pt * 0.7), breakLine: i < s.questions.length - 1 } })),
          { x: MX, y: 1.8, w: W - 2 * MX, h: BOTTOM - 1.8, fontFace: FONT, valign: 'top', margin: 0, isTextBox: true });
        break;
      }
      default:
        throw new Error(`${deckName} 第 ${idx} 页：未知类型 ${s.type}`);
    }
    if (s.notes) {
      sl.addNotes(s.notes);
      const nn = [...s.notes.replace(/\s/g, '')].length;
      if (nn < 80 || nn > 320) warn(deckName, idx, `讲稿 ${nn} 字（宜 100–250）`);
    }
    else if (!['cover'].includes(s.type)) warn(deckName, idx, '缺讲稿备注（notes）');
  });
  return pres;
}

(async () => {
  const want = process.argv.slice(2);
  const files = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => /^L\d\d\.json$/.test(f)).sort()
    .filter((f) => !want.length || want.includes(f.slice(0, 3)));
  for (const f of files) {
    const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'));
    spec.id = f.slice(0, 3);
    const out = path.join(ROOT, `${spec.id}-${spec.title.replace(/[\\/:*?"<>|：，、 《》（）·]+/g, '')}.pptx`);
    const pres = buildDeck(spec);
    await pres.writeFile({ fileName: out });
    try { require('child_process').execFileSync('zip', ['-dq', out, '*/'], { stdio: 'ignore' }); } catch (e) { /* 没有目录项时 zip 返回非零 */ }
    console.log(`[slides] ${path.basename(out)}  ${spec.slides.length} 页`);
  }
  for (const w of warnings) console.log(w);
  if (warnings.length) process.exitCode = 2;
})().catch((e) => { console.error(e.message); process.exit(1); });
