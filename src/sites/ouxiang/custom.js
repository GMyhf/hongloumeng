// ouxiang 自定义材质几何的收集器：竹、原木、对子各一个 MeshBuilder，
// 模块末尾各合成一个 Mesh 加入场景（每种材质 1 个 draw call）。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { bambooMaterial, rawWoodMaterial } from './mats.js';

export function newCustom() {
  return { mb: new Map(), mats: new Map() };
}
/** 取某材质的 MeshBuilder；key：'bamboo' | 'rawwood' | 或自定义（需给 material） */
export function cmb(C, key, material) {
  let b = C.mb.get(key);
  if (!b) {
    b = new ARCH.MeshBuilder();
    C.mb.set(key, b);
    C.mats.set(key, material || { bamboo: bambooMaterial, rawwood: rawWoodMaterial }[key]());
  }
  return b;
}
/** 合成并加入场景；返回三角形数 */
export function finishCustom(engine, C, name, o = {}) {
  const g = new THREE.Group();
  g.name = name + '-custom';
  let tris = 0;
  for (const [k, b] of C.mb) {
    if (b.empty) continue;
    const m = new THREE.Mesh(b.geometry(), C.mats.get(k));
    m.name = `${name}:${k}`;
    if (o.noCast && o.noCast.includes(k)) m.userData.castShadow = false, m.castShadow = false;
    tris += b.triangles;
    g.add(m);
  }
  engine.add(g, { castShadow: true, receiveShadow: true });
  return tris;
}
