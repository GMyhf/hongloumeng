// 道具与点景（props）：消费各景区推送的 engine.slots，逐一放置程序化陈设。
// 移植自 yuanmingyuan 的 src/modules/props.js（圆明园专属的定点点景已删去）；大观园第 2 轮（props）按原著重整：
//   lantern  石灯（tag stone_lantern / kind stone）；殿堂檐下挂点（arch-cn 前檐两角）：
//            省亲别墅用宫灯（第十八回"诸灯上下争辉"，行宫体制）；其余园居用羊角灯 / 纱灯
//            （第十四回、第五十三回"羊角手罩"，第五十四回"纱灯"）；稻香村、芦雪庵茅屋不挂（村居"茅檐土壁"）。
//   lion     石狮：只放省亲别墅宫门（行宫宫门体制）。第十七回写正门"正门五间……白石台阶"，未提石狮
//            （石狮见于第三回宁荣二府大门"蹲着两个大石狮子"，那是府门）；园中各院是私园居所，不设石狮。
//   plaque   匾额（canvas 写字：slot.text）；对联（kind 'couplet'，竖写抱柱联）；石刻（kind 'stone'）。
//            对联依据：第十七回蘅芜苑宝玉拟"吟成豆蔻才犹艳，睡足酴醾梦也香"；第十八回元妃题正殿
//            "顾恩思义"，对联"天地启宏慈，赤子苍头同感戴；古今垂旷典，九州万国被恩荣"。
//            石刻：第十七回翠嶂镜面白石"曲径通幽"（阴刻填朱）。
//            第十八回元妃"又至一处，有佛寺……又题一匾云'苦海慈航'"——栊翠庵正殿无题名，用此匾。
//   parrot   鹦鹉架（kind 'stand'）、鸟笼（kind 'cage'）：第三十五回潇湘馆"那鹦哥……嘎的一声扑了下来"，
//            "将架摘下来，另挂在月洞窗外的钩上"——挂式。
//   urn      鼎（tripod / ding）、亭式香炉（censer / incense）、铜鹤（crane）、太平缸（vat）
//   boat     挂点优先；无挂点时自放：第四十回"荇叶渚"驾娘撑来"两只棠木舫"，第十七回"采莲船共四只，座船一只"。
//   另：石桌石凳（第六十二回"山石僻处一个石凳子上"）——怡红院、潇湘馆、秋爽斋院中各一组；
//       稻香村鸡鸭鹅（ART_BIBLE；第十七回"未免勾引起我归农之意"）。
// 第 3 轮（props）：
//   点灯     月夜方案（schemeOf === 'moon'）点亮全部羊角灯 / 纱灯 / 宫灯（mats.js LAMP），画面里最近的 4 盏灯下各一个不投影的点光；
//            第七十五回中秋凸碧山庄"月明灯彩，人气香烟"；凹晶溪馆前檐每间补挂一盏羊角灯（镜头 13 的一串暖灯）。
//   lion     另消费两府大门的石狮（mansions 推 kind 'lion'）：第三回"街北蹲着两个大石狮子，三间兽头大门"。
//            kind 'hou' | 'chi'：牌坊柱顶望天吼（第十七回玉石牌坊"龙蟠螭护，玲珑凿就"），SDF 烘焙件。
//   mounting_block 上马石（府门前成对，踏步朝门的中线）。
//   凹晶馆两个湘妃竹墩：第七十六回"二人遂在两个湘妃竹墩上坐下。只见天上一轮皓月，池中一轮水月"。
//   对联 style 'pearl'（黑漆嵌蚌）：第三十八回藕香榭"柱上挂的黑漆嵌蚌的对子"（plaque.js）。
// 全部实例化（InstSet），每次 applyShot 按投影像素选 LOD；写入 engine.registry.props。
import * as THREE from 'three';
import { M } from '../props/geo.js';
import { InstSet } from '../props/lod.js';
import { stoneLantern, palaceLantern } from '../props/lantern.js';
import { tripod, censer, crane, vat, sundial, jialiang, deer } from '../props/bronze.js';
import { lionGeometry, houGeometry } from '../props/lion.js';
import { xumizuo } from '../props/parts.js';
import { Parts } from '../props/geo.js';
import { buildPlaques, buildStoneInscriptions } from '../props/plaque.js';
import { hornLantern, gauzeLantern, parrotStand, birdCage, stoneTableSet, chicken, duck, goose, mountingBlock, bambooStool } from '../props/garden.js';
import * as L from '../world/layout.js';
import { BOATS } from '../props/boat.js';
import { LAMP } from '../props/mats.js';
import { schemeOf } from '../world/looks.js';
import { headingToRotY } from '../world/layout.js';
import { heightAt, waterSDF } from '../world/heightfield.js';

const D2R = Math.PI / 180;

/** 生成 LOD 级列表：gen(lod) → parts；px = 进入该级的最小投影像素高度 */
function levels(gen, pxs = [90, 18, 3]) { return pxs.map((px, i) => ({ parts: gen(i), px })); }
async function levelsAsync(gen, pxs) { const out = []; for (let i = 0; i < pxs.length; i++) out.push({ parts: await gen(i), px: pxs[i] }); return out; }

/** 石狮：SDF 狮身（石材）+ 须弥座。返回 lod 级 */
async function lionLevels(sex) {
  const base = (lod) => {
    const P = new Parts();
    const S = P.get('hanbaiyu');
    S.set({ edge: 0.3 });
    if (lod < 2) xumizuo(S, 0.86, 1.24, 0.95, null, { lotus: lod === 0, panels: lod === 0 }); else S.boxB(0.86, 0.95, 1.24);
    return P.build({ yAO: [0.2, 0.4] });
  };
  const out = [];
  const pxs = [110, 26, 4];
  for (let lod = 0; lod < 3; lod++) {
    const g = (await lionGeometry(sex, lod)).clone();
    g.translate(0, 0.95, 0);
    const parts = base(lod);
    parts.push({ key: 'hanbaiyu', geo: g });
    // 归一化：总高 = 0.95 + 1.25
    for (const p of parts) p.geo.scale(1 / 2.2, 1 / 2.2, 1 / 2.2);
    out.push({ parts, px: pxs[lod] });
  }
  return out;
}

/** 望天吼：SDF 兽身（石材），总高 1 */
async function houLevels() {
  const out = [];
  const pxs = [90, 20, 3];
  for (let lod = 0; lod < 3; lod++) {
    const g = (await houGeometry(lod)).clone();
    g.scale(1 / 1.15, 1 / 1.15, 1 / 1.15);
    out.push({ parts: [{ key: 'hanbaiyu', geo: g }], px: pxs[lod] });
  }
  return out;
}

/** 世界矩阵：位置、罗盘朝向、高度缩放 */
function place(x, y, z, facing, h) { return M(x, y, z, headingToRotY(facing ?? 180), h); }

let TEST = false;
let DBG = false;
function groundY(s) {
  const [x, y, z] = s.pos;
  if (TEST) return y;
  const h = heightAt(x, z);
  return Number.isFinite(y) ? Math.max(y, h) : h;
}

export async function build(engine) {
  const t0 = performance.now();
  DBG = !!engine.params?.get?.('propsDebug');
  const S = engine.slots;
  const q = engine.quality;
  const root = new THREE.Group();
  root.name = 'props';
  const stats = {};
  const placed = []; // [x, z, r] 防止互相穿插
  const free = (x, z, r) => { for (const p of placed) if (Math.hypot(p[0] - x, p[1] - z) < p[2] + r) return false; return true; };
  const claim = (x, z, r) => placed.push([x, z, r]);

  // ------------------------------------------------------------------ 石灯
  const sets = {};
  const mk = (name, lv, opt) => (sets[name] ||= new InstSet(name, lv, opt));
  const stoneL = mk('stoneLantern', levels(stoneLantern, [70, 14, 2.5]));
  const hangL = mk('palaceLantern', levels(palaceLantern, [50, 10, 2]), { cast: true });
  const hornL = mk('hornLantern', levels(hornLantern, [40, 10, 2.5]), { cast: true });
  const gauzeL = mk('gauzeLantern', levels(gauzeLantern, [40, 10, 2.5]), { cast: true });
  const stoneLanternSlots = [];
  const lamps = [];   // 灯心位置（点灯时挑几盏放点光）
  const XQ = L.SITES.xingqin, xqIn = (x, z) => Math.abs(x - XQ.center[0]) < XQ.extent[0] + 8 && Math.abs(z - XQ.center[1]) < XQ.extent[1] + 8;
  const hash = (t) => { let h = 7; for (const ch of String(t)) h = (h * 31 + ch.codePointAt(0)) % 9973; return h; };
  for (const s of S.lantern || []) {
    const isStone = s.kind === 'stone' || s.tag === 'stone_lantern' || s.tag === 'lantern';
    if (isStone) {
      const y = groundY(s);
      const h = (s.size ?? 1) <= 1.05 ? 2.4 * (s.size ?? 1) : (s.size ?? 1.6) * 1.45;
      const [x, , z] = s.pos;
      if (!free(x, z, 0.5)) continue;
      claim(x, z, 0.5);
      stoneL.add(place(x, y, z, s.facing, h), h);
      stoneLanternSlots.push(s);
    } else {
      // arch-cn 殿堂檐下挂点（y = 檐下 0.6 m）：吊点在檐口下
      const [x, y, z] = s.pos;
      if (/稻香村|芦雪庵/.test(s.tag || '')) continue;               // 茅屋村居不挂灯
      if (s.kind === 'palace' || (!TEST && !s.kind && xqIn(x, z))) { const h = 0.95; hangL.add(place(x, y + 0.55, z, s.facing, h), h); lamps.push([x, y + 0.55 - h * 0.5, z]); continue; }
      // 园居：羊角灯为主；怡红院、缀锦楼、蓼风轩一带挂红纱灯（按建筑名定，确定性）
      const gauze = s.kind === 'gauze' || (s.kind !== 'horn' && (/怡红|缀锦楼|蓼风|暖香/.test(s.tag || '') || hash(s.tag) % 7 === 1));
      const h = gauze ? 0.9 : 0.82;
      (gauze ? gauzeL : hornL).add(place(x, y + 0.55, z, s.facing, h), h);
      lamps.push([x, y + 0.55 - h * 0.45, z]);
    }
  }
  // 月夜一串暖灯（第 3 轮）：凹晶溪馆前檐两角的灯位之间每间补挂一盏羊角灯（第七十五回中秋"月明灯彩"），
  // 镜头 13 里馆前一排暖灯映在池中。两角灯位来自 arch-cn（同 tag、同高、同朝向）。
  for (const tag of LAMP_STRING) {
    const two = (S.lantern || []).filter((s) => s.tag === tag && !s.kind);
    for (let i = 0; i < two.length; i++) for (let j = i + 1; j < two.length; j++) {
      const a = two[i], b = two[j];
      if (Math.abs(a.pos[1] - b.pos[1]) > 0.05 || Math.abs((a.facing ?? 0) - (b.facing ?? 0)) > 1) continue;
      const span = Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);
      if (span > 30) continue;
      const n = Math.max(1, Math.round(span / 3.2) - 1);
      for (let k = 1; k <= n; k++) {
        const t = k / (n + 1), x = a.pos[0] + (b.pos[0] - a.pos[0]) * t, z = a.pos[2] + (b.pos[2] - a.pos[2]) * t, y = a.pos[1];
        const h = 0.82;
        hornL.add(place(x, y + 0.55, z, a.facing, h), h);
        lamps.push([x, y + 0.55 - h * 0.45, z]);
      }
    }
  }

  // ------------------------------------------------------------------ 石狮
  const lionSlots = [];
  for (const s of S.lion || []) {
    // 大观园：只有省亲别墅宫门（行宫）设石狮；arch-cn 各殿、正门发布的狮位一概不放（见文件头）。
    // 景区若确需石狮，可推 kind: 'force'。
    // 第 3 轮：两府大门（mansions 推 kind 'lion'，tag 荣国府大门 / 宁国府大门）——第三回"街北蹲着两个大石狮子"。
    if (s.kind === 'hou' || s.kind === 'chi') continue;   // 望天吼另行处理
    if (!(s.tag === '宫门' || s.kind === 'force' || s.kind === 'lion' || (TEST && s.site === 't'))) continue;
    lionSlots.push(s);
  }
  // 第 6 轮：arch-cn 近、远两套建筑各发一次狮位（台阶宽不同），同一座殿前会出现内外两对、四只一排
  // （镜头 4 蓬岛宫门前）。同一排（同朝向、进深差 < 1 m）、中线相同（< 1.5 m）的几对只留最内一对。
  {
    const hall = lionSlots.filter((s) => s.tag === 'hall' || s.tag === 'tower' || !s.site);
    const uv = (s) => { const f = (s.facing ?? 180) * D2R, d = [Math.sin(f), -Math.cos(f)]; return [s.pos[0] * d[1] - s.pos[2] * d[0], s.pos[0] * d[0] + s.pos[2] * d[1]]; };
    const pairs = [];
    for (let i = 0; i < hall.length; i++) for (let j = i + 1; j < hall.length; j++) {
      const a = hall[i], b = hall[j];
      if (Math.abs((a.facing ?? 180) - (b.facing ?? 180)) > 5) continue;
      const [ua, va] = uv(a), [ub, vb] = uv(b);
      if (Math.abs(va - vb) > 1 || Math.abs(ua - ub) > 30) continue;
      pairs.push({ a, b, c: (ua + ub) / 2, v: (va + vb) / 2, w: Math.abs(ua - ub), f: a.facing ?? 180 });
    }
    const drop = new Set();
    for (const p of pairs) for (const q of pairs) {
      if (p === q || p.f !== q.f || Math.abs(p.v - q.v) > 1 || Math.abs(p.c - q.c) > 1.5) continue;
      if (q.a === p.a || q.a === p.b || q.b === p.a || q.b === p.b) continue;
      if (q.w < p.w - 1) { drop.add(p.a); drop.add(p.b); }
    }
    if (drop.size) { if (DBG) console.log(`[props] 去掉重复狮位 ${drop.size}`); for (let i = lionSlots.length - 1; i >= 0; i--) if (drop.has(lionSlots[i])) lionSlots.splice(i, 1); }
  }
  if (lionSlots.length) {
    const lionM = mk('lionM', await lionLevels('m'));
    const lionF = mk('lionF', await lionLevels('f'));
    for (const s of lionSlots) {
      const [x, , z] = s.pos;
      // 找配对的另一只，按其相对位置判定左右（以狮子自身朝向为准：左雄右雌）
      let mate = null, md = 30;
      for (const o of lionSlots) { if (o === s) continue; const d = Math.hypot(o.pos[0] - x, o.pos[2] - z); if (d < md && Math.abs(((o.facing - s.facing + 540) % 360) - 180) < 30) { md = d; mate = o; } }
      const f = (s.facing ?? 180) * D2R;
      const dir = [Math.sin(f), -Math.cos(f)];           // 朝向（罗盘 → 世界 xz）
      const left = [dir[1], -dir[0]];
      const cx = mate ? (x + mate.pos[0]) / 2 : x - left[0], cz = mate ? (z + mate.pos[2]) / 2 : z - left[1];
      const male = (x - cx) * left[0] + (z - cz) * left[1] > 0;
      if (!free(x, z, 0.7)) continue;
      claim(x, z, 0.7);
      const h = 2.2 * Math.max(0.8, Math.min(1.4, s.size ?? 1));
      if (DBG) console.log(`[props] lion ${s.site}/${s.building ?? s.tag} ${x.toFixed(1)},${z.toFixed(1)} f=${s.facing}`);
      (male ? lionM : lionF).add(place(x, groundY(s), z, s.facing, h), h);
    }
  }

  // ------------------------------------------------------------------ 望天吼（牌坊柱顶石兽）：slots.lion kind 'hou' | 'chi'
  // 挂点 pos = 柱顶云冠顶面中心，facing = 兽面朝向，size = 兽高（米，缺省 1.0）。不占地、不避让。
  const houSlots = (S.lion || []).filter((s) => s.kind === 'hou' || s.kind === 'chi');
  if (houSlots.length) {
    const houSet = mk('hou', await houLevels());
    for (const s of houSlots) { const h = s.size ?? 1.0; houSet.add(place(s.pos[0], s.pos[1], s.pos[2], s.facing, h), h); }
  }

  // ------------------------------------------------------------------ 上马石：slots.mounting_block（府门前成对）
  // 长边顺门面，踏步一端朝向门的中线（成对时按配对的另一块判定；单块时踏步朝 -x 局部）。
  const mbSlots = S.mounting_block || [];
  if (mbSlots.length) {
    const mbSet = mk('mountingBlock', levels(mountingBlock, [50, 10, 2.5]));
    for (const s of mbSlots) {
      const [x, , z] = s.pos;
      let mate = null, md = 40;
      for (const o of mbSlots) { if (o === s) continue; const d = Math.hypot(o.pos[0] - x, o.pos[2] - z); if (d < md) { md = d; mate = o; } }
      const f = (s.facing ?? 180) * D2R;
      const ry = headingToRotY(s.facing ?? 180);
      // 局部 -x（踏步端）在世界中的方向
      const lx = [-Math.cos(ry), Math.sin(ry)];
      let flip = false;
      if (mate) flip = (mate.pos[0] - x) * lx[0] + (mate.pos[2] - z) * lx[1] < 0;
      void f;
      const h = 0.66 * (s.size ?? 1);
      if (!free(x, z, 0.6)) continue;
      claim(x, z, 0.6);
      mbSet.add(place(x, groundY(s), z, (s.facing ?? 180) + (flip ? 180 : 0), h), h);
    }
  }

  // ------------------------------------------------------------------ 铜器陈设
  const urnKind = (s) => {
    const k = s.kind || s.tag;
    if (k === 'tripod' || k === 'ding') return 'tripod';
    if (k === 'censer' || k === 'incense') return 'censer';
    if (k === 'crane') return 'crane';
    if (k === 'deer') return 'deer';
    if (k === 'vat') return 'vat'; // 太平缸（fuhai 等推 kind 'vat'，放在挂点 y 上）
    return null;
  };
  const vessels = [];
  for (const s of [...(S.urn || []), ...(S.statue || [])]) {
    const k = urnKind(s);
    if (!k) continue; // tag 'hall'：留给 flora
    vessels.push([k, s]);
  }
  const H = { tripod: 2.0, censer: 1.9, crane: 2.3, deer: 2.3, vat: 1.05 };
  const hasDeer = vessels.some(([k]) => k === 'deer');
  const vSets = {
    tripod: mk('tripod', levels(tripod, [80, 16, 3])),
    censer: mk('censer', levels(censer, [80, 16, 3])),
    crane: mk('crane', levels(crane, [80, 16, 3])),
    vat: mk('vat', levels(vat, [60, 12, 2.5])),
  };
  if (hasDeer) vSets.deer = mk('deer', await levelsAsync(deer, [80, 16, 3]));
  for (const [k, s] of vessels) {
    const [x, , z] = s.pos;
    // size：jiuzhou 用倍数（1.0–1.4），fuhai 用米（1.4–2.0）
    const sz = s.size ?? 1;
    let h = k === 'vat' ? H.vat * Math.max(0.8, Math.min(1.4, sz)) : sz <= 1.45 && s.site && !s.kind ? H[k] * sz : Math.max(1.2, sz * (k === 'deer' ? 1.5 : 1.15));
    // 第 6 轮（director r6 镜头 5 第 2 条）：ref5 方壶台上的铜鹤、铜鹿画得很大，适度放大到仍合理的尺寸
    // （鹤连座约 2.9 m、鹿连座约 2.8 m；真鹤立高约 1.5 m，御苑铜鹤多为 1.2–1.5 倍真身，再加 0.5 m 石座）
    if (s.site === '方壶胜境' && (k === 'crane' || k === 'deer')) h = Math.min(k === 'crane' ? 2.95 : 2.8, h * (k === 'crane' ? 1.4 : 1.25));
    // 鼎 / 香炉的石座较宽：若挂点贴近台边，向台内退一点，免得石座悬出台沿
    let px = x, pz = z;
    if ((k === 'tripod' || k === 'censer') && s.pos[1] > heightAt(x, z) + 0.4) {
      const f = (s.facing ?? 180) * D2R, back = 0.65 * h / 2.8;
      px -= Math.sin(f) * back; pz += Math.cos(f) * back;
    }
    if (DBG) console.log(`[props] vessel ${k} ${s.site} ${px.toFixed(1)},${groundY(s).toFixed(2)},${pz.toFixed(1)} h=${h.toFixed(2)} free=${free(px, pz, 0.5)}`);
    if (!free(px, pz, 0.5)) continue;
    claim(px, pz, 0.5);
    vSets[k].add(place(px, groundY(s), pz, s.facing, h), h);
  }

  // ------------------------------------------------------------------ 日晷、嘉量、太平缸（正大光明 / 九州清晏）
  const extra = { sundial: mk('sundial', levels(sundial, [80, 16, 3])), jialiang: mk('jialiang', levels(jialiang, [80, 16, 3])), vat: vSets.vat };
  for (const site of ['省亲别墅']) {
    const tri = (S.urn || []).filter((s) => s.site === site && s.tag === 'tripod');
    if (tri.length < 2) continue;
    const [a, b] = tri;
    const f = (a.facing ?? 180) * D2R, dir = [Math.sin(f), -Math.cos(f)], left = [dir[1], -dir[0]];
    const cx = (a.pos[0] + b.pos[0]) / 2, cz = (a.pos[2] + b.pos[2]) / 2, y = a.pos[1];
    const half = Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]) / 2;
    // 月台是否够宽：用占地判断（点必须落在建筑占地内）
    const onPlat = (x, z) => engine.footprints.query(x, z, 0.05).some((it) => it.tag !== 'paving' && it.tag !== 'path');
    if (site === '省亲别墅') {
      for (const [sgn, set, h] of [[1, extra.sundial, 2.1], [-1, extra.jialiang, 2.0]]) {
        // 东日晷、西嘉量（以殿的朝向为准：殿面南时左手 = 东）
        const d = half + 9.5;
        const x = cx + left[0] * d * sgn, z = cz + left[1] * d * sgn;
        if (!onPlat(x, z) || !free(x, z, 0.7)) continue;
        claim(x, z, 0.7);
        set.add(place(x, y, z, a.facing, h), h);
      }
    }
    // 太平缸：殿前月台下（台阶两侧），落在院内铺地上
    const lvl = engine.registry.terrain?.sites?.xingqin?.level;
    for (const sgn of [-1, 1]) {
      const d = half + 6.5;
      const x = cx + left[0] * d * sgn + dir[0] * 5.5, z = cz + left[1] * d * sgn + dir[1] * 5.5;
      if (engine.footprints.query(x, z, 0.8).some((it) => it.tag !== 'paving' && it.tag !== 'path')) continue;
      if (!free(x, z, 0.8)) continue;
      claim(x, z, 0.8);
      const gy = Math.max(heightAt(x, z), lvl != null ? lvl + 0.05 : -1e9);
      extra.vat.add(place(x, gy, z, a.facing, 1.0), 1.0);
    }
  }

  // （yuanmingyuan 第 5、6 轮的广场 / 台面点景——大宫门内广场、方壶胜境前台、九州清晏码头、蓬岛码头——是圆明园专属，
  //  移植时删去；大观园的点景由第 2 轮 props 代理按景区挂点重做）

  // ------------------------------------------------------------------ 园居陈设：避让工具
  // 占地：只允许落在院面 / 甬路 / 土路上（'court' 'paving' 'path' 'trail'）；树干、竹丛、芭蕉、挂点树、湖石另行避让
  const OK_TAGS = new Set(['court', 'paving', 'path', 'trail']);
  const obst = [];
  if (!TEST) {
    for (const v of engine.registry.vegetation?.variants || []) {
      const r = /bamboo|shrub|thicket|banana/.test(v.name || '') ? 1.7 : 0.9;
      for (const it of v.inst || []) obst.push([it.x, it.z, r]);
    }
    for (const t of S.specimen_tree || []) obst.push([t.pos[0], t.pos[2], 1.0]);
    for (const t of S.rock || []) obst.push([t.pos[0], t.pos[2], 0.6 + (t.size ?? 1) * 0.6]);
    for (const t of S.herb || []) obst.push([t.pos[0], t.pos[2], Math.min(2, (typeof t.size === 'number' ? t.size : 1) * 0.7)]);
  }
  const clearAt = (x, z, r, { fp = true, water = 1.5 } = {}) => {
    if (waterSDF(x, z) < water + r) return false;
    if (fp && engine.footprints.query(x, z, r).some((it) => !OK_TAGS.has(it.tag))) return false;
    for (const o of obst) if (Math.hypot(o[0] - x, o[1] - z) < o[2] + r) return false;
    return free(x, z, r);
  };
  /** 自 (x0,z0) 起按螺旋找最近的空地 */
  const findSpot = (x0, z0, r, maxR = 9, o) => {
    for (let k = 0; k < 400; k++) {
      const rr = 0.45 * Math.sqrt(k), a = k * 2.39996;
      if (rr > maxR) break;
      const x = x0 + Math.cos(a) * rr, z = z0 + Math.sin(a) * rr;
      if (clearAt(x, z, r, o)) return [x, z];
    }
    return null;
  };
  const siteW = (key, lx, lz) => {
    const st = L.SITES[key], ry = headingToRotY(st.heading ?? 180), c = Math.cos(ry), sn = Math.sin(ry);
    return [st.center[0] + lx * c + lz * sn, st.center[1] - lx * sn + lz * c];
  };
  // 地面高：向下拾取建筑 / 铺地网格（院面比地形高约 0.18 m），拾不到用地形
  let pickList = null;
  const _ray = new THREE.Raycaster();
  const surfaceY = (x, z) => {
    const h = heightAt(x, z);
    if (!pickList) {
      pickList = [];
      engine.scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && !/water|sky|cloud|props/i.test(o.name || '')) pickList.push(o); });
    }
    _ray.set(new THREE.Vector3(x, h + 1.2, z), new THREE.Vector3(0, -1, 0));
    _ray.far = 1.6;
    const hit = _ray.intersectObjects(pickList, false)[0];
    return hit && hit.point.y > h - 0.3 ? hit.point.y : h;
  };

  // ------------------------------------------------------------------ 鹦鹉架、鸟笼（挂式，pos = 吊钩）
  const parrotSets = { stand: mk('parrotStand', levels(parrotStand, [50, 12, 3])), cage: mk('birdCage', levels(birdCage, [50, 12, 3])) };
  for (const s of S.parrot || []) {
    const k = s.kind === 'cage' ? 'cage' : 'stand';
    const h = (k === 'cage' ? 0.62 : 0.85) * (s.size ?? 1) / (k === 'cage' ? 0.8 : 1);
    parrotSets[k].add(place(s.pos[0], s.pos[1], s.pos[2], (s.facing ?? 180) + 25, h), h);
  }

  // ------------------------------------------------------------------ 石桌石凳（挂点 'table' 优先；否则在三处院中自找空地）
  const tableSet = mk('stoneTable', levels((l) => stoneTableSet(l), [60, 14, 3]));
  const tables = [...(S.table || []).map((s) => [s.pos[0], s.pos[2], s.facing ?? 0, s.pos[1]])];
  if (!TEST && !(S.table || []).length) {
    // [景区, 局部 x, 局部 z]：怡红院院心偏东（蕉棠之间）、潇湘馆竹下、秋爽斋梧桐下
    for (const [key, lx, lz] of [['yihong', -7, 6], ['xiaoxiang', -6, 4], ['qiushuang', -7, 2]]) {
      const [x0, z0] = siteW(key, lx, lz);
      const p = findSpot(x0, z0, 1.6, 10);
      if (!p) { if (DBG) console.log(`[props] table ${key}: 无空地`); continue; }
      tables.push([p[0], p[1], (hash(key) % 90), null]);
    }
  }
  for (const [x, z, f, y] of tables) {
    claim(x, z, 1.3);
    const gy = Number.isFinite(y) && TEST ? y : surfaceY(x, z);
    if (DBG) console.log(`[props] table ${x.toFixed(1)},${gy.toFixed(2)},${z.toFixed(1)}`);
    tableSet.add(place(x, gy, z, f, 0.8), 0.8);
  }

  // ------------------------------------------------------------------ 凹晶馆两个湘妃竹墩（第七十六回联诗）：前檐两角灯位的中点向内 1.1 m，
  // 左右相距 1.2 m；落在向下拾取到的台明 / 地板上（拾不到就不放）。
  const stoolSet = mk('bambooStool', levels(bambooStool, [40, 10, 2.5]));
  if (!TEST) for (const tag of ['凹晶溪馆']) {
    const two = (S.lantern || []).filter((s) => s.tag === tag && !s.kind).slice(0, 2);
    if (two.length < 2) continue;
    const [a, b] = two;
    const f = (a.facing ?? 180) * D2R, dir = [Math.sin(f), -Math.cos(f)], right = [dir[1], -dir[0]];
    const cx = (a.pos[0] + b.pos[0]) / 2 - dir[0] * 1.1, cz = (a.pos[2] + b.pos[2]) / 2 - dir[1] * 1.1;
    if (!pickList) surfaceY(cx, cz);
    for (const sg of [-1, 1]) {
      const x = cx + right[0] * sg * 0.6, z = cz + right[1] * sg * 0.6;
      _ray.set(new THREE.Vector3(x, a.pos[1] - 0.4, z), new THREE.Vector3(0, -1, 0));
      _ray.far = 6;
      const hit = _ray.intersectObjects(pickList, false)[0];
      if (DBG) console.log(`[props] 竹墩 ${tag} ${x.toFixed(1)},${z.toFixed(1)} hit=${hit ? hit.point.y.toFixed(2) + ' ' + hit.object.name : '无'}`);
      if (!hit) continue;
      stoolSet.add(place(x, hit.point.y, z, (a.facing ?? 180) + sg * 20, 0.46), 0.46);
    }
  }

  // ------------------------------------------------------------------ 稻香村鸡鸭鹅
  const fowl = {
    hen: mk('hen', levels((l) => chicken(l, 'hen'), [36, 9, 2.5])),
    rooster: mk('rooster', levels((l) => chicken(l, 'rooster'), [36, 9, 2.5])),
    duck: mk('duck', levels(duck, [36, 9, 2.5])),
    goose: mk('goose', levels(goose, [36, 9, 2.5])),
  };
  const H_FOWL = { hen: 0.42, rooster: 0.5, duck: 0.33, goose: 0.7 };
  const addFowl = (k, x, z, f, y) => { const h = H_FOWL[k] * (k === 'rooster' ? 1 : 0.92 + 0.16 * ((hash(x.toFixed(2)) % 10) / 10)); fowl[k].add(place(x, y ?? heightAt(x, z), z, f, h), h); };
  if (!TEST) {
    const rng = engine.rng('props-fowl');
    const flock = (kind, n, lx, lz, spread, face) => {
      const [cx, cz] = siteW('daoxiang', lx, lz);
      let k = 0;
      for (let t = 0; t < n * 12 && k < n; t++) {
        const x = cx + rng.range(-spread, spread), z = cz + rng.range(-spread, spread);
        if (!clearAt(x, z, 0.25, { water: 0.5 })) continue;
        if ((S.field || []).some((fd) => Math.abs(fd.pos[0] - x) < (fd.size?.[0] ?? 6) / 2 + 0.3 && Math.abs(fd.pos[2] - z) < (fd.size?.[1] ?? 5) / 2 + 0.3)) continue;
        claim(x, z, 0.25);
        addFowl(kind, x, z, face + rng.range(-70, 70));
        k++;
      }
      return k;
    };
    // 院中：一只公鸡领着几只母鸡（正房前、东屋前的空地）；篱外井边坡下：白鹅三只、麻鸭一群（镜头 6 前景）
    const nb = { rooster: flock('rooster', 1, 5.5, 1, 2.5, 200), hen: flock('hen', 6, 5, 2, 4, 180) };
    nb.goose = flock('goose', 3, 21, 19, 3, 300);
    nb.duck = flock('duck', 6, 25, 20, 3.5, 280);
    if (DBG) console.log(`[props] 稻香村家禽 ${JSON.stringify(nb)}`);
  }

  // ------------------------------------------------------------------ 船
  const boatSets = {};
  const addBoat = (kind, x, z, facing, Lb) => {
    boatSets[kind] ||= mk('boat-' + kind, levels(BOATS[kind], [60, 6]));
    boatSets[kind].add(M(x, 0.0, z, headingToRotY(facing ?? 0), Lb), Lb * 0.3);
  };
  for (const s of S.boat || []) addBoat(BOATS[s.kind] ? s.kind : 'skiff', s.pos[0], s.pos[2], s.facing, s.size ?? 8);
  if (!TEST && !(S.boat || []).length) {
    // 自放：大池东北小渚（荇叶渚）两只（第四十回"两只棠木舫"），藕香榭南岸一只采莲小舟。
    // 岸线法向由 waterSDF 梯度求，船身顺岸、离岸约 1.6 m，并避开曲廊、竹桥、石墩等占地。
    const isl = (L.WATERS.find((w) => w.name === '大池')?.islands || [])[0] || [-57, -4, 4.5];
    // [船型, x, z, 船长, 固定朝向（open：池心荷叶间，不靠岸）]
    const want = [
      ['pleasure', isl[0] + 4, isl[1] - 3, 7.2],
      ['skiff', isl[0] - 1, isl[1] + 6.5, 5.4],
      ['skiff', -80, 28, 5.0, 240],          // 藕香榭东南荷叶间一只采莲小舟（镜头 8 左前）
    ];
    const g = (x, z) => [(waterSDF(x + 0.5, z) - waterSDF(x - 0.5, z)), (waterSDF(x, z + 0.5) - waterSDF(x, z - 0.5))];
    for (const [kind, x0, z0, Lb, fixed] of want) {
      let best = null;
      for (let k = 0; k < 300 && !best; k++) {
        const rr = 0.5 * Math.sqrt(k), a = k * 2.39996;
        const x = x0 + Math.cos(a) * rr, z = z0 + Math.sin(a) * rr;
        const d = waterSDF(x, z);
        if (fixed == null ? (d > -1.4 || d < -3.2) : d > -2.5) continue;
        const [gx, gz] = g(x, z), gl = Math.hypot(gx, gz) || 1;
        const tx = fixed == null ? -gz / gl : Math.sin(fixed * D2R), tz = fixed == null ? gx / gl : -Math.cos(fixed * D2R);   // 岸线切向 / 固定朝向
        let ok = true;
        for (const t of [-0.5, -0.25, 0, 0.25, 0.5]) {
          const px = x + tx * Lb * t, pz = z + tz * Lb * t;
          if (waterSDF(px, pz) > -0.8 || !engine.footprints.isFree(px, pz, 1.0) || !free(px, pz, 1.0)) { ok = false; break; }
        }
        if (ok) best = [x, z, ((Math.atan2(tx, -tz) * 180) / Math.PI + 360) % 360];
      }
      if (!best) { if (DBG) console.log(`[props] boat ${kind} @${x0},${z0}: 无处可泊`); continue; }
      claim(best[0], best[1], Lb * 0.45);
      if (DBG) console.log(`[props] boat ${kind} ${best.map((v) => v.toFixed(1))}`);
      addBoat(kind, best[0], best[1], best[2], Lb);
    }
  }

  // ------------------------------------------------------------------ 匾额、对联、石刻
  if (DBG) for (const s of S.plaque || []) console.log(`[props] plaque "${s.text ?? ''}" tag=${s.tag} kind=${s.kind ?? ''} style=${s.style ?? ''} pos=${s.pos.map((v) => v.toFixed(1))} f=${Math.round(s.facing)} size=${JSON.stringify(s.size)}`);
  if (DBG) for (const k of ['lion', 'parrot', 'boat']) for (const s of S[k] || []) console.log(`[props] ${k} tag=${s.tag} kind=${s.kind ?? ''} pos=${s.pos.map((v) => v.toFixed(1))} f=${Math.round(s.facing)}`);
  const plaqueSlots = (S.plaque || []).map((s) => (s.tag === '栊翠庵正殿' && !s.text ? { ...s, text: '苦海慈航' } : s));
  plaqueSlots.push(...couplets(plaqueSlots));
  // 石刻：贴花要贴着石面——把翠嶂网格里落在字面附近的三角形挑出来（一次遍历），再在 24×12 的网格上
  // 沿朝向反向逐点求交，得到每点的石面深度；字面网格按此起伏（plaque.js buildStoneInscriptions 的 depth）。
  for (const s of plaqueSlots) {
    if (s.kind !== 'stone' || TEST) continue;
    const mesh = engine.registry.cuizhang?.mesh;
    if (!mesh) continue;
    s.depth = stoneDepth(mesh, s);
    if (DBG && s.depth) console.log(`[props] 石刻"${s.text}"贴面：${s.depth.hits}/${(s.depth.nx + 1) * (s.depth.ny + 1)} 点命中，深度 ${s.depth.min.toFixed(2)}…${s.depth.max.toFixed(2)} m${s.depth.flat ? `（平整立面，抬 ${(s.depth.lift * 100).toFixed(1)} cm）` : ''}`);
  }
  const plaques = buildPlaques(plaqueSlots);
  root.add(plaques.group);
  const stones = buildStoneInscriptions(plaqueSlots);
  root.add(stones.group);

  for (const set of Object.values(sets)) set.attach(engine, root);
  engine.add(root);
  const lampCtl = lampLights(engine, root, lamps);
  for (const [k, set] of Object.entries(sets)) if (set.count) stats[k] = set.count;
  stats.plaque = plaques.count;
  stats.stone = stones.count;
  const ms = Math.round(performance.now() - t0);
  engine.registry.props = { stats, sets, plaques: plaques.texts, buildMs: ms, lamps: lampCtl };
  let tris = plaques.tris + stones.tris;
  for (const set of Object.values(sets)) tris += set.tris();
  console.log(`[props] built in ${ms} ms (${q.name}); ${JSON.stringify(stats)}; shot tris ${(tris / 1e3).toFixed(0)}k`);
}

// ------------------------------------------------------------------ 点灯（按镜头的光照方案）
// schemeOf(shot.id)：'moon' 点亮全部灯笼（绢面 / 角片自发光，mats.js LAMP），并在画面里最近的几盏灯下各放一个
// 不投影的点光（灯下柱面、台明、栏杆一圈暖光）；'day' / 'snow' 熄灯、点光隐藏。切换只改 uniform 与 visible，可逆、确定。
// 点光数固定（MAX_LAMP_LIGHTS），只在月夜镜头可见：白天镜头的着色器程序与不加点光时相同。
const MAX_LAMP_LIGHTS = 4;
const LAMP_RGB = [1.0, 0.62, 0.28];
// 灯面自发光强度：look 约定 6–12，但镜头 13 的调色（曝光 2.0 + 自动色阶把 p98 推到 205）下 ≥ 1 的发光面都被压成纯白、
// 失去暖色；0.8 时灯面仍读得出蜜黄 / 橘红。若 look 降曝光，改这里或用 registry.props.lamps.set({ emissive })。
const LAMP_E = 0.8;
const LAMP_I = 6;
const LAMP_STRING = ['凹晶溪馆'];
function lampLights(engine, root, lamps) {
  const lights = [];
  for (let i = 0; i < MAX_LAMP_LIGHTS; i++) {
    const l = new THREE.PointLight(new THREE.Color(...LAMP_RGB), 0, 9, 2);
    l.castShadow = false;
    l.visible = false;
    l.name = 'props-lamp-light-' + i;
    root.add(l);
    lights.push(l);
  }
  const P = engine.params;
  const emis = Number(P?.get?.('lampE')) || LAMP_E;   // 开发参数：灯面自发光强度
  const pint = Number(P?.get?.('lampI')) || LAMP_I;   // 开发参数：点光强度（坎德拉）
  const rgb = (P?.get?.('lampRGB') || '').split(',').map(Number);
  if (rgb.length === 3 && rgb.every(Number.isFinite)) { LAMP_RGB.splice(0, 3, ...rgb); for (const l of lights) l.color.setRGB(...rgb); }
  let emisV = emis, pintV = pint;
  const v = new THREE.Vector3();
  const apply = (shot) => {
    const sc = schemeOf(shot?.id);
    const on = sc === 'moon';
    LAMP.uLampOn.value = on ? 1 : 0;
    LAMP.uLampColor.value.set(...LAMP_RGB).multiplyScalar(emisV);
    for (const l of lights) { l.visible = false; l.intensity = 0; }
    if (!on || !lamps.length) return;
    const cam = engine.camera;
    cam.updateMatrixWorld(true);
    const cand = [];
    for (const p of lamps) {
      v.set(p[0], p[1], p[2]);
      const d = v.distanceTo(cam.position);
      if (d > 70) continue;
      v.project(cam);
      if (v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) continue;
      cand.push([d, p]);
    }
    cand.sort((a, b) => a[0] - b[0] || a[1][0] - b[1][0] || a[1][2] - b[1][2]);
    cand.slice(0, lights.length).forEach(([, p], i) => {
      const l = lights[i];
      l.position.set(p[0], p[1] - 0.1, p[2]);
      l.intensity = pintV;
      l.color.setRGB(...LAMP_RGB);
      l.visible = true;
    });
  };
  engine.onShot(apply);
  return {
    count: lamps.length, lights,
    /** 运行时调灯：{ emissive, light, rgb }（下一次 applyShot 起生效） */
    set(o = {}) { if (o.emissive != null) emisV = o.emissive; if (o.light != null) pintV = o.light; if (o.rgb) LAMP_RGB.splice(0, 3, ...o.rgb); },
  };
}

// ------------------------------------------------------------------ 石刻贴面深度
/** 石面深度网格：局部坐标（原点 = 挂点，+x = 面对石面者的右手，+y 上，+z = 朝外）；返回 { nx, ny, z: Float32Array, hits, min, max } */
function stoneDepth(mesh, s) {
  const [w, h] = Array.isArray(s.size) ? s.size : [2, 1];
  const NX = 24, NY = 12, Z0 = 1.6, Z1 = -3.0;
  const m = M(s.pos[0], s.pos[1], s.pos[2], headingToRotY(s.facing ?? 180));
  mesh.updateMatrixWorld(true);
  const toL = m.clone().invert().multiply(mesh.matrixWorld);
  const P = mesh.geometry.attributes.position, I = mesh.geometry.index;
  const nT = I ? I.count / 3 : P.count / 3;
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const tris = [];
  const mx = w / 2 + 0.3, my = h / 2 + 0.3;
  for (let t = 0; t < nT; t++) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I ? I.getX(t * 3 + k) : t * 3 + k).applyMatrix4(toL);
    const x0 = Math.min(v[0].x, v[1].x, v[2].x), x1 = Math.max(v[0].x, v[1].x, v[2].x);
    const y0 = Math.min(v[0].y, v[1].y, v[2].y), y1 = Math.max(v[0].y, v[1].y, v[2].y);
    const z0 = Math.min(v[0].z, v[1].z, v[2].z), z1 = Math.max(v[0].z, v[1].z, v[2].z);
    if (x1 < -mx || x0 > mx || y1 < -my || y0 > my || z1 < Z1 || z0 > Z0) continue;
    tris.push(v[0].x, v[0].y, v[0].z, v[1].x, v[1].y, v[1].z, v[2].x, v[2].y, v[2].z);
  }
  // 沿 -z 的射线与三角形求交（二维重心坐标）。第 3 轮：镜面石已是平整立面（terrain-water cz7），挂点就在石面上——
  // 优先取挂点平面 −0.5…+0.6 m 窗口内最靠前的交点（石面前更远处的藤蔓、散石不再把字"顶"出去），窗口内没有时才取最靠前的交点。
  const zAt = (px, py) => {
    let best = -Infinity, near = Infinity;
    for (let i = 0; i < tris.length; i += 9) {
      const ax = tris[i], ay = tris[i + 1], bx = tris[i + 3], by = tris[i + 4], cx = tris[i + 6], cy = tris[i + 7];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / d;
      const l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      const z = l1 * tris[i + 2] + l2 * tris[i + 5] + l3 * tris[i + 8];
      if (z > best && z < Z0) best = z;
      if (z > -0.5 && z < 0.6 && (!Number.isFinite(near) || z > near)) near = z;
    }
    return Number.isFinite(near) ? near : best;
  };
  const z = new Float32Array((NX + 1) * (NY + 1));
  let hits = 0, min = Infinity, max = -Infinity;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const zz = zAt(-w / 2 + (w * i) / NX, -h / 2 + (h * j) / NY);
    z[j * (NX + 1) + i] = zz;
    if (Number.isFinite(zz)) { hits++; min = Math.min(min, zz); max = Math.max(max, zz); }
  }
  if (!hits) return null;
  // 平整立面判定：对命中点做最小二乘平面拟合 z = a + b·x + c·y；九成以上的点残差 < 5 cm → 整块按这个平面贴
  // （字不随个别三角形起伏；石面略有俯仰也能贴合）
  {
    const pts = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const v = z[j * (NX + 1) + i];
      if (Number.isFinite(v)) pts.push([-w / 2 + (w * i) / NX, -h / 2 + (h * j) / NY, v]);
    }
    // 正规方程 3×3（克拉默法则）
    let n = 0, sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0;
    for (const [x, y, v] of pts) { n++; sx += x; sy += y; sz += v; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * v; syz += y * v; }
    const det3 = (a) => a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]);
    const A = [n, sx, sy, sx, sxx, sxy, sy, sxy, syy], D = det3(A);
    if (Math.abs(D) > 1e-9) {
      const a = det3([sz, sx, sy, sxz, sxx, sxy, syz, sxy, syy]) / D;
      const b = det3([n, sz, sy, sx, sxz, sxy, sy, syz, syy]) / D;
      const c = det3([n, sx, sz, sx, sxx, sxz, sy, sxy, syz]) / D;
      const res = pts.map(([x, y, v]) => v - (a + b * x + c * y));
      const good = res.filter((r) => Math.abs(r) < 0.05).length;
      if (good >= 0.9 * (NX + 1) * (NY + 1)) {
        // 石面有细麻点（体素噪声，±2–4 cm）：平面抬到命中点残差的上沿，字面整体浮在麻点之上
        const lift = Math.min(0.06, Math.max(0, ...res.filter((r) => Math.abs(r) < 0.05)));
        let mn = Infinity, mxz = -Infinity;
        for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
          const v = a + lift + b * (-w / 2 + (w * i) / NX) + c * (-h / 2 + (h * j) / NY);
          z[j * (NX + 1) + i] = v; mn = Math.min(mn, v); mxz = Math.max(mxz, v);
        }
        return { nx: NX, ny: NY, z, hits, min: mn, max: mxz, flat: true, lift };
      }
    }
  }
  // 没命中的点（石隙）：取同行 / 同列最近命中点的平均
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const k = j * (NX + 1) + i;
    if (Number.isFinite(z[k])) continue;
    let sum = 0, n = 0;
    for (let r = 1; r <= Math.max(NX, NY) && !n; r++) for (const [di, dj] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii > NX || jj > NY) continue;
      const q = z[jj * (NX + 1) + ii];
      if (Number.isFinite(q)) { sum += q; n++; }
    }
    z[k] = n ? sum / n : min;
  }
  return { nx: NX, ny: NY, z, hits, min, max };
}

// ------------------------------------------------------------------ 对联
// 由主殿匾挂点（arch-cn plaque:'outer'，挂在檐柱额枋下、柱列外 0.39 m）推出明间两檐柱：
//   明间宽 b0 = 2 × 匾宽（arch-cn：pw = min(b0/2, 3.2)）；柱顶（额枋底）yTop = 匾心 y + 匾高/2 + 0.02；
//   台面 = yTop + 额枋高 − 柱高（额枋高按 arch-cn：小式 1.6×bh1，大式 2.05×bh1，bh1 = 柱高 × 0.085 / 0.11）。
// 上联挂在面对建筑的右手（建筑自身的左手、坐北朝南时在东），下联在左手。
// 景区也可以直接推 kind:'couplet' 的挂点（见 plaque.js），这里只补下面两处原著有明文、而景区没推的。
const COUPLETS = {
  // 第十七回蘅芜苑：宝玉"吟成豆蔻才犹艳，睡足酴醾梦也香"（清凉瓦舍五间，柱高 3.6，小式，绿柱）
  蘅芷清芬: { lines: ['吟成豆蔻才犹艳', '睡足酴醾梦也香'], H: 3.6, big: false, style: 'black' },
  // 第十八回元妃题正殿"顾恩思义"，对联"天地启宏慈，赤子苍头同感戴；古今垂旷典，九州万国被恩荣"（七间，柱高 5.0，五踩大式）
  顾恩思义: { lines: ['天地启宏慈，赤子苍头同感戴', '古今垂旷典，九州万国被恩荣'], H: 5.0, big: true, style: 'blue' },
};
function couplets(slots) {
  const out = [];
  for (const s of slots) {
    const c = COUPLETS[s.text];
    if (!c || s.kind || !Array.isArray(s.size)) continue;
    if (slots.some((o) => o.kind === 'couplet' && Math.hypot(o.pos[0] - s.pos[0], o.pos[2] - s.pos[2]) < 6)) continue; // 景区已推
    const [pw, ph] = s.size;
    const b0 = pw < 3.19 ? pw * 2 : 6.4;
    const bh1 = Math.min(0.75, Math.max(0.25, c.H * (c.big ? 0.11 : 0.085)));
    const yTop = s.pos[1] + ph / 2 + 0.02, yF = yTop + bh1 * (c.big ? 2.05 : 1.6) - c.H;
    const R = Math.min(0.36, Math.max(0.11, c.H / 22));
    const f = (s.facing ?? 180) * D2R, dir = [Math.sin(f), -Math.cos(f)], right = [dir[1], -dir[0]];   // right：面对建筑者的右手
    const cx = s.pos[0] - dir[0] * 0.39, cz = s.pos[2] - dir[1] * 0.39;
    const top = yTop - 0.18, bot = yF + 0.55;
    const len = top - bot, w = Math.min(R * 1.75, 0.42);
    c.lines.forEach((text, i) => {
      const sg = i === 0 ? 1 : -1;
      out.push({ pos: [cx + right[0] * sg * b0 / 2, (top + bot) / 2, cz + right[1] * sg * b0 / 2], facing: s.facing, size: [w, len], wrapR: R, text, kind: 'couplet', vertical: true, style: c.style, tag: s.tag + '对联' });
    });
  }
  return out;
}

// ------------------------------------------------------------------ 世界测试：真实地形 + 景区 + 本模块
// --test props --params "world=1&mods=terrain,water,xingqin,yihong" --view n
async function worldTest(engine) {
  for (const o of engine.scene.children) if (o.name === 'testGround') o.visible = false;
  const mods = (engine.params.get('mods') || 'terrain,water,gate,xingqin,yihong,rockery,vegetation,flora').split(',').filter(Boolean);
  for (const name of mods) {
    try { const m = await import(`./${name}.js`); await m.build(engine); } catch (e) { console.error(`[props] test: ${name} 构建失败`, e.stack || e); }
  }
  await build(engine);
  const S = engine.slots;
  const view = (s, dist, h, side = 0, fov = 40, th = 1.2) => {
    if (!s) return { pos: [0, 50, 50], target: [0, 0, 0], fov };
    const f = (s.facing ?? 180) * D2R, dir = [Math.sin(f), -Math.cos(f)];
    const [x, y, z] = s.pos;
    return { pos: [x + dir[0] * dist - dir[1] * side, y + h, z + dir[1] * dist + dir[0] * side], target: [x, y + th, z], fov };
  };
  const mid = (a, b) => (a && b ? { ...a, pos: a.pos.map((v, i) => (v + b.pos[i]) / 2) } : a);
  const find = (k, fn) => (S[k] || []).filter(fn);
  const tri = find('urn', (s) => s.site === '省亲别墅' && s.tag === 'tripod');
  const lions = find('lion', (s) => s.site === '省亲别墅');
  const st = find('statue', () => true);
  const boats = find('boat', () => true);
  const hang = find('lantern', (s) => s.tag === 'hall');
  const pl = find('plaque', () => true);
  const views = [
    view(mid(tri[0], tri[1]), 26, 6, 9, 45, 1.5),      // 0 省亲别墅月台：鼎、日晷、嘉量
    view(mid(lions[0], lions[1]), 9, 2.2, 3, 45, 1.6), // 1 省亲别墅石狮
    view(mid(lions[2], lions[3]), 12, 2.5, 4, 45, 1.8),// 2 其他石狮
    view(mid(st[0], st[2]), 16, 5, 5, 45, 1.5),        // 3 铜鹤铜鹿
    view(boats[0], 16, 6, 10, 40, 0.5),                 // 4 船
    view(boats[1], 22, 8, 12, 40, 0.5),                 // 5 船
    view(hang[10], 7, 0.5, 2, 45, -0.3),                // 7 宫灯
    view(pl[0], 7, -2.5, 0, 35, 0),                     // 8 匾额
  ];
  // pv=x,y,z,tx,ty,tz,fov：自定义机位（替换第 0 个视角）
  const pv = engine.params.get('pv');
  if (pv) { const a = pv.split(',').map(Number); views[0] = { pos: a.slice(0, 3), target: a.slice(3, 6), fov: a[6] || 40 }; }
  return { views };
}

// ------------------------------------------------------------------ 独立测试场景
export async function test(engine) {
  const P = engine.params;
  if (P.get('world')) return worldTest(engine);
  const set = P.get('set') || 'all';
  const slots = engine.slots;
  const add = (k, s) => (slots[k] ||= []).push(s);
  // 一排陈设：x 方向排开，面朝 +Z（罗盘 180）
  add('lion', { pos: [-3.2, 0, 0], facing: 180, size: 1, site: 't', tag: 'lion' });
  add('lion', { pos: [-0.8, 0, 0], facing: 180, size: 1, site: 't', tag: 'lion' });
  add('lantern', { pos: [1.4, 0, 0], facing: 180, size: 1, tag: 'stone_lantern', site: 't' });
  add('urn', { pos: [3.2, 0, 0], facing: 180, size: 1.0, tag: 'tripod', site: 't' });
  add('urn', { pos: [5.0, 0, 0], facing: 180, size: 1.0, tag: 'censer', site: 't' });
  add('urn', { pos: [6.6, 0, 0], facing: 180, size: 1.0, tag: 'crane', site: 't' });
  add('statue', { pos: [8.4, 0, 0], facing: 180, size: 1.5, kind: 'deer', site: 't' });
  add('lantern', { pos: [-5, 3.2, 1.5], facing: 180, tag: 'hall' });
  add('plaque', { pos: [-5.5, 2.4, -1.0], facing: 180, size: [2.4, 0.86], text: '怡红快绿', site: 't' });
  add('plaque', { pos: [-5.5, 1.2, -1.0], facing: 180, size: [2.0, 0.72], text: '有凤来仪', site: 't' });
  add('boat', { pos: [0, 0, 14], facing: 90, size: 9, kind: 'pleasure' });
  add('boat', { pos: [0, 0, 20], facing: 90, size: 10, kind: 'dragon' });
  add('boat', { pos: [12, 0, 16], facing: 60, size: 6, kind: 'skiff' });
  // 第 2 轮：园居陈设一排（z = 6）、对联与石刻（x < -8）
  add('parrot', { pos: [-8.4, 2.3, 6], facing: 180, size: 1, kind: 'stand', tag: 'parrot' });
  add('parrot', { pos: [-7.2, 2.3, 6], facing: 180, size: 0.8, kind: 'cage', tag: 'parrot' });
  add('lantern', { pos: [-6.1, 1.85, 6], facing: 180, kind: 'horn', tag: 't' });
  add('lantern', { pos: [-5.2, 1.85, 6], facing: 180, kind: 'gauze', tag: 't' });
  add('table', { pos: [-2.4, 0, 6], facing: 20 });
  add('plaque', { pos: [-10.4, 1.7, -1.0], facing: 180, size: [0.3, 2.5], wrapR: 0.17, kind: 'couplet', text: '吟成豆蔻才犹艳', style: 'black' });
  add('plaque', { pos: [-9.4, 1.7, -1.0], facing: 180, size: [0.3, 2.5], wrapR: 0.17, kind: 'couplet', text: '睡足酴醾梦也香', style: 'black' });
  add('plaque', { pos: [-8.2, 2.0, -1.0], facing: 180, size: [0.4, 3.2], kind: 'couplet', text: '天地启宏慈，赤子苍头同感戴', style: 'blue' });
  add('plaque', { pos: [-13.2, 1.3, -1.0], facing: 180, size: [2.1, 1.4], kind: 'stone', text: '曲径通幽' });
  add('plaque', { pos: [-11.6, 1.9, -1.0], facing: 180, size: [0.8, 2.2], text: '天仙宝境', style: 'blue' });   // 竖匾（高 > 宽自动竖写）
  // 第 3 轮：黑漆嵌蚌对联；上马石一对、望天吼、湘妃竹墩（x 18–27 一排）
  add('plaque', { pos: [-7.0, 1.7, -1.0], facing: 180, size: [0.3, 2.1], wrapR: 0.17, kind: 'couplet', text: '芙蓉影破归兰桨', style: 'pearl' });
  add('plaque', { pos: [-6.2, 1.7, -1.0], facing: 180, size: [0.3, 2.1], kind: 'couplet', text: '菱藕香深写竹桥', style: 'pearl' });
  add('mounting_block', { pos: [18, 0, 0], facing: 180, tag: '上马石' });
  add('mounting_block', { pos: [21, 0, 0], facing: 180, tag: '上马石' });
  add('lion', { pos: [23.4, 0, 0], facing: 180, size: 1.0, kind: 'hou' });
  add('lion', { pos: [24.8, 0, 0], facing: 150, size: 1.0, kind: 'hou' });
  // 日晷 / 嘉量 / 太平缸 直接放
  TEST = true;
  await build(engine);
  const R = engine.registry.props.sets;
  R.sundial.add(place(10.5, 0, 0, 180, 2.1), 2.1);
  R.jialiang.add(place(12.5, 0, 0, 180, 2.0), 2.0);
  R.vat.add(place(14.5, 0, 0, 180, 1.0), 1.0);
  R.bambooStool.add(place(26.4, 0, 0, 180, 0.46), 0.46); R.bambooStool.add(place(27.1, 0, 0.3, 200, 0.46), 0.46);
  [['rooster', 0.2, 5.6, 160, 0.5], ['hen', 0.9, 6.2, 220, 0.42], ['duck', 1.7, 5.7, 200, 0.33], ['goose', 2.6, 6.1, 150, 0.7]].forEach(([k, x, z, f, h]) => R[k].add(place(x, 0, z, f, h), h));
  for (const k of ['sundial', 'jialiang', 'vat', 'rooster', 'hen', 'duck', 'goose', 'bambooStool']) { if (!R[k].meshes.length) R[k].attach(engine, engine.scene.getObjectByName('props')); else R[k].update(engine.camera, engine.height); }
  void set;
  return {
    views: [
      { pos: [5, 2.2, 11], target: [5, 1.0, 0], fov: 50 },        // 0 全排
      { pos: [-2.0, 1.6, 3.4], target: [-2.0, 1.4, 0], fov: 45 },  // 1 石狮近景
      { pos: [2.3, 1.7, 3.0], target: [2.3, 1.1, 0], fov: 45 },    // 2 石灯 + 鼎
      { pos: [6.5, 1.6, 3.2], target: [6.5, 1.1, 0], fov: 45 },    // 3 香炉 / 鹤 / 鹿
      { pos: [12.5, 1.8, 4.2], target: [12.5, 1.0, 0], fov: 45 },  // 4 日晷 / 嘉量 / 缸
      { pos: [-5.5, 2.0, 3.0], target: [-5.5, 2.0, -1], fov: 45 }, // 5 匾额 + 宫灯
      { pos: [-6, 5, 30], target: [4, 0, 16], fov: 45 },           // 6 船
      { pos: [-4.6, 3.4, 3.0], target: [-5, 3.3, 1.5], fov: 40 },  // 7 宫灯近景
      { pos: [6.6, 2.4, 2.6], target: [6.6, 1.5, 0], fov: 40 },    // 8 铜鹤近景
      { pos: [-3.5, 1.9, 10.5], target: [-3.5, 1.0, 6], fov: 50 },  // 9 园居陈设：鹦鹉架、鸟笼、羊角灯、纱灯、石桌、家禽
      { pos: [-10.8, 1.8, 4.2], target: [-10.8, 1.6, -1], fov: 50 },// 10 对联、石刻
      { pos: [-7.8, 1.9, 7.6], target: [-7.8, 1.75, 6], fov: 40 },  // 11 鹦鹉架、鸟笼近景
      { pos: [-6.6, 1.8, 1.6], target: [-6.6, 1.7, -1], fov: 45 },  // 12 黑漆嵌蚌对联
      { pos: [22.6, 1.9, 5.2], target: [22.6, 0.6, 0], fov: 45 },   // 13
      { pos: [24.1, 1.3, 2.4], target: [24.1, 0.65, 0], fov: 40 },  // 14 望天吼近景 上马石、望天吼、湘妃竹墩
    ],
  };
}
