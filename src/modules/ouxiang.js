// ouxiang：藕香榭（池中水榭，惜春作画处）、紫菱洲缀锦楼（贾迎春）、暖香坞（蓼风轩，贾惜春）、芦雪庵。
// 第三十八回藕香榭："盖在池中，四面有窗，左右有曲廊可通，亦是跨水接岸，后面又有曲折竹桥暗接"。
// 第四十九回芦雪庵："盖在傍山临水河滩之上，一带几间，茅檐土壁，槿篱竹牖，推窗便可垂钓，四面都是芦苇掩覆"。
// 阶段 0 体量，第 1 轮 ouxiang 代理细化（竹桥、茅檐、芦苇、缀锦楼院落）。
import * as ARCH from '../arch-cn/index.js';
import * as L from '../world/layout.js';
import { siteOf, newOut, finishOut, siteTest, bridgeBetween, shoreFrom, waterBase } from '../sites/common.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('ouxiang');
  const det = engine.quality.detail;
  // ---- 藕香榭：池中三间卷棚歇山水榭，四面槛窗；北、东两道曲桥接岸
  const oc = L.SITES.ouxiang.center;
  const b = waterBase(oc[0], oc[1], 0.9);
  const g = ARCH.buildHall({ n: 3, bays: [3.8, 3.2], depth: 7, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'green', porch: 1.2,
    doors: { front: 'mixed', back: 'windows', sides: 'windows' }, platform: { height: b.height, material: 'bluestone', steps: 'none' }, plaque: true, rng: engine.rng('ouxiang'), detail: det });
  g.name = '藕香榭';
  ARCH.placeOnSite(engine, g, [oc[0], b.y, oc[1]], L.SITES.ouxiang.heading);
  for (const s of engine.slots.plaque || []) if (s.tag === '藕香榭') s.text = '藕香榭';
  out.groups.push(g);
  for (const [brg, rail] of [[0, 'wood'], [90, 'wood']]) {
    const sh = shoreFrom(oc, brg, 1.5);
    if (!sh) continue;
    const r = (brg * Math.PI) / 180;
    bridgeBetween(engine, out, [oc[0] + Math.sin(r) * 6, oc[1] - Math.cos(r) * 6], sh, { type: 'zigzag', width: 1.8, rail, detail: det, name: '藕香榭竹桥' });
  }
  // ---- 紫菱洲缀锦楼：两层卷棚，面东临池
  const Z = siteOf(engine, 'zilingzhou', out);
  Z.courtyard({ x: 0, z: 0, w: 32, d: 30, main: { tower: true, storeys: 2, n: 5, bw: 3.4, depth: 8, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', lower: 'closed' }, wings: false, gate: 'chuihua', wall: 'white', slots: true, mainName: '缀锦楼', trees: ['willow', 'peach'] });
  // ---- 暖香坞（蓼风轩）
  const N = siteOf(engine, 'nuanxiang', out);
  N.courtyard({ x: 0, z: 0, w: 32, d: 30, main: { n: 3, bw: 3.4, depth: 7, roof: 'juanpeng_yingshan', tiles: 'grey', painting: 'suzhi' }, wings: { n: 3, bw: 2.8, depth: 5 }, gate: 'chuihua', wall: 'white', slots: true, mainName: '暖香坞', trees: ['bamboo', 'peach'] });
  // ---- 芦雪庵：临水几间，茅檐（阶段 0 先用灰瓦卷棚悬山）
  const X = siteOf(engine, 'luxue', out);
  X.hall(0, 0, 'S', { n: 5, bw: 3.0, depth: 6, roof: 'juanpeng_xuanshan', tiles: 'grey', painting: 'plain', porch: 0, platform: { height: 0.4, material: 'bluestone', steps: 'front' } }, { slots: true, text: '芦雪庵', name: '芦雪庵' });
  const tris = finishOut(engine, out, 'ouxiang');
  console.log(`[ouxiang] ${out.stats.buildings} 座、桥 ${out.stats.bridges}，${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [8, 11]); }
