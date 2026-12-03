// ouxiang 景区自用材质：竹（竹桥、竹栏、竹篱、竹牖）、原木（钓台、竹牖窗框）、黑漆嵌蚌对子（藕香榭柱联）。
// 芦雪庵的茅檐与土壁用 hengwu 第 1 轮在 arch-cn 追加的 tiles:'thatch' / 材质键 'mud'（src/materials/thatch.js）。
// 全部世界空间/aux 驱动的程序着色，不用外部贴图；对子的字用 canvas 写。
//   竹：aux.x = 沿竹竿的距离（米，算竹节），aux.y = 每根竹竿的随机数（新旧、青黄）
import * as THREE from 'three';
import { proceduralMaterial, cached } from '../../core/materials.js';
import { AUX_VERTEX_HEAD, AUX_VERTEX_PRE } from '../../materials/marble.js';

const AUX_FRAG = /* glsl */ `varying vec4 vCgAux;`;

/** 竹：老竹黄褐（晒干的毛竹，"竹桥""竹栏"），间有青灰的新竹；竹节一圈深色凸箍 */
export function bambooMaterial() {
  return cached('ox:bamboo', () => proceduralMaterial({
    name: 'ox-bamboo',
    params: { color: 0xffffff, roughness: 0.55, metalness: 0 },
    vertexHead: AUX_VERTEX_HEAD, vertexPre: AUX_VERTEX_PRE, head: AUX_FRAG,
    color: /* glsl */ `
      float sd = vCgAux.y;
      float L = 0.30 + 0.12 * fract(sd * 7.13);              // 节间长
      float f = fract(vCgAux.x / L + sd * 3.1);
      float node = 1.0 - smoothstep(0.0, 0.035, min(f, 1.0 - f));
      // 竹色：干竹黄褐 ↔ 旧竹灰褐 ↔ 少量青竹（线性反照率约 0.3/0.26/0.13）
      vec3 dry = vec3(0.24, 0.20, 0.105), grey = vec3(0.16, 0.15, 0.115), green = vec3(0.11, 0.15, 0.065);
      vec3 c = mix(dry, grey, smoothstep(0.35, 0.95, fract(sd * 13.7)));
      c = mix(c, green, step(0.86, fract(sd * 5.31)) * 0.8);
      // 纵向纤维与风化斑
      float fib = cgVnoise2(vec2(vCgAux.x * 3.0, (cgP.x + cgP.z) * 60.0 + sd * 40.0));
      c *= 0.86 + 0.22 * fib;
      c *= 0.9 + 0.2 * cgVnoise2(vec2(vCgAux.x * 0.7, sd * 91.0));
      c = mix(c, c * 0.55 + vec3(0.02, 0.015, 0.0), node);
      // 近水处水渍
      c *= mix(0.6, 1.0, smoothstep(-0.2, 0.5, cgP.y));
      diffuseColor.rgb = c;
    `,
    roughness: /* glsl */ `roughnessFactor = 0.5 + 0.25 * cgVnoise2(vec2(vCgAux.x * 2.0, vCgAux.y * 50.0));`,
  }));
}

/** 原木（芦雪庵柱梁、钓台）：不施油饰的灰褐旧木 */
export function rawWoodMaterial() {
  return cached('ox:rawwood', () => proceduralMaterial({
    name: 'ox-rawwood',
    params: { color: 0xffffff, roughness: 0.85, metalness: 0 },
    vertexHead: AUX_VERTEX_HEAD, vertexPre: AUX_VERTEX_PRE, head: AUX_FRAG,
    color: /* glsl */ `
      float g = cgVnoise2(vec2((cgP.x + cgP.z) * 3.0, cgP.y * 0.6) * vec2(1.0, 8.0));
      vec3 c = mix(vec3(0.20, 0.15, 0.10), vec3(0.15, 0.13, 0.11), cgVfbm3(cgP * 0.9, 3));
      c *= 0.8 + 0.35 * g;
      c *= mix(0.65, 1.0, smoothstep(-0.2, 0.6, cgP.y));
      diffuseColor.rgb = c;
    `,
  }));
}

// ------------------------------------------------------------------ 黑漆嵌蚌对子
const FONT = '"Kaiti SC", "STKaiti", "KaiTi", "BiauKai", "Songti SC", "STSong", "Noto Serif CJK SC", serif';

/**
 * 对联图集：两联竖写（上联在右、下联在左），黑漆地、螺钿（蚌）白字带虹彩。
 * lines = [上联, 下联]；返回 { material, uv: { right: 上联 rect, left: 下联 rect } }（rect = [u0, v0, u1, v1]；上联挂在面向建筑时的右手）。
 */
export function coupletMaterial(lines) {
  const key = 'ox:couplet:' + lines.join('|');
  return cached(key, () => {
    const W = 512, H = 2048, cw = W / 2;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    // 黑漆地，细刷纹与一圈描金边
    ctx.fillStyle = '#0c0b0a'; ctx.fillRect(0, 0, W, H);
    let h = 12345;
    const rnd = () => { h = (h * 9301 + 49297) % 233280; return h / 233280; };
    ctx.globalAlpha = 0.07;
    for (let i = 0; i < 400; i++) { ctx.fillStyle = rnd() < 0.5 ? '#000' : '#fff'; ctx.fillRect(rnd() * W, rnd() * H, 1, 30 + rnd() * 160); }
    ctx.globalAlpha = 1;
    lines.forEach((text, k) => {
      const x0 = k * cw;
      ctx.strokeStyle = '#7a5a26'; ctx.lineWidth = 6; ctx.strokeRect(x0 + 10, 10, cw - 20, H - 20);
      const chars = [...text];
      const n = chars.length;
      const cell = (H - 80) / n;
      const fs = Math.floor(Math.min(cw * 0.74, cell * 0.86));
      ctx.font = `bold ${fs}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < n; i++) {
        const cx = x0 + cw / 2, cy = 40 + cell * (i + 0.5);
        // 螺钿：乳白带淡粉、淡青的虹彩（逐字略变）
        const g = ctx.createLinearGradient(cx - fs / 2, cy - fs / 2, cx + fs / 2, cy + fs / 2);
        g.addColorStop(0, '#e9e4da'); g.addColorStop(0.35, '#d9e6e8'); g.addColorStop(0.6, '#efe0e3'); g.addColorStop(1, '#d8dccb');
        ctx.fillStyle = g;
        ctx.fillText(chars[i], cx, cy);
      }
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    const material = proceduralMaterial({
      name: 'ox-couplet',
      params: { color: 0xffffff, map: tex, roughness: 0.3, metalness: 0 },
      // 字（亮处）更光滑，带一点虹彩；漆地略有光泽
      roughness: /* glsl */ `roughnessFactor = mix(0.32, 0.18, smoothstep(0.3, 0.6, diffuseColor.g));`,
    });
    return { material, uv: { right: [0, 0, 0.5, 1], left: [0.5, 0, 1, 1] } };
  });
}
