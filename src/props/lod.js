// 实例化 + 按镜头的屏幕尺寸选 LOD。
//   const set = new InstSet('lantern', [
//     { parts: [{ geo, key: 'granite' }, ...], px: 60 },   // 投影高度 ≥ 60 px 用这一级
//     { parts: [...], px: 6 },                             // ≥ 6 px
//   ]);                                                    // 更小：不画
//   set.add(matrix4, size)   // size = 物体高度（米），用于估算屏幕像素
//   set.attach(engine, group)   // 建好 InstancedMesh，并注册到 engine.onShot
// 每次 applyShot（以及交互模式下相机移动超过 2 m）时重新分配实例到各级。
// 第 5 轮 lod：成片模式（src/video/film.js）下不看当前相机，按整条路线预排的时间表选档（换档跨 0.8 s 抖动淡变）。
import * as THREE from 'three';
import { matFor } from './mats.js';
import { FILM, FilmSched, filmLodOn, registerFilmSystem, lodHeight } from '../video/film.js';

const ALL = [];
let hooked = false;
const _p = new THREE.Vector3();

export class InstSet {
  constructor(name, levels, { cast = true, receive = true, cull = 0 } = {}) {
    this.name = name;
    this.levels = levels;
    this.items = [];
    this.cast = cast; this.receive = receive;
    this.cull = cull; // 额外的最小像素（低于则不画）
    this.meshes = [];
  }
  add(m, size = 1) {
    const e = m.elements;
    this.items.push({ m: m.clone(), size, x: e[12], y: e[13], z: e[14] });
    return this;
  }
  get count() { return this.items.length; }
  attach(engine, parent) {
    if (!this.items.length) return this;
    const N = this.items.length;
    for (let li = 0; li < this.levels.length; li++) {
      const L = this.levels[li];
      L.meshes = L.parts.map(({ geo, key, mat, depth }) => {
        const im = new THREE.InstancedMesh(geo, mat || matFor(key), N);
        if (depth) im.customDepthMaterial = depth;
        im.name = `props-${this.name}-l${li}-${key}`;
        im.count = 0;
        im.castShadow = L.cast ?? this.cast; im.receiveShadow = this.receive;
        im.userData.castShadow = im.castShadow; im.userData.receiveShadow = im.receiveShadow;
        im.frustumCulled = false;
        // 成片模式：本集合自己按时间表选档、子样本之间可能重排实例，不交给 instcull 压缩（会被它当成逐帧动画永久排除）
        if (FILM.on) im.userData.instCull = false;
        parent.add(im);
        this.meshes.push(im);
        return im;
      });
    }
    ALL.push(this);
    if (!hooked) {
      hooked = true;
      engine.onShot(() => updateAll(engine.camera, engine.height));
      // 交互模式：相机移动后重新分级（离线渲染时每帧位置不变，不会触发）
      let last = new THREE.Vector3(1e9, 0, 0);
      engine.onUpdate(() => {
        if (filmLodOn()) return; // 成片：选档只随时间表变（applyShot / 子样本淡变时重排）
        if (engine.camera.position.distanceToSquared(last) > 4) { last.copy(engine.camera.position); updateAll(engine.camera, engine.height); }
      });
    }
    this.update(engine.camera, engine.height);
    return this;
  }
  /** 成片时间表（第一次用到时按整条路线建） */
  _filmSched() {
    if (this.film) return this.film;
    const NL = this.levels.length, items = this.items, levels = this.levels, cull = this.cull;
    this.film = new FilmSched('inst:' + this.name, items.length, (i, s) => {
      const it = items[i];
      const px = (it.size / Math.max(0.5, Math.hypot(it.x - s.x, it.y - s.y, it.z - s.z))) * s.focal;
      if (px < cull) return NL;
      for (let l = 0; l < NL; l++) if (px >= levels[l].px) return l;
      return NL;
    }, NL);
    // 子样本淡变时重排：经 this.update（花草模块可能包了一层季相开关）
    registerFilmSystem('inst:' + this.name, this.film, () => this.update(this._cam, this._H));
    return this.film;
  }
  /** 按投影像素高度分配实例到各级 */
  update(cam, H) {
    H = lodHeight(H);
    const k = H / (2 * Math.tan((cam.fov * Math.PI) / 360));
    const cp = cam.position;
    const counts = this.levels.map(() => 0);
    const film = filmLodOn() ? this._filmSched() : null;
    this._cam = cam; this._H = H;
    const lv = (this.lastLevel ||= new Int8Array(this.items.length));
    for (let n = 0; n < this.items.length; n++) {
      const it = this.items[n];
      let li = -1;
      if (film) {
        li = film.level(n); lv[n] = film.hard(n);
        if (li >= this.levels.length) continue;
      } else {
        const d = Math.max(0.5, Math.hypot(it.x - cp.x, it.y - cp.y, it.z - cp.z));
        const px = (it.size / d) * k;
        for (let i = 0; i < this.levels.length; i++) if (px >= this.levels[i].px) { li = i; break; }
        if (li < 0 || px < this.cull) { lv[n] = this.levels.length; continue; }
        lv[n] = li;
      }
      const L = this.levels[li];
      const c = counts[li]++;
      for (const im of L.meshes) im.setMatrixAt(c, it.m);
    }
    this.levels.forEach((L, i) => {
      for (const im of L.meshes) {
        im.count = counts[i];
        im.instanceMatrix.needsUpdate = true;
        // perf r2（确定性）：three 只在 null 时算实例包围球并永久缓存（排序深度、阴影剔除都用它），实例换了要清掉
        im.boundingSphere = null; im.boundingBox = null;
        im.visible = counts[i] > 0;
      }
    });
    this.lastCounts = counts;
  }
  /** 当前镜头下绘制的三角形数 */
  tris() {
    let t = 0;
    for (const L of this.levels) for (const im of L.meshes || []) t += (im.geometry.index ? im.geometry.index.count / 3 : im.geometry.attributes.position.count / 3) * im.count;
    return t;
  }
}

export function updateAll(cam, H) { for (const s of ALL) s.update(cam, H); }
export function allSets() { return ALL; }
export function resetSets() { ALL.length = 0; }
void _p;
