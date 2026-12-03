import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { batches, dimensions, photoTitle, rankPeople, sampleScope } from "../scoring.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const site = "https://gnailegoac.github.io/asian-star-form-index/";
const read = async file => readFile(resolve(root, file));
const data = await Promise.all(batches.map(async batch => JSON.parse((await read(`data/${batch}.json`)).toString("utf8").replace(/^\uFEFF/, ""))));
const people = data.flat();
const ids = new Set();
const sources = new Set();
const fingerprints = new Set();
const paths = new Set();
const names = new Set();
assert.equal(people.length, 50, "本期应收录 50 位人物");

function checkLink(link, label) {
  assert.ok(link, label);
  assert.equal(new URL(link).protocol, "https:", label);
}
for (const p of people) {
  assert.match(p.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(!ids.has(p.id) && !names.has(p.name), p.name);
  ids.add(p.id);
  names.add(p.name);
  for (const key of ["name","latin","market","field"]) assert.ok(typeof p[key] === "string" && p[key].trim(), p.id + " " + key);
  checkLink(p.bioSource, p.id);
  checkLink(p.careerSource, p.id + " 职业履历");
  assert.ok(!p.field.includes("模特") && p.id !== "ming-xi", p.id + " 不符合本期选人范围");
  if (p.birthDate) assert.match(p.birthDate, /^\d{4}-\d{2}-\d{2}$/, p.id + " 出生日期");
  assert.equal(p.photos.length, 3, p.id);
  for (const [index, photo] of p.photos.entries()) {
    const label = p.id + " #" + (index + 1);
    assert.equal(photo.src, `images/${p.id}/${index + 1}.jpg`, label);
    for (const key of ["caption", "author", "license"]) assert.ok(typeof photo[key] === "string" && photo[key].trim(), label + " " + key);
    checkLink(photo.source, label);
    checkLink(photo.licenseUrl, label);
    if (photo.authorUrl) checkLink(photo.authorUrl, label);
    if (photo.date) {
      assert.match(photo.date, /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/, label + " 拍摄日期");
      if (p.birthDate) {
        const adultDate = String(Number(p.birthDate.slice(0,4)) + 18) + p.birthDate.slice(4);
        const earliestDate = (photo.date + "-01-01").slice(0,10);
        assert.ok(earliestDate >= adultDate, label + " 日期精度不足以确认拍摄时成年");
      }
    }
    const sourceUrl = decodeURI(photo.source).replaceAll("_"," ");
    assert.ok(!sources.has(sourceUrl), "重复来源 " + label);
    sources.add(sourceUrl);
    for (const key of ["stance", "lines", "motion"]) assert.ok(!(key in photo), label + " 含旧版评分 " + key);
    for (const {key} of dimensions) assert.ok(photo[key] === null || (Number.isInteger(photo[key]) && photo[key] >= 0 && photo[key] <= 4), label + " " + key);
    assert.ok(dimensions.some(({key}) => photo[key] !== null), label + " 应能观察至少一项身材指标");
    const bytes = await read(photo.src);
    assert.ok(bytes.length > 3500 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255, "JPEG " + label);
    const sha = createHash("sha256").update(bytes).digest("hex");
    assert.ok(!fingerprints.has(sha), "重复图像 " + label);
    fingerprints.add(sha);
    paths.add(photo.src);
  }
}
for (const item of await readdir(resolve(root,"images"), { recursive:true, withFileTypes:true })) {
  if (!item.isFile()) continue;
  const path = relative(root, resolve(item.parentPath, item.name)).split(sep).join("/");
  assert.ok(paths.has(path), "未引用的图片 " + path);
}
const ranking = rankPeople(people);
const ranked = ranking.filter(p => p.rank !== null);
const validCells = people.flatMap(p => p.photos).reduce((n,p) => n + dimensions.filter(d => p[d.key] !== null).length, 0);
for (const [i,p] of ranking.entries()) {
  const contributions = dimensions.map(d => {
    const values = p.photos.map(photo => photo[d.key]).filter(v => v !== null);
    assert.equal(p.breakdown[d.key].count, values.length);
    if (!values.length) return null;
    return (values.reduce((sum, value) => sum + value, 0) / values.length) * d.weight / 4;
  });
  if (contributions.includes(null)) {
    assert.equal(p.score, null);
    assert.equal(p.rank, null);
    assert.ok(i >= ranked.length);
  } else {
    assert.ok(Math.abs(p.score - contributions.reduce((sum,v) => sum + v, 0)) < 1e-9);
    assert.equal(p.rank, ranked.findIndex(other => other.numerator === p.numerator) + 1);
    assert.ok(i === 0 || p.score <= ranked[i-1].score);
  }
}
const md = value => String(value).replace(/([\\|\[\]*_])/g,"\\$1").replace(/\s+/g, " ");
const href = url => "<" + url.replace(/[<>\s]/g, c => encodeURIComponent(c)) + ">";
const output = [
  "# 明星身材排行榜 · 亚洲特辑第一期", "",
  "50 位人物，150 张公开活动实拍。仅根据照片可见的上下身比例、肩胯比例与腰胯轮廓评分。点击人物页可查看三张照片及每项判分依据。", "",
  "本期排除现役职业模特。曾以模特为业、现已转为全职演员的人可以入选，人物条目附有职业履历来源。", "",
  sampleScope(people), "",
  `[图文榜单](${site}) · [完整规则](${site}#method)`, "",
  "| 名次 | 人物 | 关联地区 | 领域 | 综合分 / 100 |",
  "| ---: | --- | --- | --- | ---: |",
  ...ranking.map(p => `| ${p.rank ?? "未排名"} | [${md(p.name)}](${site}#star/${p.id}) | ${md(p.market)} | ${md(p.field)} | ${p.score?.toFixed(1) ?? "资料不足"} |`), "",
  "## 照片与原始记录", "",
  `原始评分依次为上下身比例、肩胯比例、腰胯轮廓，权重为 35%、35%、30%。各项以有效照片的 0–4 分取平均。全期 450 项观察中，${validCells} 项有分数，${450 - validCells} 项标为无法判断。三项都具备依据的 ${ranked.length} 位进入排名。缩放版沿用各图原许可。`, ""
];
for (const p of ranking) {
  output.push(`### ${p.rank === null ? "未排名" : "第 " + p.rank + " 名"} · ${md(p.name)}（${md(p.latin)}）`, "", `[职业履历](${href(p.careerSource)}) · [人物资料](${href(p.bioSource)}) · [人物页](${site}#star/${p.id})`, "");
  if (p.careerNote) output.push(md(p.careerNote), "");
  for (const [i,photo] of p.photos.entries()) {
    const author = photo.authorUrl ? `[${md(photo.author)}](${href(photo.authorUrl)})` : md(photo.author);
    output.push(`- [照片 ${i+1}](${photo.src}) · ${md(photo.caption)} ${dimensions.map(d => d.short + " " + (photo[d.key] ?? "无法判断")).join(" / ")}。摄影：${author}。${photo.kind ? md(photo.kind) + "。" : ""}${photo.edit ? md(photo.edit) + "。" : ""}[${md(photoTitle(photo))}](${href(photo.source)}) · [${md(photo.license)}](${href(photo.licenseUrl)})`);
  }
  output.push("");
}
const rankFile = resolve(root, "RANKING.md");
const expected = output.join("\n");
if (process.argv.includes("--write")) await writeFile(rankFile, expected);
else assert.equal((await readFile(rankFile, "utf8")).replaceAll("\r\n","\n"), expected, "运行 node scripts/verify.mjs --write 以同步文字榜单");
console.log(`已核验 ${people.length} 位人物、${paths.size} 张本地 JPEG、${sources.size} 个图片来源，${validCells} 项有效观察，${ranked.length} 位有名次。`);
