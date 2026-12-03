export const dimensions = [
  { key: "stance", label: "姿态与平衡", short: "姿态", weight: 35 },
  { key: "lines", label: "身体线条", short: "线条", weight: 35 },
  { key: "motion", label: "动作表达", short: "动作", weight: 30 }
];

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
    const totals = {};
    let numerator = 0;
    for (const { key, weight } of dimensions) {
      totals[key] = person.photos.reduce((sum, photo) => sum + photo[key], 0);
      numerator += weight * totals[key];
    }
    return { ...person, totals, numerator, score: numerator / 12 };
  });
  records.sort((a, b) => b.numerator - a.numerator || a.id.localeCompare(b.id, "en"));
  let rank = 0;
  return records.map((record, index) => {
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
