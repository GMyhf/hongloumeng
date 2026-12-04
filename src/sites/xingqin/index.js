// 省亲别墅（第 1 轮 xingqin）：布局与组织。名物依据见 src/modules/xingqin.js 文件头。
// 局部坐标（CSite）：原点 = L.SITES.xingqin.center，+z = 正面（南），+x = 东（heading 180 时）。
// 中轴自南而北：甬路 → 玉石牌坊"天仙宝境" → 红墙三券宫门 → 前院（御路、青松、玉兰、东西配殿、抄手游廊）
//   → 月台 + 正殿"顾恩思义" → 后院高台上的三层"大观楼"，东飞楼"缀锦阁"、西飞楼"含芳阁"，复道相连。
// 细节按到各镜头的可见距离逐座取（lodAt），镜头 7 中景 0.6–0.8×quality.detail，镜头 11 远景 lod 'far'。
import * as ARCH from '../../arch-cn/index.js';
import { box } from '../../arch-cn/geom.js';
import { heightAt } from '../../world/heightfield.js';
import * as L from '../../world/layout.js';
import { siteOf, newOut, finishOut, bays, viewDistance } from '../common.js';
import { buildJadePaifang } from './paifang.js';
import { buildSanquanGate } from './gongmen.js';
import { buildFudao } from './fudao.js';

/** 局部点的镜头可见距离 → { detail, lod } */
export function lodAt(engine, S, lx, lz, r = 15) {
  const [x, z] = S.w(lx, lz);
  const d = viewDistance(x, z, r);
  const q = engine.quality.detail;
  if (!Number.isFinite(d)) return { detail: Math.min(q, 0.3), lod: 'far', d };
  if (d < 60) return { detail: q, lod: 'near', d };
  if (d < 110) return { detail: q * 0.8, lod: 'near', d };
  if (d < 220) return { detail: q * 0.62, lod: 'near', d };
  return { detail: Math.min(q, 0.35), lod: 'far', d };
}

export function buildXingqinSite(engine) {
  const t0 = performance.now();
  const out = newOut('xingqin');
  const S = siteOf(engine, 'xingqin', out);
  const Y = S.top;                                   // 院面
  const LOG = [];
  // 局部 → CSite 的逆变换（读别的锚点用）
  const toLocal = (x, z) => { const dx = x - S.cx, dz = z - S.cz; return [dx * S.c - dz * S.s, dx * S.s + dz * S.c]; };
  const put = (g, lx, lz, face, o = {}) => { S._place(g, lx, lz, face, o); LOG.push(`${o.name || g.name} ${Math.round((g.userData.triangles || 0) / 1e3)}k`); return g; };

  // ---------------------------------------------------------------- 尺度
  const FW = 38, BW = -39, SX = 45;                  // 前墙、后墙、两侧墙（局部）
  const pfLz = Math.max(FW + 9, toLocal(...L.SITES.paifang.center)[1]);   // 牌坊在中轴上，取 paifang 锚点的进深

  // ---------------------------------------------------------------- 铺地
  S.court(-SX + 1, BW + 1, SX - 1, FW - 1.6, 'paving');
  S.court(-2.4, 17.5, 2.4, FW - 1.6, 'marble', { top: S.y0 + 0.14, depth: 0.3, fp: false });            // 御路
  S.court(-15, FW + 1.6, 15, pfLz + 5, 'paving', { fp: true });                                          // 宫门前广场
  S.clear(-16, pfLz + 5, 16, pfLz + 42);                                                                 // 中轴南望的视廊（不让随机林带挡住牌坊）
  {
    const [ax, az] = S.w(0, pfLz + 3), [bx, bz] = S.w(0, pfLz + 40);
    out.groups.push(ARCH.buildPavingPath([[ax, az], [bx, bz]], { width: 5, style: 'slab', heightAt, detail: S.detail }));
  }

  // ---------------------------------------------------------------- 玉石牌坊"天仙宝境"
  {
    const [px, pz] = S.w(0, pfLz);
    const yg = S.y0 + 0.1;                                // 站在宫门前广场的铺地上
    void px; void pz;
    const l = lodAt(engine, S, 0, pfLz, 10);
    const pf = buildJadePaifang({ yWorld: yg, detail: l.detail, lod: l.lod, rng: 'hlm-tianxianbaojing' });
    put(pf, 0, pfLz, 'S', { y: yg, slots: true, text: '天仙宝境', name: '天仙宝境', kind: 'paifang' });
  }

  // ---------------------------------------------------------------- 红墙三券宫门 + 宫墙
  {
    const l = lodAt(engine, S, 0, FW, 14);
    const g = buildSanquanGate({ width: 22, depth: 3.4, height: 6.2, yWorld: Y, detail: l.detail, lod: l.lod, rng: 'hlm-sanquan' });
    put(g, 0, FW, 'S', { y: Y - 0.1, slots: true, name: '宫门', kind: 'gate' });
    const wl = lodAt(engine, S, SX, 0, 50);
    S.wall([[-10.9, FW], [-SX, FW], [-SX, BW], [SX, BW], [SX, FW], [10.9, FW]], 'red', { height: 5.0, y: Y - 0.3 });
    void wl;
  }

  // ---------------------------------------------------------------- 前院：东西配殿 + 抄手游廊
  for (const s of [-1, 1]) {
    const l = lodAt(engine, S, s * 30, 22, 10);
    const g = ARCH.buildHall({
      bays: bays(5, 3.6), depth: 8, roof: 'xieshan', tiles: 'yellow_green_edge', dougong: 'sandou', painting: 'xuanzi',
      platform: { height: 0.8, material: 'marble', steps: 'front' }, doors: { front: 'mixed', back: 'wall', sides: 'wall' },
      plaque: false, rng: S.rng('peidian'), detail: l.detail, lod: l.lod,
    });
    put(g, s * 30, 22, s > 0 ? 'W' : 'E', { name: s > 0 ? '东配殿' : '西配殿' });
  }
  const corrOpts = (l) => ({ width: 2.8, height: 3.0, bay: 3.3, tiles: 'yellow', painting: 'xuanzi', columnColor: 'red', seats: 'none', floorH: 0.35, rng: S.rng('lang'), detail: l.detail * 0.7, lod: l.lod });   // 前段在宫墙后、镜头 7 看不到，细节压低
  for (const s of [-1, 1]) {
    const l = lodAt(engine, S, s * 40, 20, 25);
    const P = [[s * 11.6, FW - 2.0], [s * 42.4, FW - 2.0], [s * 42.4, 3.0], [s * 18.6, 3.0]].map(([lx, lz]) => { const [x, z] = S.w(lx, lz); return [x, Y, z]; });
    const g = ARCH.buildCorridor(P, { ...corrOpts(l), name: s > 0 ? '东抄手廊' : '西抄手廊', lanternKind: 'palace' });
    ARCH.footprintTo(engine, g);
    ARCH.publishSlots(engine, g);   // r3：抄手廊下宫灯（行宫）
    out.groups.push(g);
    LOG.push(`${g.name} ${Math.round(g.userData.triangles / 1e3)}k`);
  }

  // ---------------------------------------------------------------- 正殿"顾恩思义" + 月台
  let hallInfo;
  {
    const l = lodAt(engine, S, 0, 0, 18);
    const b = bays(7, 4.8);
    const g = ARCH.buildHall({
      bays: b, depth: 14.5, columnHeight: 5.0, roof: 'xieshan', tiles: 'yellow', dougong: 'wucai', painting: 'hexi',
      platform: { height: 1.8, material: 'marble', balustrade: true, steps: [{ side: 'front', width: 17 }] },
      doors: { front: 'doors', back: 'mixed', sides: 'wall' }, plaque: 'outer', rng: S.rng('zhengdian'), detail: l.detail, lod: l.lod,
    });
    put(g, 0, 0, 'S', { slots: true, text: '顾恩思义', name: '顾恩思义', kind: 'hall' });
    hallInfo = { pz: g.userData.footprint.hd, hw: g.userData.footprint.hw, ph: 1.8 };
    // 月台：汉白玉须弥座，三面栏杆；正面踏跺 + 丹陛（卷草浮雕），东西两侧踏跺
    const mk = new ARCH.Kit('月台');
    const z0 = 9.0, z1 = 17.0, x0 = -14, x1 = 14, h = 1.8;
    ARCH.platform(mk, { x0, x1, z0, z1, h, material: 'marble', steps: [{ side: 'front', width: 6.4 }, { side: 'left', width: 3.2 }, { side: 'right', width: 3.2 }], detail: l.detail, lod: l.lod });
    const BL = (pts) => ARCH.balustrade(mk, pts.map(([x, z]) => [x, h, z]), { matKey: 'marble', detail: l.detail, lod: l.lod, endPosts: true });
    const e = 0.12, fs = 3.2 + 0.42 + 0.1, ss = 1.6 + 0.42 + 0.1, zc = (z0 + z1) / 2;
    BL([[x0 + e, z0 + 0.2], [x0 + e, zc - ss]]); BL([[x0 + e, zc + ss], [x0 + e, z1 - e], [-fs, z1 - e]]);
    BL([[fs, z1 - e], [x1 - e, z1 - e], [x1 - e, zc + ss]]); BL([[x1 - e, zc - ss], [x1 - e, z0 + 0.2]]);
    if (l.lod !== 'far') {
      // 丹陛石：正面踏跺中间的斜置雕石（卷草 aux.w 7.1）
      const n = Math.max(1, Math.round(h / 0.15)), run = n * 0.32;
      const M = mk.mb('marble');
      const a = [[-1.3, h + 0.03, z1], [1.3, h + 0.03, z1]], b2 = [[-1.3, 0.05, z1 + run], [1.3, 0.05, z1 + run]];
      M.quad(b2[0], b2[1], a[1], a[0], null, [0.1, 1.2, S.y0 + 0.2, 7.1]);
      void box;
    }
    const mg = mk.finalize();
    mg.userData.footprint = { hw: (x1 - x0) / 2, hd: (z1 - z0) / 2 + 1.5 };
    put(mg, 0, 0, 'S', { name: '月台', kind: 'platform', lanterns: false });
    // 月台陈设：铜鼎、铜鹤（道具代理消费 urn 挂点）
    for (const s of [-1, 1]) {
      S.slot('urn', s * 6.5, 12.6, { y: Y + h, kind: 'tripod', tag: 'tripod', size: 1.1 });
      S.slot('urn', s * 11.5, 15.2, { y: Y + h, kind: 'crane', tag: 'crane', size: 1.0 });
      S.slot('urn', s * 7, 30, { kind: 'vat', tag: 'vat', size: 1.6 });
    }
  }

  // ---------------------------------------------------------------- 后院：高台上的大观楼 + 东西飞楼 + 复道
  const TZ = -28, TH = 3.0;
  const FUDAO_GAP = 3.1;                            // r3：复道宽 2.6 + 两侧柱径余量
  const FX = 35, FZ = -21;                          // 东西飞楼中心                         // 大观楼高台中心、台高
  let dgl, fly = {};
  {
    const l = lodAt(engine, S, 0, TZ, 20);
    // 高台（须弥座，正面踏跺 + 栏杆）
    const tk = new ARCH.Kit('大观楼台');
    ARCH.platform(tk, { x0: -17.5, x1: 17.5, z0: -9.5, z1: 9.5, h: TH, material: 'marble', balustrade: true, steps: [{ side: 'front', width: 8 }], detail: l.detail, lod: l.lod });
    const tg = tk.finalize();
    tg.userData.footprint = { hw: 17.5, hd: 9.5 + 4.6 };
    put(tg, 0, TZ, 'S', { name: '大观楼台', kind: 'platform', y: Y });
    dgl = ARCH.buildTower({
      storeys: 3, bays: bays(5, 4.6), depth: 11.5, roof: 'xieshan', tiles: 'yellow', dougong: 'wucai', painting: 'hexi',
      platform: { height: 0.45, material: 'marble', steps: 'front' }, plaque: true, balcony: { pattern: 'wan', frame: 'red', lattice: 'green' },
      // 第 3 轮：二层平坐栏杆在两山开口，东西复道直接接上阳台（复道中线在楼心南 1.0 m）
      balconyGap: [{ side: 'right', at: 1.0, width: FUDAO_GAP }, { side: 'left', at: 1.0, width: FUDAO_GAP }],
      rng: S.rng('daguanlou'), detail: l.detail, lod: l.lod,
    });
    put(dgl, 0, TZ, 'S', { y: Y + TH, slots: true, text: '大观楼', name: '大观楼', kind: 'tower' });
  }
  for (const s of [1, -1]) {
    const name = s > 0 ? '缀锦阁' : '含芳阁';             // 第十八回：东面飞楼"缀锦阁"，西面斜楼"含芳阁"
    const l = lodAt(engine, S, s * FX, FZ, 12);
    const g = ARCH.buildTower({
      storeys: 2, bays: bays(3, 4.2), depth: 9.4, roof: 'xieshan', tiles: 'yellow', dougong: 'sandou', painting: 'hexi',
      platform: { height: 1.1, material: 'marble', steps: 'front' }, plaque: true,
      balconyGap: { side: s > 0 ? 'left' : 'right', at: 1.6, width: FUDAO_GAP },   // r3：朝大观楼一山开口接复道（复道中线在楼心南 1.6 m）
      rng: S.rng('feilou'), detail: l.detail, lod: l.lod,
    });
    put(g, s * FX, FZ, 'S', { slots: true, text: name, name, kind: 'tower' });
    fly[s] = g;
  }
  // 复道：大观楼二层 ↔ 飞楼二层（一折）
  {
    const fh = 0.2;
    const yD = Y + TH + dgl.userData.floors[1] - fh;
    for (const s of [1, -1]) {
      const g = fly[s];
      const yF = Y + g.userData.floors[1] - fh;
      // 端头：平坐栏杆在底层面阔外 0.12 m（buildTower balcony.out）。第 3 轮起栏杆在复道处开口（balconyGap），
      // 复道首末端直抵平坐外沿（原退到栏杆外 0.55 m），廊面与楼面同高、真正接上阳台
      const x0 = (dgl.userData.footprint.w ?? 20) / 2 + 0.12, x1 = FX - (g.userData.footprint.w ?? 12) / 2 - 0.12;
      const xm = (x0 + x1) / 2;
      const loc = [[s * x0, TZ + 1.0, yD], [s * (xm - 1), TZ + 1.0, yD + (yF - yD) * 0.35], [s * (xm + 1), FZ + 1.6, yD + (yF - yD) * 0.65], [s * x1, FZ + 1.6, yF]];
      const P = loc.map(([lx, lz, y]) => { const [x, z] = S.w(lx, lz); return [x, y, z]; });
      const l = lodAt(engine, S, s * xm, (TZ + FZ) / 2, 10);
      const { podium, corridor } = buildFudao(P, { width: 2.6, detail: l.detail, lod: l.lod, rng: S.rng('fudao'), name: s > 0 ? '东复道' : '西复道' });
      for (const gg of [podium, corridor]) { ARCH.footprintTo(engine, gg); out.groups.push(gg); }
      LOG.push(`${corridor.name} ${Math.round((corridor.userData.triangles + podium.userData.triangles) / 1e3)}k`);
    }
  }

  // ---------------------------------------------------------------- 花木：青松拂檐，玉兰绕砌
  const T = (lx, lz, sp, sz) => S.tree(lx, lz, sp, sz);
  for (const s of [-1, 1]) {
    T(s * 9.5, 31, 'pine', 11);  T(s * 19, 29, 'pine', 12.5); T(s * 17, 6, 'pine', 12);
    // 玉兰绕砌（第十七回）：月台两侧、正殿两山与殿后台阶下（第 2 轮由 crabapple 换为 flora 的 magnolia）
    T(s * 16.5, 13.5, 'magnolia', 7);  T(s * 8.5, -12.5, 'magnolia', 6.5); T(s * 21, -6, 'magnolia', 6.5); T(s * 15.5, 19.5, 'magnolia', 6);
    T(s * 24, -35, 'bai', 11); T(s * 40, -33, 'pine', 12); T(s * 40, -10, 'bai', 10.5);
    // 宫墙外：牌坊两侧的古松（孙温图中门前松林）
    T(s * 16, pfLz - 2.5, 'pine', 13.5); T(s * 27, FW + 6, 'pine', 14); T(s * 37, FW + 4, 'pine', 12.5); T(s * 21, pfLz + 4, 'pine', 12);
  }

  const tris = finishOut(engine, out, 'xingqin');
  const ms = Math.round(performance.now() - t0);
  console.log(`[xingqin] ${out.stats.buildings} 座，${(tris / 1e3).toFixed(0)} k 三角形，${ms} ms；地坪 ${S.y0.toFixed(2)}，牌坊进深 ${pfLz.toFixed(1)}；${LOG.join('，')}`);
  return { tris, ms };
}
