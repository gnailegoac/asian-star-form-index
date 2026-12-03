export const dimensions = [
  { key: "vertical", label: "上下身比例", short: "上下身", weight: 35 },
  { key: "shoulderHip", label: "肩胯比例", short: "肩胯", weight: 35 },
  { key: "waistHip", label: "腰胯轮廓", short: "腰胯", weight: 30 }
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
    const breakdown = {};
    let numerator = 0;
    for (const { key, weight } of dimensions) {
      const values = person.photos.map(photo => photo[key]).filter(Number.isInteger);
      const count = values.length;
      const sum = values.reduce((total, value) => total + value, 0);
      // 6 is divisible by each possible evidence count (1, 2 or 3).
      // Keeping the weighted total in units of 1/24 preserves exact ties.
      const units = count ? weight * sum * (6 / count) : null;
      breakdown[key] = { count, points: units === null ? null : units / 24 };
      if (units === null) numerator = null;
      else if (numerator !== null) numerator += units;
    }
    return { ...person, breakdown, numerator, score: numerator === null ? null : numerator / 24 };
  });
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
