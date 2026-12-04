import { ageOn, selectionDate, batches, dimensions, measurementText, photoTitle, photoUsage, rankPeople } from "./scoring.mjs?v=9";

const $ = id => document.getElementById(id);
const profile = $("profile");
const photoViewer = $("photo-viewer");
const fullPhoto = $("full-photo");
const search = $("search");
const market = $("market");
const field = $("field");
const status = $("rank-status");
const pageSize = 12;
let people = [];
let layout = "list";
let shown = pageSize;
let previousLocation = null;
let profileTrigger = null;
let photoTrigger = null;
let profileScrollTop = 0;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
const h = escapeHtml;
const rankText = person => String(person.rank).padStart(2, "0");
const scoreText = person => person.score.toFixed(1);
const rankLabel = person => "No. " + rankText(person);
const photoUrl = photo => h(photo.src) + "?v=7";
const imageFit = photo => /\bND\b/.test(photo.license) ? ' data-full-frame' : '';
const coverage = photo => dimensions.filter(d => Number.isInteger(photo[d.key])).length;
const previewPhoto = photos => photos.reduce((best, photo) => coverage(photo) > coverage(best) ? photo : best);
const starHref = person => "#star/" + encodeURIComponent(person.id);
const searchKey = value => value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/[\s\p{P}]+/gu, "");

function external(href, label, title = "") {
  return `<a href="${h(href)}" target="_blank" rel="noopener noreferrer"${title ? ` title="${h(title)}"` : ""}>${h(label)}</a>`;
}

function evidenceSummary(person) {
  const parts = [];
  if (person.textCount) parts.push(person.textCount + " 项文字估评");
  if (person.referenceCount) parts.push(person.referenceCount + " 项用参考值");
  return parts.length ? parts.join(" · ") : "七项均有直接依据";
}

function chooseCovers() {
  const markets = new Set();
  const chosen = [];
  for (const person of people) {
    if (!markets.has(person.market)) {
      chosen.push(person);
      markets.add(person.market);
      if (chosen.length === 3) break;
    }
  }
  $("covers").innerHTML = chosen.map(person => {
    const photo = previewPhoto([...person.photos.slice(1), person.photos[0]]);
    return `
    <a class="cover-tile" href="${starHref(person)}" aria-label="查看${h(person.name)}的三张选照">
      <div class="cover-photo"><img fetchpriority="high"${imageFit(photo)} src="${photoUrl(photo)}" alt="${h(photo.caption)}"></div>
      <div class="cover-caption"><small>${rankLabel(person)}</small><b>${h(person.name)}</b></div>
    </a>`;
  }).join("");
}

function card(person) {
  const photo = previewPhoto(person.photos);
  return `<a class="star-card" href="${starHref(person)}" aria-label="${rankLabel(person)}，${h(person.name)}，${scoreText(person)} 分，${evidenceSummary(person)}">
    <div class="card-photo"><img${imageFit(photo)} src="${photoUrl(photo)}" alt="" loading="lazy" decoding="async"><span class="rank-label">${rankLabel(person)}</span></div>
    <div class="card-title"><b class="star-name">${h(person.name)}</b><span class="score">${scoreText(person)}</span></div>
    <div class="card-meta">${h(person.market)} · ${h(person.field)}<small class="score-note">${evidenceSummary(person)}</small></div></a>`;
}

function row(person) {
  const photo = previewPhoto(person.photos);
  return `<a class="star-row" href="${starHref(person)}">
    <span class="row-rank">${rankText(person)}</span><img class="row-thumb"${imageFit(photo)} src="${photoUrl(photo)}" alt="" loading="lazy">
    <span class="row-name"><b class="star-name">${h(person.name)}</b><span class="latin">${h(person.latin)}</span></span>
    <span class="row-meta">${h(person.market)} · ${h(person.field)}</span><span class="row-total"><span class="score">${scoreText(person)}</span><small class="score-note">${evidenceSummary(person)}</small></span></a>`;
}

function renderResults(focusIndex = -1) {
  const term = searchKey(search.value);
  const filtered = people.filter(p =>
    (!market.value || market.value === p.market) && (!field.value || field.value === p.field) &&
    (!status.value || (status.value === "reference") === (p.referenceCount > 0)) &&
    (!term || [p.name, p.latin, p.id].some(name => searchKey(name).includes(term))));
  const list = layout === "list";
  const visible = list ? filtered : filtered.slice(0, shown);
  $("count").textContent = `显示 ${visible.length} / ${filtered.length} 位`;
  const results = $("results");
  results.className = visible.length ? (list ? "rank-list" : "gallery") : "";
  results.innerHTML = visible.length ? visible.map(list ? row : card).join("") :
    '<div class="empty"><p>没有符合条件的人物。</p><button class="action" id="reset" type="button">清除筛选</button></div>';
  if (!visible.length) $("reset").onclick = () => { search.value = market.value = field.value = status.value = ""; filterChanged(); search.focus(); };
  const pager = $("pager");
  pager.replaceChildren();
  if (visible.length < filtered.length) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "action";
    button.textContent = `继续浏览（还有 ${filtered.length - visible.length} 位）`;
    button.onclick = () => { const next = shown; shown += pageSize; renderResults(next); };
    pager.append(button);
  }
  if (focusIndex >= 0) results.children[focusIndex]?.focus({ preventScroll: true });
}

function filterChanged() { shown = pageSize; renderResults(); }

function setView(next) {
  layout = next;
  $("grid-view").setAttribute("aria-pressed", String(next === "grid"));
  $("list-view").setAttribute("aria-pressed", String(next === "list"));
  filterChanged();
}

function photoEvidence(photo, index, person) {
  const credit = external(photo.source, "原始来源", photoTitle(photo));
  const license = external(photo.licenseUrl, photo.license);
  const author = photo.authorUrl ? external(photo.authorUrl, photo.author) : h(photo.author);
  const observations = dimensions.map(({ key, label }) => {
    if (photo.visible?.[key]) return `<p>${h(label)} · ${h(photo.visible[key])}</p>`;
    if (photo.exclusions?.[key]) return `<p>${h(label)}未采用 · ${h(photo.exclusions[key])}</p>`;
    return "";
  }).join("");
  return `<figure>
    <button type="button" class="detail-img" aria-haspopup="dialog" aria-controls="photo-viewer" aria-label="放大${h(person.name)}的照片 ${index + 1}"><img${imageFit(photo)} src="${photoUrl(photo)}" alt="${h(photo.caption)}"></button>
    <figcaption><span class="photo-index">PHOTO 0${index + 1}${photo.date ? " / " + h(photo.date) : ""}</span>
      <p class="observation">${h(photo.caption)}</p>
      <details class="photo-detail"><summary>逐图观察</summary><p class="observation">${h(photo.formNote)}</p>
      <p class="photo-score">${h(photoUsage(person,photo))}</p>${observations}</details>
      <div class="credits">摄影 / ${author}<br>${credit} · ${license}${photo.kind ? "<br>" + h(photo.kind) : ""}${photo.edit ? "<br>" + h(photo.edit) : ""}</div>
    </figcaption></figure>`;
}

function praiseEvidence(person) {
  const items = person.praise.map(report => `<li><time datetime="${h(report.date)}">${h(report.date)}</time> · ${external(report.source, report.publisher)}<p>${h(report.summary)}</p></li>`);
  return `<section class="praise-evidence"><h3>近三年入选依据</h3><ul>${items.join("")}</ul></section>`;
}

function publicData(person) {
  const rows = person.measurements.map(record => {
    return `<li><div><strong>${h(measurementText(record))}</strong></div><div class="data-meta">${h(record.date || "日期未载")} · ${h(record.type)} · ${external(record.source, record.label)}</div></li>`;
  }).join("");
  const scan = person.contourScan;
  const scanRow = scan ? `<p>三维体扫 · ${h(scan.date)} · ${external(scan.source,scan.label)} · ${h(scan.note)}</p>` : "";
  const notes = person.measurements.map(record => `<p>${h(record.label)} · ${h(record.note)}</p>`).join("");
  const links = person.researchSources.map((url,i) => external(url, "查阅资料 " + (i + 1), new URL(url).hostname)).join(" · ");
  return `<section class="public-data"><h3>公开身体数据</h3>${scanRow}${rows ? '<ul>' + rows + '</ul>' : '<p>本期查阅范围内，尚无可核实的公开尺寸。</p>'}<details><summary>资料说明与来源</summary>${notes}<p>${links}</p></details></section>`;
}

function reportEvidence(estimate, person, label) {
  const links = estimate.sources.map(url => {
    const report = person.praise.find(item => item.source === url);
    return external(url, report?.publisher || new URL(url).hostname.replace(/^www\./, ""), report?.date);
  });
  return `<details class="text-estimate"><summary>${label}</summary><p>${h(estimate.note)}</p><p>${links.join(" · ")}</p></details>`;
}

function dimensionBasis(detail, person, key) {
  const { measured, textEstimate, reference } = detail;
  if (measured) {
    const label = measured.method === "bustWaistHip" ? "按三围评估" : measured.method === "scan" ? "按三维体扫评估" : "按公开尺寸评估";
    const related = person.textEstimates?.[key];
    return `<small>${external(measured.record.source, label, measured.record.label)}</small>` +
      (related ? reportEvidence(related, person, "相关口碑") : "");
  }
  if (textEstimate) return reportEvidence(textEstimate, person, "按文字估评");
  if (detail.basis === "photo") {
    const note = detail.photoCapped ? " · 单场按三档计" : detail.count === 1 ? " · 单图估评" : "";
    return `<small>照片 ${detail.photoNumbers.join("、")}${note}</small>`;
  }
  if (reference?.photoComparisons) {
    const sample = reference.photoComparisons.map(p => h(p.name) + "（照片 " + p.photoNumbers.join("、") + "，" + p.points.toFixed(1) + " 分）").join("、");
    return `<details class="text-estimate"><summary>参考值 · ${reference.sampleSize} 人中位数</summary><p>本项缺少个人依据。按${sample}的合格照片分别估分，取中位数。</p></details>`;
  }
  return `<small>参考值 · ${reference.sampleSize} 人中位数</small>`;
}

function openProfile(person) {
  $("profile-content").innerHTML = `<div class="profile-head"><div class="profile-info"><p class="eyebrow">${rankLabel(person)}${person.tied ? " · 并列" : ""}</p>
    <h2 id="profile-name">${h(person.name)}</h2><p class="latin">${h(person.latin)} · ${h(person.market)} · ${h(person.field)} · <span title="出生于 ${h(person.birthDate)}，年龄截至 ${selectionDate}">${ageOn(person.birthDate)} 岁</span> · ${external(person.careerSource, person.careerSource === person.bioSource ? "人物与职业资料" : "职业履历")}${person.bioSource === person.careerSource ? "" : " · " + external(person.bioSource, "人物资料")}</p>
    ${person.careerNote ? `<p class="latin">${h(person.careerNote)}</p>` : ""}
    </div><div class="profile-total"><b>${scoreText(person)}</b><span>综合分 / 100</span><small class="score-note">${evidenceSummary(person)}</small></div></div>
    <div class="breakdown">${dimensions.map(d => {
      const detail = person.breakdown[d.key];
      return `<div><span>${h(d.label)}</span><b>${detail.points.toFixed(1)} / ${d.weight}</b>${dimensionBasis(detail, person, d.key)}</div>`;
    }).join("")}</div>
    ${praiseEvidence(person)}
    ${publicData(person)}
    <h3 class="photo-heading">三张实拍</h3><div class="photo-grid">${person.photos.map((p,i) => photoEvidence(p,i,person)).join("")}</div>`;
  if (!profile.open) profile.showModal();
  profile.scrollTop = 0;
  $("close").focus({ preventScroll: true });
  document.title = `${person.name} · 第 ${person.rank} 名 · 姿态志`;
}

function syncHash() {
  closePhoto(false);
  const person = people.find(p => starHref(p) === location.hash);
  if (person) { openProfile(person); return; }
  if (profile.open) profile.close();
  document.title = "明星身材排行榜 · 姿态志";
  if (location.hash.startsWith("#star/")) {
    history.replaceState(null, "", "#ranking");
    $("ranking").scrollIntoView();
  }
}

function openPhoto(button) {
  const image = button.querySelector("img");
  photoTrigger = button;
  profileScrollTop = profile.scrollTop;
  fullPhoto.alt = image.alt;
  fullPhoto.src = image.currentSrc || image.src;
  photoViewer.showModal();
}

function closePhoto(restoreFocus = true) {
  if (!photoViewer.open) return;
  photoViewer.close();
  if (restoreFocus && profile.open && photoTrigger?.isConnected) {
    photoTrigger.focus({ preventScroll: true });
    profile.scrollTop = profileScrollTop;
  }
  photoTrigger = null;
  fullPhoto.removeAttribute("src");
  fullPhoto.alt = "";
}

function closeProfile() {
  if (previousLocation !== null) {
    history.back();
  } else {
    history.replaceState(null, "", "#ranking");
    syncHash();
    $("ranking").scrollIntoView();
  }
}

async function start() {
  const sets = await Promise.all(batches.map(async name => {
    const response = await fetch(`data/${name}.json?v=9`);
    if (!response.ok) throw new Error("无法载入榜单数据");
    return response.json();
  }));
  people = rankPeople(sets.flat());
  const referenceItems = people.reduce((sum,person) => sum + person.referenceCount,0);
  $("issue-summary").textContent = `${people.length} 位人物共 ${people.length * dimensions.length} 个分项，其中 ${referenceItems} 项因个人依据不足而采用本期参考值。点击人物可查看每项的依据。`;
  $("criteria").innerHTML = dimensions.map(d => `<div class="criterion"><dt>${h(d.label)}</dt><dd>${d.weight}<span>%</span></dd></div>`).join("");
  for (const [select, key] of [[market,"market"], [field,"field"]]) {
    const values = [...new Set(people.map(p => p[key]))].sort((a,b) => a.localeCompare(b,"zh-CN"));
    for (const value of values) select.add(new Option(value, value));
    select.addEventListener("change", filterChanged);
  }
  status.addEventListener("change", filterChanged);
  chooseCovers();
  renderResults();
  search.addEventListener("input", filterChanged);
  $("grid-view").onclick = () => setView("grid");
  $("list-view").onclick = () => setView("list");
  document.addEventListener("click", event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href^="#star/"]');
    if (link) { previousLocation = location.href; profileTrigger = link; }
  });
  $("close").onclick = closeProfile;
  photoViewer.addEventListener("click", () => closePhoto());
  photoViewer.addEventListener("cancel", event => {
    event.preventDefault();
    closePhoto();
  });
  profile.addEventListener("cancel", event => { event.preventDefault(); closeProfile(); });
  profile.addEventListener("click", event => {
    const photo = event.target.closest(".detail-img");
    if (photo) { openPhoto(photo); return; }
    if (event.target !== profile) return;
    const r = profile.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeProfile();
  });
  profile.addEventListener("close", () => { closePhoto(false); previousLocation = null; profileTrigger?.focus({ preventScroll: true }); });
  window.addEventListener("pagehide", () => closePhoto(false));
  window.addEventListener("hashchange", syncHash);
  syncHash();
}

start().catch(() => {
  $("count").textContent = "载入失败";
  $("results").innerHTML = '<p class="empty">暂时无法载入。请刷新页面，或查看<a href="https://github.com/gnailegoac/asian-star-form-index/blob/main/RANKING.md">完整文字榜单</a>。</p>';
});
