export const selectionDate = "2026-12-03";

export function ageOn(birthDate, date = selectionDate) {
  return Number(date.slice(0, 4)) - Number(birthDate.slice(0, 4))
    - Number(date.slice(5) < birthDate.slice(5));
}

export const dimensions = [
  { key: "vertical", label: "上下身比例", short: "上下身", weight: 20, description: "以躯干与腿部均衡、下身略显修长为参照。优先检查身高与坐高或胯下内长，照片须能辨认腿部与躯干的分界。" },
  { key: "shoulderHip", label: "肩胯比例", short: "肩胯", weight: 15, description: "以肩宽与胯宽接近为参照。采用同口径的横向宽度，或在接近正面的实拍中观察。" },
  { key: "waistHip", label: "腰胯轮廓", short: "腰胯", weight: 15, description: "以腰侧适度内收、向胯部平顺展开为参照。有同次可比的腰围和臀围时优先用腰臀比评定，实拍补充局部形状。" },
  { key: "bust", label: "胸部比例与轮廓", short: "胸部", weight: 15, description: "观察胸部相对于胸廓和上身的量感与轮廓过渡。同期胸围与下胸围可辅助描述量感，各种胸型都可以得到高分。" },
  { key: "sCurve", label: "S 型曲线", short: "S 型", weight: 20, description: "自然站姿三维体扫可直接观察侧面。同次公开的胸、腰、臀围可评估腰部相对收束，标为“按三围评估”。缺少这两类数据时先看描述整体曲线的具体口碑，其次才观察自然站立的侧面实拍。" },
  { key: "muscle", label: "肌肉线条紧致感", short: "肌肉", weight: 10, description: "观察放松部位的肌腹起伏与两端过渡。注明日期与方法的身体成分测量可作背景；肌力或训练频率不换算为分数。" },
  { key: "skin", label: "皮肤外观紧致感", short: "皮肤", weight: 5, description: "在适宜光线下看放松部位的皮肤与局部轮廓是否贴合。肤色、毛孔、正常关节折纹均不计分，明显修图或无法分辨时留空。" }
];
export const measurementFields = {
  height: ["身高","cm"], sittingHeight: ["坐高","cm"], inseam: ["胯下内长","cm"], legOther: ["来源所称腿长","cm"],
  shoulderWidth: ["肩宽","cm"], hipWidth: ["胯宽","cm"], waist: ["腰围","cm"], hip: ["臀围","cm"],
  bust: ["胸围","cm"], underbust: ["下胸围","cm"], bodyFatPct: ["体脂率","%"], muscleKg: ["肌肉量","kg"]
};

// The intervals are editorial preferences. A record must be reviewed and explicitly
// selected for one method. Never assemble the operands from separate disclosures.
export const ratioRules = {
  sitting: { axis: "vertical", label: "由坐高计算的下身占比", low: .46, high: .50, step: .035 },
  inseam: { axis: "vertical", label: "胯下内长 / 身高", low: .44, high: .48, step: .035 },
  shoulderHip: { axis: "shoulderHip", label: "肩宽 / 胯宽", low: .93, high: 1.07, step: .10 },
  waistHip: { axis: "waistHip", label: "腰围 / 臀围", low: .68, high: .82, step: .06 },
  bustWaistHip: { axis: "sCurve", label: "S 型按三围评估：腰围 / 胸围、腰围 / 臀围分别定档，取较低一档", low: .68, high: .82, step: .06 }
};

export function measurementText(record) {
  const fields = [...Object.entries(record.values), ...Object.entries(record.ranges ?? {}).map(([k,[lo,hi]]) => [k,lo + "–" + hi])];
  return fields.map(([key,value]) => {
    const [label,unit] = measurementFields[key];
    return label + " " + value + " " + unit;
  }).join(" · ");
}

function ratioGrade(ratio, rule) {
  const distance = Math.max(rule.low - ratio, ratio - rule.high, 0);
  return Math.max(0, 4 - Math.ceil(Math.max(0, distance / rule.step - 1e-9)));
}

export function measuredRatings(person) {
  const results = {};
  for (const record of person.measurements ?? []) {
    for (const method of record.use ?? []) {
      if (method === "bustWaistHip") {
        const { bust, waist, hip } = record.values;
        if (![bust,waist,hip].every(n => Number.isFinite(n) && n > 0)) throw new Error(person.id + " 缺少同次胸腰臀围");
        if (person.contourScan) continue;
        if (results.sCurve) throw new Error(person.id + " 重复使用三围");
        const a = waist / bust, b = waist / hip;
        const ga = ratioGrade(a,ratioRules.bustWaistHip), gb = ratioGrade(b,ratioRules.bustWaistHip);
        const formula = "腰/胸 " + waist + " ÷ " + bust + " ≈ " + a.toFixed(3) + "（" + ga + "/4），腰/臀 " + waist + " ÷ " + hip + " ≈ " + b.toFixed(3) + "（" + gb + "/4），取较低档";
        results.sCurve = { record, method, grade: Math.min(ga,gb), formula };
        continue;
      }
      const rule = ratioRules[method];
      const v = record.values;
      const operands = {
        sitting: [v.height - v.sittingHeight, v.height],
        inseam: [v.inseam, v.height],
        shoulderHip: [v.shoulderWidth, v.hipWidth],
        waistHip: [v.waist, v.hip]
      };
      if (!rule || results[rule.axis]) throw new Error(person.id + " 的计分口径重复或无效");
      const [top,bottom] = operands[method];
      if (!(top > 0 && bottom > 0)) throw new Error(person.id + " 缺少同次测量数值");
      const ratio = top / bottom;
      const grade = ratioGrade(ratio,rule);
      const left = method === "sitting" ? "(" + v.height + " − " + v.sittingHeight + ")" : top;
      const formula = left + " ÷ " + bottom + " ≈ " + ratio.toFixed(3);
      results[rule.axis] = { record, method, grade, formula };
    }
  }
  if (person.contourScan) {
    const record = person.contourScan;
    if (!(Number.isInteger(record.grade) && record.grade >= 0 && record.grade <= 4 && record.source && record.note)) throw new Error(person.id + " 三维体扫依据不足");
    results.sCurve = { record, method: "scan", grade: record.grade, formula: record.note };
  }
  return results;
}

export function scoreBasis(detail) {
  if (detail.measured) {
    const { method, record, formula, grade } = detail.measured;
    const label = method === "bustWaistHip" ? "按三围评估 · " + record.type : method === "scan" ? "按三维体扫评估" : record.type;
    return label + " · " + formula + " → " + grade + "/4";
  }
  if (detail.textEstimate) return "按文字估评 · " + detail.textEstimate.grade + "/4 · " + detail.textEstimate.note;
  if (detail.reference) {
    const { sampleSize, photoComparisons } = detail.reference;
    if (photoComparisons) return "本期参考值 · " + sampleSize + " 位可比人物的合格照片估分中位数（" +
      photoComparisons.map(p => p.name + " 照片 " + p.photoNumbers.join("、") + " 得 " + p.points.toFixed(1) + " 分").join("，") + "）";
    return "本期参考值 · " + sampleSize + " 位按尺寸或照片计分者的该项中位数";
  }
  if (!detail.count) return "待补证据";
  const average = "(" + detail.photoValues.join(" + ") + ") ÷ " + detail.count;
  return "仅据照片 " + detail.photoNumbers.join("、") + " · " + average +
    (detail.photoCapped ? "，仅能确认一个拍摄场合，计 3/4" : "");
}

function usablePhoto(photo, key) {
  return Number.isInteger(photo[key]) && typeof photo.visible?.[key] === "string" &&
    photo.visible[key].trim().length > 0 && !Object.hasOwn(photo.exclusions ?? {}, key);
}

function distinctShootingDates(photos) {
  const dates = photos.map(photo => photo.date).filter(Boolean);
  // A year or month by itself cannot distinguish two shoots within the same period.
  return dates.some((a,i) => dates.slice(i+1).some(b => !a.startsWith(b) && !b.startsWith(a)));
}

function ratePhotos(photos, detail, weight) {
  const total = detail.photoValues.reduce((a,b) => a+b,0);
  const capped = total > 3 * detail.count && !distinctShootingDates(detail.photoNumbers.map(i => photos[i-1]));
  return { units: capped ? weight * 36 : weight * total * (12 / detail.count), capped };
}

export function photoContributions(person, photo) {
  return dimensions.filter(d => person.breakdown[d.key].basis === "photo" && usablePhoto(photo,d.key))
    .map(d => d.short + " " + photo[d.key] + "/4" + (person.breakdown[d.key].photoCapped ? "（该项合计按 3/4）" : "")).join(" · ");
}

export function photoUsage(person, photo) {
  const contributions = photoContributions(person, photo);
  if (contributions) return "本张计入总分 · " + contributions;
  return Object.keys(photo.visible ?? {}).length ? "本张未计入本人总分。" : "本张仅作图录展示。";
}

export function issueSummary(ranking) {
  const records = ranking.reduce((n,p) => n + p.measurements.length, 0);
  const withData = ranking.filter(p => p.measurements.length).length;
  const fromMeasurements = ranking.flatMap(p => dimensions.filter(d => p.breakdown[d.key].measured && p.breakdown[d.key].measured.method !== "scan").map(d => d.label));
  const measuredAxes = [...new Set(fromMeasurements)].join("、");
  const measuredSummary = fromMeasurements.length ? `其中 ${fromMeasurements.length} 笔分项得分直接由成组尺寸算出，涉及${measuredAxes}。` : "目前可核实的尺寸均作背景资料。";
  const fromThree = ranking.filter(p => p.breakdown.sCurve.measured?.method === "bustWaistHip").length;
  const fromSide = ranking.filter(p => p.breakdown.sCurve.basis === "photo").length;
  const fromScan = ranking.filter(p => p.breakdown.sCurve.measured?.method === "scan").length;
  const shapeText = ranking.filter(p => p.breakdown.sCurve.textEstimate).length;
  const shapeReference = ranking.filter(p => p.breakdown.sCurve.reference).length;
  const shapeSummary = `S 型曲线有 ${fromSide} 位依据侧面实拍、${fromThree} 位按三围评估${fromScan ? "、" + fromScan + " 位依据三维体扫" : ""}、${shapeText} 位按文字估评、${shapeReference} 位采用参考值。`;
  const cells = ranking.flatMap(p => Object.values(p.breakdown));
  const count = basis => cells.filter(d => d.basis === basis).length;
  return `本期 ${ranking.length} 位均参与综合排名。共 ${cells.length} 个计分项，${count("measurement")} 项按公开数据换算，${count("text")} 项按具体口碑估评，${count("photo")} 项依据照片，${count("reference")} 项采用参考值。公开身体数据共 ${records} 条，涉及 ${withData} 位。${measuredSummary}${shapeSummary}`;
}

export const batches = ["east", "korea", "south"];

export function sampleScope(people) {
  const counts = new Map();
  const years = [];
  for (const person of people) {
    counts.set(person.market, (counts.get(person.market) || 0) + 1);
    for (const photo of person.photos) if (photo.date) years.push(Number(photo.date.slice(0,4)));
  }
  const markets = [...counts].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"));
  const dates = years.length ? `有日期记录的照片摄于 ${Math.min(...years)} 至 ${Math.max(...years)} 年。` : "";
  return `按关联地区统计，${markets.map(([name,count]) => name + " " + count + " 位").join("、")}。${dates}`;
}

export function rankPeople(people) {
  const records = people.map(person => {
    const measured = measuredRatings(person);
    const breakdown = {};
    let textCount = 0;
    for (const { key, weight } of dimensions) {
      const photoNumbers = person.photos.flatMap((photo, i) => usablePhoto(photo,key) ? [i + 1] : []);
      const eligible = photoNumbers.map(i => person.photos[i - 1]);
      const values = eligible.map(photo => photo[key]);
      // Units of 1/48 represent each three-photo average and each even-sample median exactly.
      const detail = { count: values.length, photoNumbers, photoValues: values, measured: measured[key], basis: null, units: null };
      const estimate = person.textEstimates?.[key];
      if (measured[key]) {
        detail.basis = "measurement";
        detail.units = weight * measured[key].grade * 12;
      } else if (estimate) {
        if (!Number.isInteger(estimate.grade) || estimate.grade < 0 || estimate.grade > 4) throw new Error(person.id + " 文字估评档位无效");
        detail.basis = "text";
        detail.textEstimate = estimate;
        detail.units = weight * estimate.grade * 12;
        textCount++;
      } else if (values.length) {
        detail.basis = "photo";
        const photoRating = ratePhotos(person.photos,detail,weight);
        detail.photoCapped = photoRating.capped;
        detail.units = photoRating.units;
      }
      breakdown[key] = detail;
    }
    return { ...person, breakdown, textCount, referenceCount: 0 };
  });

  for (const { key, weight } of dimensions) {
    const observed = records.map(p => p.breakdown[key])
      .filter(d => d.basis === "measurement" || d.basis === "photo")
      .map(d => d.units);
    let photoComparisons;
    if (!observed.length) {
      photoComparisons = [];
      for (const person of records) {
        const detail = person.breakdown[key];
        if (!detail.count) continue;
        const { units } = ratePhotos(person.photos,detail,weight);
        observed.push(units);
        photoComparisons.push({ name: person.name, photoNumbers: detail.photoNumbers, points: units / 48 });
      }
    }
    observed.sort((a,b) => a-b);
    const middle = Math.floor(observed.length / 2);
    const median = observed.length ? (observed[middle] + observed[Math.floor((observed.length-1)/2)]) / 2 : null;
    for (const person of records) {
      const detail = person.breakdown[key];
      if (detail.units === null && median !== null) {
        detail.basis = "reference";
        detail.reference = { sampleSize: observed.length, points: median / 48 };
        if (photoComparisons) detail.reference.photoComparisons = photoComparisons;
        detail.units = median;
        person.referenceCount++;
      }
      detail.points = detail.units === null ? null : detail.units / 48;
    }
  }
  for (const record of records) {
    const cells = Object.values(record.breakdown);
    // A future cohort with no direct comparison cases for an entire axis has no median.
    record.numerator = cells.every(d => d.units !== null) ? cells.reduce((n,d) => n + d.units, 0) : null;
    record.score = record.numerator === null ? null : record.numerator / 48;
  }
  records.sort((a,b) => (b.numerator ?? -1) - (a.numerator ?? -1) || a.id.localeCompare(b.id, "en"));
  let rank = 0;
  return records.map((record, index) => {
    if (record.numerator === null) return { ...record, rank: null, tied: false };
    if (index === 0 || record.numerator !== records[index - 1].numerator) rank = index + 1;
    const tied = records[index - 1]?.numerator === record.numerator || records[index + 1]?.numerator === record.numerator;
    return { ...record, rank, tied };
  });
}

export function photoTitle(photo) {
  if (photo.title) return photo.title;
  try {
    const path = decodeURIComponent(new URL(photo.source).pathname);
    if (path.includes("/File:")) return path.split("/File:").pop().replaceAll("_", " ");
  } catch { /* A source without a title can still be linked by its descriptive label. */ }
  return "照片来源页";
}
