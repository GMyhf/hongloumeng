// Builds the full world by running each module's build(engine) in dependency order.
// A failing module is logged and skipped so one broken piece never blanks the whole world.
// 顺序：地形 → 水 → 建筑（登记 footprints）→ 植被（避让 footprints）→ 大气。
export const MODULE_ORDER = [
  'terrain',      // 地形：园内土山叠石、沁芳溪与诸池的岸坡驳岸、园外京城平原、远景西山
  'water',        // 水面：沁芳溪、大池、凹晶池、滴翠池；平面反射；荷叶荷花、芦苇
  'gate',         // 正门、园墙（粉墙灰瓦）、翠嶂（曲径通幽）
  'xingqin',      // 省亲别墅：玉石牌坊、顾恩思义殿、大观楼、缀锦阁、含芳阁
  'yihong',       // 怡红院；沁芳亭桥、蜂腰桥、沁芳闸、滴翠亭
  'xiaoxiang',    // 潇湘馆
  'qiushuang',    // 秋爽斋（晓翠堂）
  'hengwu',       // 蘅芜苑
  'daoxiang',     // 稻香村
  'ouxiang',      // 藕香榭、紫菱洲（缀锦楼）、暖香坞（蓼风轩）、芦雪庵
  'longcui',      // 栊翠庵、凸碧山庄、凹晶溪馆、嘉荫堂
  'mansions',     // 园外府邸：荣国府、宁国府、会芳园、园门前空场与夹道（city 第 2 轮）
  'rockery',      // 太湖石/黄石假山、驳岸叠石（避让建筑 footprints）
  'vegetation',   // 柳、竹、松柏、槐、梧桐、芭蕉、海棠、梨、桃杏、梅（避让 footprints）
  'flora',        // 草地、花卉、苔藓、菜畦稻田
  'props',        // 灯笼、石凳、船只、匾额对联
  'snow',         // 雪景积雪层（镜头 12；着色器注入，按镜头切换）
  'clouds',       // 春日积云
];

import { SHADOW_CULL } from '../core/shadowcull.js';
import { SHOTS } from './shots.js';
import { heightAt } from './heightfield.js';

/**
 * perf r4：植被的远级联阴影 LOD。植被分页网格名为 veg:<变体>:L<l>:<部件>:p<k>。
 *   第 1 级：L1 → L2（松树 L1 树冠 5792 三角形，L2 2204，分层形状相同）；
 *   第 farFrom 级（纹素 ≈ 0.15–0.2 m）：L0/L1 的树干与树冠改用 L2 几何投影（L2 仍保留松树分层的透光）；
 *   第 farFrom+1 级起（纹素 ≥ 0.3 m，画面上的远林带）：改用 L3（树冠约 280 三角形，L2 约 2200）。
 * 实测 L3 在第 2 级会让中景松林的影子变成实心团块（out/jpg/perf/vl），所以只用在最远一级。
 * L3 及更远的树本来就不投影（vegetation 的 shadowLod = 2）。
 */
function vegShadowResolver(engine) {
  const sys = engine.registry.vegetation;
  // r4 默认关闭：A/B（out/jpg/perf/vl2、vl3）显示粗一级树冠投在细一级树冠上会自遮挡变暗（中景阔叶树明显）。
  // perf r5：默认 'far'——只在第 farFrom 级起换（第 2 级 L0/L1 → L2，最后一级 → L3），近处两级保持原 LOD，
  // 自遮挡变暗只发生在远处几个像素大小的树上（4K A/B 见 out/jpg/perf/r5vl*）。?shadowVegLod=1 全开（含第 1 级），=0 关闭
  const mode = engine.params.get('shadowVegLod') ?? 'far';
  if (!sys?.variants || mode === '0') return null;
  const byName = new Map(sys.variants.map((v) => [v.name, v]));
  const re = /^veg:(.+):L(\d+):(bark|blob):p\d+$/;
  const memo = new Map();
  return (o, c) => {
    const f = SHADOW_CULL.farFrom;
    if (c < (mode === 'far' ? f : 1)) return undefined;
    let m = memo.get(o);
    if (m === undefined) {
      m = null;
      const r = re.exec(o.name || '');
      const v = r && byName.get(r[1]);
      if (v) m = { l: Number(r[2]), part: r[3], lods: v.lods };
      memo.set(o, m);
    }
    if (!m) return undefined;
    // 第 1 级：只把 L1（树冠约 5800 三角形，比 L0 的树冠还重）换成 L2；第 farFrom 级：L0/L1 → L2；再远：→ L3
    const target = c <= f ? 2 : 3;
    if (m.l >= target || (c < f && m.l !== 1) || !m.lods[target]) return undefined;
    return m.lods[target][m.part] ?? null; // 目标级没有这个部件：不投影
  };
}

/**
 * director r1：把 shots.js 里每个镜头的框景树（frame）与主体保护点（hero）写进 registry，供 vegetation 使用。
 * 机位读 SHOTS 的当前值（含 camN 开发参数覆盖），所以试机位时框景与保护跟着走。
 * vegetation/scatter.js 用 HERO[0].pts[0] 的 x 作粗筛（±260 m），所以 x 接近园心的镜头排在最前。
 */
function directorRegistry(engine) {
  const R = engine.registry;
  R.frameTrees = [...(R.frameTrees || [])];
  const hero = [];
  for (const s of SHOTS) {
    for (const f of s.frame || []) R.frameTrees.push(f);
    if (s.hero?.length) hero.push({ shot: s.id, cam: s.pos.slice(), pts: s.hero.map(([x, z, h]) => [x, heightAt(x, z) + h, z]) });
  }
  hero.sort((a, b) => Math.abs(a.pts[0][0]) - Math.abs(b.pts[0][0]));
  R.vegetationHero = [...hero, ...(R.vegetationHero || [])];
}

export async function buildWorld(engine) {
  directorRegistry(engine);
  const skip = (engine.params.get('skip') || '').split(',').filter(Boolean);
  const only = (engine.params.get('only') || '').split(',').filter(Boolean);
  for (const name of MODULE_ORDER) {
    if (skip.includes(name) || (only.length && !only.includes(name))) continue;
    let mod;
    try {
      mod = await import(`../modules/${name}.js`);
    } catch (e) {
      // 模块文件本身不存在才算"未提供"；文件在、但它的依赖加载失败（路径写错等）要报错，不能静默跳过
      if (String(e).includes('Failed to fetch') || String(e).includes('404')) {
        const url = new URL(`../modules/${name}.js`, import.meta.url);
        const ok = await fetch(url, { method: 'HEAD' }).then((r) => r.ok, () => false);
        if (!ok) { console.log(`[world] module ${name}: not present`); continue; }
      }
      console.error(`[world] module ${name} failed to load:`, e.stack || e);
      continue;
    }
    if (typeof mod.build !== 'function') continue;
    const t0 = performance.now();
    const before = new Set(engine.scene.children);
    try {
      await mod.build(engine);
      (engine.moduleRoots ||= {})[name] = engine.scene.children.filter((c) => !before.has(c));
      console.log(`[world] ${name} built in ${Math.round(performance.now() - t0)} ms`);
    } catch (e) {
      console.error(`[world] module ${name} threw during build:`, e.stack || e);
    }
  }
  SHADOW_CULL.lodResolver = vegShadowResolver(engine);
  // r3（night 请求）：月夜窗光的方案钩子原由水面模块顺带安装；只建部分模块（only= 不含 water）时也要有，这里显式装一次（幂等）
  try { (await import('../core/night.js')).installNight(engine); } catch (e) { console.error('[world] installNight failed:', e.stack || e); }
}
