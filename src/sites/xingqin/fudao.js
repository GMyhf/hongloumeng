// 省亲别墅的复道（第 1 轮 xingqin）。
// 第十七回："崇阁巍峨，层楼高起，面面琳宫合抱，迢迢复道萦纡。"——复道是架空的楼阁间通道。
// 做法：红墙砖台（台身开券洞，顶压汉白玉压面石）+ 台上一道黄琉璃游廊（arch-cn buildCorridor，连续坡），
// 把大观楼二层与东西飞楼二层连起来；折线带一个转折（"萦纡"）。
// 坐标：世界 [x, y, z]，y = 廊基顶面（= 楼面 − floorH）。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { box, extrudeXY, hexa } from '../../arch-cn/geom.js';
import { heightAt } from '../../world/heightfield.js';

const PI = Math.PI;

/**
 * @param {Array<[x,y,z]>} P 复道中线（世界坐标；y = 台顶）
 * @param {object} o { width 2.8（廊宽）, detail, lod, rng, name, tiles }
 * @returns {{ podium: THREE.Group, corridor: THREE.Group }}
 */
export function buildFudao(P, o = {}) {
  const det = o.detail ?? 0.5, far = o.lod === 'far';
  const w = o.width ?? 2.8, hw = w / 2 + 0.45;
  const kit = new ARCH.Kit((o.name || '复道') + '-台');
  const red = kit.mb('redwall'), mar = kit.mb('marble'), brick = kit.mb('brick');
  for (let i = 0; i < P.length - 1; i++) {
    const A = P[i], B = P[i + 1];
    const dx = B[0] - A[0], dz = B[2] - A[2], L = Math.hypot(dx, dz);
    if (L < 0.2) continue;
    const ang = Math.atan2(-dz, dx);
    const e0 = i === 0 ? 0 : hw, e1 = i === P.length - 2 ? 0 : hw;
    const yg = Math.min(heightAt(A[0], A[2]), heightAt(B[0], B[2])) - 0.3;
    const M = new THREE.Matrix4().makeTranslation(A[0], 0, A[2]).multiply(new THREE.Matrix4().makeRotationY(ang));
    const sub = new ARCH.Kit('seg');
    // 台身轮廓：两端按坡度，长段中部开一个券洞（穿行）
    const yA = A[1], yB = B[1];
    const yAt = (x) => yA + (yB - yA) * Math.max(0, Math.min(1, x / L));
    const outl = [[-e0, yg]];
    const lowTop = Math.min(yA, yB) - yg;
    if (L > 5.5 && lowTop > 4.2) {
      const cx = L / 2, r = 1.25, ys = yg + Math.min(2.6, lowTop - r - 0.9);
      outl.push([cx - r, yg], [cx - r, ys]);
      const n = far ? 6 : 12;
      for (let k = 1; k < n; k++) { const a = PI - (k / n) * PI; outl.push([cx + Math.cos(a) * r, ys + Math.sin(a) * r]); }
      outl.push([cx + r, ys], [cx + r, yg]);
    }
    outl.push([L + e1, yg], [L + e1, yAt(L + e1) - 0.16], [-e0, yAt(-e0) - 0.16]);
    extrudeXY(sub.mb('redwall'), outl, [], -hw, hw, { aux: [0, 0.2, 0, 0], skipEdge: (p, q) => p[1] === yg && q[1] === yg });
    // 青砖下碱（外皮）
    const bh = 1.0;
    for (const s of [-1, 1]) box(sub.mb('brick'), [-e0, yg, s > 0 ? hw : -hw - 0.03], [L + e1, yg + 0.3 + bh, s > 0 ? hw + 0.03 : -hw], { aux: [0, 0.3, 0, 0], faces: { bottom: false } });
    // 汉白玉压面（随坡）
    const t = 0.16, ow = hw + 0.08;
    const a0 = yAt(-e0) - t, b0 = yAt(L + e1) - t;
    hexa(sub.mb('marble'),
      [[-e0, a0, -ow], [-e0, a0, ow], [-e0, a0 + t, ow], [-e0, a0 + t, -ow]],
      [[L + e1, b0, -ow], [L + e1, b0, ow], [L + e1, b0 + t, ow], [L + e1, b0 + t, -ow]], null, [0.05, 0.9, 0.3, 0]);
    kit.absorb(sub, M);
  }
  void red; void mar; void brick;
  const podium = kit.finalize();
  podium.name = (o.name || '复道') + '-台';
  podium.userData.kind = 'wall';
  const corridor = ARCH.buildCorridor(P, {
    width: w, height: 2.9, bay: 3.0, tiles: o.tiles || 'yellow', painting: 'xuanzi', columnColor: 'red',
    seats: 'both', back: false, floorH: 0.2, foundation: 0.05, corner: 'miter', climb: 'slope',
    rng: o.rng, detail: det, lod: o.lod, name: o.name || '复道',
  });
  corridor.name = o.name || '复道';
  return { podium, corridor };
}
