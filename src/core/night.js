// 夜景内容（大观园第 3 轮 night）：中秋月夜方案（镜头 13）下点亮建筑窗纸。
// 原著依据：第七十六回"凸碧堂品笛感凄清，凹晶馆联诗悲寂寞"——
//   黛玉湘云"来至凹晶馆……只见天上一轮皓月，池中一轮水月，上下争辉，如置身于晶宫鲛室之内"；
//   联句至"寒塘渡鹤影，冷月葬花魂"，妙玉出来相邀，"已是四更"——馆中仍有灯火。
//   第七十五回凸碧山庄赏月："凸碧山庄……月台上焚着斗香，秉着风烛"。
// 窗光：线性约 (1.0, 0.62, 0.28)，从槅扇棂心窗纸背后透出（src/materials/painted.js 末尾 WIN_GLOW，night 追加）。
// 按镜头切换（schemeOf(shot.id) === 'moon' 点亮，其余镜头熄灭），可逆、确定性。
//
// 对外：installNight(engine)（surface.js 的水面方案钩子顺带安装，只装一次）；
//   engine.registry.night = { sites, glow, setSites(list) }——其他代理可改圈选（世界坐标 [x, z, 半径, 强度]）。
import * as L from '../world/layout.js';
import { schemeOf } from '../world/looks.js';
import { WIN_GLOW } from '../materials/painted.js';

// 月夜点灯的建筑（以 layout.SITES 锚点圈选；半径覆盖整座建筑）。
// 凹晶溪馆：镜头 13 主体，二人联诗处，灯最亮；凸碧山庄：七十六回众人山上赏月（不入镜头 13，入镜头 10 夜版时可见）；
// 芦雪庵：镜头 13 远景剪影里一点微光（"四更"，只留一盏）；藕香榭："直通着那边藕香榭的路径"，弱光。
const NIGHT_SITES = [
  ['aojing', 14, 1.0],
  ['tubi', 14, 0.9],
  ['luxue', 16, 0.45],
  ['ouxiang', 16, 0.35],
];
const GLOW = 0.6;   // 线性辐亮度倍数（月夜曝光 uExposure 2.0 下，窗纸读作暖黄、不过曝）

let installed = null;
export function installNight(engine) {
  if (installed === engine || !engine?.onShot) return;
  installed = engine;
  let sites = NIGHT_SITES.map(([k, r, w]) => {
    const s = L.SITES?.[k];
    return s ? [s.center[0], s.center[1], r, w] : null;
  }).filter(Boolean);
  const setSites = (list) => {
    sites = list.slice(0, 8);
    const arr = WIN_GLOW.uWinSites.value;
    for (let i = 0; i < 8; i++) {
      const s = sites[i];
      if (s) arr[i].set(s[0], s[1], s[2], s[3]); else arr[i].set(0, 0, 0, 0);
    }
    WIN_GLOW.uWinSiteN.value = sites.length;
  };
  setSites(sites);
  const col0 = WIN_GLOW.uWinGlowCol.value.clone();
  // 开发参数：?winGlow=<强度>（试强度不改代码）
  const pg = Number(engine.params?.get?.('winGlow'));
  const glow = Number.isFinite(pg) && engine.params?.get?.('winGlow') !== null ? pg : GLOW;
  engine.registry.night = { get sites() { return sites; }, glow: WIN_GLOW, setSites, color: col0 };
  engine.onShot((shot) => {
    const moon = schemeOf(shot.id) === 'moon';
    WIN_GLOW.uWinGlow.value = moon ? glow : 0;
    WIN_GLOW.uWinGlowCol.value.copy(col0);
  });
}
