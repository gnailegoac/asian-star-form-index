import { batches, dimensions, photoTitle, rankPeople, sampleScope } from "./scoring.mjs";

const $ = id => document.getElementById(id);
const profile = $("profile");
const search = $("search");
const market = $("market");
const field = $("field");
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
const rankText = person => String(person.rank).padStart(2, "0");
const scoreText = person => person.score.toFixed(1);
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
    const photo = person.photos[1];
    return `
    <a class="cover-tile" href="${starHref(person)}" aria-label="查看${h(person.name)}的三张选照">
      <div class="cover-photo"><img fetchpriority="high" src="${h(photo.src)}" alt="${h(photo.caption)}"></div>
      <div class="cover-caption"><small>No. ${rankText(person)}</small><b>${h(person.name)}</b></div>
    </a>`;
  }).join("");
}

function card(person) {
  return `<a class="star-card" href="${starHref(person)}" aria-label="第 ${person.rank} 名，${h(person.name)}，${scoreText(person)} 分">
    <div class="card-photo"><img src="${h(person.photos[0].src)}" alt="" loading="lazy" decoding="async"><span class="rank-label">No. ${rankText(person)}</span></div>
    <div class="card-title"><b class="star-name">${h(person.name)}</b><span class="score">${scoreText(person)}</span></div>
    <div class="card-meta">${h(person.market)} · ${h(person.field)}</div></a>`;
}

function row(person) {
  return `<a class="star-row" href="${starHref(person)}">
    <span class="row-rank">${rankText(person)}</span><img class="row-thumb" src="${h(person.photos[0].src)}" alt="" loading="lazy">
    <span class="row-name"><b class="star-name">${h(person.name)}</b><span class="latin">${h(person.latin)}</span></span>
    <span class="row-meta">${h(person.market)} · ${h(person.field)}</span><span class="score">${scoreText(person)}</span></a>`;
}

function renderResults(focusIndex = -1) {
  const term = searchKey(search.value);
  const filtered = people.filter(p =>
    (!market.value || market.value === p.market) && (!field.value || field.value === p.field) &&
    (!term || [p.name, p.latin, p.id].some(name => searchKey(name).includes(term))));
  const list = layout === "list";
  const visible = list ? filtered : filtered.slice(0, shown);
  $("count").textContent = `显示 ${visible.length} / ${filtered.length} 位`;
  const results = $("results");
  results.className = visible.length ? (list ? "rank-list" : "gallery") : "";
  results.innerHTML = visible.length ? visible.map(list ? row : card).join("") :
    '<div class="empty"><p>没有符合条件的人物。</p><button class="action" id="reset" type="button">清除筛选</button></div>';
  if (!visible.length) $("reset").onclick = () => { search.value = market.value = field.value = ""; filterChanged(); search.focus(); };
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
    <a class="detail-img" href="${h(photo.src)}" target="_blank" rel="noopener" aria-label="查看${h(person.name)}照片 ${index + 1} 的完整图像"><img src="${h(photo.src)}" alt="${h(photo.caption)}"></a>
    <figcaption><span class="photo-index">PHOTO 0${index + 1}${photo.date ? " / " + h(photo.date) : ""}</span>
      <p class="observation">${h(photo.caption)}</p>
      <p class="photo-score">${dimensions.map(d => `${d.short} ${photo[d.key]}/4`).join(" · ")}</p>
      <div class="credits">摄影 / ${author}<br>${credit} · ${license}${photo.kind ? "<br>" + h(photo.kind) : ""}${photo.edit ? "<br>" + h(photo.edit) : ""}</div>
    </figcaption></figure>`;
}

function openProfile(person) {
  $("profile-content").innerHTML = `<div class="profile-head"><div class="profile-info"><p class="eyebrow">RANK ${rankText(person)}${person.tied ? " · 并列" : ""}</p>
    <h2 id="profile-name">${h(person.name)}</h2><p class="latin">${h(person.latin)} · ${h(person.market)} · ${h(person.field)}${person.birthDate ? " · " + h(person.birthDate.slice(0,4)) + " 年生" : ""} · ${external(person.bioSource, "人物资料")}</p>
    </div><div class="profile-total"><b>${scoreText(person)}</b><span>综合分 / 100</span></div></div>
    <div class="breakdown">${dimensions.map(d => `<div><span>${d.label}</span><b>${(person.totals[d.key] * d.weight / 12).toFixed(1)} / ${d.weight}</b></div>`).join("")}</div>
    <div class="photo-grid">${person.photos.map((p,i) => photoEvidence(p,i,person)).join("")}</div>
    <p class="profile-note">三项原始评分均为 0–4 分。分项及总分各自独立四舍五入。本站使用 JPEG 展示，缩放版图片沿用各自的原许可；点击“原始来源”可查看文件名与完整署名记录。</p>`;
  if (!profile.open) profile.showModal();
  profile.scrollTop = 0;
  $("close").focus({ preventScroll: true });
  document.title = `${person.name} · 第 ${person.rank} 名 · 姿态志`;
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
    const response = await fetch(`data/${name}.json`);
    if (!response.ok) throw new Error("无法载入榜单数据");
    return response.json();
  }));
  people = rankPeople(sets.flat());
  $("sample-scope").textContent = sampleScope(people);
  for (const [select, key] of [[market,"market"], [field,"field"]]) {
    const values = [...new Set(people.map(p => p[key]))].sort((a,b) => a.localeCompare(b,"zh-CN"));
    for (const value of values) select.add(new Option(value, value));
    select.addEventListener("change", filterChanged);
  }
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
