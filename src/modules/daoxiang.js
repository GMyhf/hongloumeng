// daoxiang：稻香村（李纨）。归属：hengwu（兼管）。内容在 src/sites/daoxiang/（index.js 布局与挂点、farm.js 柴门/青篱/井/酒幌）。
// 茅草屋面（arch-cn tiles 'thatch'）与黄泥墙（buildWall style 'mud'）由本代理在第 1 轮追加进 arch-cn（见 src/arch-cn/API.md）。
//
// 名物依据（第十七回"大观园试才题对额"，庚辰本 / 人文社通行本）：
// - "转过山怀中，隐隐露出一带黄泥筑就矮墙，墙头皆用稻茎掩护。" → 黄泥夯土矮墙（高 1.75 m），墙头盖稻草、两侧垂草梢。
// - "有几百株杏花，如喷火蒸霞一般。" → 村子四周成片的杏（apricot 挂点，preview 约 160 株、high 约 300 株）。
// - "里面数楹茅屋。" → 院内三座茅屋：北五间歇山、东三间悬山、西三间硬山（土壁、本色木柱）。
// - "外面却是桑、榆、槿、柘，各色树稚新条，随其曲折，编就两溜青篱。" → 柴门外两道编篱（木桩 + 编条 + shrub 挂点长出枝叶），
//   沿墙外一段、再夹着土路曲折向南。
// - "篱外山坡之下，有一土井，旁有桔槔辘轳之属。" → 篱东、东侧土坡脚下一口井：夯土井台、青石井圈、辘轳、桔槔（坠石、吊桶）。
// - "下面分畦列亩，佳蔬菜花，漫然无际。" → 篱外南面与两侧的稻畦、菜畦、花畦（field 挂点 kind rice/veg/flower，flora 消费）。
// - 贾政："此处须得一个酒幌……不必华丽，就依外面村庄的式样作来，用竹竿挑在树梢。"宝玉题"杏帘在望"
//   （宝玉引"红杏梢头挂酒旗"）→ 柴门东一株杏树，竹竿挑出青布白边的酒帘，帘上"杏帘在望"四字。
// - "倏尔青山斜阻"、"依山之势"→ 村子北、东两面靠土山（地形由 terrain-water 负责）。元妃省亲后赐名"稻香村"（第十八回）。
// 参考图：孙温 ref6 左上远景（低矮茅屋、田畦层层、粉色杏花）、ref7 上部（茅屋与杏花）。
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';
import { buildDaoxiang } from '../sites/daoxiang/index.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('daoxiang');
  const S = siteOf(engine, 'daoxiang', out);
  const r = buildDaoxiang(engine, S, out);
  const tris = finishOut(engine, out, 'daoxiang');
  const st = r.stats;
  console.log(`[daoxiang] ${out.stats.buildings} 座茅屋，${(tris / 1e3).toFixed(0)} k 三角形；挂点 apricot ${st.apricot}、field ${st.field}、篱 shrub ${st.shrub}；${Math.round(performance.now() - t0)} ms`);
}

// 视角：0 镜头 6；1 柴门与酒幌近景；2 茅屋近景（茅草屋面、土壁）；3 鸟瞰
export async function test(engine) {
  return siteTest(engine, build, [6,
    { pos: [-160, 4.5, 112], target: [-168, 2.5, 94], fov: 50 },
    { pos: [-160, 6, 88], target: [-170, 3, 70], fov: 50 },
    { pos: [-120, 75, 150], target: [-168, 0, 84], fov: 40 }]);
}
