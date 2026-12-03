import { batches, dimensions, issueSummary, measurementText, photoTitle, rankPeople, ratioRules, sampleScope, scoreBasis } from "./scoring.mjs?v=3";

const $ = id => document.getElementById(id);
const profile = $("profile");
const search = $("search");
const market = $("market");
const field = $("field");
const status = $("rank-status");
const pageSize = 12;
let people = [];
let layout = "grid";
let shown = pageSize;
let previousLocation = null;
let profileTrigger = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
const h = escapeHtml;
const rankText = person => person.rank === null ? "—" : String(person.rank).padStart(2, "0");
const scoreText = person => person.score === null ? "待补资料" : person.score.toFixed(1);
const completedCount = person => Object.values(person.breakdown).filter(d => d.points !== null).length;
const entryStatus = person => person.rank === null ? "已评 " + completedCount(person) + "/7" : scoreText(person);
const rankLabel = person => person.rank === null ? "未排名" : "No. " + rankText(person);
const photoUrl = photo => h(photo.src) + "?v=3";
const coverage = photo => dimensions.filter(d => Number.isInteger(photo[d.key])).length;
const previewPhoto = photos => photos.reduce((best, photo) => coverage(photo) > coverage(best) ? photo : best);
const starHref = person => "#star/" + encodeURIComponent(person.id);
const searchKey = value => value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/[\s\p{P}]+/gu, "");

function external(href, label, title = "") {
  return `<a href="${h(href)}" target="_blank" rel="noopener noreferrer"${title ? ` title="${h(title)}"` : ""}>${h(label)}</a>`;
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
      <div class="cover-photo"><img fetchpriority="high" src="${photoUrl(photo)}" alt="${h(photo.caption)}"></div>
      <div class="cover-caption"><small>${rankLabel(person)}</small><b>${h(person.name)}</b></div>
    </a>`;
  }).join("");
}

function card(person) {
  return `<a class="star-card" href="${starHref(person)}" aria-label="${rankLabel(person)}，${h(person.name)}，${scoreText(person)}">
    <div class="card-photo"><img src="${photoUrl(previewPhoto(person.photos))}" alt="" loading="lazy" decoding="async"><span class="rank-label">${rankLabel(person)}</span></div>
    <div class="card-title"><b class="star-name">${h(person.name)}</b><span class="${person.score === null ? "unranked" : "score"}">${entryStatus(person)}</span></div>
    <div class="card-meta">${h(person.market)} · ${h(person.field)}</div></a>`;
}

function row(person) {
  return `<a class="star-row" href="${starHref(person)}">
    <span class="row-rank">${rankText(person)}</span><img class="row-thumb" src="${photoUrl(previewPhoto(person.photos))}" alt="" loading="lazy">
    <span class="row-name"><b class="star-name">${h(person.name)}</b><span class="latin">${h(person.latin)}</span></span>
    <span class="row-meta">${h(person.market)} · ${h(person.field)}</span><span class="${person.score === null ? "unranked" : "score"}">${entryStatus(person)}</span></a>`;
}

function renderResults(focusIndex = -1) {
  const term = searchKey(search.value);
  const filtered = people.filter(p =>
    (!market.value || market.value === p.market) && (!field.value || field.value === p.field) &&
    (!status.value || (status.value === "ranked") === (p.rank !== null)) &&
    (!term || [p.name, p.latin, p.id].some(name => searchKey(name).includes(term))));
  const list = layout === "list";
  const visible = list ? filtered : filtered.slice(0, shown);
  const pending = filtered.filter(p => p.rank === null).length;
  $("count").textContent = `显示 ${visible.length} / ${filtered.length} 位${pending ? " · " + pending + " 位待补资料" : ""}`;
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
  return `<figure>
    <a class="detail-img" href="${photoUrl(photo)}" target="_blank" rel="noopener" aria-label="查看${h(person.name)}照片 ${index + 1} 的完整图像"><img src="${photoUrl(photo)}" alt="${h(photo.caption)}"></a>
    <figcaption><span class="photo-index">PHOTO 0${index + 1}${photo.date ? " / " + h(photo.date) : ""}</span>
      <p class="observation">${h(photo.caption)}</p><p class="observation">${h(photo.formNote)}</p>
      <p class="photo-score">${dimensions.map(d => `${d.short} ${photo[d.key] === null ? "无法判断" : photo[d.key] + "/4"}`).join(" · ")}</p>
      <div class="credits">摄影 / ${author}<br>${credit} · ${license}${photo.kind ? "<br>" + h(photo.kind) : ""}${photo.edit ? "<br>" + h(photo.edit) : ""}</div>
    </figcaption></figure>`;
}

function publicData(person) {
  const rows = person.measurements.map(record => {
    const ratios = Object.entries(person.breakdown).filter(([,d]) => d.measured?.record === record)
      .map(([key,d]) => (d.measured.method === "bustWaistHip" ? "S 型按三围评估，" : dimensions.find(axis => axis.key === key).short + "采用 ") + d.measured.formula + "，记 " + d.measured.grade + "/4");
    const v = record.values;
    if (v.bust && v.underbust) ratios.push("胸围与下胸围差约 " + Number((v.bust - v.underbust).toFixed(2)) + " cm，作胸部量感参考");
    if (record.use?.includes("bustWaistHip") && person.breakdown.sCurve.measured?.record !== record) ratios.push("本条三围可作参照，S 型项已有直接轮廓证据");
    const use = ratios.length ? ratios.join("。") : "资料背景，单条记录未用于换算分数";
    return `<li><div><strong>${h(measurementText(record))}</strong></div><div class="data-meta">${h(record.date || "日期未载")} · ${h(record.type)} · ${external(record.source, record.label)}</div><p>${h(record.note)}</p><p>${h(use)}。</p></li>`;
  }).join("");
  const scan = person.contourScan;
  const scanRow = scan ? `<p>三维体扫 · ${h(scan.date)} · ${external(scan.source,scan.label)} · ${h(scan.note)}</p>` : "";
  const links = person.researchSources.map((url,i) => external(url, "查阅资料 " + (i + 1), new URL(url).hostname)).join(" · ");
  return `<section class="public-data"><h3>公开身体数据</h3>${scanRow}${rows ? '<ul>' + rows + '</ul>' : '<p>本期查阅范围内，尚无可核实的公开尺寸。</p>'}<details><summary>查阅来源（${person.researchSources.length}）</summary><p>${links}</p></details></section>`;
}

function openProfile(person) {
  $("profile-content").innerHTML = `<div class="profile-head"><div class="profile-info"><p class="eyebrow">${rankLabel(person)}${person.tied ? " · 并列" : ""}</p>
    <h2 id="profile-name">${h(person.name)}</h2><p class="latin">${h(person.latin)} · ${h(person.market)} · ${h(person.field)}${person.birthDate ? " · " + h(person.birthDate.slice(0,4)) + " 年生" : ""} · ${external(person.careerSource, "职业履历")}${person.bioSource === person.careerSource ? "" : " · " + external(person.bioSource, "人物资料")}</p>
    ${person.careerNote ? `<p class="latin">${h(person.careerNote)}</p>` : ""}
    </div><div class="profile-total"><b>${person.score === null ? "—" : scoreText(person)}</b><span>${person.score === null ? "资料不足，暂不排名" : "综合分 / 100"}</span></div></div>
    ${person.rank === null ? '<p class="pending-evidence">待补证据 · ' + dimensions.filter(d => person.breakdown[d.key].points === null).map(d => h(d.label)).join("、") + '</p>' : ''}
    <div class="breakdown">${dimensions.map(d => {
      const detail = person.breakdown[d.key];
      const { points, measured } = detail;
      return `<div><span>${d.label}</span><b>${points === null ? "无法判断" : points.toFixed(1) + " / " + d.weight}</b><small>${h(scoreBasis(detail))}${measured ? " · " + external(measured.record.source,"数值出处") : ""}${points === null ? "" : "，按 " + d.weight + " ÷ 4 加权"}</small></div>`;
    }).join("")}</div>
    ${publicData(person)}
    <h3 class="photo-heading">三张实拍与逐图评分</h3><div class="photo-grid">${person.photos.map((p,i) => photoEvidence(p,i,person)).join("")}</div>
    <p class="profile-note">公开尺寸与实拍均标出已知日期。本期评分反映这些资料所覆盖的时期。照片分项中的“无法判断”留空，七项齐全时计算总分。</p>`;
  if (!profile.open) profile.showModal();
  profile.scrollTop = 0;
  $("close").focus({ preventScroll: true });
  document.title = `${person.name} · ${person.rank === null ? "资料待补" : "第 " + person.rank + " 名"} · 姿态志`;
}

function syncHash() {
  const person = people.find(p => starHref(p) === location.hash);
  if (person) { openProfile(person); return; }
  if (profile.open) profile.close();
  document.title = "明星身材排行榜 · 姿态志";
  if (location.hash.startsWith("#star/")) {
    history.replaceState(null, "", "#ranking");
    $("ranking").scrollIntoView();
  }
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
    const response = await fetch(`data/${name}.json?v=3`);
    if (!response.ok) throw new Error("无法载入榜单数据");
    return response.json();
  }));
  people = rankPeople(sets.flat());
  $("sample-scope").textContent = sampleScope(people);
  $("issue-summary").textContent = issueSummary(people);
  $("criteria").innerHTML = dimensions.map(d => `<div class="criterion"><b>${d.weight}<span>%</span></b><div><h3>${h(d.label)}</h3><p>${h(d.description)}</p></div></div>`).join("");
  $("ratio-rules").innerHTML = Object.values(ratioRules).map(r => `<li>${h(r.label)} · 满分区间 ${r.low}–${r.high}，每档间距 ${r.step}</li>`).join("");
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
  profile.addEventListener("cancel", event => { event.preventDefault(); closeProfile(); });
  profile.addEventListener("click", event => {
    if (event.target !== profile) return;
    const r = profile.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeProfile();
  });
  profile.addEventListener("close", () => { previousLocation = null; profileTrigger?.focus({ preventScroll: true }); });
  window.addEventListener("hashchange", syncHash);
  syncHash();
}

start().catch(() => {
  $("count").textContent = "载入失败";
  $("results").innerHTML = '<p class="empty">暂时无法载入。请刷新页面，或查看<a href="https://github.com/gnailegoac/asian-star-form-index/blob/main/RANKING.md">完整文字榜单</a>。</p>';
});
