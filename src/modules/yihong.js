// yihong：怡红院（贾宝玉）；沁芳溪上的沁芳亭桥、蜂腰桥，滴翠池中的滴翠亭。
// 第十七回怡红院："一带粉垣，数本垂柳"；"进了门，两边尽是游廊相接，院中点衬几块山石，一边种几本芭蕉，
// 那一边是一树西府海棠"（蕉棠两植）；"五间抱厦，上悬'怡红快绿'"。
// 沁芳亭："石桥三港，兽面衔吐；桥上有亭"。滴翠亭（第二十七回）："四面俱是游廊曲栏，盖在池中水上"。
// 阶段 0 体量，第 1 轮 yihong 代理细化（芭蕉、海棠、游廊、门窗花样）。
import * as ARCH from '../arch-cn/index.js';
import * as L from '../world/layout.js';
import { heightAt } from '../world/heightfield.js';
import { siteOf, newOut, finishOut, siteTest, bridgeBetween, shoreFrom, waterBase } from '../sites/common.js';

/** 跨溪石桥（世界坐标两岸点）：type arch1 | arch3 | flat；返回 Group（已登记占地） */
function streamBridge(engine, out, p0, p1, o) {
  const Lb = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const y = Math.max(heightAt(...p0), heightAt(...p1), L.GROUND);
  const g = ARCH.buildBridge({ type: o.type, span: Lb, width: o.width ?? 4.5, material: o.material ?? 'marble', deckY: o.deckY, rail: o.rail, waterY: L.WATER_LEVEL - y, rng: engine.rng(o.name), detail: o.detail ?? engine.quality.detail });
  g.position.set((p0[0] + p1[0]) / 2, y, (p0[1] + p1[1]) / 2);
  g.rotation.y = Math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0]);
  g.name = o.name;
  g.updateMatrixWorld(true);
  ARCH.footprintTo(engine, g);
  out.groups.push(g);
  return { g, y };
}

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('yihong');
  // ---- 怡红院
  const S = siteOf(engine, 'yihong', out);
  const c = S.courtyard({
    x: 0, z: 0, w: 56, d: 44,
    main: { n: 5, bw: 3.6, depth: 9, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', porch: 1.4, platform: { height: 0.7, material: 'bluestone', steps: 'front' } },
    wings: { n: 3, bw: 3.2, depth: 6 },
    gate: 'chuihua', wall: 'white', slots: false, trees: ['peach', 'bamboo'],
  });
  // 五间抱厦（正房前接出），挂"怡红快绿"
  S.hall(0, c.mz + 9 / 2 + 2.4, 'S', { n: 5, bw: 3.4, depth: 4.8, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', porch: 0, doors: { front: 'mixed', back: 'open', sides: 'windows' }, platform: { height: 0.7, material: 'bluestone', steps: 'front' } }, { slots: true, text: '怡红快绿', name: '怡红院' });
  // ---- 沁芳亭桥：三孔石桥跨沁芳溪（南北向），桥心方亭
  const qp = L.SITES.qinfangting.center;
  const n0 = shoreFrom(qp, 0, 2.0), s0 = shoreFrom(qp, 180, 2.0);
  if (n0 && s0) {
    const { g, y } = streamBridge(engine, out, s0, n0, { type: 'arch3', width: 5, material: 'marble', name: '沁芳桥' });
    const dy = y + (g.userData.deckY ? g.userData.deckY(0) : 1.5);
    const pv = ARCH.buildPavilion({ shape: 'square', size: 4.6, tiles: 'grey', painting: 'suzhi', columnColor: 'red', platform: { height: 0.12, material: 'marble', steps: 0 }, finial: 'tile', rng: engine.rng('qinfangting'), detail: engine.quality.detail });
    ARCH.placeOnSite(engine, pv, [qp[0], dy, (n0[1] + s0[1]) / 2], 90);
    pv.name = '沁芳亭';
    out.groups.push(pv);
  }
  // ---- 蜂腰桥：沁芳溪上的单孔小石桥
  const fy = L.SITES.fengyao.center;
  const fn = shoreFrom(fy, 0, 1.5), fs = shoreFrom(fy, 180, 1.5);
  if (fn && fs) streamBridge(engine, out, fs, fn, { type: 'arch1', width: 2.6, material: 'bluestone', name: '蜂腰桥' });
  // ---- 滴翠亭：池中方亭，东西两道曲桥接岸
  const dc = L.SITES.dicui.center;
  const b = waterBase(dc[0], dc[1], 0.9);
  const dp = ARCH.buildPavilion({ shape: 'square', size: 5.2, tiles: 'grey', painting: 'suzhi', columnColor: 'red', seats: true, platform: { height: b.height, material: 'bluestone', steps: 0 }, rng: engine.rng('dicui'), detail: engine.quality.detail });
  ARCH.placeOnSite(engine, dp, [dc[0], b.y, dc[1]], 180);
  dp.name = '滴翠亭';
  out.groups.push(dp);
  for (const brg of [90, 270]) {
    const sh = shoreFrom(dc, brg, 1.5);
    if (!sh) continue;
    const r = (brg * Math.PI) / 180;
    const p0 = [dc[0] + Math.sin(r) * 3.8, dc[1] - Math.cos(r) * 3.8];
    bridgeBetween(engine, out, p0, sh, { type: 'zigzag', width: 1.8, rail: 'wood', detail: engine.quality.detail, name: '滴翠亭曲桥' });
  }
  const tris = finishOut(engine, out, 'yihong');
  console.log(`[yihong] ${out.stats.buildings} 座、桥 ${out.stats.bridges}，${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [3, 2]); }
