// 栊翠庵（妙玉）：山门、殿宇、禅堂，红墙；十数株红梅；松柏。
// 第十七回：贾政游园，见"或清堂茅舍，或堆石为垣……或山下得幽尼佛寺"；第十八回：林之孝家的回"外有一个带发修行的……法名妙玉"。
// 第四十一回"栊翠庵茶品梅花雪"：贾母"带了刘姥姥至栊翠庵来，妙玉忙接了进去。至院中见花木繁盛"；妙玉让钗黛"在耳房内"吃体己茶。
// 第四十九回：宝玉"走至山坡之下……只见栊翠庵中有十数株红梅如胭脂一般，映着雪色，分外显得精神"；第五十回宝玉往栊翠庵乞红梅。
// 名物（ART_BIBLE）：红墙（墙帽灰瓦——私家庵堂，不用宫墙黄瓦）、正殿歇山灰瓦旋子彩画一斗三升、禅堂硬山、东西耳房；
// 院中十数株梅（plum：基调暮春只有新叶；雪景方案开红花，开关见 registry.longcui.plum.bloom）；墙外松柏。
import { heightAt } from '../../world/heightfield.js';
import { siteOf } from '../common.js';

export function buildAn(engine, out, reg) {
  const A = siteOf(engine, 'longcui', out);
  const rng = engine.rng('longcui-an');
  const y0 = A.y0;
  const hx = 19, zN = -21, zS = 18;
  // ---- 院面：前院草地 + 甬路，殿前青石月台；后院草地 + 甬路
  A.clear(-hx + 0.6, zN + 0.6, hx - 0.6, zS - 0.6);
  A.court(-1.3, 5.2, 1.3, zS - 1.5, 'path', { fp: false });
  A.court(-5.8, 2.0, 5.8, 5.4, 'bluestone', { fp: false, top: y0 + 0.28 });
  A.court(-9.5, 8.1, 9.5, 9.9, 'path', { fp: false });
  A.court(-1.1, -11.2, 1.1, -7.6, 'path', { fp: false });
  // ---- 山门：三间歇山灰瓦，中间板门
  A.hall(0, zS, 'S', {
    n: 3, bw: 3.4, depth: 5.0, columnHeight: 3.3, roof: 'xieshan', tiles: 'grey', painting: 'xuanzi', columnColor: 'red',
    doors: { front: 'gatemid', back: 'open', sides: 'wall' }, platform: { height: 0.55, material: 'bluestone', steps: 'both' }, plaque: 'outer',
  }, { slots: true, text: '栊翠庵', name: '栊翠庵山门' });
  // ---- 正殿：三间歇山，一斗三升，旋子彩画
  A.hall(0, -2, 'S', {
    n: 3, bw: 4.4, depth: 8.5, columnHeight: 3.9, roof: 'xieshan', tiles: 'grey', painting: 'xuanzi', dougong: 'sandou', columnColor: 'red',
    porch: 1.5, doors: { front: 'mixed', back: 'wall', sides: 'wall' }, platform: { height: 0.85, material: 'bluestone', steps: 'front' },
  }, { slots: true, name: '栊翠庵正殿' });
  // ---- 东西耳房（妙玉引钗黛"进了耳房"），相向
  for (const s of [-1, 1]) {
    A.hall(s * 15, 8.6, s < 0 ? 'E' : 'W', {
      n: 3, bw: 3.0, depth: 5.2, columnHeight: 2.9, roof: 'juanpeng_yingshan', tiles: 'grey', painting: 'suzhi', columnColor: 'red',
      doors: { front: 'mixed', back: 'wall', sides: 'wall' }, platform: { height: 0.4, material: 'bluestone', steps: 'front' },
    }, { name: '栊翠庵耳房' });
  }
  // ---- 禅堂：五间硬山
  A.hall(0, -15.2, 'S', {
    n: 5, bw: 3.3, depth: 6.2, columnHeight: 3.2, roof: 'yingshan', tiles: 'grey', painting: 'suzhi', columnColor: 'red',
    doors: { front: 'mixed', back: 'wall', sides: 'wall' }, platform: { height: 0.45, material: 'bluestone', steps: 'front' },
  }, { name: '栊翠庵禅堂' });
  // ---- 红墙：外圈 + 殿后隔墙（各开一门通后院）
  const red = { capTiles: 'grey', height: 3.6 };
  A.wall([[-5.4, zS], [-hx, zS], [-hx, zN], [hx, zN], [hx, zS], [5.4, zS]], 'red', red);
  for (const s of [-1, 1]) {
    A.wall([[s * 7.6, -7.6], [s * hx, -7.6]], 'red', { ...red, height: 3.2, openings: [{ seg: 0, at: 5.2, type: 'door', width: 1.3, height: 2.3 }] });
  }
  // ---- 香炉、殿前对柏
  A.urn(0, 10.2, 'incense', 1.6);
  // 第 3 轮（sites）：殿前对柏压矮（7.0/6.6 → 5.2/5.0 m）——镜头 12 自西南高处看进前院，原来两株柏挡住正殿前檐与中间几株红梅
  A.tree(-3.6, 7.0, 'bai', 5.2);
  A.tree(3.7, 6.8, 'bai', 5.0);
  // ---- 十数株梅：前院十株、后院四株（位置有错落，不对称）
  // 第 3 轮（sites）：前院西侧五株东移 1.4–2 m——镜头 12 自西南高处看，原位贴着西耳房前檐，被耳房屋面挡去半截
  const plums = [
    [-7.2, 6.0], [-5.2, 12.0], [-9.0, 11.6], [-6.0, 15.4], [-8.6, 16.4],
    [8.2, 5.8], [5.4, 12.4], [10.4, 12.6], [7.2, 15.8], [11.0, 16.6],
    [-12.4, -11.6], [-15.4, -16.6], [13.0, -12.8], [15.6, -17.2],
  ];
  const plumSlots = [];
  for (const [lx, lz] of plums) {
    const x = lx + rng.range(-0.5, 0.5), z = lz + rng.range(-0.4, 0.4);
    const [wx, wz] = A.w(x, z);
    const s = { pos: [wx, A.top, wz], facing: rng.range(0, 360), size: rng.range(4.2, 6.2), tag: 'plum', species: 'plum', bloom: 'red', site: 'longcui' };
    (engine.slots.specimen_tree ||= []).push(s);
    plumSlots.push(s);
  }
  // ---- 墙外松柏
  // r3：西墙外南端的松 (−22.5, 14) 北移到 (−24, −4)——它正挡在镜头 12 左下的西南墙角前
  const outer = [[-23.5, -14, 'pine', 13], [-23, 3, 'bai', 9], [-24, -4, 'pine', 12], [23.5, -9, 'pine', 13.5], [23, 7, 'bai', 9],
    [-9, -25, 'pine', 14], [6, -25.5, 'bai', 10], [15, -24.5, 'pine', 12.5], [-17, -24, 'bai', 9]];
  for (const [lx, lz, sp, h] of outer) A.tree(lx + rng.range(-0.8, 0.8), lz + rng.range(-0.8, 0.8), sp, h * rng.range(0.92, 1.08));
  // ---- 山门前甬路接园路
  A.court(-1.4, zS + 2.8, 1.4, zS + 8, 'path', { fp: false });
  const w = (lx, lz) => A.w(lx, lz);
  const bloom = engine.params?.get?.('snow') === '1' || engine.params?.get?.('scheme') === 'snow';
  reg.an = { gate: [...w(0, zS)], hall: [...w(0, -2)], chantang: [...w(0, -15.2)], y0, ground: heightAt(...w(0, 0)) };
  reg.plum = { bloom, color: [0.62, 0.05, 0.09], count: plumSlots.length, slots: plumSlots };
  return A;
}
