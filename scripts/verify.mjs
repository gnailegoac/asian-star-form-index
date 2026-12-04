import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ageOn, selectionDate, batches, dimensions, issueSummary, measuredRatings, measurementFields, measurementText, photoTitle, photoUsage, rankPeople, ratioRules, sampleScope, scoreBasis } from "../scoring.mjs";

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

assert.equal(ageOn("1982-12-03"), 44);
assert.equal(ageOn("1982-12-04"), 43);
assert.equal(ageOn("2008-12-03"), 18);
assert.equal(ageOn("2008-12-04"), 17);

assert.deepEqual(dimensions.map(d => [d.key,d.weight]), [
  ["vertical",20], ["shoulderHip",15], ["waistHip",15], ["bust",15],
  ["sCurve",20], ["muscle",10], ["skin",5]
]);
// A disclosed ratio replaces a photo rating, including when the photo is missing.
// Single values from different records must never become one synthetic ratio.
const example = { id: "example", photos: [1,2,3].map(i => ({
  date: "2025-05-0" + i,
  visible: Object.fromEntries(dimensions.map(d => [d.key,"测试用可见部位"])),
  ...Object.fromEntries(dimensions.map(d => [d.key,3]))
})), measurements: [] };
const fixture = records => rankPeople([{ ...example, measurements: records }])[0];
const measuredWaist = v => ({ values: { waist:v, hip:100 }, use:["waistHip"] });
for (const [waist,grade] of [[68,4],[82,4],[88,3],[60,2],[110,0]]) {
  const p = fixture([measuredWaist(waist)]);
  assert.equal(p.breakdown.waistHip.points,15*grade/4);
  assert.equal(p.score,75+(grade-3)*15/4);
}
assert.deepEqual(measuredRatings({measurements:[{values:{waist:64}},{values:{hip:90}}]}),{});
assert.throws(() => fixture([{ values:{waist:64}, use:["waistHip"] }]));
const unsupported = {...example,photos:example.photos.map(p => ({...p,waistHip:null}))};
assert.equal(rankPeople([unsupported])[0].score,null);
assert.ok(rankPeople([{...unsupported,measurements:[measuredWaist(75)]}])[0].rank === 1);

// The median uses one direct score per person from the entire unfiltered cohort.
const missing = {...unsupported,id:"missing"};
const upper = {...example,id:"upper",photos:example.photos.map(p=>({...p,waistHip:4}))};
const reviewWaist = photos => rankPeople([{...example,photos}])[0].breakdown.waistHip;
const standalone = upper.photos[0];
assert.equal(reviewWaist([standalone]).points,11.25);
assert.equal(reviewWaist([standalone,{...standalone,date:"2025"}]).points,11.25);
assert.equal(reviewWaist(upper.photos.slice(0,2)).points,15);
assert.equal(reviewWaist([{...standalone,visible:{}}]).points,null);
assert.equal(reviewWaist([{...standalone,exclusions:{waistHip:"被衣摆挡住"}}]).points,null);
assert.equal(reviewWaist([{...standalone,waistHip:1}]).points,3.75);
assert.equal(reviewWaist([{...standalone,waistHip:null}]).points,null);
const singlePhotoPerson = {...example,id:"single",photos:[standalone]};
const singleAndMissing = rankPeople([singlePhotoPerson,missing]);
assert.equal(singleAndMissing.find(p => p.id === "missing").breakdown.waistHip.reference.points,11.25);
const lower = {...example,id:"lower",photos:example.photos.map((p,i)=>({...p,waistHip:i===0?1:2}))};
const estimate = { grade: 0, note:"两份独立报道", sources:["https://one.example/a","https://two.example/b"] };
const textual = {...missing,id:"text",textEstimates:{waistHip:estimate}};
const reviewAndPhoto = {...singlePhotoPerson,name:"样本人",textEstimates:{waistHip:estimate}};
const comparative = rankPeople([reviewAndPhoto,missing]);
assert.equal(comparative.find(p=>p.id==="single").breakdown.waistHip.points,0);
assert.deepEqual(comparative.find(p=>p.id==="missing").breakdown.waistHip.reference,{
  sampleSize:1,points:11.25,photoComparisons:[{name:"样本人",photoNumbers:[1],points:11.25}]
});
assert.equal(rankPeople([{...reviewAndPhoto,photos:[{...standalone,visible:{}}]},missing]).find(p=>p.id==="missing").score,null);
const cohort = rankPeople([textual,upper,missing,lower]);
const rankedExample = id => cohort.find(p => p.id===id);
assert.equal(rankedExample("missing").breakdown.waistHip.reference.points,10.625);
assert.equal(rankedExample("missing").breakdown.waistHip.reference.sampleSize,2);
assert.equal(rankedExample("missing").referenceCount,1);
assert.equal(rankedExample("text").breakdown.waistHip.points,0);
assert.equal(rankedExample("text").textCount,1);
assert.equal(rankedExample("text").referenceCount,0);
const withDirectAndText = rankPeople([{...upper,textEstimates:{waistHip:estimate}}])[0];
assert.equal(withDirectAndText.breakdown.waistHip.points,0);
assert.equal(withDirectAndText.textCount,1);
assert.equal(withDirectAndText.breakdown.waistHip.basis,"text");
assert.equal(rankPeople([{...upper,textEstimates:{waistHip:estimate}},missing,lower]).find(p=>p.id==="missing").breakdown.waistHip.reference.sampleSize,1);
const allSources = rankPeople([{...upper,textEstimates:{waistHip:estimate},measurements:[measuredWaist(75)]}])[0];
assert.equal(allSources.breakdown.waistHip.points,15);
assert.equal(allSources.breakdown.waistHip.basis,"measurement");
assert.equal(allSources.textCount,0);
assert.deepEqual(cohort.map(p=>p.id),["upper","missing","lower","text"]);
assert.equal(rankPeople([]).length,0);

const sizeSet = { values:{bust:90,waist:72,hip:100}, use:["bustWaistHip"] };
const missingSide = {...example,photos:example.photos.map(p => ({...p,sCurve:null}))};
const withSizes = records => rankPeople([{...missingSide,measurements:records}])[0];
assert.equal(withSizes([sizeSet]).breakdown.sCurve.points,20);
assert.equal(withSizes([{...sizeSet,values:{bust:90,waist:63,hip:110}}]).breakdown.sCurve.points,10);
assert.equal(fixture([sizeSet]).breakdown.sCurve.measured.method,"bustWaistHip");
const shapeSources = {...example,textEstimates:{sCurve:{...estimate,grade:1}}};
assert.equal(rankPeople([shapeSources])[0].breakdown.sCurve.points,5);
assert.equal(rankPeople([{...shapeSources,measurements:[sizeSet]}])[0].breakdown.sCurve.points,20);
assert.throws(() => withSizes([{...sizeSet,values:{waist:72,hip:100}}]));
assert.equal(withSizes([{values:{bust:90}},{values:{waist:72,hip:100}}]).score,null);
const scanExample={...missingSide,measurements:[sizeSet],contourScan:{source:"https://example.org/scan",note:"test",grade:2}};
assert.equal(rankPeople([scanExample])[0].breakdown.sCurve.points,10);
assert.throws(() => rankPeople([{...scanExample,contourScan:{...scanExample.contourScan,grade:6}}]));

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
  assert.match(p.birthDate, /^\d{4}-\d{2}-\d{2}$/, p.id + " 出生日期");
  assert.equal(new Date(p.birthDate).toISOString().slice(0,10), p.birthDate, p.id + " 出生日期无效");
  assert.ok(ageOn(p.birthDate) >= 18 && ageOn(p.birthDate) <= 43, p.id + " 入选时须为18至43周岁");
  assert.ok(Array.isArray(p.praise) && p.praise.length >= 2,p.id + " 近三年入选依据不足");
  assert.equal(new Set(p.praise.map(item => item.source)).size,p.praise.length,p.id + " 重复报道");
  assert.ok(new Set(p.praise.map(item => item.publisher.trim())).size >= 2,p.id + " 独立来源不足");
  for (const report of p.praise) {
    checkLink(report.source,p.id + " 入选依据");
    assert.ok(report.publisher.trim() && report.summary.trim(),p.id + " 报道署名与赞誉内容");
    assert.match(report.date,/^\d{4}-\d{2}-\d{2}$/,p.id + " 报道日期");
    assert.ok(report.date >= "2023-12-03" && report.date <= selectionDate,p.id + " 报道超出三年窗口");
    assert.equal(new Date(report.date).toISOString().slice(0,10),report.date,p.id + " 报道日期无效");
    assert.ok(report.date >= String(Number(p.birthDate.slice(0,4)) + 18) + p.birthDate.slice(4),p.id + " 报道时成年");
  }
  assert.ok(Array.isArray(p.researchSources) && p.researchSources.length, p.id + " 查阅资料");
  assert.equal(new Set(p.researchSources).size, p.researchSources.length, p.id + " 重复查阅链接");
  p.researchSources.forEach(url => checkLink(url,p.id + " 查阅资料"));
  if (p.contourScan) {
    checkLink(p.contourScan.source,p.id + " 三维体扫");
    assert.ok(p.contourScan.label && p.contourScan.note,p.id + " 扫描来源与观察");
    assert.match(p.contourScan.date,/^\d{4}-\d{2}-\d{2}$/,p.id + " 扫描日期");
    assert.ok(p.contourScan.date >= String(Number(p.birthDate.slice(0,4)) + 18) + p.birthDate.slice(4),p.id + " 扫描时成年");
  }
  assert.ok(Array.isArray(p.measurements),p.id + " 公开数据");
  for (const r of p.measurements) {
    checkLink(r.source,p.id + " 尺寸出处");
    assert.ok(typeof r.label === "string" && r.label.trim() && typeof r.note === "string" && r.note.trim(),p.id + " 数据说明");
    assert.ok(["现场实测","本人披露","机构资料"].includes(r.type),p.id + " 来源类别");
    assert.ok(r.date === null || /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(r.date),p.id + " 数据日期");
    assert.ok(r.values && Object.keys(r.values).length + Object.keys(r.ranges ?? {}).length > 0,p.id);
    for (const [key,limits] of Object.entries(r.ranges ?? {})) {
      assert.ok(Object.hasOwn(measurementFields,key) && !(key in r.values) && Array.isArray(limits) && limits.length === 2 && limits.every(n => Number.isFinite(n) && n > 0) && limits[0] < limits[1],p.id + " 区间 " + key);
    }
    for (const [key,value] of Object.entries(r.values)) {
      assert.ok(Object.hasOwn(measurementFields,key) && Number.isFinite(value) && value > 0,p.id + " 尺寸 " + key);
    }
    assert.ok(r.use === undefined || (Array.isArray(r.use) && r.use.every(k => Object.hasOwn(ratioRules,k))), p.id + " 采用口径");
  }
  for (const [key,estimate] of Object.entries(p.textEstimates ?? {})) {
    assert.ok(dimensions.some(d => d.key === key), p.id + " 文字分项无效");
    assert.ok(Number.isInteger(estimate.grade) && estimate.grade >= 0 && estimate.grade <= 4 && estimate.note.trim(), p.id + " 文字评分");
    assert.ok(Array.isArray(estimate.sources) && estimate.sources.length >= (estimate.grade === 4 ? 2 : 1), p.id + " 文字出处不足");
    estimate.sources.forEach(url => checkLink(url,p.id + " 文字出处"));
    assert.equal(new Set(estimate.sources).size,estimate.sources.length,p.id + " 文字来源重复");
  }
  assert.equal(p.photos.length, 3, p.id);
  for (const [index, photo] of p.photos.entries()) {
    const label = p.id + " #" + (index + 1);
    assert.equal(photo.src, `images/${p.id}/${index + 1}.jpg`, label);
    for (const key of ["caption", "formNote", "author", "license"]) assert.ok(typeof photo[key] === "string" && photo[key].trim(), label + " " + key);
    checkLink(photo.source, label);
    checkLink(photo.licenseUrl, label);
    if (photo.authorUrl) checkLink(photo.authorUrl, label);
    assert.match(photo.date, /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/, label + " 拍摄日期");
    const adultDate = String(Number(p.birthDate.slice(0,4)) + 18) + p.birthDate.slice(4);
    const earliestDate = (photo.date + "-01-01").slice(0,10);
    assert.ok(earliestDate <= selectionDate, label + " 照片超出本期截止日");
    assert.ok(earliestDate >= adultDate, label + " 日期精度不足以确认拍摄时成年");
    const sourceUrl = decodeURI(photo.source).replaceAll("_"," ");
    assert.ok(!sources.has(sourceUrl), "重复来源 " + label);
    sources.add(sourceUrl);
    for (const key of ["stance", "lines", "motion"]) assert.ok(!(key in photo), label + " 含旧版评分 " + key);
    for (const {key} of dimensions) assert.ok(photo[key] === null || (Number.isInteger(photo[key]) && photo[key] >= 0 && photo[key] <= 4), label + " " + key);
    for (const field of ["visible","exclusions"]) {
      assert.ok(photo[field] === undefined || (photo[field] && typeof photo[field] === "object" && !Array.isArray(photo[field])), label + " " + field);
      for (const [key,note] of Object.entries(photo[field] ?? {})) {
        assert.ok(dimensions.some(d => d.key === key) && typeof note === "string" && note.trim(),label + " " + field + " " + key);
        assert.equal(Number.isInteger(photo[key]),field === "visible",label + " 照片依据与分项矛盾 " + key);
      }
    }
    for (const {key} of dimensions) if (Number.isInteger(photo[key])) assert.ok(photo.visible?.[key],label + " 缺少可见部位说明 " + key);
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
assert.equal(ranking.length,50);
assert.ok(ranking.every(p => p.rank >= 1 && Number.isFinite(p.score)), "全员须有有效分数和名次");
const withReference = ranking.filter(p => p.referenceCount > 0).length;
const validCells = people.flatMap(p => p.photos).reduce((n,p) => n + dimensions.filter(d => p[d.key] !== null).length, 0);
function photoPoints(photos, key, weight) {
  const valid = photos.filter(photo => Number.isInteger(photo[key]));
  if (!valid.length) return null;
  const avg = valid.reduce((sum, photo) => sum + photo[key],0) / valid.length;
  const dates = valid.map(photo => photo.date);
  const latestPossibleStart = dates.map(date => (date + "-01-01").slice(0,10)).sort().at(-1);
  const earliestPossibleEnd = dates.map(date => date.length === 4 ? date + "-12-31" : date.length === 7 ? date + "-31" : date).sort()[0];
  return weight / 4 * (latestPossibleStart > earliestPossibleEnd ? avg : Math.min(3,avg));
}
for (const [i,p] of ranking.entries()) {
  assert.equal(p.referenceCount,dimensions.filter(d => p.breakdown[d.key].reference).length);
  assert.equal(p.textCount,dimensions.filter(d => p.breakdown[d.key].textEstimate).length);
  const contributions = dimensions.map(d => {
    const values = p.photos.map(photo => photo[d.key]).filter(v => v !== null);
    const detail = p.breakdown[d.key];
    assert.equal(detail.count, values.length);
    if (detail.measured) {
      assert.equal(detail.basis,"measurement");
      const match = detail.measured;
      if (match.method === "scan") return match.record.grade * d.weight / 4;
      const vals = match.record.values;
      const ratio = { waistHip: vals.waist / vals.hip, shoulderHip: vals.shoulderWidth / vals.hipWidth,
        sitting: (vals.height - vals.sittingHeight) / vals.height, inseam: vals.inseam / vals.height }[match.method];
      const rule = ratioRules[match.method];
      const ratios = match.method === "bustWaistHip" ? [vals.waist/vals.bust,vals.waist/vals.hip] : [ratio];
      const grades = ratios.map(value => {
        const gap = [0,1,2,3].find(level => value >= rule.low - level*rule.step - 1e-9 && value <= rule.high + level*rule.step + 1e-9);
        return gap === undefined ? 0 : 4-gap;
      });
      const points = Math.min(...grades) * d.weight / 4;
      assert.equal(p.breakdown[d.key].points,points,p.id + " 数值换分");
      return points;
    }
    if (p.textEstimates?.[d.key]) {
      assert.equal(detail.basis,"text");
      assert.deepEqual(detail.textEstimate,p.textEstimates[d.key]);
      assert.equal(detail.reference,undefined);
      return detail.textEstimate.grade*d.weight/4;
    }
    if (!values.length) {
      assert.equal(detail.basis,"reference");
      const pool = people.flatMap(q => {
        const measured = measuredRatings(q)[d.key];
        if (measured) return [measured.grade*d.weight/4];
        if (q.textEstimates?.[d.key]) return [];
        const points = photoPoints(q.photos,d.key,d.weight);
        return points === null ? [] : [points];
      });
      if (!pool.length) {
        const comparisons = people.filter(q => q.photos.some(photo => Number.isInteger(photo[d.key])));
        for (const q of comparisons) pool.push(photoPoints(q.photos,d.key,d.weight));
        assert.deepEqual(detail.reference.photoComparisons,comparisons.map(q => ({
          name:q.name,photoNumbers:q.photos.flatMap((photo,i)=>Number.isInteger(photo[d.key])?[i+1]:[]),points:photoPoints(q.photos,d.key,d.weight)
        })));
      } else assert.equal(detail.reference.photoComparisons,undefined);
      pool.sort((a,b)=>a-b);
      const median = (pool[Math.floor(pool.length/2)] + pool[Math.floor((pool.length-1)/2)]) / 2;
      assert.equal(detail.reference?.sampleSize,pool.length);
      assert.ok(Math.abs(detail.reference.points-median)<1e-9);
      return median;
    }
    assert.equal(detail.basis,"photo");
    return photoPoints(p.photos,d.key,d.weight);
  });
  for (const [j,d] of dimensions.entries()) assert.ok(Math.abs(p.breakdown[d.key].points-contributions[j]) < 1e-9,p.id + " " + d.key);
  assert.ok(Math.abs(p.score - contributions.reduce((sum,v) => sum + v, 0)) < 1e-9);
  assert.equal(p.rank, ranking.findIndex(other => other.numerator === p.numerator) + 1);
  assert.equal(p.tied,ranking.filter(other => other.numerator === p.numerator).length > 1);
  assert.ok(i === 0 || p.score <= ranking[i-1].score);
}
const md = value => String(value).replace(/([\\|\[\]*_])/g,"\\$1").replace(/\s+/g, " ");
const href = url => "<" + url.replace(/[<>\s]/g, c => encodeURIComponent(c)) + ">";
const output = [
  "# 明星身材排行榜 · 亚洲特辑第一期", "",
  "50 位人物，150 张公开实拍。年龄按 2026 年 12 月 3 日计算，入选范围为 18 至 43 周岁。每位入选者在 2023 年 12 月 3 日至 2026 年 12 月 3 日间均有至少两次独立的公开身材赞誉。逐人的入选报道、尺寸、实拍及文字估评来源均可查阅。", "",
  "本期排除现役职业模特。曾以模特为业、现已转为全职演员的人可以入选，人物条目附有职业履历来源。", "",
  `本期 ${ranking.length} 位按相同权重一起排名。每项先用可比的公开数据或具体口碑，两者都不足时才采用照片。仍缺依据时取该项参考值，涉及 ${withReference} 位。同分并列。`, "",
  `[图文榜单](${site}) · [完整规则](README.md#七项评选体系)`, "",
  "| 名次 | 人物 | 周岁 | 关联地区 | 领域 | 综合分 / 100 | 文字估评项 | 参考值项 |",
  "| ---: | --- | ---: | --- | --- | ---: | ---: | ---: |",
  ...ranking.map(p => `| ${p.rank} | [${md(p.name)}](${site}#star/${p.id}) | ${ageOn(p.birthDate)} | ${md(p.market)} | ${md(p.field)} | ${p.score.toFixed(1)} | ${p.textCount} | ${p.referenceCount} |`), "",
  "## 照片与原始记录", "", "<details>", "<summary>查看逐人评分、照片与资料出处</summary>", "",
  issueSummary(ranking), "", sampleScope(people), "",
  `七项权重为 ${dimensions.map(d => d.label + " " + d.weight + "%").join("、")}。只有可核对关键部位的照片才能参加该项估评，以合格照片档位求均值。超过三档须有不同拍摄日期的照片互证。全期 ${people.length * 3 * dimensions.length} 个照片观察中，${validCells} 项可判断。[照片计分标准](README.md#照片计分标准)`, ""
];
for (const p of ranking) {
  output.push(`### 第 ${p.rank} 名 · ${md(p.name)}（${md(p.latin)}）`, "", `[职业履历](${href(p.careerSource)}) · [人物资料](${href(p.bioSource)}) · [人物页](${site}#star/${p.id})`, "");
  if (p.careerNote) output.push(md(p.careerNote), "");
  output.push("**近三年入选依据**", "");
  for (const item of p.praise) output.push(`- ${item.date} · ${md(item.summary)} [${md(item.publisher)}](${href(item.source)})`);
  output.push("", "**七项评分**", "");
  for (const d of dimensions) {
    const detail = p.breakdown[d.key];
    const report = p.textEstimates?.[d.key];
    const textLinks = report?.sources.map((url,i) => "[文字出处 " + (i+1) + "](" + href(url) + ")").join(" · ");
    output.push(`- ${d.label} · ${detail.points.toFixed(1)} / ${d.weight} · ${md(scoreBasis(detail))}${detail.measured ? " · [数值出处](" + href(detail.measured.record.source) + ")" : ""}${textLinks ? " · " + textLinks : ""}`);
    if (detail.measured && report) output.push("  - 相关口碑 · " + md(report.note));
  }
  output.push("", "**公开身体数据**", "");
  if (p.contourScan) output.push(`- ${md(p.contourScan.date)} · 自然站姿三维体扫 · ${md(p.contourScan.note)} [${md(p.contourScan.label)}](${href(p.contourScan.source)})`);
  if (!p.measurements.length) output.push("本期查阅范围内，尚无可核实的公开尺寸。");
  for (const r of p.measurements) {
    output.push(`- ${r.date ?? "日期未载"} · ${r.type} · ${md(measurementText(r))} · ${md(r.note)} [${md(r.label)}](${href(r.source)})`);
  }
  output.push("", p.researchSources.map((url,i) => "[查阅资料 " + (i+1) + "](" + href(url) + ")").join(" · "), "", "**三张选照**", "");
  for (const [i,photo] of p.photos.entries()) {
    const author = photo.authorUrl ? `[${md(photo.author)}](${href(photo.authorUrl)})` : md(photo.author);
    output.push(`- [照片 ${i+1}](${photo.src}) · ${md(photo.caption)} ${md(photo.formNote)} ${photoUsage(p,photo)} 摄影：${author}。${photo.kind ? md(photo.kind) + "。" : ""}${photo.edit ? md(photo.edit) + "。" : ""}[${md(photoTitle(photo))}](${href(photo.source)}) · [${md(photo.license)}](${href(photo.licenseUrl)})`);
    for (const {key,label} of dimensions) {
      if (photo.visible?.[key]) output.push("  - " + label + " · " + md(photo.visible[key]));
      if (photo.exclusions?.[key]) output.push("  - " + label + "未采用 · " + md(photo.exclusions[key]));
    }
  }
  output.push("");
}
const rankFile = resolve(root, "RANKING.md");
output.push("</details>", "");
const expected = output.join("\n");
if (process.argv.includes("--write")) await writeFile(rankFile, expected);
else assert.equal((await readFile(rankFile, "utf8")).replaceAll("\r\n","\n"), expected, "运行 node scripts/verify.mjs --write 以同步文字榜单");
console.log(`已核验 ${people.length} 位人物、${paths.size} 张本地 JPEG、${sources.size} 个图片来源，${validCells} 项有效观察，${ranking.length} 位有名次。`);
