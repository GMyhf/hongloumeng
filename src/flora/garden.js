// 大观园的藤萝异草与田畦几何（第 1 轮 flora）。真实尺寸（米），顶点色是线性反照率，配合 flora/foliage.js 的 leafMaterial。
// 原著依据：
//   蘅芜苑（第十七回）："一株花木也无，只见许多异草：或有牵藤的，或有引蔓的，或垂山巅，或穿石隙，甚至垂檐绕柱，
//     萦砌盘阶，或如翠带飘摇，或如金绳盘屈，或实若丹砂，或花如金桂，味香气馥，非凡花之可比"；
//     贾政"有藤萝薜荔……那香的是杜若蘅芜，那一种大约是茝兰，这一种大约是清葛，那一种是金簦草，这一种是玉蕗藤，
//     红的自然是紫芸，绿的定是青芷"。→ 藤萝攀墙/石/柱（vineWall / vineColumn / vineHang）、香草丛（herbFragrant）、
//     蕨类与苔草（herbFern）。
//   稻香村（第十七回）："下面分畦列亩，佳蔬菜花，漫然无际"；"杏帘在望"诗"一畦春韭绿，十里稻花香"。
//     暮春：秧田灌水、秧苗初插（riceHill），菜畦里白菜、葱、韭与油菜花（rapeFlower，见 plants.js 的 cabbage/scallions）。
//   芦雪庵（第四十九回）："四面都是芦苇掩覆"；紫菱洲"蓼花苇叶"（第七十九回）→ 芦苇丛（reedClump），
//     第 2 轮混入红蓼（polygonumClump：红穗下垂的蓼花，"蓼花苇叶"）。
//   怡红院后院（第十七回）："满架蔷薇、宝相"→ 第 2 轮 vineWall 可带花（flowers：粉蔷薇、白蔷薇、宝相深粉）铺满架顶。
//   翠嶂（第十七回）："白石崚嶒……上面苔藓成斑，藤萝掩映，其中微露羊肠小径"→ 第 3 轮 vineWall 加 leafK / dens / hangLen，
//     石面藤成片、垂藤成帘；暮春紫藤开花（flowerKind 'wisteria'，下垂的淡紫花序）。
//   山坡灌丛（第 2 轮）：主山（凸碧山庄）坡上的黄刺玫、野蔷薇一类春花灌丛（hillShrub），暮春开黄花 / 粉白花。
import * as THREE from 'three';
import { GeoBuilder, tube } from './util.js';
import { leaf, blade, flowerHead, lin } from './plants.js';

const V = THREE.Vector3;
const mulc = (c, k) => c.map((x) => x * k);
const mixc = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

// 藤叶：薜荔（小卵叶、深绿革质）与藤萝（羽状小叶、嫩绿）；新梢带一点红褐
const VINE_DARK = lin(34, 58, 22), VINE_LIGHT = lin(84, 116, 44), VINE_NEW = lin(126, 96, 52), VINE_STEM = lin(70, 56, 40);

/**
 * 一片攀墙藤（局部坐标：墙面 z = 0，叶伸向 +z；x ∈ [-w/2, w/2]，y ∈ [0, h]）。
 * 主藤自下而上随机游走、分枝，沿藤着叶；hang > 0 时上缘再垂下几缕（"垂山巅""垂檐"）。
 * detail < 0.5：中景粗级（叶少而大、不做藤茎）。
 */
const ROSE = { rose: [lin(238, 150, 170), lin(246, 236, 226), lin(206, 74, 104)], none: null };
// 第 3 轮：紫藤（"藤萝"）暮春开花，下垂的淡紫总状花序
const WISTERIA = [lin(152, 122, 196), lin(186, 164, 222), lin(122, 92, 170)];
/**
 * 第 3 轮新增选项（翠嶂"藤萝掩映"，远看要成片）：leafK 叶片放大倍数（叶距同比放大，三角形数不变）、dens 主藤密度倍数、
 * hangLen [最短, 最长] 垂藤长度（米）、flowerKind 'wisteria'（紫藤花序：自叶间下垂的一串小花）。
 */
export function vineWall(rng, { w = 1.6, h = 1.6, hang = 0, detail = 1, depth = 0.06, flowers = 0, flowerKind = 'rose', leafK = 1, dens = 1, hangLen = [0.4, 1.1] } = {}) {
  const FC = ROSE[flowerKind] || ROSE.rose;
  const B = new GeoBuilder();
  const coarse = detail < 0.5;
  const strands = [];
  const nMain = Math.max(3, Math.round(w * (coarse ? 3 : 5) * dens));
  for (let i = 0; i < nMain; i++) {
    let x = -w / 2 + (i + rng.range(0.2, 0.8)) * (w / nMain), y = rng.range(-0.05, 0.2) * h;
    const pts = [[x, y]];
    let a = rng.range(-0.4, 0.4);
    const top = h * rng.range(0.75, 1.0);
    while (y < top) {
      a += rng.range(-0.45, 0.45); a *= 0.8;
      x += Math.sin(a) * 0.12; y += Math.cos(a) * 0.12;
      x = Math.max(-w / 2, Math.min(w / 2, x));
      pts.push([x, y]);
      // 分枝
      if (rng.chance(0.3)) {
        const br = [[x, y]]; let bx = x, by = y, ba = a + rng.sign() * rng.range(0.6, 1.3);
        for (let k = 0; k < rng.int(3, 8); k++) { ba += rng.range(-0.3, 0.3); bx += Math.sin(ba) * 0.1; by += Math.cos(ba) * 0.1; if (by > h || Math.abs(bx) > w / 2) break; br.push([bx, by]); }
        if (br.length > 1) strands.push({ pts: br, hang: false });
      }
    }
    strands.push({ pts, hang: false });
  }
  for (let i = 0; i < hang; i++) {
    const x0 = rng.range(-w / 2, w / 2) * 0.9, L = rng.range(hangLen[0], hangLen[1]);
    const pts = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([x0 + Math.sin(t * 2 + i) * 0.06, h - t * L]); }
    strands.push({ pts, hang: true });
  }
  const zOf = (x, y) => depth * (0.4 + 0.6 * Math.abs(Math.sin(x * 3.1 + y * 2.3)));
  for (const s of strands) {
    const p3 = s.pts.map(([x, y]) => new V(x, y, s.hang ? 0.08 + zOf(x, y) : 0.015));
    if (!coarse && p3.length > 1) { B.c = VINE_STEM; B.s = 0.002; B.a = 0.6; tube(B, p3, (t) => 0.007 * (1 - 0.6 * t), 3, { sway: (t) => (s.hang ? 0.02 * t : 0.002) }); }
    // 叶：沿藤每隔 6–9 cm 一片（粗级每隔 18 cm、叶放大）
    const step = (coarse ? 0.1 : 0.04) * leafK;
    for (let k = 1; k < p3.length; k++) {
      const a = p3[k - 1], b = p3[k], L = a.distanceTo(b);
      for (let t = rng.random() * step; t < L; t += step * rng.range(0.7, 1.3)) {
        const p = a.clone().lerp(b, t / L);
        const yN = p.y / h;
        const side = rng.sign();
        p.x += side * rng.range(0, 0.05);
        const dir = new V(side * rng.range(0.3, 0.9), rng.range(0.3, 1.0) * (s.hang ? -0.6 : 1), rng.range(0.2, 0.6)).normalize();
        const nrm = new V(rng.range(-0.2, 0.2), rng.range(0.1, 0.4), 1).normalize();
        const tip = rng.chance(0.15 + 0.2 * yN);
        B.c = mulc(tip ? mixc(VINE_LIGHT, VINE_NEW, rng.range(0.2, 0.7)) : mixc(VINE_DARK, VINE_LIGHT, rng.random() * 0.7), rng.range(0.85, 1.12));
        B.s = s.hang ? 0.03 : 0.006; B.a = 0.55 + 0.45 * Math.min(1, zOf(p.x, p.y) / depth);
        const sz = rng.range(0.06, 0.1) * (coarse ? 1.8 : 1) * (tip ? 0.8 : 1) * leafK;
        leaf(B, new V(p.x, p.y, p.z + 0.01 + (s.hang ? 0 : zOf(p.x, p.y) * rng.random())), dir, nrm, sz, sz * 0.62, { shape: 'oval', rows: coarse ? 3 : 4, curl: 0.1, fold: 0.15 });
        // 第 2 轮：蔷薇宝相——叶间一簇两三朵五瓣花（同一架上粉、白、深粉混开）
        if (flowerKind === 'wisteria') {
          if (flowers > 0 && rng.chance(flowers * (coarse ? 1.6 : 1))) {
            // 紫藤花序：自叶腋下垂 0.15–0.3 m（× leafK），一串由大到小的小花；粗级用一条淡紫窄叶代表整串
            const L = rng.range(0.15, 0.3) * leafK, x0 = p.x + rng.range(-0.03, 0.03), z0 = p.z + 0.04 + zOf(p.x, p.y) * 0.6;
            if (coarse) {
              B.c = mixc(WISTERIA[0], WISTERIA[1], rng.random()); B.s = 0.03; B.a = 0.9;
              leaf(B, new V(x0, p.y, z0), new V(rng.range(-0.15, 0.15), -1, 0.15).normalize(), new V(0, 0.1, 1).normalize(), L, L * 0.32, { shape: 'lance', rows: 3, curl: 0.05 });
            } else {
              const n = 9;
              for (let q = 0; q < n; q++) {
                const t = q / (n - 1), r = (0.035 - 0.02 * t) * leafK;
                flowerHead(B, rng, new V(x0 + rng.range(-0.012, 0.012) * leafK, p.y - t * L, z0 + rng.range(0, 0.02)), new V(rng.range(-0.4, 0.4), rng.range(-0.2, 0.3), 1).normalize(), r,
                  { petal: mulc(mixc(WISTERIA[t < 0.6 ? 0 : 1], WISTERIA[2], rng.random() * 0.4), rng.range(0.9, 1.05)), center: WISTERIA[2], petals: 4 });
              }
            }
          }
        } else if (flowers > 0 && rng.chance(flowers * (coarse ? 1.6 : 1))) {
          const pc = FC[rng.chance(0.55) ? 0 : rng.chance(0.5) ? 1 : 2];
          const nf = rng.int(1, 3);
          for (let q = 0; q < nf; q++) {
            const fp = new V(p.x + rng.range(-0.05, 0.05), p.y + rng.range(-0.04, 0.04), p.z + 0.03 + zOf(p.x, p.y) * 0.8 + rng.range(0, 0.03));
            flowerHead(B, rng, fp, new V(rng.range(-0.3, 0.3), rng.range(-0.2, 0.4), 1).normalize(), rng.range(0.022, 0.032) * (coarse ? 1.5 : 1), { petal: mulc(pc, rng.range(0.9, 1.05)), center: lin(230, 196, 80), petals: 5 });
          }
        }
      }
    }
  }
  return B.toGeometry();
}

/** 绕柱藤（局部坐标：柱轴为 y，柱半径 r；高 h）：2–3 根藤螺旋上绕，叶贴柱面向外 */
export function vineColumn(rng, { r = 0.15, h = 1.5, detail = 1, flowers = 0 } = {}) {
  const FC = ROSE.rose;
  const B = new GeoBuilder();
  const coarse = detail < 0.5;
  const n = rng.int(2, 3);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 6.28 + rng.random(), turns = rng.range(0.6, 1.3) * (h / 1.5) * rng.sign();
    const pts = [];
    for (let k = 0; k <= 20; k++) { const t = k / 20; const a = a0 + turns * 6.28 * t + 0.2 * Math.sin(t * 9 + i); pts.push(new V(Math.cos(a) * (r + 0.012), t * h * rng.range(0.97, 1.0), Math.sin(a) * (r + 0.012))); }
    if (!coarse) { B.c = VINE_STEM; B.s = 0.002; B.a = 0.6; tube(B, pts, 0.006, 3, {}); }
    const step = coarse ? 0.16 : 0.07;
    let acc = 0;
    for (let k = 1; k < pts.length; k++) {
      acc += pts[k].distanceTo(pts[k - 1]);
      while (acc > step) {
        acc -= step * rng.range(0.7, 1.3);
        const p = pts[k];
        const out = new V(p.x, 0, p.z).normalize();
        const dir = out.clone().multiplyScalar(rng.range(0.2, 0.6)).add(new V(rng.range(-0.5, 0.5), rng.range(0.2, 1), rng.range(-0.5, 0.5))).normalize();
        B.c = mulc(mixc(VINE_DARK, VINE_LIGHT, rng.random() * 0.8), rng.range(0.85, 1.1)); B.s = 0.006; B.a = 0.85;
        const sz = rng.range(0.05, 0.08) * (coarse ? 2 : 1);
        leaf(B, p.clone().addScaledVector(out, 0.01), dir, out, sz, sz * 0.62, { shape: 'oval', rows: coarse ? 3 : 4, curl: 0.1, fold: 0.15 });
        if (flowers > 0 && rng.chance(flowers)) flowerHead(B, rng, p.clone().addScaledVector(out, 0.04), out.clone().add(new V(0, 0.3, 0)).normalize(), rng.range(0.022, 0.03) * (coarse ? 1.5 : 1), { petal: mulc(FC[rng.chance(0.6) ? 0 : 2], rng.range(0.9, 1.05)), center: lin(230, 196, 80), petals: 5 });
      }
    }
  }
  return B.toGeometry();
}

/** 香草丛（杜若、蘅芜、茝兰、青芷之属）：带状叶丛 + 心形贴地叶 + 几支紫/白/金色小花穗 */
export function herbFragrant(rng, { h = 0.5, r = 0.22, flower = 'purple', detail = 1 } = {}) {
  const B = new GeoBuilder();
  const g0 = lin(34, 60, 24), g1 = lin(92, 124, 50);
  const nb = Math.round((detail >= 0.5 ? 18 : 8) * (r / 0.22));
  for (let i = 0; i < nb; i++) {
    const a = rng.range(0, 6.28), rr = r * 0.4 * Math.sqrt(rng.random());
    const out = new V(Math.cos(a), 0, Math.sin(a));
    blade(B, rng, new V(out.x * rr, 0, out.z * rr), out, h * rng.range(0.55, 1.05), rng.range(0.008, 0.014), rng.range(0.1, 0.45),
      { segs: detail >= 0.5 ? 5 : 3, c0: mulc(g0, rng.range(0.7, 0.95)), c1: mulc(g1, rng.range(0.85, 1.1)), curl: rng.range(0.6, 1.4) });
  }
  // 杜衡：贴地心形叶
  const nl = detail >= 0.5 ? 7 : 3;
  for (let i = 0; i < nl; i++) {
    const a = rng.range(0, 6.28), d = new V(Math.cos(a), rng.range(0.15, 0.4), Math.sin(a)).normalize();
    const n = new V(-d.x * d.y, 1 - d.y * d.y, -d.z * d.y).normalize();
    B.c = mulc(mixc(g0, g1, rng.random() * 0.5), rng.range(0.8, 1.0)); B.s = 0.004; B.a = 0.6;
    leaf(B, new V(Math.cos(a) * r * 0.3, 0.01, Math.sin(a) * r * 0.3), d, n, rng.range(0.07, 0.11), rng.range(0.06, 0.09), { shape: 'oval', rows: 4, curl: -0.1 });
  }
  // 第 2 轮：flower 'none' 只有叶（蘅芜苑异草"一株花木也无"）；'berry' 结红果（"或实若丹砂"）；'gold' 小黄花（"或花如金桂"）
  if (flower === 'none') return B.toGeometry();
  if (flower === 'berry') {
    const nb = rng.int(3, 6);
    for (let f = 0; f < nb; f++) {
      const a = rng.range(0, 6.28), hh = h * rng.range(0.35, 0.7);
      const p0 = new V(Math.cos(a) * r * 0.35, hh, Math.sin(a) * r * 0.35);
      for (let k = 0; k < (detail >= 0.5 ? 5 : 2); k++) {
        const p = p0.clone().add(new V(rng.range(-0.025, 0.025), rng.range(-0.02, 0.02), rng.range(-0.025, 0.025)));
        flowerHead(B, rng, p, new V(rng.range(-1, 1), 1, rng.range(-1, 1)).normalize(), rng.range(0.008, 0.012) * (detail >= 0.5 ? 1 : 1.6), { petal: mulc(lin(196, 30, 24), rng.range(0.85, 1.1)), center: lin(150, 20, 16), petals: 6 });
      }
    }
    return B.toGeometry();
  }
  const FC = { purple: [lin(126, 70, 160), lin(230, 210, 120)], white: [lin(236, 232, 220), lin(220, 196, 90)], gold: [lin(228, 176, 40), lin(200, 140, 30)], red: [lin(176, 40, 40), lin(220, 180, 80)] }[flower] || [lin(126, 70, 160), lin(230, 210, 120)];
  const nf = flower === 'gold' ? rng.int(1, 3) : rng.int(2, 5);
  for (let f = 0; f < nf; f++) {
    const a = rng.range(0, 6.28), hh = h * rng.range(0.8, 1.2);
    const b0 = new V(Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03), tip = new V(Math.cos(a) * 0.08, hh, Math.sin(a) * 0.08);
    B.c = mulc(g0, 1.2); B.s = 0.01; B.a = 0.8;
    tube(B, [b0, b0.clone().lerp(tip, 0.5), tip], 0.002, 3, { sway: (t) => t * 0.03 });
    const nh = detail >= 0.5 ? 5 : 2;
    for (let k = 0; k < nh; k++) {
      const p = tip.clone().add(new V(rng.range(-0.015, 0.015), -k * 0.025, rng.range(-0.015, 0.015)));
      flowerHead(B, rng, p, new V(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize(), rng.range(0.01, 0.016), { petal: mulc(FC[0], rng.range(0.85, 1.1)), center: FC[1], petals: 5 });
    }
  }
  return B.toGeometry();
}

/** 蕨（石隙阴处）：4–7 片拱垂的羽状复叶 */
export function herbFern(rng, { h = 0.45, detail = 1 } = {}) {
  const B = new GeoBuilder();
  const c0 = lin(36, 64, 22), c1 = lin(96, 132, 48);
  const nF = rng.int(5, 8);
  for (let f = 0; f < nF; f++) {
    const a = (f / nF) * 6.28 + rng.range(-0.3, 0.3);
    const out = new V(Math.cos(a), 0, Math.sin(a));
    const L = h * rng.range(0.8, 1.25);
    const pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push(new V(out.x * L * 0.75 * Math.sin(t * 1.4), L * 0.75 * Math.sin(1.1 * t) * (1 - 0.35 * t * t), out.z * L * 0.75 * Math.sin(t * 1.4))); }
    B.c = mulc(c0, 1.1); B.s = 0.01; B.a = 0.7;
    if (detail >= 0.5) tube(B, pts, (t) => 0.003 * (1 - 0.7 * t), 3, { sway: (t) => t * 0.03 });
    const np = detail >= 0.5 ? 9 : 4;
    for (let k = 1; k <= np; k++) {
      const t = k / (np + 1), i = Math.min(5, Math.floor(t * 6)), q = pts[i].clone().lerp(pts[i + 1], t * 6 - i);
      const along = pts[i + 1].clone().sub(pts[i]).normalize();
      const side = new V().crossVectors(along, new V(0, 1, 0)).normalize();
      const nrm = new V().crossVectors(side, along).normalize();
      for (const s of [-1, 1]) {
        const d = side.clone().multiplyScalar(s).addScaledVector(along, 0.4).normalize();
        B.c = mulc(mixc(c0, c1, 0.3 + 0.5 * (1 - t)), rng.range(0.85, 1.1)); B.s = 0.02 * t; B.a = 0.5 + 0.5 * t;
        const pl = L * 0.22 * (1 - 0.7 * t) * (detail >= 0.5 ? 1 : 1.3);
        leaf(B, q, d, nrm, pl, pl * 0.32, { shape: 'lance', rows: 3, curl: 0.15 });
      }
    }
  }
  return B.toGeometry();
}

/** 芦苇丛：暮春新苇，青绿，无花穗；秆高 1.4–2.4 m，叶互生、披垂 */
export function reedClump(rng, { h = 2.0, r = 0.35, culms = 12, detail = 1 } = {}) {
  const B = new GeoBuilder();
  const cS = lin(110, 130, 70), c0 = lin(48, 78, 28), c1 = lin(118, 148, 62);
  const n = detail >= 0.5 ? culms : Math.ceil(culms * 0.5);
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, 6.28), rr = r * Math.sqrt(rng.random());
    const hh = h * rng.range(0.6, 1.1), lean = rng.range(0.02, 0.12);
    const b0 = new V(Math.cos(a) * rr, -0.05, Math.sin(a) * rr);
    const la = a + rng.range(-0.6, 0.6);
    const tip = b0.clone().add(new V(Math.cos(la) * lean * hh, hh, Math.sin(la) * lean * hh));
    const mid = b0.clone().lerp(tip, 0.5).add(new V(-Math.cos(la) * lean * hh * 0.2, 0, -Math.sin(la) * lean * hh * 0.2));
    B.c = cS; B.s = 0; B.a = 0.6;
    if (detail >= 0.5) tube(B, [b0, mid, tip], (t) => 0.006 * (1 - 0.6 * t), 3, { sway: (t) => t * t * 0.08 });
    const nl = detail >= 0.5 ? rng.int(5, 8) : 3;
    for (let k = 0; k < nl; k++) {
      const t = 0.2 + 0.75 * (k / nl);
      const p = t < 0.5 ? b0.clone().lerp(mid, t * 2) : mid.clone().lerp(tip, t * 2 - 1);
      const da = rng.range(0, 6.28), d = new V(Math.cos(da), 0, Math.sin(da));
      B.s = 0.02 + 0.06 * t;
      blade(B, rng, p, d, rng.range(0.3, 0.5) * (detail >= 0.5 ? 1 : 1.2), rng.range(0.008, 0.013), rng.range(0.5, 0.9),
        { segs: detail >= 0.5 ? 4 : 2, c0: mulc(c0, rng.range(0.9, 1.1)), c1: mulc(c1, rng.range(0.85, 1.05)), curl: rng.range(1.0, 2.0) });
    }
  }
  return B.toGeometry();
}

/** 一穴秧苗（暮春插秧不久）：5–8 片嫩绿细叶，高 0.15–0.22 m */
export function riceHill(rng, { h = 0.18, detail = 1 } = {}) {
  const B = new GeoBuilder();
  const c0 = lin(60, 92, 26), c1 = lin(122, 150, 56);
  const n = detail >= 0.5 ? rng.int(5, 8) : 3;
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, 6.28), out = new V(Math.cos(a), 0, Math.sin(a));
    // 中景粗级：叶片加宽到约 1.2 cm（细叶在 10–20 px 的投影下只剩闪烁的亚像素线）
    blade(B, rng, new V(out.x * 0.006, -0.03, out.z * 0.006), out, h * rng.range(0.75, 1.15) + 0.03, rng.range(0.003, 0.005) * (detail >= 0.5 ? 1 : 2.6), rng.range(0.05, 0.3),
      { segs: detail >= 0.5 ? 3 : 2, c0, c1, curl: rng.range(0.4, 1.2) });
  }
  return B.toGeometry();
}

/** 油菜花（菜花）：一株 0.5–0.8 m，叶基生，顶生总状黄花 */
export function rapeFlower(rng, { h = 0.65, detail = 1 } = {}) {
  const B = new GeoBuilder();
  const g0 = lin(52, 86, 40), g1 = lin(100, 132, 70), Y = lin(240, 200, 30), Y2 = lin(220, 170, 20);
  for (let i = 0; i < (detail >= 0.5 ? 7 : 4); i++) {
    const a = rng.range(0, 6.28), d = new V(Math.cos(a), rng.range(0.3, 0.7), Math.sin(a)).normalize();
    const n = new V(-d.x * d.y, 1 - d.y * d.y, -d.z * d.y).normalize();
    B.c = mulc(mixc(g0, g1, rng.random()), rng.range(0.85, 1.05)); B.s = 0.005; B.a = 0.6;
    leaf(B, new V(0, 0.02, 0), d, n, rng.range(0.14, 0.22), rng.range(0.06, 0.09), { shape: 'oval', rows: 4, curl: 0.2 });
  }
  const ns = rng.int(2, 4);
  for (let s = 0; s < ns; s++) {
    const a = rng.range(0, 6.28), hh = h * rng.range(0.8, 1.1);
    const tip = new V(Math.cos(a) * 0.06, hh, Math.sin(a) * 0.06);
    B.c = g1; B.s = 0.02; B.a = 0.8;
    tube(B, [new V(0, 0, 0), new V(Math.cos(a) * 0.02, hh * 0.5, Math.sin(a) * 0.02), tip], 0.004, 3, { sway: (t) => t * 0.03 });
    const nh = detail >= 0.5 ? 10 : 4;
    for (let k = 0; k < nh; k++) {
      const p = tip.clone().add(new V(rng.range(-0.03, 0.03), -k * 0.015 + rng.range(-0.01, 0.01), rng.range(-0.03, 0.03)));
      flowerHead(B, rng, p, new V(rng.range(-0.5, 0.5), 1, rng.range(-0.5, 0.5)).normalize(), rng.range(0.012, 0.018), { petal: mulc(Y, rng.range(0.9, 1.05)), center: Y2, petals: 4 });
    }
  }
  return B.toGeometry();
}

/**
 * 红蓼（第 2 轮；第七十九回"蓼花苇叶"）：直立茎 1.0–1.6 m，节部略膨大，互生披针叶，枝顶数支下垂的红色穗状花序。
 * 混在芦苇丛里（reed 挂点），是芦荻青绿里的一点红。
 */
export function polygonumClump(rng, { h = 1.3, r = 0.25, stems = 6, detail = 1 } = {}) {
  const B = new GeoBuilder();
  const cS = lin(120, 70, 56), c0 = lin(46, 76, 30), c1 = lin(108, 138, 58);
  const P0 = lin(196, 46, 78), P1 = lin(232, 110, 140);
  const n = detail >= 0.5 ? stems : Math.ceil(stems * 0.6);
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, 6.28), rr = r * Math.sqrt(rng.random());
    const hh = h * rng.range(0.7, 1.1), la = a + rng.range(-0.5, 0.5), lean = rng.range(0.04, 0.16);
    const b0 = new V(Math.cos(a) * rr, -0.03, Math.sin(a) * rr);
    const tip = b0.clone().add(new V(Math.cos(la) * lean * hh, hh, Math.sin(la) * lean * hh));
    const mid = b0.clone().lerp(tip, 0.55);
    B.c = cS; B.s = 0; B.a = 0.65;
    if (detail >= 0.5) tube(B, [b0, mid, tip], (t) => 0.006 * (1 - 0.5 * t), 3, { sway: (t) => t * t * 0.06 });
    const nl = detail >= 0.5 ? rng.int(4, 6) : 2;
    for (let k = 0; k < nl; k++) {
      const t = 0.18 + 0.65 * (k / nl);
      const p = b0.clone().lerp(tip, t);
      const da = rng.range(0, 6.28), d = new V(Math.cos(da), rng.range(0.1, 0.5), Math.sin(da)).normalize();
      const nn = new V(-d.x * d.y, 1 - d.y * d.y, -d.z * d.y).normalize();
      B.c = mulc(mixc(c0, c1, rng.random()), rng.range(0.85, 1.05)); B.s = 0.02 + 0.05 * t; B.a = 0.6;
      leaf(B, p, d, nn, rng.range(0.12, 0.2), rng.range(0.025, 0.04), { shape: 'lance', rows: detail >= 0.5 ? 4 : 3, curl: 0.25 });
    }
    // 花穗：2–4 支，自梢头斜出后下垂，长 6–10 cm，密生小红花（用一串小花头近似）
    const ns = rng.int(2, 4);
    for (let q = 0; q < ns; q++) {
      const sa = rng.range(0, 6.28), L = rng.range(0.07, 0.12);
      const pts = [];
      for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(tip.clone().add(new V(Math.cos(sa) * L * 0.8 * t, L * 0.4 * Math.sin(t * 2.2) - L * 0.9 * t * t, Math.sin(sa) * L * 0.8 * t))); }
      B.c = mulc(P0, 0.8); B.s = 0.03; B.a = 0.85;
      if (detail >= 0.5) tube(B, pts, 0.0025, 3, { sway: () => 0.08 });
      if (detail < 0.5) {
        // 粗级：整支花穗画成一条红色窄叶（不画小花头，远处不闪）
        B.c = mixc(P0, P1, rng.random() * 0.5); B.s = 0.03; B.a = 0.9;
        const dd = pts[5].clone().sub(pts[0]).normalize();
        leaf(B, pts[0], dd, new V(-dd.z, 0.3, dd.x).normalize(), L * 1.2, 0.022, { shape: 'lance', rows: 3, curl: 0.3 });
        continue;
      }
      for (let k = 0; k < 9; k++) {
        const t = (k + 0.5) / 9, i0 = Math.min(4, Math.floor(t * 5)), pp = pts[i0].clone().lerp(pts[i0 + 1], t * 5 - i0);
        flowerHead(B, rng, pp, new V(rng.range(-1, 1), rng.range(-0.3, 0.6), rng.range(-1, 1)).normalize(), rng.range(0.008, 0.012), { petal: mixc(P0, P1, rng.random()), center: P0, petals: 4 });
      }
    }
  }
  return B.toGeometry();
}

/**
 * 山坡春花灌丛（第 2 轮；主山镜头 10）：黄刺玫 / 野蔷薇一类，丛生拱垂枝，羽状小叶，暮春满枝黄花或粉白花。
 * 高 0.9–1.6 m，冠幅 1.2–2 m。kind：'yellow'（黄刺玫）| 'white'（野蔷薇，粉白）| 'leaf'（只叶，酸枣、荆条一类）。
 */
export function hillShrub(rng, { h = 1.2, r = 0.8, kind = 'yellow', detail = 1 } = {}) {
  const B = new GeoBuilder();
  const cW = lin(96, 70, 52), c0 = lin(34, 60, 22), c1 = lin(92, 124, 48);
  const PC = { yellow: [lin(246, 204, 52), lin(236, 178, 30)], white: [lin(248, 236, 232), lin(240, 190, 200)], leaf: null }[kind];
  const coarse = detail < 0.5;
  const nStem = coarse ? 10 : 15;
  for (let i = 0; i < nStem; i++) {
    // 拱垂枝：自基部斜上（仰角 45–80°），梢头外弯下垂——整丛成一个半球形的灌丛
    const a = (i / nStem) * 6.28 + rng.range(-0.25, 0.25), out = new V(Math.cos(a), 0, Math.sin(a));
    const el = rng.range(0.8, 1.4), L = h * rng.range(0.8, 1.15), reach = r * rng.range(0.75, 1.15) * (1.5 - el * 0.5);
    const b0 = rng.range(0.08, 0.3) * r;   // 丛生：枝条从一片根丛里发出，不是一根主干
    const p0 = new V(out.x * b0, -0.02, out.z * b0);
    const pc = new V(out.x * reach * 0.3, L * 1.5, out.z * reach * 0.3);
    const p2 = new V(out.x * reach, L * rng.range(0.45, 0.7), out.z * reach);
    const pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push(p0.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(pc, 2 * t * (1 - t)).addScaledVector(p2, t * t)); }
    B.c = cW; B.s = 0.01; B.a = 0.5;
    if (!coarse) tube(B, pts, (t) => 0.008 * (1 - 0.7 * t), 3, { sway: (t) => t * 0.04 });
    const step = coarse ? 0.13 : 0.075;
    for (let k = 1; k < pts.length; k++) {
      const q0 = pts[k - 1], q1 = pts[k], sl = q0.distanceTo(q1);
      for (let t = rng.random() * step; t < sl; t += step * rng.range(0.75, 1.25)) {
        const p = q0.clone().lerp(q1, t / sl);
        const yN = (k - 1 + t / sl) / 6;
        if (yN < 0.04) continue;
        if (PC && yN > 0.4 && rng.chance(coarse ? 0.32 : 0.26)) {
          // 一簇两三朵；粗级一朵代表一簇（放大），远看是灌丛上成片的黄 / 粉白
          const nf = coarse ? 1 : rng.int(1, 3);
          for (let f = 0; f < nf; f++) {
            flowerHead(B, rng, p.clone().add(new V(rng.range(-0.04, 0.04), 0.02 + rng.range(0, 0.03), rng.range(-0.04, 0.04))), new V(rng.range(-0.5, 0.5), 1, rng.range(-0.5, 0.5)).normalize(),
              rng.range(0.02, 0.027) * (coarse ? 2.8 : 1), { petal: mixc(PC[0], PC[1], rng.random()), center: coarse ? PC[1] : lin(220, 160, 40), petals: 5 });
          }
          continue;
        }
        // 一簇小叶（羽状复叶的意思）：3–4 片向四周张开
        const nl = coarse ? 2 : rng.int(3, 4);
        const base = rng.range(0, 6.28);
        for (let l = 0; l < nl; l++) {
          const la = base + (l / nl) * 6.28 + rng.range(-0.4, 0.4);
          const d = new V(Math.cos(la), rng.range(-0.15, 0.5), Math.sin(la)).normalize();
          const nn = new V(-d.x * d.y, 1 - d.y * d.y, -d.z * d.y).normalize();
          B.c = mulc(mixc(c0, c1, rng.random() * 0.8), rng.range(0.85, 1.08)); B.s = 0.03 * yN; B.a = 0.45 + 0.5 * yN;
          const sz = rng.range(0.07, 0.11) * (coarse ? 2.0 : 1);
          leaf(B, p, d, nn, sz, sz * 0.55, { shape: 'oval', rows: coarse ? 3 : 4, curl: 0.15 });
        }
      }
    }
  }
  return B.toGeometry();
}

/**
 * 芦苇远景粗级（第 2 轮）：一束 7–9 片宽叶条（基部宽 6–9 cm）。中远距离下单片苇叶不足一像素，
 * 原来的细叶在 50–80 m 外闪成黄白噪点（镜头 5 右侧芦雪庵一带）；远景改成成束的宽条，读成一丛青苇的体积。
 */
export function reedSheaf(rng, { h = 2.0, r = 0.35 } = {}) {
  const B = new GeoBuilder();
  const c0 = lin(40, 64, 24), c1 = lin(92, 116, 50);
  const n = rng.int(7, 9);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rng.range(-0.3, 0.3), out = new V(Math.cos(a), 0, Math.sin(a));
    B.s = 0.02; B.a = 0.7;
    blade(B, rng, new V(out.x * r * 0.3, -0.05, out.z * r * 0.3), out, h * rng.range(0.75, 1.05), rng.range(0.06, 0.09), rng.range(0.05, 0.25),
      { segs: 3, c0: mulc(c0, rng.range(0.9, 1.1)), c1: mulc(c1, rng.range(0.85, 1.0)), curl: rng.range(0.2, 0.6) });
  }
  return B.toGeometry();
}
