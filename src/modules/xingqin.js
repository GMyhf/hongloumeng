// xingqin：省亲别墅。归属：xingqin。内容在 src/sites/xingqin/（index.js 布局；paifang.js 玉石牌坊；
// gongmen.js 红墙三券宫门；fudao.js 复道）。园中唯一用黄琉璃、斗栱、和玺彩画、汉白玉的建筑群（皇家规制）。
// 名物依据：
//  · 第十七回：贾政一行"忽见一所，崇阁巍峨，层楼高起，面面琳宫合抱，迢迢复道萦纡，青松拂檐，玉兰绕砌，
//    金辉兽面，彩焕螭头"；"又见一座玉石牌坊，上面龙蟠螭护，玲珑凿就"；贾政道"这是正殿了"。
//  · 第十八回：元妃"石牌坊上明显'天仙宝境'四大字，贾妃忙命换'省亲别墅'四字"；正殿匾"顾恩思义"；
//    "正楼曰'大观楼'，东面飞楼曰'缀锦阁'，西面斜楼曰'含芳阁'"；"进入行宫"、"升座受礼"（月台、仪仗）。
//  · 孙温《全本红楼梦图》全景（refs/ref7.png、refs/extra/sunwen_daguanyuan_full.jpg）：牌坊立于红墙三券门前，
//    门前青松，黄瓦正殿居中，左右两座两层飞楼。
// 布局：玉石牌坊 → 三券宫门 → 前院（御路、东西配殿、抄手游廊、青松玉兰）→ 月台 + 正殿"顾恩思义"
//   → 后院高台上三层"大观楼"，东"缀锦阁"、西"含芳阁"两座飞楼，复道相连。坐标一律取自 L.SITES.xingqin / paifang。
import { siteTest } from '../sites/common.js';
import { buildXingqinSite } from '../sites/xingqin/index.js';

export async function build(engine) {
  buildXingqinSite(engine);
}

// 第 3 轮 sites：view 3 = 东复道接大观楼二层平坐（balconyGap）
export async function test(engine) { return siteTest(engine, build, [7, 11, 9, { pos: [62, 13, -44], target: [43, 9.5, -64], fov: 30 }]); }
