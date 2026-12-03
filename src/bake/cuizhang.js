// 烘焙叠石山（翠嶂 + 陡坎石壁；归属：terrain-water / rockery）：node tools/bake.mjs cuizhang → generated/range-<版本>-<名>-<原点>-<档>.bin
// 几何依赖 heightfield（土山芯、曲径切口、陡坎）与 layout：这些一变就改 CUIZHANG_VERSION 后重新烘焙（锚点移动会自动换名）。
import { loadOrBuild } from '../core/cache.js';
import { rangeSpecs, buildRangeGeometry, rangeBakeName } from '../rockery/cuizhang.js';

export async function bake() {
  for (const spec of rangeSpecs()) for (const q of ['preview', 'high']) await loadOrBuild(rangeBakeName(spec, q), () => buildRangeGeometry(spec, q));
  return {};
}
