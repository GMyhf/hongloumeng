// 稻香村（李纨）景区内容。归属：hengwu。由 src/modules/daoxiang.js 调用；名物依据见该文件头（第十七回）。
//
// 局部坐标（siteOf）：原点 = L.SITES.daoxiang.center，+z = 正面（朝南），+x = 东。
//   · 一带黄泥矮墙（arch-cn buildWall style 'mud'，墙头稻草）围一个不规则的院子，南面正中柴门；
//   · 院内数楹茅屋：北面五间歇山茅屋（正房），东西各一座三间悬山 / 硬山茅屋（arch-cn tiles 'thatch'，土壁）；
//   · 柴门外两溜青篱夹着一条土路向南，篱外下面分畦列亩（field 挂点：稻畦 rice、菜畦 veg）；
//   · 篱外东边山坡之下一口土井，旁有桔槔辘轳；
//   · 几百株杏花（apricot 挂点）围着村子成片；柴门旁一株杏树，竹竿挑出酒幌"杏帘在望"。
import * as THREE from 'three';
import { heightAt, waterSDF, gardenSD } from '../../world/heightfield.js';
import { chaiMen, hedgeFence, wellAndShadoof, wineBanner, placeM } from './farm.js';
import { linkGate } from '../gate/link.js';

// 黄泥矮墙（局部，顺时针，柴门缺口在南面 x ∈ [-1.7, 1.7]）
const WALL = [[1.7, 15], [8, 15.4], [15.5, 14.6], [20.5, 10.5], [22, -1], [20.4, -14.5], [10.5, -18.2], [-3.5, -18.8], [-14.5, -17.6], [-20.5, -12], [-22.2, 1.5], [-20.2, 11.2], [-14, 15.2], [-7, 15.5], [-1.7, 15]];

export function buildDaoxiang(engine, S, out) {
  const R = engine.rng('daoxiang-site');
  const st = { apricot: 0, field: 0, shrub: 0 };
  const dens = Math.min(1, Math.max(0.5, engine.quality.density ?? 1));
  const kit = out.kit;
  const ground = (lx, lz) => { const [x, z] = S.w(lx, lz); return heightAt(x, z); };
  const free = (lx, lz, m = 2) => { const [x, z] = S.w(lx, lz); return waterSDF(x, z) > m && gardenSD(x, z) < -4; };

  // ---------------------------------------------------------------- 院子：黄泥矮墙 + 柴门
  S.wall(WALL, 'mud', { height: 1.75 });
  S.clear(-21, -18, 21, 14.5);
  {
    const [x, z] = S.w(0, 15.1);
    chaiMen(kit, placeM(x, S.y0 - 0.05, z, S.rotY), { detail: S.detail });
  }
  linkGate(engine, S, [0, 15.8], { style: 'brick', width: 1.4, curb: false });   // 第 2 轮：柴门外土石小径接园路端点
  // ---------------------------------------------------------------- 数楹茅屋
  // 第 2 轮（sites）：茅屋台基改为毛石台帮 + 夯土台面（r2 earthPlatform → r3 platform 'mud'），不再用青石阶条；
  // 门窗用 arch 的本色木槅扇（茅草屋面 / painting 'wood' 时 arch 默认 lattice 'wood'，"不施朱粉"的村居）。
  const farm = { painting: 'wood', columnColor: 'wood', lattice: 'wood', woodColor: 'wood', tiles: 'thatch', porch: 0, plaque: false, beasts: 0, platform: { height: 0, steps: 'none' } };
  // 第 3 轮（sites）：毛石台帮 + 夯土台面改由 arch-cn 的 platform.material 'mud' 直接生成（不再外挂 earthPlatform）
  const house = (lx, lz, face, spec, h, o = {}) => S.hall(lx, lz, face, {
    ...farm, ...spec, platformExtra: 0.55,
    platform: { height: h, material: 'mud', steps: [{ side: 'front', width: Math.min(2.2, spec.bw * 0.7) }], yWorld: S.top },
  }, { ...o, y: S.top });
  house(-1, -10.5, 'S', { n: 5, bw: 3.2, depth: 6.2, columnHeight: 3.0, roof: 'xieshan', doors: { front: 'mixed', back: 'wall', sides: 'wall' } }, 0.4, { name: '稻香村茅屋' });
  house(12.6, 3.5, 'S', { n: 3, bw: 3.0, depth: 5.2, columnHeight: 2.8, roof: 'xuanshan', doors: { front: 'mixed', back: 'wall', sides: 'wall' } }, 0.32);
  house(-14, 1.5, 'E', { n: 3, bw: 2.9, depth: 5.0, columnHeight: 2.7, roof: 'yingshan', doors: { front: 'mixed', back: 'wall', sides: 'wall' } }, 0.28);
  // 院中：碎石小径（柴门 → 正房），院角一块菜畦
  S.court(-0.9, -6.8, 0.9, 14.6, 'pebble', { fp: false });
  S.court(-11, -6.8, 9.5, -5.6, 'pebble', { fp: false });
  S.slot('field', -9, 9.5, { size: [7, 4.5], kind: 'veg', tag: 'field', y: S.y0 }); st.field++;
  S.slot('field', 9.5, 10, { size: [6, 4], kind: 'flower', tag: 'field', y: S.y0 }); st.field++;
  for (const [lx, lz, sz] of [[-6.5, 5, 6.2], [17.5, 10.5, 5.6], [-17.5, -12, 6.6], [17.5, -11, 6.0], [4, -16, 5.4]]) { S.tree(lx, lz, 'apricot', sz); st.apricot++; }

  // ---------------------------------------------------------------- 两溜青篱（桑榆槿柘），夹着柴门外向南的土路
  const lane = (s, z) => s * (2.3 + 0.35 * Math.sin(z * 0.21 + (s > 0 ? 1.3 : 0))) + 1.4 * Math.sin(z * 0.09);
  const shrubSp = ['shrub', 'shrub', 'shrub', 'shrub'];
  for (const s of [-1, 1]) {
    const pts = [];
    // 沿墙外一段（随其曲折）→ 柴门口 → 向南
    for (const x of [18, 13, 8, 4]) pts.push([s * x, 17.6 + 0.4 * Math.sin(x)]);
    for (let z = 17.6; z <= 44; z += 2.2) pts.push([lane(s, z), z]);
    const P3 = pts.map(([lx, lz]) => { const [x, z] = S.w(lx, lz); return [x, heightAt(x, z), z]; });
    const marks = hedgeFence(kit, P3, { detail: S.detail, step: 1.15 });
    engine.footprints.addPath(P3.map((p) => [p[0], p[2]]), 0.7, 'daoxiang-hedge');
    for (const [x, y, z] of marks) {
      (engine.slots.specimen_tree ||= []).push({ pos: [x + R.range(-0.2, 0.2), y, z + R.range(-0.2, 0.2)], facing: 0, size: R.range(1.0, 1.4), tag: 'shrub', species: shrubSp[st.shrub % 4] });
      st.shrub++;
    }
  }
  // 土路（压实的泥土：铺一条很浅的泥色带）
  {
    const mb = kit.mb('mud');
    const seg = [];
    for (let z = 15.6; z <= 46; z += 1.5) seg.push(z);
    for (let k = 0; k < seg.length - 1; k++) {
      const z0 = seg[k], z1 = seg[k + 1];
      const c0 = lane(1, z0) + lane(-1, z0), c1 = lane(1, z1) + lane(-1, z1);
      const a = S.w(c0 / 2 - 0.8, z0), b = S.w(c0 / 2 + 0.8, z0), c = S.w(c1 / 2 + 0.8, z1), d = S.w(c1 / 2 - 0.8, z1);
      const y = (p) => heightAt(p[0], p[1]) + 0.025;
      mb.quad([d[0], y(d), d[1]], [c[0], y(c), c[1]], [b[0], y(b), b[1]], [a[0], y(a), a[1]], null, [0.75, 0, 0, 0]);   // aux.x 压暗：踩实的泥路
    }
    S.clear(-2.5, 15.5, 2.5, 46);
  }

  // ---------------------------------------------------------------- 分畦列亩：篱外两侧与南面（稻畦、菜畦，flora 消费）
  const fields = [];
  for (let z = 21; z <= 47; z += 6.6) {
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        // 第 3 轮 sites：畦块改为规整格网，田埂统一 0.5–0.6 m（原随机宽深 + ±4° 偏转，相邻畦之间时有 0.3 m 的碎缝）；
        // 随机数照常取用，保持其后林带、点景树的随机序列不变
        R.range(6.2, 7.4); R.range(5.2, 6.0);
        const w = 7.4, d = 6.0;
        const x = s * (6.2 + k * 7.9 + w / 2 - 3.2);
        if (s > 0 && x > 24 && z > 30) continue;                        // 镜头 6 机位脚下留空
        if (!free(x, z, 3) || !free(x - w / 2, z, 2) || !free(x + w / 2, z, 2)) continue;
        // 近村、近路种菜，远处是稻
        const kind = (k === 0 || (z < 26 && k < 2)) ? 'veg' : (R.chance(0.15) ? 'flower' : 'rice');
        S.slot('field', x, z, { size: [w, d], kind, tag: 'field', face: R.range(-4, 4) * 0.2, y: ground(x, z) });
        S.clear(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
        fields.push([x, z, w, d]);
        st.field++;
      }
    }
  }

  // 第 2 轮（sites）：镜头 6 下半（村东、井的两侧与东坡脚，局部 x 27–43、z −8…22）原为空草地——
  // "下面分畦列亩，佳蔬菜花，漫然无际"：再铺一片稻畦菜畦（坡上自成台田），井边、机位 10 m 内留空。
  for (let z = -7; z <= 22; z += 5.9) {
    for (let x = 28.5; x <= 43; x += 7.2) {
      R.range(5.6, 6.8); R.range(4.6, 5.4); R.range(-0.4, 0.4); R.range(-0.3, 0.3);   // r3：同上，规整格网、田埂 0.5 m
      const w = 6.7, d = 5.4;
      const fx = x, fz = z;
      if (Math.hypot(fx - 25, fz - 12.5) < 6.2) continue;                 // 井台、桔槔
      if (Math.hypot(fx - 34, fz - 30) < 10.5) continue;                   // 镜头 6 机位脚下
      if (!free(fx, fz, 3) || !free(fx - w / 2, fz, 2) || !free(fx + w / 2, fz, 2)) continue;
      const kind = fz > 14 ? 'veg' : (R.chance(0.2) ? 'flower' : (R.chance(0.45) ? 'veg' : 'rice'));
      S.slot('field', fx, fz, { size: [w, d], kind, tag: 'field', face: R.range(-5, 5) * 0.2, y: ground(fx, fz) });
      S.clear(fx - w / 2, fz - d / 2, fx + w / 2, fz + d / 2);
      fields.push([fx, fz, w, d]);
      st.field++;
    }
  }

  // ---------------------------------------------------------------- 篱外山坡下：土井、桔槔、辘轳
  {
    const lx = 25, lz = 12.5;
    const [x, z] = S.w(lx, lz);
    wellAndShadoof(kit, placeM(x, heightAt(x, z), z, S.rotY + 0.5), { detail: S.detail });
    engine.footprints.addCircle(x, z, 3.5, 'daoxiang-well');
  }

  // ---------------------------------------------------------------- 几百株杏花，如喷火蒸霞
  const nA = Math.round(300 * dens);
  const pts = [];
  const inField = (x, z) => fields.some(([fx, fz, w, d]) => Math.abs(x - fx) < w / 2 + 1.5 && Math.abs(z - fz) < d / 2 + 1.5);
  const insideWall = (x, z) => x > -21.5 && x < 21.5 && z > -18.5 && z < 15.8;
  let tries = 0;
  while (pts.length < nA && tries < nA * 60) {
    tries++;
    // 环绕村子的一圈林带：北面最厚（依山），东西两侧次之，南面只在田畦外侧
    const a = R.range(0, Math.PI * 2);
    const rr = R.range(0, 1);
    let x = Math.cos(a) * (24 + rr * 24), z = Math.sin(a) * (21 + rr * 26);
    if (z > 18 && Math.abs(x) < 40) continue;                          // 南面让给田畦（田外由下面单独补）
    if (x > 6 && z > -12) continue;                                    // 东南（镜头 6 来向）留空，免得挡住茅屋
    if (insideWall(x, z) || inField(x, z)) continue;
    if (Math.hypot(x - 25, z - 12.5) < 5) continue;                    // 井边
    if (!free(x, z, 3)) continue;
    if (pts.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < 2.8 * 2.8)) continue;
    pts.push([x, z]);
  }
  // 田畦之间的地头、路口点缀几株
  for (const [lx, lz] of [[-5.5, 19.5], [-4.8, 33], [-27, 22], [-30, 36], [-14, 50]]) if (free(lx, lz, 3)) pts.push([lx, lz]);
  for (const [x, z] of pts) { S.tree(x, z, 'apricot', R.range(4.8, 7.4)); st.apricot++; }

  // ---------------------------------------------------------------- 酒幌：柴门东侧一株杏树，竹竿挑在树梢
  {
    const [bx, bz] = S.w(5.2, 17.2);
    S.tree(5.2, 17.2, 'apricot', 6.4); st.apricot++;
    const by = heightAt(bx, bz);
    const [tx, tz] = S.w(8.6, 20.2);
    wineBanner(engine, kit, [bx + 0.3, by, bz], [tx, by + 8.6, tz], { detail: S.detail });
  }
  return { stats: st };
}

void THREE;
