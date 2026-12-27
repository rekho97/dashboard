"use strict";

/* لاگ کارکرد خدمت، گزارش ماهانه شمسی و کسری مطالعه هفتگی. بعد از planner.js اجرا می‌شود. */

const WORK_STATUS = {
  present: "حاضر", leave: "مرخصی روزانه", sick: "استعلاجی",
  mission: "مأموریت", holiday: "تعطیل رسمی", absent: "غیبت"
};

let workMonth = null; // { year, month } شمسی
let workMonthManual = false; // اگر کاربر در این نشست ماه را دستی عوض نکرده، بعد از نیمه‌شب به ماه جاری برگرد

function syncWorkMonthToToday() {
  if (workMonthManual) return;
  const t = toJalali(new Date());
  workMonth = { year: t.year, month: t.month };
}

function keyToDate(key) {
  const p = key.split("-").map(Number);
  return new Date(p[0], p[1] - 1, p[2], 12);
}

function durationText(minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return faNum(m) + " دقیقه";
  return faNum(h) + " ساعت" + (m ? " و " + faNum(m) + " دقیقه" : "");
}

/* تأخیر و تعجیل فقط برای روز حاضر در روز کاری حساب می‌شود؛ مرخصی ساعتی از مجموع آن‌ها کم می‌شود */
function workFigures(key, entry) {
  const out = { late: 0, early: 0, short: 0, present: 0 };
  if (entry.status !== "present") return out;
  const s = state.settings;
  if (entry.inMin !== null && entry.outMin !== null) out.present = Math.max(0, entry.outMin - entry.inMin);
  if (!isDutyDay(keyToDate(key))) return out;
  if (entry.inMin !== null) out.late = Math.max(0, entry.inMin - s.dutyStart);
  if (entry.outMin !== null) out.early = Math.max(0, s.dutyEnd - entry.outMin);
  out.short = Math.max(0, out.late + out.early - entry.leaveMin);
  return out;
}

/* ---------- فرم ثبت کارکرد ---------- */
function workFormDate() {
  const read = function (part) { return Number(jalaliSelect("workDate", part).value); };
  return dateKey(fromJalali(read("year"), read("month"), read("day")));
}

function syncWorkFields() {
  const present = $("workStatus").value === "present";
  ["workIn", "workOut", "workLeave"].forEach(function (id) { $(id).disabled = !present; });
}

function loadWorkForm(key) {
  const entry = state.work[key];
  const s = state.settings;
  fillJalali("workDate", key);
  $("workStatus").value = entry ? entry.status : "present";
  $("workIn").value = minToTime(entry && entry.inMin !== null ? entry.inMin : s.dutyStart);
  $("workOut").value = minToTime(entry && entry.outMin !== null ? entry.outMin : s.dutyEnd);
  $("workLeave").value = entry ? entry.leaveMin : 0;
  $("workNote").value = entry ? entry.note : "";
  $("workSubmit").textContent = entry ? "ذخیره تغییر" : "ثبت";
  syncWorkFields();
}

function saveWork(key, entry, message) {
  const previous = state.work[key];
  if (entry) state.work[key] = entry;
  else delete state.work[key];
  save();
  renderWork();
  showToast(message, false, {
    label: "بازگرداندن",
    onClick: function () {
      if (previous) state.work[key] = previous;
      else delete state.work[key];
      save();
      renderWork();
    }
  });
}

function normalDay() {
  return { status: "present", inMin: state.settings.dutyStart, outMin: state.settings.dutyEnd, leaveMin: 0, note: "" };
}

/* ---------- گزارش ماه ---------- */
function monthDays(year, month) {
  const days = [];
  const date = fromJalali(year, month, 1);
  while (toJalali(date).month === month) {
    days.push(dateKey(date));
    date.setDate(date.getDate() + 1);
  }
  return days;
}

function kpiCard(label, value, sub) {
  const box = makeEl("div", "kpi");
  box.appendChild(makeEl("span", "kpi-label", label));
  box.appendChild(makeEl("strong", "kpi-value", value));
  if (sub) box.appendChild(makeEl("span", "kpi-sub", sub));
  return box;
}

function renderMonth() {
  const days = monthDays(workMonth.year, workMonth.month);
  const today = dateKey();
  const total = { present: 0, leave: 0, sick: 0, mission: 0, holiday: 0, absent: 0,
    lateDays: 0, late: 0, early: 0, hourly: 0, short: 0, minutes: 0, missing: 0 };
  const study = {}; // همه درس‌ها، از جمله سفارشی و حتی حذف‌شده‌ها
  const logged = [];

  days.forEach(function (key) {
    Object.keys(state.study[key] || {}).forEach(function (k) { study[k] = (study[k] || 0) + ((state.study[key] || {})[k] || 0); });
    const entry = state.work[key];
    if (!entry) {
      // روزهای پیش از شروع ثبت و روزهای آینده «ثبت‌نشده» حساب نمی‌شوند
      if (key <= today && key >= state.settings.trackStart && isDutyDay(keyToDate(key))) total.missing += 1;
      return;
    }
    const f = workFigures(key, entry);
    total[entry.status] += 1;
    total.late += f.late;
    total.lateDays += f.late ? 1 : 0;
    total.early += f.early;
    total.short += f.short;
    total.minutes += f.present;
    total.hourly += entry.status === "present" ? entry.leaveMin : 0;
    logged.push({ key: key, entry: entry, figures: f });
  });

  $("monthTitle").textContent = JALALI_MONTHS[workMonth.month - 1] + " " + toFaDigits(workMonth.year);

  const box = $("monthStats");
  box.innerHTML = "";
  box.appendChild(kpiCard("روز حاضر", faNum(total.present), "جمع حضور " + durationText(total.minutes)));
  box.appendChild(kpiCard("مرخصی روزانه", faNum(total.leave) + " روز", "ساعتی: " + durationText(total.hourly)));
  box.appendChild(kpiCard("تأخیر", durationText(total.late), faNum(total.lateDays) + " روز با تأخیر"));
  box.appendChild(kpiCard("کسر کار", durationText(total.short), "تأخیر + تعجیل منهای مرخصی ساعتی"));

  const extra = ["sick", "mission", "holiday", "absent"].filter(function (k) { return total[k]; })
    .map(function (k) { return WORK_STATUS[k] + ": " + faNum(total[k]); });
  if (total.early) extra.push("خروج زودتر: " + durationText(total.early));
  if (total.missing) extra.push("روز کاری ثبت‌نشده: " + faNum(total.missing));
  $("monthExtra").textContent = extra.join(" • ");
  let studyText = fillNames("مطالعه در این ماه — {main}: ") + hoursText(study.cfa || 0) +
    fillNames(" • {second}: ") + hoursText(study.phd || 0) + " • آزاد: " + hoursText(study.free || 0);
  Object.keys(study).filter(function (k) {
    return ["cfa", "phd", "free"].indexOf(k) === -1 && study[k] > 0;
  }).sort().forEach(function (k) {
    studyText += " • " + (STUDY_SUBJECTS[k] || k) + ": " + hoursText(study[k]);
  });
  $("monthStudy").textContent = studyText;

  const list = $("workList");
  list.innerHTML = "";
  if (!logged.length) list.appendChild(makeEl("li", "empty-state", "برای این ماه چیزی ثبت نشده است."));
  logged.reverse().forEach(function (item) {
    const li = makeEl("li");
    const row = makeEl("button", "plan-row");
    row.type = "button";
    row.appendChild(makeEl("span", "plan-time", faDate(keyToDate(item.key))));
    const parts = [];
    if (item.entry.status === "present" && item.entry.inMin !== null && item.entry.outMin !== null) {
      parts.push(fmtTime(item.entry.inMin / 60) + " تا " + fmtTime(item.entry.outMin / 60));
    }
    if (item.figures.late) parts.push("تأخیر " + durationText(item.figures.late));
    if (item.figures.early) parts.push("خروج زودتر " + durationText(item.figures.early));
    if (item.entry.leaveMin && item.entry.status === "present") parts.push("مرخصی ساعتی " + durationText(item.entry.leaveMin));
    if (item.entry.note) parts.push(item.entry.note);
    row.appendChild(makeEl("span", "plan-title", parts.join(" • ")));
    row.appendChild(makeEl("span", "tag", WORK_STATUS[item.entry.status]));
    row.addEventListener("click", function () {
      loadWorkForm(item.key);
      $("workForm").scrollIntoView({ behavior: "smooth", block: "center" });
    });
    li.appendChild(row);
    list.appendChild(li);
  });
}

function renderTodayAttendance() {
  const key = dateKey();
  const entry = state.work[key];
  $("attendanceBox").hidden = !isDutyDay();
  $("attendanceState").textContent = entry
    ? "کارکرد امروز: " + WORK_STATUS[entry.status] + (workFigures(key, entry).late ? " (با تأخیر)" : "")
    : "کارکرد امروز ثبت نشده";
  $("attendanceNormal").hidden = !!entry;
}

function renderService() {
  const s = state.settings;
  const days = s.dutyUntil ? Math.ceil((keyToDate(s.dutyUntil) - new Date()) / 86400000) : null;
  const used = Object.keys(state.work).filter(function (k) { return state.work[k].status === "leave"; }).length;
  let text = days === null ? "" : fillNames(days > 0 ? "تا پایان {work} " + faNum(days) + " روز • " : "دوره {work} تمام شده است • ");
  text += "مرخصی روزانه ثبت‌شده: " + faNum(used) + " روز";
  if (s.leaveQuota) text += " • مانده از سهمیه: " + faNum(s.leaveQuota - used) + " روز";
  $("serviceSummary").textContent = text;
}

function renderWork() {
  renderService();
  renderMonth();
  renderTodayAttendance();
}

/* ---------- کسری مطالعه ---------- */
function weekMinutes(subject, weekKey) {
  const date = keyToDate(weekKey);
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    sum += (state.study[dateKey(date)] || {})[subject] || 0;
    date.setDate(date.getDate() + 1);
  }
  return sum;
}

/* هفته‌های تمام‌شده از شروع ثبت؛ اضافه‌کاری هر هفته بدهی قبلی را کم می‌کند ولی ذخیره نمی‌شود */
function studyLedger(subject, targetHours) {
  const target = targetHours * 60;
  const current = saturdayKey();
  const rows = [];
  let debt = 0;
  const date = keyToDate(saturdayKey(keyToDate(state.settings.trackStart)));
  // هفته‌ای که ثبت از وسط آن شروع شده کسری حساب نمی‌شود
  if (dateKey(date) < state.settings.trackStart) date.setDate(date.getDate() + 7);
  while (dateKey(date) < current) {
    const key = dateKey(date);
    const done = weekMinutes(subject, key);
    debt = Math.max(0, debt + target - done);
    rows.push({ key: key, done: done, short: Math.max(0, target - done) });
    date.setDate(date.getDate() + 7);
  }
  const extraNow = Math.max(0, weekMinutes(subject, current) - target);
  return { rows: rows, debt: Math.max(0, debt - extraNow) };
}

function renderDebt() {
  const box = $("debtBox");
  box.innerHTML = "";
  [["phd", state.settings.phdWeeklyHours], ["cfa", state.settings.cfaWeeklyHours]]
    .filter(function (p) { return p[0] !== "phd" || state.settings.show.second; }).forEach(function (pair) {
    const subject = pair[0];
    const ledger = studyLedger(subject, pair[1]);
    const block = makeEl("div", "debt");
    const head = makeEl("div", "row wrap");
    head.appendChild(makeEl("strong", "", STUDY_SUBJECTS[subject] + " — هدف هفته‌ای " + faNum(pair[1]) + " ساعت"));
    head.appendChild(makeEl("span", "spacer"));
    head.appendChild(makeEl("span", "tag" + (ledger.debt ? " owed" : ""),
      ledger.debt ? "عقب‌ماندگی: " + durationText(ledger.debt) : "عقب‌ماندگی ندارید"));
    if (ledger.debt) {
      head.appendChild(smallButton("برنامه جبران", function () {
        const title = "جبران " + STUDY_SUBJECTS[subject];
        if (state.backlog.some(function (x) { return x.title === title; })) {
          showToast("یک نوبت جبران هنوز در «منتظر زمان» است؛ اول برایش وقت بگذار.", true);
          return;
        }
        const minutes = Math.min(120, Math.round(ledger.debt));
        state.backlog.push({ id: newId("b"), title: "جبران " + STUDY_SUBJECTS[subject], type: subject, desc: "", minutes: minutes, from: dateKey() });
        save();
        renderPlanner();
        showToast("یک نوبت جبران " + durationText(minutes) + " به «منتظر زمان» در تب برنامه رفت");
      }));
    }
    block.appendChild(head);
    if (ledger.rows.length) {
      const list = makeEl("ul", "debt-weeks");
      ledger.rows.slice(-8).reverse().forEach(function (row) {
        const li = makeEl("li");
        li.appendChild(makeEl("span", "", "هفته " + faShortDate(row.key)));
        li.appendChild(makeEl("span", "", durationText(row.done)));
        li.appendChild(makeEl("span", row.short ? "owed-text" : "ok-text", row.short ? "کسری " + durationText(row.short) : "کامل"));
        list.appendChild(li);
      });
      block.appendChild(list);
    } else {
      block.appendChild(makeEl("p", "hint", "کسری از اولین هفته کامل حساب می‌شود و بعد از تمام شدنش اینجا می‌آید."));
    }
    box.appendChild(block);
  });
}

/* فهرست ۳۰ روز اخیر برای ثبت مطالعه جامانده */
function fillStudyDays() {
  const select = $("studyDay");
  const keep = select.value;
  select.innerHTML = "";
  for (let i = 0; i < 30; i++) {
    const date = localDateOffset(i);
    select.appendChild(new Option(i === 0 ? "امروز" : i === 1 ? "دیروز" : faDate(date), dateKey(date)));
  }
  if (keep) select.value = keep;
  if (select.selectedIndex < 0) select.selectedIndex = 0;
}

/* ---------- رویدادها ---------- */
$("workStatus").addEventListener("change", syncWorkFields);
$("workDate").addEventListener("change", function () { loadWorkForm(workFormDate()); });
$("workForm").addEventListener("submit", function (event) {
  event.preventDefault();
  const key = workFormDate();
  const status = $("workStatus").value;
  const present = status === "present";
  const inMin = present && $("workIn").value ? timeToMin($("workIn").value) : null;
  const outMin = present && $("workOut").value ? timeToMin($("workOut").value) : null;
  if (inMin !== null && outMin !== null && outMin <= inMin) {
    showToast("ساعت خروج باید بعد از ورود باشد.", true);
    return;
  }
  const t = toJalali(keyToDate(key));
  workMonth = { year: t.year, month: t.month };
  workMonthManual = true;
  saveWork(key, {
    status: status, inMin: inMin, outMin: outMin,
    leaveMin: present ? Math.max(0, Math.min(1440, Math.round(Number($("workLeave").value) || 0))) : 0,
    note: $("workNote").value.trim().slice(0, 200)
  }, "کارکرد " + faDate(keyToDate(key)) + " ثبت شد");
  loadWorkForm(key);
});
$("workDelete").addEventListener("click", function () {
  const key = workFormDate();
  if (!state.work[key]) {
    showToast("برای این روز چیزی ثبت نشده است.", true);
    return;
  }
  saveWork(key, null, "ثبت این روز حذف شد");
  loadWorkForm(key);
});
document.querySelectorAll("[data-month]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    workMonthManual = true;
    let month = workMonth.month + Number(btn.getAttribute("data-month"));
    let year = workMonth.year;
    if (month < 1) { month = 12; year -= 1; }
    if (month > 12) { month = 1; year += 1; }
    workMonth = { year: year, month: month };
    renderMonth();
  });
});
$("attendanceNormal").addEventListener("click", function () {
  saveWork(dateKey(), normalDay(), "حضور عادی امروز ثبت شد");
});
$("attendanceOther").addEventListener("click", function () {
  loadWorkForm(dateKey());
  history.replaceState(null, "", "#work");
  showView("work");
  window.scrollTo({ top: 0, behavior: "instant" });
});
$("leaveQuota").addEventListener("change", function () {
  state.settings.leaveQuota = Math.max(0, Math.round(Number($("leaveQuota").value) || 0));
  save();
  renderService();
});
$("dutyUntil").addEventListener("change", function () {
  const read = function (part) { return Number(jalaliSelect("dutyUntil", part).value); };
  state.settings.dutyUntil = dateKey(fromJalali(read("year"), read("month"), read("day")));
  save();
  fillJalali("dutyUntil", state.settings.dutyUntil || dateKey());
  renderSchedule();
  renderWork();
});
$("dutyUntilClear").addEventListener("click", function () {
  state.settings.dutyUntil = "";
  save();
  fillJalali("dutyUntil", dateKey());
  renderSchedule();
  renderWork();
  showToast("تاریخ پایان برداشته شد");
});
["dutyStart", "dutyEnd"].forEach(function (key) {
  $(key).addEventListener("change", function () {
    const value = timeToMin($(key).value);
    const start = key === "dutyStart" ? value : state.settings.dutyStart;
    const end = key === "dutyEnd" ? value : state.settings.dutyEnd;
    if (end > start) {
      state.settings[key] = value;
      save();
      renderWork();
    }
    $(key).value = minToTime(state.settings[key]);
  });
});

function renderLogs() {
  if (!state.settings.trackStart) {
    state.settings.trackStart = dateKey();
    save();
  }
  const t = toJalali(new Date());
  if (!workMonth) workMonth = { year: t.year, month: t.month };
  $("dutyStart").value = minToTime(state.settings.dutyStart);
  $("dutyEnd").value = minToTime(state.settings.dutyEnd);
  $("phdWeeklyHours").value = state.settings.phdWeeklyHours;
  $("leaveQuota").value = state.settings.leaveQuota || "";
  fillJalali("dutyUntil", state.settings.dutyUntil || dateKey());
  fillStudyDays();
  loadWorkForm(dateKey());
  renderWork();
  renderDebt();
}

renderLogs();
