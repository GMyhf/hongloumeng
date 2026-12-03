// xiaoxiang：潇湘馆（林黛玉）。归属：xiaoxiang。内容在 src/sites/xiaoxiang/（院落、竹林挂点、引泉小石沟）。
// 依据原著（详见 src/sites/xiaoxiang/index.js 文件头）：
//  · 第十七回："一带粉垣，里面数楹修舍，有千百竿翠竹遮映"；"入门便是曲折游廊，阶下石子漫成甬路。
//    上面小小两三间房舍，一明两暗"；"后院有大株梨花兼着芭蕉。又有两间小小退步。后院墙下忽开一隙，得泉一派，
//    开沟仅尺许，灌入墙内，绕阶缘屋至前院，盘旋竹下而出"；匾"有凤来仪"。
//  · 第二十六回："凤尾森森，龙吟细细"。第三十五回："满地下竹影参差，苔痕浓淡"；廊上鹦哥。
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';
import { buildXiaoxiang } from '../sites/xiaoxiang/index.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('xiaoxiang');
  const S = siteOf(engine, 'xiaoxiang', out);
  const { stats, water } = await buildXiaoxiang(engine, S);
  const tris = finishOut(engine, out, 'xiaoxiang');
  const w = await water;
  if (w) { w.name = 'xiaoxiang-brook'; engine.add(w, { castShadow: false, receiveShadow: true }); }
  console.log(`[xiaoxiang] ${out.stats.buildings} 座，${(tris / 1e3).toFixed(0)} k 三角形，竹挂点 ${stats.bamboo}，石沟 ${stats.brook}，LOD ${S.lod}/${S.detail.toFixed(2)}，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [4, { pos: [-84, 14, 150], target: [-96, 1.5, 128], fov: 50 }, { pos: [-90, 30, 90], target: [-96, 1, 118], fov: 50 }]); }
