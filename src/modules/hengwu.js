// hengwu：蘅芜苑（薛宝钗）。归属：hengwu。内容在 src/sites/hengwu/（index.js 院落与异草挂点、bridge.js 折带朱栏板桥）。
//
// 名物依据（庚辰本 / 人文社通行本）：
// - 第十七回"大观园试才题对额"：
//   · "忽见柳阴中又露出一个折带朱栏板桥来，度过桥去，诸路可通，便见一所清凉瓦舍，一色水磨砖墙，清瓦花堵。"
//     → 门前跨芦雪溪的折线木板平桥、朱红栏杆，桥头柳；青砖（水磨砖）院墙，墙上一溜瓦花漏窗（花堵）。
//   · "步入门时，忽迎面突出插天的大玲珑山石来，四面群绕各式石块，竟把里面所有房屋悉皆遮住，
//     而且一株花木也无。只见许多异草：或有牵藤的，或有引蔓的，或垂山巅，或穿石脚，甚至垂檐绕柱，萦砌盘阶，
//     或如翠带飘飖，或如金绳盘屈，或实若丹砂，或花如金桂，味香气馥，非花香之可比。"
//     → 进门迎面高 7.6 m 的太湖石主峰 + 群石（rock 挂点，rockery 消费）；院内不种一株树（不发 tree 挂点、院面登记占地）；
//       异草：vine 挂点（墙面 host 'wall'、石面 'rock'、柱上 'column'）+ herb 挂点（kind 'fragrant'，石脚夹 'fern'）。
//   · 贾政："此轩中煮茶操琴，亦不必再焚名香矣。"宝玉："这众草中也有藤萝薜荔……那香的是杜若蘅芜，那一种大约是茝兰，
//     这一种大约是清葛，那一种是金簦草，这一种是玉蕗藤，红的自然是紫芸，绿的定是青芷。"
//   · "于是大家出来，走不多远，则见崇阁巍峨"；"两边俱是超手游廊"（即抄手游廊）→ 正房两山接游廊绕院至门屋。
//   · 宝玉题"蘅芷清芬"（匾，挂正房外檐），对联"吟成豆蔻才犹艳，睡足酴醾梦也香"（第 2 轮 props 可做）。
// - 第四十回"史太君两宴大观园"：贾母一行"顺着云步石梯上去，一同进了蘅芜苑，只觉异香扑鼻。那些奇草仙藤愈冷愈苍翠"；
//   屋内"雪洞一般，一色玩器全无"→ 正房素净（苏式彩画、绿柱、卷棚硬山灰瓦）。
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';
import { buildHengwu } from '../sites/hengwu/index.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('hengwu');
  const S = siteOf(engine, 'hengwu', out);
  const r = buildHengwu(engine, S, out);
  const tris = finishOut(engine, out, 'hengwu');
  const st = r.stats;
  console.log(`[hengwu] ${out.stats.buildings} 座，${(tris / 1e3).toFixed(0)} k 三角形；挂点 rock ${st.rock}、vine ${st.vine}、herb ${st.herb}；` +
    `板桥 ${r.bridge ? r.bridge.length.toFixed(1) + ' m' : '无（门前没找到溪）'}；${Math.round(performance.now() - t0)} ms`);
}

// 视角：0 镜头 5；1 门前近景（板桥、门屋、花堵）；2 院内看大石与异草；3 鸟瞰
export async function test(engine) {
  return siteTest(engine, build, [5,
    { pos: [-120, 5.5, -70], target: [-132, 2.5, -96], fov: 50 },
    { pos: [-140, 6.5, -104], target: [-130, 3.5, -122], fov: 55 },
    { pos: [-100, 70, -40], target: [-132, 0, -112], fov: 40 }]);
}
