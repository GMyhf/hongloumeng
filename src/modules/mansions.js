// mansions：园外府邸——荣国府、宁国府（多进院落、府墙、群房、两府大门与门前石狮/上马石挂点）、
// 园门前空场与夹道、会芳园（天香楼、丛绿堂、凝曦轩、逗蜂轩、登仙阁；溪池是沁芳溪的源头）。
// 归属：city（第 2 轮）。内容在 src/sites/mansions/（plan.js 平面与原著依据，index.js 建造）；
// 地面（砖墁院落、甬路、土路夹道、宁荣街、会芳园草地）由 src/terrain/city-ground.js 在地形着色里画。
// 依据原著（详见 src/sites/mansions/plan.js 文件头）：
//  · 第三回："街北蹲着两个大石狮子，三间兽头大门"；荣府"五间大正房……轩昂壮丽"（荣禧堂）；贾母院"正面五间上房"。
//  · 第四回：梨香院在荣府东北角，"西南有一角门，通一夹道"。
//  · 第十六回："会芳园本是从北拐角墙下引来一股活水"；第十一回会芳园"小桥通若耶之溪"、凝曦轩；第十三回天香楼。
import { newOut, finishOut, siteTest } from '../sites/common.js';
import { buildMansions } from '../sites/mansions/index.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('mansions');
  const { st, cheapMesh, water, cheapTris } = await buildMansions(engine, out);
  const tris = finishOut(engine, out, 'mansions');
  if (cheapMesh) engine.add(cheapMesh, { castShadow: false, receiveShadow: true });
  for (const w of water.parts) engine.add(w, { castShadow: false, receiveShadow: true });
  engine.registry.mansions = { waterLevel: water.level };
  console.log(`[mansions] 院落/单体 近 ${st.near}、中远 ${st.mid}、远景简模 ${st.hidden}；墙 ${st.walls} 段；树挂点 ${st.trees}；石狮/上马石挂点 ${st.slots}；` +
    `${(tris / 1e3).toFixed(0)} k + 简模 ${(cheapTris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) {
  return siteTest(engine, build, [11, 1,
    { pos: [140, 70, 300], target: [60, 0, 200], fov: 50 },      // 荣府北部、梨香院、园门前空场（东南高处）
    { pos: [200, 80, 60], target: [280, 0, -110], fov: 50 },      // 会芳园（西南高处北望）
  ]);
}
