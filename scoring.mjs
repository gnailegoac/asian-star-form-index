export const dimensions = [
  { key: "stance", label: "姿态与平衡", short: "姿态", weight: 35 },
  { key: "lines", label: "身体线条", short: "线条", weight: 35 },
  { key: "motion", label: "动作表达", short: "动作", weight: 30 }
];

export const batches = ["east", "korea", "south"];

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
    return { ...record, rank };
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
