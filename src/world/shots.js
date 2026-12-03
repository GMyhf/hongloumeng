// 镜头：与 refs/refN.png（1672×941）一一对应（有参考图时），另加全园鸟瞰。
// fov = 垂直视场角（度）。这里只管构图；每个镜头的光照/调色在 src/world/looks.js。
// 归属：director。构图说明见 docs/COMPOSITION.md。阶段 0 为粗略机位，第 1 轮起按参考图与原著逐轮校准。
// 结构沿用 yuanmingyuan 的 src/world/shots.js。
//
// 机位思路：大观园是私家园林尺度（院落 30–60 m），镜头以"人站在假山、楼上或廊下望去"的中低视点为主
// （高 8–30 m、俯角 10–25°），只有全园鸟瞰是高空。
export const SHOTS = [
  { id: 1, name: '正门·翠嶂', ref: '孙温·大观园全景（正门翠嶂）', pos: [14, 16, 236], target: [0, 5, 150], fov: 42 },          // 园外南望正门，门后一带翠嶂挡住园景
  { id: 2, name: '沁芳亭桥', ref: '孙温·沁芳亭桥', pos: [46, 16, 150], target: [-4, 1.5, 104], fov: 46 },        // 翠嶂北坡下望：沁芳溪、石桥与亭，远处大池
  { id: 3, name: '怡红院', ref: '孙温·怡红院芭蕉', pos: [116, 24, 128], target: [128, 3, 58], fov: 46 },           // 南岸俯看：粉垣、抱厦、蕉棠两植
  { id: 4, name: '潇湘馆', ref: '孙温·潇湘馆竹林', pos: [-48, 18, 160], target: [-96, 3, 122], fov: 44 },         // 东南望：粉垣、千竿翠竹、修舍
  { id: 5, name: '蘅芜苑', ref: null, pos: [-96, 22, -60], target: [-132, 4, -118], fov: 44 },       // 隔芦雪溪北望：清凉瓦舍、玲珑大石、后山
  { id: 6, name: '稻香村', ref: '孙温·稻香村远景', pos: [-126, 20, 136], target: [-168, 3, 82], fov: 44 },        // 东南望：黄泥矮墙、茅屋、杏花与稻畦
  { id: 7, name: '省亲别墅·大观楼', ref: '孙温·大观园全景（省亲别墅）', pos: [32, 26, 64], target: [32, 10, -52], fov: 44 },  // 中轴南望北：玉石牌坊、正殿、大观楼
  { id: 8, name: '藕香榭·紫菱洲', ref: '孙温·藕香榭螃蟹宴', pos: [-24, 14, 52], target: [-112, 2, 6], fov: 46 },    // 大池东南岸西望：池中水榭、竹桥、西岸缀锦楼
  { id: 9, name: '秋爽斋', ref: null, pos: [140, 18, -6], target: [112, 4, -56], fov: 44 },         // 东南望：晓翠堂、梧桐芭蕉
  { id: 10, name: '凸碧山庄·凹晶溪馆', ref: '孙温·凹晶馆联诗', pos: [-34, 16, -60], target: [18, 7, -136], fov: 50 }, // 北望主山：山顶凸碧、山脚临池凹晶
  { id: 11, name: '全园鸟瞰', ref: '孙温·大观园全景', pos: [330, 230, 330], target: [-10, 0, -20], fov: 40 },       // 东南高空俯瞰全园
];

// 开发用（director）：URL 参数 camN=px,py,pz,tx,ty,tz[,fov] 临时覆盖镜头 N 的机位，便于一次构建试多个镜头。
// 例：--params "cam4=853,102,63,822,3,-106,34"。node 端（无 location）不生效。
{
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  if (q) for (const s of SHOTS) {
    const v = q.get('cam' + s.id);
    if (!v) continue;
    const n = v.split(',').map(Number);
    if (n.length < 6 || n.some((x) => !Number.isFinite(x))) continue;
    s.pos = n.slice(0, 3); s.target = n.slice(3, 6); if (n.length > 6) s.fov = n[6];
  }
}
