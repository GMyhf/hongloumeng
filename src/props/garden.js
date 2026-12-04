// 园居陈设（第 2 轮 props 新增）：羊角灯、纱灯、鹦鹉架、鸟笼、石桌石凳、鸡鸭鹅。
// 名物依据（庚辰本 / 人文通行本）：
//   · 鹦鹉架：第三十五回"那鹦哥见林黛玉来了，嘎的一声扑了下来……黛玉便令将架摘下来，另挂在月洞窗外的钩上"
//     ——架是挂在廊檐钩上的（不是落地架）；"红嘴绿鹦哥"取色。
//   · 鸟笼：同回潇湘馆廊上；第三十六回贾蔷买"雀儿笼"。圆笼、竹丝、穹顶、提钩。
//   · 羊角灯：第十四回、第五十三回"羊角手罩"、第四十五回"明瓦"羊角灯；纱灯：第五十四回"纱灯"。
//     园居檐下挂羊角灯 / 纱灯（白日不点），宫灯只用在省亲别墅（第十八回"诸灯上下争辉"）。
//   · 石桌石凳：第六十二回湘云"卧于山石僻处一个石凳子上"；园中常见鼓墩石凳、圆石桌。
//   · 上马石（第 3 轮）：第三回黛玉进京"又行了半日，忽见街北蹲着两个大石狮子，三间兽头大门"——府门前
//     石狮、上马石成对；长方青石墩，一端出两级踏步（上马时踏级而上）。
//   · 湘妃竹墩（第 3 轮）：第七十六回凹晶馆联诗"二人遂在两个湘妃竹墩上坐下。只见天上一轮皓月，池中一轮水月"。
//     竹丝编的鼓墩，湘妃竹（斑竹）带紫褐斑点。
//   · 鸡鸭鹅：ART_BIBLE 稻香村"鹅鸭鸡"；第十七回贾政"未免勾引起我归农之意"，
//     宝玉《杏帘在望》"一畦春韭绿，十里稻花香"；第十七回原文"其中……分畦列亩，佳蔬菜花"。
// 名义尺寸：每件总高 1（挂件原点 = 吊钩，向下；落地件原点 = 地面），放置时按实际高度缩放。返回 [{key, geo}]。
import * as THREE from 'three';
import { Parts, M } from './geo.js';
import { C } from './mats.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function normalize(parts, top) {
  for (const p of parts) p.geo.scale(1 / top, 1 / top, 1 / top);
  return parts;
}
/** 挂件：原点在吊钩，向下到 -bottom；归一化到总高 1（原点不动） */
function normHang(parts, bottom) { return normalize(parts, bottom); }

const HORN = [0.6, 0.48, 0.28];      // 羊角（煮压的角片）：半透明的蜜黄
const LACQ = [0.025, 0.02, 0.018];   // 黑漆
const BAMBOO = [0.36, 0.27, 0.13];   // 旧竹丝
const BRASS = [0.55, 0.38, 0.16];    // 黄铜（金属度 1）

/** 吊钩 + 吊杆：自 y=0 向下 len */
function hanger(W, len, lod) {
  W.set({ col: LACQ, z: 0.45, w: 0, ao: 1 });
  W.cyl(0.006, 0.006, len, lod === 0 ? 6 : 4, M(0, -len, 0));
  if (lod === 0) { W.set({ col: BRASS, z: 0.35, w: 1 }); W.torus(0.022, 0.004, M(0, -0.012, 0, 0, 1, Math.PI / 2), { rs: 4, ts: 12 }); }
}
/** 下坠红穗 */
function tassel(W, y, lod, len = 0.2) {
  W.set({ col: C.tassel, z: 0.85, w: 0, ao: 1 });
  W.sphere(0.022, M(0, y - 0.02, 0), { ws: 8, hs: 5 });
  W.cyl(0.04, 0.012, len, lod === 0 ? 10 : 5, M(0, y - 0.03 - len, 0));
}

/** 羊角灯：鼓形灯身（羊角片，蜜黄半透），黑漆顶盖与底托，吊杆、红穗。总高 1，原点 = 吊钩 */
export function hornLantern(lod = 0) {
  const P = new Parts();
  const W = P.get('paint'), S = P.get('silk');
  const seg = [16, 10, 6][lod];
  hanger(W, 0.22, lod);
  const yT = -0.22, hb = 0.3, rM = 0.135, rE = 0.1;
  // 顶盖：黑漆圆盖 + 小宝顶
  W.set({ col: LACQ, z: 0.35, w: 0, ao: 1 });
  W.lathe([[0.001, yT + 0.03], [0.03, yT + 0.03], [0.07, yT + 0.01], [rE + 0.012, yT - 0.012], [rE + 0.012, yT - 0.03], [0.001, yT - 0.03]], seg);
  if (lod === 0) { W.set({ col: BRASS, z: 0.35, w: 1 }); W.sphere(0.014, M(0, yT + 0.035, 0), { ws: 8, hs: 5 }); }
  // 灯身：鼓形，自上沿 yT-0.03 到下沿
  const y0 = yT - 0.03 - hb;
  const prof = [];
  const K = lod === 0 ? 8 : 4;
  for (let i = 0; i <= K; i++) { const t = i / K; prof.push([rE + (rM - rE) * Math.sin(t * Math.PI), y0 + t * hb]); }
  S.set({ col: HORN, ao: 1 });
  S.lathe(prof, seg);
  // 角片接缝（竖向细线）与上下箍
  if (lod === 0) {
    W.set({ col: [0.3, 0.2, 0.08], z: 0.6, w: 0 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pts = prof.map(([r, y]) => V(Math.sin(a) * (r + 0.0015), y, Math.cos(a) * (r + 0.0015)));
      W.tube(pts, 0.0018, 3, null, { segs: 10 });
    }
  }
  W.set({ col: LACQ, z: 0.35, w: 0 });
  W.cyl(rE + 0.008, rE + 0.008, 0.016, seg, M(0, yT - 0.035, 0));
  // 底托
  W.lathe([[0.001, y0 - 0.035], [rE + 0.012, y0 - 0.035], [rE + 0.012, y0 - 0.005], [rE - 0.005, y0 + 0.005], [0.001, y0 + 0.005]], seg);
  tassel(W, y0 - 0.035, lod, 0.18);
  return normHang(P.build(), -(y0 - 0.035 - 0.05 - 0.18));
}

/** 纱灯：圆鼓形，红纱糊面，八道竹骨，木圈上下口，红穗。总高 1，原点 = 吊钩 */
export function gauzeLantern(lod = 0, color = C.silkRed) {
  const P = new Parts();
  const W = P.get('paint'), S = P.get('silk');
  const seg = [16, 10, 6][lod];
  hanger(W, 0.2, lod);
  const yT = -0.2, R = 0.16, hb = 0.32, yc = yT - 0.025 - hb / 2;
  W.set({ col: [0.12, 0.07, 0.035], z: 0.5, w: 0, ao: 1 });
  W.cyl(0.07, 0.07, 0.025, seg, M(0, yT - 0.025, 0));
  // 灯身：椭球（上下口收成 0.07）
  const prof = [];
  const K = lod === 0 ? 10 : 5;
  for (let i = 0; i <= K; i++) {
    const t = i / K, a = -Math.PI / 2 + t * Math.PI;
    prof.push([Math.max(0.07, R * Math.cos(a)), yc + (hb / 2) * Math.sin(a)]);
  }
  S.set({ col: color, ao: 1 });
  S.lathe(prof, seg);
  if (lod < 2) {
    W.set({ col: [0.08, 0.045, 0.025], z: 0.55, w: 0 });
    const nr = lod === 0 ? 8 : 4;
    for (let i = 0; i < nr; i++) {
      const a = (i / nr) * Math.PI * 2;
      W.tube(prof.map(([r, y]) => V(Math.sin(a) * (r + 0.002), y, Math.cos(a) * (r + 0.002))), 0.0022, 3, null, { segs: 12 });
    }
    // 腰间一道黄绢边
    S.set({ col: C.silkYellow, ao: 1 });
    S.add(new THREE.CylinderGeometry(R + 0.002, R + 0.002, 0.03, seg, 1, true), M(0, yc, 0));
  }
  W.set({ col: [0.12, 0.07, 0.035], z: 0.5, w: 0 });
  W.cyl(0.07, 0.07, 0.025, seg, M(0, yc - hb / 2 - 0.02, 0));
  tassel(W, yc - hb / 2 - 0.02, lod, 0.2);
  return normHang(P.build(), -(yc - hb / 2 - 0.02 - 0.05 - 0.2));
}

/** 鹦哥：红嘴绿鹦哥。原点在脚下（站在横杆上），面朝 +Z，身高约 0.26 m（米制，不归一化） */
function parrot(B, m, lod) {
  const ws = lod === 0 ? 12 : 7, hs = lod === 0 ? 8 : 5;
  const G = [0.05, 0.24, 0.05], G2 = [0.03, 0.16, 0.06], Y = [0.4, 0.42, 0.06];
  const at = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => m.clone().multiply(M(x, y, z, ry, s, rx, rz));
  B.set({ col: G, z: 0.6, w: 0, ao: 1 });
  B.sphere(1, at(0, 0.1, 0, 0, [0.055, 0.095, 0.06], -0.25), { ws, hs });      // 身
  B.set({ col: Y });
  B.sphere(1, at(0, 0.075, 0.03, 0, [0.04, 0.06, 0.035], -0.25), { ws, hs });  // 胸腹浅黄绿
  B.set({ col: G2 });
  for (const s of [-1, 1]) B.sphere(1, at(s * 0.045, 0.1, -0.01, 0, [0.02, 0.07, 0.05], -0.35), { ws: 8, hs: 5 }); // 翅
  B.set({ col: G });
  B.sphere(0.04, at(0, 0.2, 0.025), { ws, hs });                                // 头
  // 尾：长而下垂
  B.set({ col: G2 });
  B.add(new THREE.ConeGeometry(0.025, 0.16, lod === 0 ? 6 : 4).rotateX(Math.PI), at(0, -0.02, -0.045, 0, 1, -0.35));
  // 红嘴（钩喙）
  B.set({ col: [0.55, 0.06, 0.03], z: 0.4 });
  B.add(new THREE.ConeGeometry(0.016, 0.04, 6).rotateX(Math.PI / 2), at(0, 0.19, 0.068, 0, 1, 0.5));
  if (lod === 0) {
    B.set({ col: [0.01, 0.01, 0.01], z: 0.2 });
    for (const s of [-1, 1]) B.sphere(0.0065, at(s * 0.03, 0.21, 0.048), { ws: 6, hs: 4 });
    B.set({ col: [0.02, 0.03, 0.02], z: 0.6 });
    B.torus(0.03, 0.004, at(0, 0.175, 0.02, 0, 1, Math.PI / 2 - 0.3), { rs: 4, ts: 12 });   // 颈上黑环
  }
  B.set({ col: [0.3, 0.25, 0.22], z: 0.7 });
  for (const s of [-1, 1]) B.cyl(0.006, 0.006, 0.025, 4, at(s * 0.018, 0, 0.005));
}

/** 鹦鹉架（挂式）：铜钩、吊杆、半圆提梁、横杆（两端食水小罐），鹦哥立于横杆中。总高 1，原点 = 吊钩 */
export function parrotStand(lod = 0) {
  const P = new Parts();
  const W = P.get('paint');
  const seg = lod === 0 ? 10 : 5;
  // 吊链 / 吊杆
  W.set({ col: BRASS, z: 0.35, w: 1, ao: 1 });
  if (lod === 0) W.torus(0.025, 0.004, M(0, -0.015, 0, 0, 1, Math.PI / 2), { rs: 4, ts: 12 });
  W.cyl(0.005, 0.005, 0.3, 5, M(0, -0.33, 0));
  // 半圆提梁：自横杆两端拱起到吊杆
  const yb = -0.72, hw = 0.24;
  const arc = [];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; arc.push(V(-Math.cos(a) * hw, yb + Math.sin(a) * 0.39, 0)); }
  W.tube(arc, 0.0055, lod === 0 ? 5 : 3, null, { segs: lod === 0 ? 24 : 10 });
  // 横杆（漆木）
  W.set({ col: [0.12, 0.05, 0.03], z: 0.4, w: 0 });
  W.cyl(0.011, 0.011, hw * 2 + 0.06, seg, M(-hw - 0.03, yb, 0, 0, 1, 0, -Math.PI / 2));
  // 两端小罐（青花小瓷罐，白地）
  for (const s of [-1, 1]) {
    W.set({ col: [0.6, 0.6, 0.58], z: 0.15, w: 0 });
    W.lathe([[0.001, 0], [0.022, 0], [0.03, 0.02], [0.028, 0.045], [0.024, 0.05], [0.001, 0.05]], seg, M(s * (hw - 0.035), yb + 0.011, 0));
    if (lod === 0) { W.set({ col: [0.05, 0.09, 0.3], z: 0.2 }); W.cyl(0.0305, 0.0305, 0.008, seg, M(s * (hw - 0.035), yb + 0.03, 0)); }
  }
  parrot(W, M(0.03, yb + 0.011, 0, 0.35), lod);
  return normHang(P.build(), 0.75);
}

/** 鸟笼：圆笼（竹丝 + 漆木底圈 + 穹顶 + 提钩），内一只小鹦哥。总高 1，原点 = 吊钩 */
export function birdCage(lod = 0) {
  const P = new Parts();
  const W = P.get('paint');
  const R = 0.17, H = 0.36, nb = [24, 12, 0][lod], seg = [20, 10, 8][lod];
  const yTop = -0.1, yBot = yTop - 0.06 - H;
  // 提钩
  W.set({ col: BRASS, z: 0.35, w: 1, ao: 1 });
  W.torus(0.03, 0.004, M(0, -0.03, 0, 0, 1, Math.PI / 2), { rs: 4, ts: 12 });
  W.cyl(0.005, 0.005, 0.07, 5, M(0, yTop - 0.01, 0));
  // 穹顶（竹丝收拢）
  W.set({ col: BAMBOO, z: 0.7, w: 0 });
  const dome = (r) => [[0.02, yTop], [r * 0.5, yTop - 0.02], [r * 0.85, yTop - 0.045], [r, yTop - 0.06]];
  if (lod < 2) {
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      const pts = dome(R).map(([r, y]) => V(s * r, y, c * r));
      pts.push(V(s * R, yBot + 0.03, c * R));
      W.tube(pts, 0.0028, 3, null, { segs: 8 });
    }
    // 箍：上、中、下
    W.set({ col: [0.2, 0.12, 0.05], z: 0.5 });
    for (const y of [yTop - 0.06, yTop - 0.06 - H * 0.62]) W.torus(R, 0.004, M(0, y, 0, 0, 1, Math.PI / 2), { rs: 4, ts: seg });
  } else {
    // 远景：半透的笼体用一个淡竹色圆柱 + 穹顶代替
    W.cyl(R, R, H, seg, M(0, yBot + 0.03, 0), { open: true });
    W.lathe(dome(R), seg);
  }
  // 底：漆木底圈 + 底板
  W.set({ col: [0.16, 0.06, 0.03], z: 0.4, w: 0 });
  W.cyl(R + 0.012, R + 0.012, 0.045, seg, M(0, yBot - 0.015, 0));
  W.cyl(R * 0.9, R * 0.9, 0.012, seg, M(0, yBot - 0.025, 0));
  // 横杆 + 鹦哥
  if (lod < 2) {
    W.set({ col: [0.25, 0.17, 0.08], z: 0.6 });
    W.cyl(0.006, 0.006, R * 1.8, 5, M(-R * 0.9, yBot + 0.12, 0, 0, 1, 0, -Math.PI / 2));
    parrot(W, M(0, yBot + 0.126, 0.01, 0.6, 0.62), lod);
  }
  return normHang(P.build(), -(yBot - 0.04));
}

/** 石桌石凳一组：圆石桌（鼓腹桌墩）+ 四个鼓墩石凳。总高 1（桌面高 0.8 m），原点 = 桌心地面 */
export function stoneTableSet(lod = 0, { stools = 4, rot = 0.4 } = {}) {
  const P = new Parts();
  const S = P.get('qingbaishi');
  const seg = [28, 14, 8][lod];
  S.set({ col: [0.7, 0.72, 0.74], ao: 1, cav: 0, edge: 0.3 });
  // 桌墩：下大上小的鼓腹墩 + 桌面
  S.lathe([[0.001, 0], [0.3, 0], [0.3, 0.06], [0.26, 0.1], [0.2, 0.2], [0.19, 0.45], [0.22, 0.62], [0.26, 0.68], [0.26, 0.72], [0.001, 0.72]], seg);
  S.lathe([[0.001, 0.72], [0.47, 0.72], [0.5, 0.75], [0.5, 0.78], [0.48, 0.8], [0.001, 0.8]], seg);
  // 鼓墩石凳：鼓腹、上下两道乳钉箍
  const stool = (m) => {
    S.lathe([[0.001, 0], [0.15, 0], [0.18, 0.06], [0.2, 0.2], [0.2, 0.26], [0.18, 0.4], [0.15, 0.45], [0.001, 0.45]], Math.max(8, seg - 6), m);
    if (lod === 0) for (const y of [0.07, 0.39]) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, r = y < 0.2 ? 0.184 : 0.172;
        S.sphere(0.011, m.clone().multiply(M(Math.sin(a) * r, y, Math.cos(a) * r)), { ws: 5, hs: 4 });
      }
    }
  };
  for (let i = 0; i < stools; i++) {
    const a = rot + (i / stools) * Math.PI * 2;
    stool(M(Math.sin(a) * 0.82, 0, Math.cos(a) * 0.82, a));
  }
  return normalize(P.build({ yAO: [0.12, 0.35] }), 0.8);
}

/**
 * 上马石：长方青石墩，一端出两级踏步。原点在地面，长边沿 x（踏步在 -x 端），面朝 +Z；总高 1（归一化前 0.66 m）。
 * lod 0 正侧面各一道浅刻的长方开光（如意角），顶面压一道细边。
 */
export function mountingBlock(lod = 0) {
  const P = new Parts();
  const S = P.get('qingbaishi');
  const H = 0.66, Wd = 0.62;
  S.set({ col: [0.64, 0.66, 0.68], ao: 1, cav: 0, edge: 0.4 });
  // 主墩 + 两级踏步（每级高 0.22、深 0.26）
  S.boxB(0.62, H, Wd, 0.24, 0, 0);
  S.boxB(0.26, H * 2 / 3, Wd, -0.2, 0, 0);
  S.boxB(0.26, H / 3, Wd, -0.46, 0, 0);
  if (lod === 0) {
    // 开光：两长面各一块微凸的板心（凹框由 cav 着暗），踏步立面各一道细线
    S.set({ col: [0.6, 0.62, 0.64], cav: 0.7, edge: 0 });
    for (const sz of [-1, 1]) S.boxB(0.46, 0.4, 0.008, 0.24, 0.12, sz * (Wd / 2 + 0.002));
    S.set({ col: [0.66, 0.68, 0.7], cav: 0, edge: 0.6 });
    S.boxB(0.64, 0.025, Wd + 0.02, 0.24, H - 0.025, 0);
  }
  return normalize(P.build({ yAO: [0.05, 0.25] }), H);
}

/** 湘妃竹墩：竹丝编鼓墩（斑竹紫褐斑），上下各一道竹箍、顶面藤编坐面。原点在地面，总高 1（归一化前 0.46 m） */
export function bambooStool(lod = 0) {
  const P = new Parts();
  const W = P.get('paint');
  const H = 0.46, seg = [18, 10, 6][lod];
  const BAM = [0.42, 0.3, 0.13], SPOT = [0.14, 0.06, 0.035], RIM = [0.3, 0.19, 0.08];
  W.set({ col: BAM, z: 0.55, w: 0, ao: 1 });
  W.lathe([[0.001, 0.0], [0.15, 0.0], [0.19, 0.08], [0.205, 0.22], [0.19, 0.37], [0.155, H - 0.02], [0.001, H - 0.02]], seg);
  W.set({ col: RIM, z: 0.5 });
  for (const [y, r] of [[0.015, 0.155], [H - 0.03, 0.16]]) W.torus(r, 0.014, M(0, y, 0, 0, 1, Math.PI / 2), { rs: 4, ts: seg });
  W.set({ col: [0.5, 0.4, 0.22], z: 0.7 });
  W.cyl(0.15, 0.15, 0.012, seg, M(0, H - 0.022, 0));
  if (lod === 0) {
    // 竹丝竖向接缝与斑点
    W.set({ col: SPOT, z: 0.6 });
    let h = 11;
    const rnd = () => { h = (h * 9301 + 49297) % 233280; return h / 233280; };
    for (let i = 0; i < 36; i++) {
      const a = rnd() * Math.PI * 2, y = 0.06 + rnd() * 0.32;
      const r = 0.19 + 0.015 * Math.sin((y / 0.46) * Math.PI) + 0.004;
      W.sphere(1, M(Math.sin(a) * r, y, Math.cos(a) * r, a, [0.012 + rnd() * 0.01, 0.008 + rnd() * 0.006, 0.003]), { ws: 6, hs: 4 });
    }
  }
  return normalize(P.build(), H);
}

// ------------------------------------------------------------------ 家禽：鸡（母鸡 / 公鸡）、麻鸭、白鹅
// 原点在脚下地面，面朝 +Z；总高 1。
function legsOf(B, y, xs, col, lod) {
  B.set({ col, z: 0.6, w: 0 });
  for (const x of xs) B.cyl(0.008, 0.007, y, lod === 0 ? 5 : 3, M(x, 0, 0));
  if (lod === 0) for (const x of xs) B.box(0.03, 0.006, 0.04, M(x, 0.003, 0.012));
}

/** 鸡：kind 'hen'（黄褐麻羽）| 'rooster'（红冠、深红褐、墨绿镰尾） */
export function chicken(lod = 0, kind = 'hen') {
  const P = new Parts();
  const B = P.get('paint');
  const roo = kind === 'rooster';
  const ws = lod === 0 ? 12 : 6, hs = lod === 0 ? 8 : 4;
  const body = roo ? [0.3, 0.1, 0.035] : [0.36, 0.2, 0.08];
  const yL = roo ? 0.13 : 0.1;
  legsOf(B, yL + 0.04, [-0.035, 0.035], [0.5, 0.36, 0.08], lod);
  B.set({ col: body, z: 0.75, w: 0, ao: 1 });
  B.sphere(1, M(0, yL + 0.1, 0, 0, [0.1, 0.1, 0.15], 0.15), { ws, hs });               // 身
  B.set({ col: roo ? [0.42, 0.18, 0.04] : body });
  B.sphere(1, M(0, yL + 0.2, 0.1, 0, [0.05, 0.08, 0.05], -0.4), { ws, hs });            // 颈
  B.sphere(0.045, M(0, yL + 0.27, 0.13), { ws, hs });                                   // 头
  // 冠、肉垂
  B.set({ col: [0.5, 0.03, 0.02], z: 0.5 });
  B.box(0.012, roo ? 0.05 : 0.022, roo ? 0.07 : 0.04, M(0, yL + 0.32, 0.13));
  if (lod === 0) B.sphere(1, M(0, yL + 0.23, 0.165, 0, [0.012, roo ? 0.03 : 0.015, 0.012]), { ws: 6, hs: 4 });
  // 喙
  B.set({ col: [0.55, 0.42, 0.12], z: 0.4 });
  B.add(new THREE.ConeGeometry(0.012, 0.035, 5).rotateX(Math.PI / 2), M(0, yL + 0.265, 0.185));
  // 尾
  if (roo) {
    B.set({ col: [0.02, 0.06, 0.04], z: 0.35 });
    for (let i = 0; i < (lod === 0 ? 5 : 2); i++) {
      const s = (i - 2) * 0.012;
      B.tube([V(s, yL + 0.15, -0.12), V(s * 1.5, yL + 0.3, -0.2), V(s * 2, yL + 0.25, -0.3), V(s * 2, yL + 0.1, -0.33)], 0.012 - i * 0.0015, 3, null, { segs: 8 });
    }
  } else {
    B.set({ col: [0.2, 0.1, 0.04], z: 0.75 });
    B.add(new THREE.ConeGeometry(0.05, 0.12, 5), M(0, yL + 0.2, -0.13, 0, 1, -0.6));
  }
  if (lod === 0) { B.set({ col: [0.02, 0.015, 0.01], z: 0.2 }); for (const s of [-1, 1]) B.sphere(0.006, M(s * 0.04, yL + 0.28, 0.145), { ws: 5, hs: 4 }); }
  return normalize(P.build({ yAO: [0.08, 0.3] }), roo ? 0.5 : 0.42);
}

/** 麻鸭：褐麻羽、扁嘴、短腿 */
export function duck(lod = 0) {
  const P = new Parts();
  const B = P.get('paint');
  const ws = lod === 0 ? 12 : 6, hs = lod === 0 ? 8 : 4;
  legsOf(B, 0.06, [-0.04, 0.04], [0.6, 0.3, 0.06], lod);
  B.set({ col: [0.26, 0.18, 0.1], z: 0.7, w: 0, ao: 1 });
  B.sphere(1, M(0, 0.13, 0, 0, [0.11, 0.08, 0.18], 0.1), { ws, hs });
  B.set({ col: [0.2, 0.14, 0.08] });
  B.sphere(1, M(0, 0.21, 0.12, 0, [0.04, 0.07, 0.04], -0.25), { ws, hs });
  B.set({ col: [0.16, 0.11, 0.06] });
  B.sphere(0.045, M(0, 0.28, 0.15), { ws, hs });
  B.set({ col: [0.45, 0.35, 0.08], z: 0.4 });
  B.box(0.04, 0.014, 0.065, M(0, 0.27, 0.215));
  B.set({ col: [0.22, 0.16, 0.09], z: 0.7 });
  B.add(new THREE.ConeGeometry(0.05, 0.08, 5), M(0, 0.16, -0.18, 0, 1, -1.1));
  if (lod === 0) { B.set({ col: [0.02, 0.015, 0.01], z: 0.2 }); for (const s of [-1, 1]) B.sphere(0.006, M(s * 0.038, 0.29, 0.165), { ws: 5, hs: 4 }); }
  return normalize(P.build({ yAO: [0.06, 0.3] }), 0.33);
}

/** 白鹅（中国鹅）：白羽、长颈、橙喙、额上肉瘤 */
export function goose(lod = 0) {
  const P = new Parts();
  const B = P.get('paint');
  const ws = lod === 0 ? 14 : 7, hs = lod === 0 ? 9 : 5;
  const Wt = [0.62, 0.61, 0.57];
  legsOf(B, 0.1, [-0.05, 0.05], [0.6, 0.3, 0.05], lod);
  B.set({ col: Wt, z: 0.7, w: 0, ao: 1 });
  B.sphere(1, M(0, 0.22, -0.02, 0, [0.15, 0.13, 0.25], 0.12), { ws, hs });
  // 颈：弯曲的管
  B.tube([V(0, 0.28, 0.17), V(0, 0.4, 0.21), V(0, 0.52, 0.2), V(0, 0.6, 0.18)], (t) => 0.045 - 0.015 * t, lod === 0 ? 8 : 5, null, { segs: 10 });
  B.sphere(0.045, M(0, 0.62, 0.19), { ws, hs });
  B.set({ col: [0.6, 0.3, 0.04], z: 0.4 });
  B.add(new THREE.ConeGeometry(0.022, 0.08, 6).rotateX(Math.PI / 2), M(0, 0.61, 0.255, 0, 1, 0.2));
  B.sphere(0.02, M(0, 0.65, 0.225), { ws: 6, hs: 4 });                                  // 肉瘤
  B.set({ col: Wt, z: 0.7 });
  B.add(new THREE.ConeGeometry(0.07, 0.1, 5), M(0, 0.27, -0.27, 0, 1, -1.2));
  if (lod === 0) { B.set({ col: [0.02, 0.015, 0.01], z: 0.2 }); for (const s of [-1, 1]) B.sphere(0.0075, M(s * 0.04, 0.63, 0.205), { ws: 5, hs: 4 }); }
  return normalize(P.build({ yAO: [0.08, 0.3] }), 0.7);
}
