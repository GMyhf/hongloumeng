// 雪景积雪层（第 3 轮 snow）：只做组织，着色与顶面高度图见 src/core/snow.js。
// 原著：第四十九回"一夜大雪……四面粉妆银砌"，"十数株红梅如胭脂一般，映着雪色"；第五十回芦雪广"匝地惜琼瑶"。
// 按镜头切换（schemeOf(shot.id) === 'snow' → 积雪；其他镜头 uSnow = 0），不按构建期开关，可逆、确定性。
// 不加任何几何与 draw call：积雪全部由 engine.patchMaterial 注入的着色器片段完成。
import { installSnow, SNOW } from '../core/snow.js';
import { schemeOf } from '../world/looks.js';

export async function build(engine) {
  installSnow(engine, schemeOf);
  engine.registry.snow = { SNOW };
  console.log('[snow] snow layer installed (scheme-switched, shot 12)');
}
