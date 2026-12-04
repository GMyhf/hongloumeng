// 变体库：构建全部树种的变体（每个 4 级几何 LOD + 1 级 billboard）并登记到 VegSystem。
// 第 1 轮 flora：新增大观园花木 apricot 杏、plum 梅、crabapple 西府海棠、pear 梨、osmanthus 桂花、magnolia 玉兰、banana 芭蕉。
// 改写自 athenaion src/vegetation/library.js（MIT，见 NOTICE）。变体数量按 engine.quality.detail 缩放。
import { buildTree } from './trees.js';
import { buildPine, PINE_STYLES } from './pine.js';
import { buildJuniper, JUNIPER_STYLES } from './juniper.js';
import { buildWillow } from './willow.js';
import { buildBamboo } from './bamboo.js';
import { buildBanana } from './banana.js';
import { coniferAtlas, leafAtlas, willowAtlas, bloomAtlas, CON, LEAF, WILLOW, BLOOM, BLOOM_RECT, GRID, stripRect } from './atlas.js';
import { billboardQuad, cellRect } from './util.js';
import { foliageMaterials, barkMaterial, billboardMaterial, bambooCulmMaterial } from '../materials/foliage.js';

// 各级 LOD 的像素高度阈值（树高投影到 941 px 高的画面）：> px[0] → LOD0 … < px[3] → billboard
const PX = {
  pine: [150, 60, 24, 9],
  baipi: [140, 55, 22, 8],
  bai: [170, 70, 26, 9],
  willow: [150, 60, 24, 9],
  huai: [120, 48, 20, 8], elm: [120, 48, 20, 8], ginkgo: [120, 48, 20, 8], wutong: [120, 48, 20, 8],
  peach: [80, 32, 14, 6],
  bamboo: [90, 36, 14, 6],
  shrub: [40, 16, 7, 4],
  thicket: [55, 20, 8, 4],
  // 第 1 轮 flora：大观园花木
  apricot: [85, 34, 14, 6], plum: [80, 32, 14, 6], crabapple: [85, 34, 14, 6], pear: [100, 40, 16, 7],
  osmanthus: [70, 28, 12, 5], magnolia: [110, 44, 18, 7], banana: [70, 28, 12, 5],
};
/** 花木（bloomAtlas） */
const BLOOM_SP = new Set(['apricot', 'plum', 'crabapple', 'pear', 'osmanthus', 'magnolia', 'banana']);
/** 第 3 轮：雪景里叶落尽的树种（叶团、叶卡由材质冬态镂空，不再投整冠影子；见 materials/foliage.js FOL_SEASON） */
const BARE_IN_SNOW = new Set(['willow', 'huai', 'elm', 'ginkgo', 'wutong', 'peach', 'shrub', 'thicket', 'apricot', 'crabapple', 'pear', 'magnolia', 'banana']);
export const SPECIES_LIST = Object.keys(PX);

export function buildLibrary(sys, engine) {
  const t0 = performance.now();
  const hi = engine.quality.detail >= 1;
  const con = coniferAtlas(), leaf = leafAtlas(), wil = willowAtlas(), bloom = bloomAtlas();
  // 第 3 轮：梅不再按构建期开关二选一，暮春新叶与雪景红梅两套变体都建（同一批实例，VegSystem 按镜头方案切换，见 instances.js）
  const lib = Object.fromEntries(SPECIES_LIST.map((k) => [k, []]));
  const counts = hi
    ? { pine: 6, baipi: 3, bai: 6, willow: 5, huai: 4, elm: 3, ginkgo: 2, wutong: 2, peach: 3, bamboo: 3, shrub: 5, thicket: 3, apricot: 4, plum: 3, crabapple: 3, pear: 3, osmanthus: 2, magnolia: 2, banana: 4 }
    : { pine: 4, baipi: 2, bai: 4, willow: 3, huai: 3, elm: 2, ginkgo: 2, wutong: 2, peach: 2, bamboo: 2, shrub: 3, thicket: 2, apricot: 3, plum: 2, crabapple: 2, pear: 2, osmanthus: 2, magnolia: 2, banana: 3 };
  const atlasOf = (sp) => (BLOOM_SP.has(sp) ? bloom : sp === 'pine' || sp === 'baipi' || sp === 'bai' ? con : sp === 'willow' ? wil : leaf);
  // billboard 用的不透明密实面
  const bbRect = {
    pine: cellRect(CON.pinePatch, GRID, 0.1), baipi: cellRect(CON.baipiPatch, GRID, 0.1), bai: cellRect(CON.baiPatch[0], GRID, 0.1),
    willow: stripRect(WILLOW.patch, 0.1), huai: cellRect(LEAF.huaiPatch, GRID, 0.1), elm: cellRect(LEAF.huaiPatch, GRID, 0.1),
    ginkgo: cellRect(LEAF.ginkgoPatch, GRID, 0.1), wutong: cellRect(LEAF.wutongPatch, GRID, 0.1), peach: cellRect(LEAF.peachPatch, GRID, 0.1),
    bamboo: cellRect(LEAF.bambooPatch, GRID, 0.1), shrub: cellRect(LEAF.shrubPatch, GRID, 0.1), thicket: cellRect(LEAF.shrubPatch, GRID, 0.1),
    apricot: cellRect(BLOOM.apricotPatch, GRID, 0.1), plum: BLOOM_RECT.leafNew, plumRed: BLOOM_RECT.plumRed,  // 红梅密实面（格 13 下半）
    crabapple: cellRect(BLOOM.crabapplePatch, GRID, 0.1), pear: cellRect(BLOOM.pearPatch, GRID, 0.1), osmanthus: cellRect(BLOOM.osmanthusPatch, GRID, 0.1),
    magnolia: BLOOM_RECT.leafNew, banana: cellRect(BLOOM.bananaPatch, GRID, 0.1),
  };
  // billboard 宽度系数（相对冠半径）
  const bbW = { pine: 1.0, baipi: 0.95, bai: 1.05, willow: 1.0, bamboo: 0.9, shrub: 1.0, thicket: 1.0, banana: 0.9 };
  const tris0 = {};
  for (const sp of SPECIES_LIST) {
    const atlas = atlasOf(sp);
    const fm = foliageMaterials(sp, atlas);
    const materials = { blob: fm.blob, card: fm.card, bark: sp === 'bamboo' ? bambooCulmMaterial() : barkMaterial(sp), bb: billboardMaterial(sp, atlas) };  // 第 2 轮：竹秆专用材质
    for (let i = 0; i < counts[sp]; i++) {
      let t, style = '';
      if (sp === 'pine') { style = PINE_STYLES[i % PINE_STYLES.length]; t = buildPine(300 + i * 37, style); }
      else if (sp === 'bai') { style = JUNIPER_STYLES[i % JUNIPER_STYLES.length]; t = buildJuniper(1000 + i * 17, style); }
      else if (sp === 'willow') t = buildWillow(500 + i * 23);
      else if (sp === 'bamboo') t = buildBamboo(700 + i * 29);
      else if (sp === 'banana') t = buildBanana(900 + i * 13);
      else t = buildTree(sp, 200 + i * 31);
      t.lods[4] = { bb: billboardQuad(t.H, t.R * (bbW[sp] ?? 0.95), bbRect[sp]), tris: 2 };
      tris0[sp] = Math.max(tris0[sp] || 0, t.lods[0].tris);
      const def = {
        name: `${sp}${style ? '-' + style : ''}-${i}`, kind: sp, style, lods: t.lods, H: t.H, R: t.R, px: PX[sp],
        cullPx: sp === 'shrub' ? 1.2 : 0.8,
        shadowLod: sp === 'shrub' || sp === 'thicket' || sp === 'peach' || sp === 'banana' ? 1 : 2,
        materials, bareInSnow: BARE_IN_SNOW.has(sp),
      };
      if (sp === 'plum') {
        // 第 3 轮：雪景孪生——同一骨架（同种子），叶卡换成红梅枝（格 7：无叶、满枝胭脂红花），密实面换红梅（第四十九回"如胭脂一般"）
        const tb = buildTree(sp, 200 + i * 31, { spec: { leafCells: BLOOM.plumRed, patchRect: BLOOM_RECT.plumRed, inner: 0.25 } });
        tb.lods[4] = { bb: billboardQuad(tb.H, tb.R * 0.95, bbRect.plumRed), tris: 2 };
        def.season = 'nosnow';
        const fr = foliageMaterials('plumRed', atlas);
        const mr = { ...materials, blob: fr.blob, card: fr.card, bb: billboardMaterial('plumRed', atlas) };
        def.twin = sys.addVariant({ ...def, name: `plumRed-${i}`, kind: 'plum', lods: tb.lods, H: tb.H, R: tb.R, materials: mr, season: 'snow', twin: null, bareInSnow: false });
      }
      lib[sp].push(sys.addVariant(def));
    }
  }
  const ms = Math.round(performance.now() - t0);
  console.log(`[vegetation] library: ${Object.entries(lib).map(([k, v]) => `${k}×${v.length}`).join(' ')} in ${ms} ms; LOD0 tris ${Object.entries(tris0).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  return lib;
}
