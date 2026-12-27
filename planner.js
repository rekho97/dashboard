"use strict";

/* رابط برنامه‌ریزی، ساعت مطالعه، وقت با نامزد و موضوعات گفتگو. بعد از app.js اجرا می‌شود. */

const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5]; // شنبه تا جمعه
const TALK_STATUS = { open: "مطرح نشده", talking: "در حال گفتگو", done: "به جمع‌بندی رسید" };
const SUGGESTED_TALKS = [
  "مسائل مالی و مدیریت خرج", "محل زندگی", "برنامه‌های شغلی", "ادامه تحصیل",
  "رابطه با خانواده‌ها", "زمان و شکل مراسم"
];

let planWeekOffset = 0;
let planDayIndex = (new Date().getDay() + 1) % 7; // جایگاه در WEEK_ORDER
let planDayManual = false; // اگر کاربر در این نشست روز را دستی عوض نکرده، بعد از نیمه‌شب به امروز برگرد
let editingIndex = -1;
let editingBacklogId = "";
let blockDialogReturnFocus = null;

const $ = function (id) { return document.getElementById(id); };

function syncPlanDayToToday() {
  if (!planDayManual) planDayIndex = (new Date().getDay() + 1) % 7;
}

function planDate(position) {
  const p = saturdayKey().split("-").map(Number);
  return new Date(p[0], p[1] - 1, p[2] + planWeekOffset * 7 + position);
}

function faDate(date) {
  return new Intl.DateTimeFormat("fa-IR", { weekday: "long", day: "numeric", month: "long" }).format(date);
}

function minToTime(min) {
  return min >= 1440 ? "23:59" : pad2(Math.floor(min / 60)) + ":" + pad2(min % 60);
}

function timeToMin(value) {
  const m = /^(\d{2}):(\d{2})/.exec(value || "");
  if (!m) return NaN;
  const total = Number(m[1]) * 60 + Number(m[2]);
  return total === 1439 ? 1440 : total;
}

/* تغییر روی نسخه کپی انجام می‌شود تا الگو و تاریخ‌ها به هم گره نخورند */
function updateBlocks(date, repeatWeekly, mutate) {
  const copy = function (blocks) { return blocks.map(function (b) { return Object.assign({}, b); }); };
  const byStart = function (a, b) { return a.s - b.s; };
  const before = blocksFor(date);
  const list = copy(before);
  mutate(list);
  list.sort(byStart);
  const day = date.getDay();
  const key = dateKey(date);
  if (!repeatWeekly) {
    state.plan.overrides[key] = list;
    return;
  }
  if (!state.plan.overrides[key]) {
    state.plan.template[day] = list;
    return;
  }
  // این تاریخ برنامه مخصوص دارد: فقط همین تغییر به الگو می‌رود، نه بقیه تغییرهای یک‌روزه
  const sig = function (b) { return JSON.stringify([b.s, b.e, b.type, b.title, b.desc]); };
  const countBySig = function (blocks) {
    const counts = {};
    blocks.forEach(function (b) { const s = sig(b); counts[s] = (counts[s] || 0) + 1; });
    return counts;
  };
  const hadCounts = countBySig(before);
  const hasCounts = countBySig(list);
  const removedCounts = {};
  Object.keys(hadCounts).forEach(function (s) {
    const excess = hadCounts[s] - (hasCounts[s] || 0);
    if (excess > 0) removedCounts[s] = excess;
  });
  const addedCounts = {};
  Object.keys(hasCounts).forEach(function (s) {
    const excess = hasCounts[s] - (hadCounts[s] || 0);
    if (excess > 0) addedCounts[s] = excess;
  });
  const tpl = copy(state.plan.template[day] || []).filter(function (b) {
    const s = sig(b);
    if (removedCounts[s] > 0) { removedCounts[s] -= 1; return false; }
    return true;
  });
  list.forEach(function (b) {
    const s = sig(b);
    if (addedCounts[s] > 0) { addedCounts[s] -= 1; tpl.push(Object.assign({}, b)); }
  });
  state.plan.template[day] = tpl.sort(byStart);
  state.plan.overrides[key] = list;
}

function snapshotPlan() {
  return JSON.stringify({ plan: state.plan, backlog: state.backlog });
}

function commitPlan(before, message) {
  save();
  renderSchedule();
  renderPlanner();
  renderCouplePanel();
  showToast(message, false, {
    label: "بازگرداندن",
    onClick: function () {
      const old = JSON.parse(before);
      state.plan = old.plan;
      state.backlog = old.backlog;
      save();
      renderSchedule();
      renderPlanner();
      renderCouplePanel();
    }
  });
}

function toBacklog(b, date) {
  state.backlog.push({
    id: newId("b"), title: b.title, type: b.type, desc: b.desc,
    minutes: b.e - b.s, from: dateKey(date)
  });
}

function smallButton(label, onClick, ariaLabel) {
  const btn = makeEl("button", "task-delete neutral", label);
  btn.type = "button";
  if (ariaLabel) btn.setAttribute("aria-label", ariaLabel);
  btn.addEventListener("click", onClick);
  return btn;
}

/* ---------- ویرایشگر هفته ---------- */
function resetBlockForm() {
  editingIndex = -1;
  editingBacklogId = "";
  $("blockForm").reset();
  $("blockError").hidden = true;
  $("blockSubmit").textContent = "افزودن بلوک";
  $("blockDialogTitle").textContent = "بلوک تازه";
  $("blockLater").hidden = true;
  $("blockDelete").hidden = true;
  if ($("blockDialog").open) $("blockDialog").close();
  if (blockDialogReturnFocus && document.contains(blockDialogReturnFocus)) {
    blockDialogReturnFocus.focus({ preventScroll: true });
  }
  blockDialogReturnFocus = null;
}

function openBlockDialog(b) {
  if (!blockDialogReturnFocus) blockDialogReturnFocus = document.activeElement;
  if (!b) $("blockType").value = "other";
  if (b) {
    $("blockTitle").value = b.title;
    if (b.s !== undefined) {
      $("blockStart").value = minToTime(b.s);
      $("blockEnd").value = minToTime(b.e);
    }
    $("blockType").value = b.type;
    $("blockDesc").value = b.desc;
  }
  $("blockDialog").showModal();
  window.setTimeout(function () { $("blockTitle").focus(); }, 0);
}

$("blockDialog").addEventListener("cancel", function () {
  resetBlockForm();
});

/* حذف یا کنار گذاشتن بلوکی که در پنجره باز است */
function removeEditing(later) {
  const date = planDate(planDayIndex);
  const index = editingIndex;
  const b = blocksFor(date)[index];
  if (!b) return;
  const before = snapshotPlan();
  if (later) toBacklog(b, date);
  updateBlocks(date, $("planRepeat").checked, function (l) { l.splice(index, 1); });
  resetBlockForm();
  commitPlan(before, later ? "به «منتظر زمان» رفت" : "بلوک حذف شد");
}

function renderPlanner() {
  const tabs = $("planDays");
  tabs.innerHTML = "";
  WEEK_ORDER.forEach(function (dow, position) {
    const date = planDate(position);
    const chip = makeEl("button", "chip" + (position === planDayIndex ? " active" : ""),
      new Intl.DateTimeFormat("fa-IR", { weekday: "long" }).format(date));
    chip.type = "button";
    chip.setAttribute("aria-pressed", position === planDayIndex ? "true" : "false");
    if (state.plan.overrides[dateKey(date)]) chip.textContent += " •";
    chip.addEventListener("click", function () {
      planDayIndex = position;
      planDayManual = true;
      resetBlockForm();
      renderPlanner();
    });
    tabs.appendChild(chip);
  });

  const date = planDate(planDayIndex);
  const hasOverride = !!state.plan.overrides[dateKey(date)];
  $("planDayTitle").textContent = faDate(date) + (hasOverride ? " — برنامه مخصوص همین تاریخ" : " — طبق الگوی هفتگی");
  $("planRevert").hidden = !hasOverride;

  const copyBox = $("copyDays");
  copyBox.innerHTML = "";
  WEEK_ORDER.forEach(function (dow) {
    if (dow === date.getDay()) return;
    const label = makeEl("label", "check-line");
    const input = makeEl("input");
    input.type = "checkbox";
    input.value = dow;
    label.appendChild(input);
    label.appendChild(document.createTextNode(" " + WEEKDAY_LONG[dow]));
    copyBox.appendChild(label);
  });

  const list = $("planList");
  list.innerHTML = "";
  const blocks = blocksFor(date);
  if (!blocks.length) list.appendChild(makeEl("li", "empty-state", "این روز هنوز بلوکی ندارد."));
  blocks.forEach(function (b, index) {
    const li = makeEl("li");
    li.setAttribute("data-type", b.type);
    const row = makeEl("button", "plan-row");
    row.type = "button";
    row.appendChild(makeEl("span", "plan-time", fmtTime(b.s / 60) + " تا " + fmtTime(b.e / 60)));
    row.appendChild(makeEl("span", "plan-title", b.title));
    if (blocks.some(function (o, i) { return i !== index && o.s < b.e && b.s < o.e; })) {
      row.appendChild(makeEl("span", "badge redline", "تداخل"));
    }
    row.appendChild(makeEl("span", "tag", BLOCK_TYPES[b.type] || BLOCK_TYPES.other));
    row.addEventListener("click", function () {
      resetBlockForm();
      editingIndex = index;
      $("blockDialogTitle").textContent = "ویرایش بلوک";
      $("blockSubmit").textContent = "ذخیره تغییر";
      $("blockLater").hidden = false;
      $("blockDelete").hidden = false;
      openBlockDialog(b);
    });
    li.appendChild(row);
    list.appendChild(li);
  });

  const backlog = $("backlogList");
  backlog.innerHTML = "";
  $("backlogBox").hidden = !state.backlog.length;
  state.backlog.forEach(function (item) {
    const li = makeEl("li");
    li.appendChild(makeEl("span", "text", item.title + (item.minutes ? " — " + faNum(item.minutes) + " دقیقه" : "")));
    const meta = makeEl("span", "meta");
    meta.appendChild(smallButton("زمان بده", function () {
      resetBlockForm();
      editingBacklogId = item.id;
      $("planRepeat").checked = false;
      $("blockDialogTitle").textContent = faDate(date);
      $("blockSubmit").textContent = "گذاشتن در این روز";
      openBlockDialog({ title: item.title, type: item.type, desc: item.desc });
    }));
    meta.appendChild(smallButton("حذف", function () {
      const before = snapshotPlan();
      state.backlog = state.backlog.filter(function (x) { return x.id !== item.id; });
      resetBlockForm();
      commitPlan(before, "حذف شد");
    }));
    li.appendChild(meta);
    backlog.appendChild(li);
  });
}

$("blockForm").addEventListener("submit", function (event) {
  event.preventDefault();
  const next = normalizeBlock({
    s: timeToMin($("blockStart").value), e: timeToMin($("blockEnd").value),
    title: $("blockTitle").value, type: $("blockType").value, desc: $("blockDesc").value
  });
  if (!next) {
    $("blockError").hidden = false;
    return;
  }
  const before = snapshotPlan();
  const index = editingIndex;
  if (editingBacklogId) {
    state.backlog = state.backlog.filter(function (x) { return x.id !== editingBacklogId; });
  }
  updateBlocks(planDate(planDayIndex), $("planRepeat").checked, function (l) {
    if (index >= 0) l[index] = next;
    else l.push(next);
  });
  resetBlockForm();
  commitPlan(before, "برنامه ذخیره شد");
});

$("copyDayBtn").addEventListener("click", function () {
  const chosen = Array.prototype.map.call($("copyDays").querySelectorAll("input:checked"), function (i) { return Number(i.value); });
  if (!chosen.length) {
    showToast("اول روزهای مقصد را انتخاب کن.", true);
    return;
  }
  const source = blocksFor(planDate(planDayIndex));
  const before = snapshotPlan();
  chosen.forEach(function (dow) {
    state.plan.template[dow] = source.map(function (b) { return Object.assign({}, b); });
    const pos = WEEK_ORDER.indexOf(dow);
    if (pos >= 0) delete state.plan.overrides[dateKey(planDate(pos))];
  });
  commitPlan(before, "به " + faNum(chosen.length) + " روز کپی شد");
});
$("blockCancel").addEventListener("click", resetBlockForm);
$("blockStart").addEventListener("change", function () {
  const item = state.backlog.find(function (x) { return x.id === editingBacklogId; });
  const start = timeToMin($("blockStart").value);
  if (item && item.minutes && !$("blockEnd").value && start >= 0) {
    $("blockEnd").value = minToTime(Math.min(1440, start + item.minutes));
  }
});
$("addBlockBtn").addEventListener("click", function () {
  resetBlockForm();
  openBlockDialog();
});
$("blockLater").addEventListener("click", function () { removeEditing(true); });
$("blockDelete").addEventListener("click", function () { removeEditing(false); });
$("planRevert").addEventListener("click", function () {
  const before = snapshotPlan();
  delete state.plan.overrides[dateKey(planDate(planDayIndex))];
  resetBlockForm();
  commitPlan(before, "این روز به الگوی هفتگی برگشت");
});
document.querySelectorAll("[data-week]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    planWeekOffset = Number(btn.getAttribute("data-week"));
    document.querySelectorAll("[data-week]").forEach(function (b) {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    });
    resetBlockForm();
    renderPlanner();
  });
});
function fillBlockTypes() {
  const select = $("blockType");
  const value = select.value;
  select.innerHTML = "";
  Object.keys(BLOCK_TYPES).forEach(function (key) {
    select.appendChild(new Option(BLOCK_TYPES[key], key));
  });
  if (value) select.value = value;
}
fillBlockTypes();

/* ---------- نامزدم وقت دارد ---------- */
function renderCouplePanel() {
  const select = $("coupleBlock");
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  select.innerHTML = "";
  const order = { rest: 0, other: 1, family: 2, free: 3, phd: 4, cfa: 5, sport: 6 };
  blocksFor(now).map(function (b, index) { return [b, index]; })
    .sort(function (x, y) {
      const rank = function (p) { return order[p[0].type] === undefined ? 1 : order[p[0].type]; };
      return rank(x) - rank(y);
    })
    .forEach(function (pair) {
    const b = pair[0];
    const index = pair[1];
    if (b.e <= nowMin || ["fiancee", "duty", "commute", "sleep"].indexOf(b.type) !== -1) return;
    select.appendChild(new Option(fmtTime(b.s / 60) + " تا " + fmtTime(b.e / 60) + " — " + b.title, String(index)));
  });
  $("coupleConfirm").disabled = !select.options.length;
  if (!select.options.length) select.appendChild(new Option("امروز بلوک قابل جابه‌جایی باقی نمانده", ""));
}

$("coupleBtn").addEventListener("click", function () {
  const panel = $("couplePanel");
  panel.hidden = !panel.hidden;
  $("coupleBtn").setAttribute("aria-expanded", panel.hidden ? "false" : "true");
  if (!panel.hidden) renderCouplePanel();
});

$("coupleConfirm").addEventListener("click", function () {
  if (!$("coupleBlock").value) return;
  const index = Number($("coupleBlock").value);
  const today = new Date();
  const old = blocksFor(today)[index];
  if (!old) return;
  if (old.type === "sport" && !window.confirm("ورزش خط قرمز است. این بلوک آزاد شود و به «منتظر زمان» برود؟")) return;
  const before = snapshotPlan();
  // استراحت چیزی نیست که بعداً جبرانش کنیم؛ بقیه به فهرست منتظر زمان می‌روند
  if (old.type !== "rest") toBacklog(old, today);
  updateBlocks(today, false, function (l) {
    l[index] = { s: old.s, e: old.e, type: "fiancee", title: fillNames("وقت با {partner}"), desc: "" };
  });
  $("couplePanel").hidden = true;
  $("coupleBtn").setAttribute("aria-expanded", "false");
  commitPlan(before, old.type === "rest" ? fillNames("این بلوک برای وقت با {partner} شد") : "انجام شد؛ «" + old.title + "» منتظر زمان تازه است");
});

/* ---------- ساعت مطالعه ---------- */
function studyMinutes(subject, fromKey) {
  return Object.keys(state.study).reduce(function (sum, day) {
    return !fromKey || day >= fromKey ? sum + (state.study[day][subject] || 0) : sum;
  }, 0);
}

function hoursText(minutes) {
  return toFaDigits(String(Math.round(minutes / 6) / 10)).replace(".", "٫") + " ساعت";
}

function renderStudy() {
  const box = $("studyStats");
  const weekStart = saturdayKey();
  const s = state.settings;
  box.innerHTML = "";
  [
    [fillNames("{main} این هفته"), studyMinutes("cfa", weekStart), s.cfaWeeklyHours],
    [fillNames("{main} از ابتدا"), studyMinutes("cfa"), s.cfaTotalHours],
    [fillNames("{second} این هفته"), studyMinutes("phd", weekStart), 0]
  ].slice(0, s.show.second ? 3 : 2).concat(Object.keys(STUDY_SUBJECTS).slice(2).map(function (k) {
    return [STUDY_SUBJECTS[k] + " این هفته", studyMinutes(k, weekStart), 0];
  })).forEach(function (row) {
    const card = makeEl("div", "kpi");
    card.appendChild(makeEl("span", "kpi-label", row[0]));
    card.appendChild(makeEl("strong", "kpi-value", hoursText(row[1])));
    if (row[2]) {
      card.appendChild(makeEl("span", "kpi-sub", "از " + faNum(row[2]) + " ساعت"));
      const bar = makeEl("div", "report-bar");
      const fill = makeEl("div", "report-fill high");
      fill.style.width = Math.min(100, (row[1] / 60 / row[2]) * 100) + "%";
      bar.appendChild(fill);
      card.appendChild(bar);
    }
    box.appendChild(card);
  });

  const parts = s.examCfa.split("-").map(Number);
  const weeks = (new Date(parts[0], parts[1] - 1, parts[2]) - new Date()) / (7 * 86400000);
  const left = s.cfaTotalHours - studyMinutes("cfa") / 60;
  if (typeof renderDebt === "function") renderDebt();
  $("cfaPace").textContent = weeks > 0 && left > 0
    ? "برای رسیدن به " + faNum(s.cfaTotalHours) + " ساعت تا آزمون، از حالا حدود " + faNum(Math.ceil(left / weeks)) + " ساعت در هفته لازم است."
    : "";
}

document.querySelectorAll("[data-study]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    addStudy($("studySubject").value, Number(btn.getAttribute("data-study")), keyToDate($("studyDay").value));
  });
});

/* ---------- موضوعات گفتگو ---------- */
function renderTalks() {
  const list = $("talkList");
  list.innerHTML = "";
  if (!state.talks.length) list.appendChild(makeEl("li", "empty-state", "هنوز موضوعی ثبت نشده است."));
  state.talks.forEach(function (talk) {
    const li = makeEl("li", "talk" + (talk.status === "done" ? " done" : ""));
    li.appendChild(makeEl("span", "text", talk.topic));
    const meta = makeEl("span", "meta");
    const select = makeEl("select");
    select.setAttribute("aria-label", "وضعیت " + talk.topic);
    Object.keys(TALK_STATUS).forEach(function (k) { select.appendChild(new Option(TALK_STATUS[k], k)); });
    select.value = talk.status;
    select.addEventListener("change", function () {
      talk.status = select.value;
      save();
      renderTalks();
    });
    meta.appendChild(select);
    meta.appendChild(smallButton("حذف", function () {
      if (!window.confirm("موضوع «" + talk.topic + "» حذف شود؟")) return;
      state.talks = state.talks.filter(function (t) { return t.id !== talk.id; });
      save();
      renderTalks();
    }));
    const note = makeEl("input", "talk-note");
    note.type = "text";
    note.value = talk.note;
    note.placeholder = "جمع‌بندی یا نکته‌ای که باید یادتان بماند";
    note.setAttribute("aria-label", "یادداشت " + talk.topic);
    note.addEventListener("input", function () {
      talk.note = note.value;
      save();
    });
    li.appendChild(meta);
    li.appendChild(note);
    list.appendChild(li);
  });
  $("talkSuggest").hidden = !!state.talks.length;
}

function addTalk(topic) {
  state.talks.push({ id: newId("t"), topic: topic, status: "open", note: "" });
}

$("talkForm").addEventListener("submit", function (event) {
  event.preventDefault();
  const topic = $("talkText").value.trim();
  if (!topic) return;
  addTalk(topic.slice(0, 120));
  $("talkText").value = "";
  save();
  renderTalks();
});
$("talkSuggest").addEventListener("click", function () {
  SUGGESTED_TALKS.forEach(addTalk);
  save();
  renderTalks();
});

/* ---------- تنظیمات ---------- */
function renderSettings() {
  ["cfaWeeklyHours", "cfaTotalHours"].forEach(function (key) {
    $(key).value = state.settings[key];
  });
  ["examCfa", "examPhd"].forEach(renderJalaliField);
  Object.keys(GENERIC_NAMES).forEach(function (key) {
    $("name-" + key).value = state.settings.names[key];
  });
  $("topicNames").value = state.settings.topics.map(function (t) { return t.name; }).join("\n");
}

function jalaliSelect(key, part) {
  return $(key).querySelector('[data-part="' + part + '"]');
}

function renderJalaliField(key) {
  fillJalali(key, state.settings[key]);
}

function fillJalali(key, isoDate) {
  const p = isoDate.split("-").map(Number);
  const value = toJalali(new Date(p[0], p[1] - 1, p[2], 12));
  const thisYear = toJalali(new Date()).year;
  const fill = function (part, items) {
    const select = jalaliSelect(key, part);
    select.innerHTML = "";
    items.forEach(function (item) { select.appendChild(new Option(item[1], item[0])); });
    select.value = value[part];
  };
  const range = function (from, to) {
    const out = [];
    for (let i = from; i <= to; i++) out.push([i, toFaDigits(i)]);
    return out;
  };
  fill("day", range(1, value.month <= 6 ? 31 : 30));
  fill("month", JALALI_MONTHS.map(function (name, i) { return [i + 1, name]; }));
  fill("year", range(Math.min(thisYear - 1, value.year), Math.max(thisYear + 5, value.year)));
}

["cfaWeeklyHours", "cfaTotalHours", "phdWeeklyHours"].forEach(function (key) {
  $(key).addEventListener("change", function () {
    const value = $(key).value;
    if (Number(value) > 0) {
      state.settings[key] = Number(value);
      save();
      renderHeader();
      renderStudy();
      if (typeof renderUpgrade === "function") renderUpgrade();
    }
    $(key).value = state.settings[key];
  });
});

["examCfa", "examPhd"].forEach(function (key) {
  $(key).addEventListener("change", function () {
    const read = function (part) { return Number(jalaliSelect(key, part).value); };
    const date = fromJalali(read("year"), read("month"), read("day"));
    if (date) {
      state.settings[key] = dateKey(date);
      save();
      renderHeader();
      renderStudy();
      if (typeof renderUpgrade === "function") renderUpgrade();
    }
    renderJalaliField(key);
  });
});

function namesChanged() {
  save();
  applyNames();
  renderHeader();
  renderSchedule();
  renderTasks();
  renderFloors();
  renderReport();
  renderExtras();
  if (typeof renderUpgrade === "function") renderUpgrade();
}

Object.keys(GENERIC_NAMES).forEach(function (key) {
  $("name-" + key).addEventListener("change", function () {
    state.settings.names[key] = cleanText($("name-" + key).value, 30) || GENERIC_NAMES[key];
    namesChanged();
  });
});

$("topicNames").addEventListener("change", function () {
  const old = state.settings.topics;
  const seen = [];
  const lines = [];
  $("topicNames").value.split("\n").forEach(function (line) {
    const name = cleanText(line, 80);
    if (name && lines.indexOf(name) === -1) lines.push(name);
  });
  const names = lines.slice(0, 60);
  const used = {};
  const matched = names.map(function (name) {
    const match = old.find(function (t) { return t.name === name; });
    if (match) used[match.id] = true;
    return match || null;
  });
  // اگر تعداد خط‌ها عوض نشده، خطِ تغییرکرده همان مبحث است و تیک‌هایش می‌ماند
  state.settings.topics = names.map(function (name, i) {
    if (matched[i]) return matched[i];
    const same = names.length === old.length && old[i] && !used[old[i].id];
    return { id: same ? old[i].id : newId("topic"), name: name };
  });
  namesChanged();
});

function renderExtras() {
  applyNames();
  fillBlockTypes();
  resetBlockForm();
  renderPlanner();
  renderStudy();
  renderTalks();
  renderSettings();
  if (typeof renderLogs === "function") renderLogs();
  if (typeof renderCustom === "function") renderCustom();
}

renderExtras();
