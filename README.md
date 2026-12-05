# hongloumeng —— 大观园程序化重建

用 three.js 纯代码程序化重建《红楼梦》中的大观园：不用任何外部模型、贴图或扫描数据，
建筑、叠石、水系、花木全部由代码生成。产出包括照片级离线渲染（固定镜头、4K 静帧、漫游成片），
以及浏览器里的交互预览。

底座（引擎、建筑库、叠石、植被、水面、地形、道具）移植自 [yuanmingyuan](https://github.com/GMyhf/yuanmingyuan)，
来源与许可见 `NOTICE`。

## 运行

```bash
npm install
node tools/serve.mjs            # 打开 http://localhost:8080/?shot=1&quality=preview
```

页面里数字键切换镜头，鼠标拖动环绕。

## 渲染（远程 GPU 节点）

```bash
tools/remote.sh --setup                                               # 首次：同步并 npm install
tools/remote.sh node tools/render.mjs --shot all --quality preview --out out/preview/
tools/remote.sh node tools/render.mjs --shot 3 --quality high --spp 16 --w 3840 --h 2160
tools/remote.sh node tools/render.mjs --test yihong --view 0          # 单模块测试场景
```

JPEG 预览自动拉回 `out/jpg/`；PNG 原图用 `tools/remote.sh --get <路径>` 取。

## 目录

| 路径 | 内容 |
|---|---|
| `src/world/` | 大观园布局（`layout.js`）、地形与水系（`heightfield.js`）、镜头（`shots.js`）、光照（`looks.js`）、模块顺序（`index.js`） |
| `src/modules/` | 每个模块导出 `build(engine)` 与 `test(engine)`：terrain、water、gate（正门园墙）、xingqin（省亲别墅）、yihong、xiaoxiang、qiushuang、hengwu、daoxiang、ouxiang、longcui，以及通用的 rockery、vegetation、flora、props、clouds |
| `src/sites/common.js` | 景区放置工具（局部坐标、院落、桥、挂点、按镜头距离选 LOD） |
| `src/arch-cn/` | 清式建筑构件库，接口见 `src/arch-cn/API.md` |
| `docs/` | 模块约定、美术圣经、构图说明与各轮报告 |

## 镜头

1 正门·翠嶂　2 沁芳亭桥　3 怡红院　4 潇湘馆　5 蘅芜苑　6 稻香村　7 省亲别墅·大观楼
8 藕香榭·紫菱洲　9 秋爽斋　10 凸碧山庄·凹晶溪馆　11 全园鸟瞰
12 雪景·栊翠庵红梅（第四十九至五十回）　13 中秋月夜·凹晶溪馆（第七十六回）

## 通识课

`course/`：以大观园重建画面为插图的《红楼梦》通识课，8 讲，每讲有讲义（Markdown）与课件（PowerPoint），见 `course/README.md`。
