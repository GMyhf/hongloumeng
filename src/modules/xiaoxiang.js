// xiaoxiang：潇湘馆（林黛玉）。第十七回："忽抬头看见前面一带粉垣，里面数楹修舍，有千百竿翠竹遮映"；
// "上面小小两三间房舍，一明两暗，里面都是合着地步打就的床几椅案"；"后院墙下忽开一隙，得泉一派，开沟仅尺许，
// 灌入墙内，绕阶缘屋至前院，盘旋竹下而出"；后院有大株梨花兼着芭蕉。匾"有凤来仪"。
// 阶段 0 体量，第 1 轮 xiaoxiang 代理细化（竹林、小溪、后院、窗纱）。
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('xiaoxiang');
  const S = siteOf(engine, 'xiaoxiang', out);
  const c = S.courtyard({
    x: 0, z: 2, w: 44, d: 36,
    main: { n: 3, bw: 3.4, depth: 7, roof: 'juanpeng_yingshan', tiles: 'grey', painting: 'suzhi', porch: 1.2, columnColor: 'green', platform: { height: 0.5, material: 'bluestone', steps: 'front' } },
    wings: false, gate: 'chuihua', wall: 'white', slots: true, mainName: '有凤来仪', trees: ['bamboo', 'bamboo', 'bamboo', 'bamboo'],
  });
  // 两侧小小耳房；后院（院墙之北）两间小屋
  S.hall(-8.2, c.mz + 0.8, 'S', { n: 1, bw: 3.2, depth: 5.6, roof: 'juanpeng_yingshan', painting: 'plain', columnColor: 'green' });
  S.hall(8.2, c.mz + 0.8, 'S', { n: 1, bw: 3.2, depth: 5.6, roof: 'juanpeng_yingshan', painting: 'plain', columnColor: 'green' });
  // 千百竿翠竹：院内与院外沿墙成片（vegetation 把每个竹挂点扩成一小片）
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, r = 13 + (i % 3) * 2.5;
    S.tree(Math.cos(a) * r * 1.15, 4 + Math.sin(a) * r * 0.75, 'bamboo', 0.9 + (i % 4) * 0.1);
  }
  const tris = finishOut(engine, out, 'xiaoxiang');
  console.log(`[xiaoxiang] ${out.stats.buildings} 座，${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [4, 2]); }
