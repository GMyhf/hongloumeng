# 课件生成说明

课件由 `build.js`（pptxgenjs）从 `src/LNN.json` 生成，版式统一，内容只写在 JSON 里。

```bash
cd course/slides
npm install            # 首次
node build.js          # 全部讲次；或 node build.js L03
./qa.sh L03            # 校验 + 渲染缩略总览图（需要 LibreOffice、pdftoppm）
```

`build.js` 会按框的大小自动选字号（正文不低于 14 pt）。放不下、缺讲稿备注、标题过长时打印 `[WARN]`，
退出码为 2。**交付前必须没有 WARN**：删字、拆页，不要硬塞。

## JSON 结构

```json
{ "cn": "四", "title": "大观园（上）：纸上园林", "slides": [ … ] }
```

`cn` 是讲次的中文数字（封面印章取最后一个字）。图片路径相对 `course/assets/`。
每页都要有 `notes`（讲稿备注，100–250 字，供授课者照着讲；封面可省）。
文中引号一律用中文 “ ” 或 「 」，不要用英文 `"`。

| type | 字段 | 用途与容量 |
|---|---|---|
| `cover` | `image` `subtitle` `caption` | 封面：整幅图 + 左侧深色标题区。每讲第 1 页 |
| `section` | `seal`（一个字）`title` `subtitle` `image?` `caption?` | 章节页（深色）。标题 ≤ 12 字 |
| `bullets` | `title` `bullets`（字符串或 `{t, sub:[…]}`）`image?` `caption?` | 要点。≤ 6 条，每条 ≤ 40 字；有图时 ≤ 5 条、每条 ≤ 30 字 |
| `image` | `image` `title` `caption` `fit?`（`contain` 不裁切，用于绘画） | 整幅大图 + 左下说明（≤ 80 字） |
| `quote` | `title` `text` `source` `note?` `image?` `caption?` | 原文选读（楷体）。有图时 ≤ 110 字，无图 ≤ 180 字；`source` 写回目 |
| `cards` | `title` `cards:[{seal?, head, body:[…], image?}]` | 2–4 张卡片并列；`head` ≤ 9 字，每张 body ≤ 60 字（有图 ≤ 40 字） |
| `compare` | `title` `left/right:{head, image?, caption?, bullets}` | 左右对比；每栏 ≤ 4 条 |
| `gallery` | `title` `images:[{image, caption}]` | 2–4 张图；图注 ≤ 16 字 |
| `table` | `title` `header` `rows` `colW?` `note?` `fontSize?` | 表格，≤ 8 行，单元格宜短 |
| `timeline` | `title` `items:[{k, v}]` `highlight?`（下标） | 时间线，≤ 7 项；`k` ≤ 6 字，`v` ≤ 30 字 |
| `stats` | `title` `items:[{value, label}]` `text?` 或 `image?` | 大数字，2–4 个；`value` ≤ 5 个字符 |
| `discuss` | `title?` `questions` `seal?` | 思考与讨论（深色），≤ 5 题 |

## 图片素材（course/assets/）

`render/shotNN.jpg`：大观园三维重建 v1.1 的 13 个定稿镜头（1920×1080，由 3840×2160 缩小）。

| 文件 | 镜头 | 文件 | 镜头 |
|---|---|---|---|
| shot01 | 正门·翠嶂（园外南望） | shot08 | 藕香榭·紫菱洲（荷叶、小舟） |
| shot02 | 沁芳亭桥（桃花、叠石） | shot09 | 秋爽斋（梧桐，远处省亲别墅） |
| shot03 | 怡红院（芭蕉、海棠、抱厦） | shot10 | 凸碧山庄（山脊）·凹晶溪馆（临水） |
| shot04 | 潇湘馆（粉垣、千竿翠竹、梨花） | shot11 | 全园鸟瞰（园外是京城屋顶海） |
| shot05 | 蘅芜苑（水磨砖墙、折带朱栏板桥） | shot12 | 雪景·栊翠庵红梅（第四十九至五十回） |
| shot06 | 稻香村（茅屋、杏花、菜畦、桔槔、鹅鸭） | shot13 | 中秋月夜·凹晶溪馆（第七十六回） |
| shot07 | 省亲别墅·大观楼（玉石牌坊、黄琉璃） | | |

`refs/`：清代绘画（公有领域，出处见 `refs/SOURCES.md` 与仓库 `refs/SOURCES.md`）。
`ref1/ref7/ref11` 与 `sunwen_daguanyuan_full` 是孙温大观园全景图（及其裁切）；`ref2` 沁芳亭桥；`ref3` 怡红院；
`ref4` 潇湘馆；`ref6` 稻香村一带；`ref8` 藕香榭螃蟹宴（第三十八回）；`ref10` 凹晶馆中秋联诗（第七十六回）；
`sunwen8_liaotinghuaxu` 元妃乘舟入园（第十八回）；`sunwen16_xingqin_yizhang` 省亲仪仗；`sunwen9_maowu` 茅屋；
`jinyuyuan_1889_daguanyuan` 1889 年同文书局木刻大观园图。绘画请用 `fit: "contain"` 或放在 compare / gallery 里。
