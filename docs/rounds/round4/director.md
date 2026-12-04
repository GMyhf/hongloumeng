# 第 4 轮 · director 报告（出片前修补）

改动的文件有 4 个：`src/world/shots.js`（只动镜头 3）、`docs/COMPOSITION.md`（镜头表、第 5 节第 4 轮、新增第 7 节"出片"）、
`tools/render-video.mjs`（只改文件头注释）、新建 `tools/pxdiff.mjs`。`src/video/*` 没有改。

## 1. 镜头 3（怡红院）降回平视
- **机位**：(124, 26, 94) → (128, 2, 52)、fov 46 改为 **(128, 12, 86) → (128, 3, 52)、fov 50**。
  - 机位在院门正上方，离地 11 m，在院墙外沿以北 5.5 m 内、门楼脊之上；沿中轴北望，俯角约 15°。
- **定稿画面**：
  - 芭蕉一丛 (≈250, 620) 在左，西府海棠 (≈1390, 530) 在右，分在院心两侧。
  - 抱厦五间居中，"怡红快绿"匾在 (836, 437)，可读；正房屋脊 (836, 243) 在其后。
  - 院门、南游廊在画框下缘之外，东西游廊只是左右边缘的窄条。
- **方法**：先用针孔投影在网格上搜机位，再用 `cam3=` 参数实渲 5 个候选：
  - a / b / d：西南游廊转角内侧东北望，视角最像 ref3 的斜视。但西游廊和抱厦西侧连廊的屋面占左侧约三成，芭蕉贴着下缘，违背"游廊屋面最多边缘一小条"，未取。
  - c：中轴、离地 11 m，**定稿**。
  - e：中轴、离地 9 m，院门屋面从下缘露出，未取。
- **前后对比**：
  - 旧（r3）：`out/jpg/r3/shot3_cmp.jpg`、`out/jpg/r4-director/old3/shot3.jpg`
  - 新：`out/jpg/r4-director/new3/shot3.jpg`、`out/jpg/r4-director/final/shot3.jpg`（全世界 preview）、`out/jpg/r4-director/final/shot3_cmp.jpg`
  - 候选：`out/jpg/r4-director/c3a…c3e.jpg`
- **白天镜头核对**：用同一份代码、在同一次远端调用里各渲一遍 `--shot all`，一遍用旧机位（`cam3=` 覆盖），一遍用新机位，再用 pxdiff 比较。
  - **13 个镜头的散布树都重新洗了牌**，见下"已知问题 1"。框景树、挂点树、建筑、光照都没变。
  - 左旧右新的逐张对比：`out/jpg/r4-director/cmp_a.jpg`（镜头 1、2、4、5、6、7）、`cmp_b.jpg`（镜头 8–13）。逐张看过，没有主体被新树挡住。

## 2. 出片准备
- **净空检查** `render-video.mjs --check --check-r 4`，481 个采样点：

  | 时间 | 质量 | 结果 | 输出 |
  |---|---|---|---|
  | 本轮开始时 | preview | **0** 处进入 4 m | `out/r4-director/check1/` |
  | 本轮开始时 | high | **0** 处进入 4 m | `out/r4-director/check1h/` |
  | 收尾时 | high | **0** 处进入 4 m | `out/r4-director/check2/` |

  路线不用改。flora 如果在我收尾之后还改了植被，主会话出片前要按 COMPOSITION 7.0 再跑一次。
- **出片命令**：写进 `docs/COMPOSITION.md` 第 7 节，是给主会话照抄的正式版本。要点：
  - **4K 静帧**：`tools/remote.sh node tools/render.mjs --shot all --quality high --spp 32 --w 3840 --h 2160 --nocompare --out out/final4k`，
    渲完在远端改名为 `daguanyuan_shotNN_3840x2160.png`，再用 rsync 取回。
  - **漫游成片规格**：3840×2160、30 fps、3601 帧（120.0 s）、spp 16、`--quality high`、`--rest 0`、h265 crf 18，片头带字幕卡。
    估计 6–7.6 h，帧约 70 GB。
  - **输出**：`/Users/hfyan/daguanyuan_film/frames4k/daguanyuan_3840x2160_h265.mp4`，另有 `…_1080p.mp4`。
  - **不能照搬 r3 报告的命令**：r3 写的是 `tools/remote.sh … --out out/video`。remote.sh 每次结束都会把 `out/` 下的 PNG 全部转成 JPEG 并拉回本地，
    4K 下就是 3601 张转码、数 GB 回传；而且 8 小时里其他 `remote.sh` 的 `rsync --delete` 会换掉远端代码，浏览器崩溃重启后按新代码重建世界，前后帧不一致。
  - **改成的做法**：
    1. 用 rsync 把源码快照到 `/Users/hfyan/daguanyuan_film/src`，`out` 用符号链接指回主仓库，共用 GPU 锁。
    2. 用 `nohup caffeinate -i node …` 在后台跑，断开 ssh 不影响。
    3. 断点续渲：重跑同一条命令，已有的帧自动跳过。
    4. 可选分段：`--range 0-30 / 30-60 / 60-90 / 90-121` 依次跑，最后加 `--encode-only` 编整片。
    5. 另附不经脚本的 ffmpeg 合成命令，脚本编码出问题时备用。
  - **试跑验证**：在快照目录里用 640×360、spp 1、`--range 0-1.5`、`--codec h265` 跑过一遍，45 帧加编码正常，试跑目录已删除。
  - `tools/render-video.mjs` 只改了文件头注释：整片示例的 `--out` 改到仓库外，并说明原因。

## 3. tools/pxdiff.mjs（逐像素比较）
```
tools/remote.sh node tools/pxdiff.mjs out/a out/b                         # 两个目录里的同名 PNG（不递归）
tools/remote.sh node tools/pxdiff.mjs out/a/shot3.png out/b/shot3.png     # 两个文件
  --tol <n>     每通道差 ≤ n 视为相同（默认 0，逐字节）
  --map <dir>   为有差异的图写 <名>_diff.png（差异像素标红，越红差越大；其余为暗灰原图），remote.sh 会把它转成 JPEG 拉回
  --quiet       只打印有差异的
```
- **输出**：每个文件一行，包括差异像素数和占比、最大通道差、差异包围盒；另列出只在一边有的文件和尺寸不同的文件，最后一行是汇总。
- **退出码**：全部相同为 0，有差异为 1，参数错误为 2。
- **依赖**：只用 pngjs（`package.json` 里已有），在远端直接跑，PNG 不必拉回本地。
- **已验证**：同图比较报"相同"，退出码 0；不同的图报出差异数和包围盒；缺对能列出；`--map` 正常出图。
- **确定性复核**（perf r3 的做法）：同一构建先正序、再倒序渲 `--shot all` 到两个目录，然后 `node tools/pxdiff.mjs out/x/fwd out/x/rev --tol 1`。

## 4. 收尾渲染
- 全世界 preview `--shot all`（不加 only）：13 个镜头都正常，日志 **0 报错、0 警告**。
  - 输出：`out/jpg/r4-director/final/`，缩略总览 `out/jpg/r4-director/final_sheet.jpg`。

## 已知问题
1. **改任何镜头机位，全园散布树都会洗牌**。
   - 原因：`vegetation/scatter.js` 的 `plant()` 先做镜头保护（机位 25 m 内、低机位视线走廊），被拒的候选不消耗朝向、宽度那两次随机数（第 247 行），
     于是之后整条随机数流都错开。flora 里按到机位的距离调密度、rockery 按最近镜头定石面朝向，也会带来少量连锁变化。
   - 影响：r1–r3 每次改机位都有同样的副作用。本轮镜头 3 一动，其他 12 个镜头的散布树位置都变了。逐张看过，没有主体被挡，但构图不是逐字节不变。
   - **给 vegetation / flora 的请求**：把 `plant()` 里的随机抽取（variant、yaw、width）挪到所有拒绝判断之前，保证无论种没种上都消耗同样次数；
     或者按候选点坐标做哈希种子。这样以后改机位只会影响保护区附近几棵树。这个改动本身会让全园重新洗牌一次，适合放在出片前统一做，或者干脆不做。
2. **镜头 3 和 ref3 仍有差别**：
   - 中轴机位下蕉、棠相距约 25 m，分在画面约 0.15 / 0.83 处，比 ref3 的"芭蕉居中"开。
   - 下半是大片方砖院心和海棠的影子，略空。
   - 要更像 ref3 的斜视，只能在西南转角取景，但游廊屋面会占左侧三成，与本轮要求冲突。
3. 第 7 节的耗时、文件大小是按 r3 实测估的（4K spp16 约 7.6 s/帧），本轮没有渲正式成片和 4K 全套（按简报留给主会话）。
