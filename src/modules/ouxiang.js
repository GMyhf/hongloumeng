// ouxiang：藕香榭（池中水榭，螃蟹宴处）、紫菱洲缀锦楼（贾迎春）、暖香坞蓼风轩（贾惜春）、芦雪庵。
// 名物依据（详见 src/sites/ouxiang/*.js 文件头）：
//   第三十八回藕香榭："盖在池中，四面有窗，左右有曲廊可通，亦是跨水接岸，后面又有曲折竹桥暗接"；
//     "那山坡下两棵桂花开的又好"；"柱上挂的黑漆嵌蚌的对子……芙蓉影破归兰桨，菱藕香深写竹桥"。
//   第七十九回紫菱洲："岸上的蓼花苇叶，池内的翠荇香菱"；缀锦楼（第三十七回起为迎春住处）。
//   第五十回暖香坞："进了门楼，入了夹道，东西两边皆是过街门……'穿云'……'度月'……进了向南的正门……
//     从里边游廊过去，便是惜春卧房，门斗上有'暖香坞'三个字"；蓼风轩。
//   北溪小石桥（第 2 轮，src/sites/ouxiang/beixi.js）：terrain-water 跨溪点上的单孔青白石拱桥，园路过北溪（第十七回"诸路可通"）。
//   第四十九回芦雪庵："盖在傍山临水河滩之上，一带几间，茅檐土壁，槿篱竹牖，推窗便可垂钓，四面都是芦苇掩覆，
//     一条去径逶迤穿芦度苇过去，便是藕香榭的竹桥了"。
// 第 1 轮 ouxiang 代理：竹桥（真竹构）、池中小岛竹栏、黑漆嵌蚌对子、曲廊石墩、缀锦楼临水平台与菱荇、
//   暖香坞门楼夹道游廊、芦雪庵茅檐土壁（hengwu 的 tiles:'thatch'）竹牖钓台槿篱去径与芦苇挂点。
import { newOut, finishOut, siteTest } from '../sites/common.js';
import { buildOuxiangxie } from '../sites/ouxiang/ouxiangxie.js';
import { buildZiling, buildNuanxiang } from '../sites/ouxiang/ziling.js';
import { buildLuxue } from '../sites/ouxiang/luxue.js';
import { buildBeixiBridge } from '../sites/ouxiang/beixi.js';
import { newCustom, finishCustom } from '../sites/ouxiang/custom.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('ouxiang');
  const C = newCustom();
  const T = {};
  let t = performance.now();
  const ox = buildOuxiangxie(engine, out, C);
  T.ouxiangxie = performance.now() - t; t = performance.now();
  const zl = buildZiling(engine, out, ox.land);
  T.ziling = performance.now() - t; t = performance.now();
  buildNuanxiang(engine, out);
  T.nuanxiang = performance.now() - t; t = performance.now();
  const lx = buildLuxue(engine, out, C);
  T.luxue = performance.now() - t; t = performance.now();
  const bx = buildBeixiBridge(engine, out);
  const tris = finishOut(engine, out, 'ouxiang');
  const ctris = finishCustom(engine, C, 'ouxiang', { noCast: ['couplet'] });
  T.merge = performance.now() - t;
  const ms = Math.round(performance.now() - t0);
  const fmt = (o) => Object.entries(o).map(([k, v]) => `${k} ${Math.round(v)}`).join('、');
  console.log(`[ouxiang] ${out.stats.buildings} 座、桥 ${out.stats.bridges}；建筑 ${(tris / 1e3).toFixed(0)} k + 竹木茅泥 ${(ctris / 1e3).toFixed(0)} k + 菱荇 ${(zl.lingTris / 1e3).toFixed(0)} k 三角形；芦苇挂点 ${lx.reeds}、去径踏石 ${lx.stones}；北溪桥 ${bx ? bx.span.toFixed(1) + ' m' : '无'}；${ms} ms（${fmt(T)}）`);
  engine.registry.ouxiang = { tris: tris + ctris + zl.lingTris, ms };
}

// 第 3 轮 sites：view 2 = 南岸俯看藕香榭南曲廊与小岛西护栏的交接；view 3 = 镜头 13 的凹晶池西望（芦雪庵远景）
export async function test(engine) {
  return siteTest(engine, build, [8, 11, { pos: [-78, 13, 44], target: [-97, 1.5, 26], fov: 50 }, { pos: [-104, 9, 18], target: [-95, 1.2, 28], fov: 55 }]);
}
