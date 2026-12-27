"use strict";

/* کارت «الان چه کنم»، مبحث‌های CFA و یادآوری پشتیبان. بعد از work.js اجرا می‌شود. */

const CFA_STEPS = [["read", "خواندم"], ["practice", "تمرین"], ["review", "مرور"]];
const LAST_EXPORT_KEY = "personal-os-last-export";

/* اول خواندن و تمرینِ هر مبحث به ترتیب؛ مرور بعد از تمام شدن همه */
function nextCfaStep() {
  const passes = [["read", "practice"], ["review"]];
  for (let p = 0; p < passes.length; p++) {
    const topics = state.settings.topics;
    for (let i = 0; i < topics.length; i++) {
      const done = state.cfaTopics[topics[i].id] || {};
      const step = passes[p].find(function (s) { return !done[s]; });
      if (step) return { name: topics[i].name, step: step };
    }
  }
  return null;
}

function renderNextStep() {
  const next = nextCfaStep();
  const verb = { read: "خواندن", practice: "حل تمرین", review: "مرور" };
  $("nextStepText").textContent = next ? verb[next.step] + " " + next.name
    : state.settings.topics.length ? "همه مبحث‌ها مرور شده‌اند" : fillNames("یک جلسه {main}");
  $("nextStepHours").textContent = fillNames("{main} این هفته: ") + hoursText(studyMinutes("cfa", saturdayKey())) +
    " از " + faNum(state.settings.cfaWeeklyHours) + " ساعت";
  const left = state.settings.cfaWeeklyHours * 60 - studyMinutes("cfa", saturdayKey());
  const days = 7 - (new Date().getDay() + 1) % 7; // امروز هم حساب است
  $("catchUp").textContent = left > 0
    ? "برای رسیدن به هدف: روزی حدود " + faNum(Math.ceil(left / days / 5) * 5) + " دقیقه تا آخر هفته"
    : "هدف این هفته کامل شد ✓";
}

/* چند گام در هفته لازم است تا مبحث‌ها پیش از آزمون تمام شوند */
function topicPace() {
  const topics = state.settings.topics;
  const left = topics.reduce(function (sum, topic) {
    const done = state.cfaTopics[topic.id] || {};
    return sum + CFA_STEPS.filter(function (s) { return !done[s[0]]; }).length;
  }, 0);
  const weeks = (keyToDate(state.settings.examCfa) - new Date()) / (7 * 86400000);
  if (!left || weeks <= 0) return "";
  const perWeek = Math.ceil(left / weeks * 10) / 10;
  return faNum(left) + " گام مانده؛ هفته‌ای حدود " + toFaDigits(String(perWeek)).replace(".", "٫") + " گام تا آزمون.";
}

function renderTopics() {
  $("topicPace").textContent = topicPace();
  const list = $("topicList");
  list.innerHTML = "";
  let count = 0;
  const topics = state.settings.topics;
  if (!topics.length) list.appendChild(makeEl("li", "empty-state", "مبحثی ثبت نشده؛ از «نام‌ها و مبحث‌ها» در همین تب اضافه کن."));
  topics.forEach(function (topic) {
    const done = state.cfaTopics[topic.id] || {};
    const li = makeEl("li");
    li.appendChild(makeEl("span", "topic-name", topic.name));
    CFA_STEPS.forEach(function (step) {
      if (done[step[0]]) count += 1;
      const label = makeEl("label", "topic-step", "");
      const box = makeEl("input");
      box.type = "checkbox";
      box.checked = !!done[step[0]];
      box.setAttribute("aria-label", topic.name + " — " + step[1]);
      box.addEventListener("change", function () {
        if (!state.cfaTopics[topic.id]) state.cfaTopics[topic.id] = {};
        state.cfaTopics[topic.id][step[0]] = box.checked;
        save();
        renderTopics();
        renderNextStep();
      });
      label.appendChild(box);
      label.appendChild(makeEl("span", "", step[1]));
      li.appendChild(label);
    });
    list.appendChild(li);
  });
  $("topicProgress").textContent = faNum(Math.round(count / (topics.length * CFA_STEPS.length || 1) * 100)) + "٪";
}

function renderBackupReminder() {
  let last = 0;
  try { last = Number(localStorage.getItem(LAST_EXPORT_KEY)) || 0; } catch (e) {}
  const hasData = Object.keys(state.study).length + Object.keys(state.work).length + Object.keys(state.daily).length > 1;
  const days = Math.floor((Date.now() - last) / 86400000);
  let exported = { records: 0, bytes: 0 };
  try { exported = JSON.parse(localStorage.getItem("personal-os-last-export-stats") || "{}") || exported; } catch (e) {}
  const current = typeof currentDataStats === "function" ? currentDataStats() : { records: 0, bytes: 0 };
  const newRecords = Math.max(0, current.records - (Number(exported.records) || 0));
  const grewALot = exported.bytes > 0 && current.bytes > exported.bytes + 5000;
  const stale = !last || days >= 7 || newRecords >= 3 || grewALot;
  $("backupReminder").hidden = !hasData || !stale;
  $("backupText").textContent = !last
    ? "هنوز پشتیبان نگرفته‌ای؛ " + faNum(current.records) + " رکورد ثبت شده است."
    : newRecords >= 3
      ? "از آخرین پشتیبان " + faNum(newRecords) + " رکورد تازه ثبت شده است."
      : faNum(days) + " روز است پشتیبان نگرفته‌ای.";
}

function renderResume() {
  const note = state.settings.resumeNote;
  $("resumeNote").value = note;
  $("resumeText").hidden = !note;
  $("resumeText").textContent = note ? "ادامه از: " + note : "";
}

const WELCOME_KEY = "personal-os-welcome-done";

/* فقط برای کاربری که هنوز هیچ چیزی ثبت یا تغییر نداده است */
function renderWelcome() {
  let done = false;
  try { done = !!localStorage.getItem(WELCOME_KEY); } catch (e) {}
  $("welcomeBox").hidden = done || hasUserChanges(state) ||
    Object.keys(state.study).length + Object.keys(state.work).length + Object.keys(state.daily).length > 0;
}

function closeWelcome() {
  try { localStorage.setItem(WELCOME_KEY, "1"); } catch (e) {}
  $("welcomeBox").hidden = true;
}

$("keepSampleBtn").addEventListener("click", closeWelcome);
$("blankPlanBtn").addEventListener("click", function () {
  if (!window.confirm("همه بلوک‌های نمونه پاک شوند؟ بلافاصله بعدش می‌توانی برگردانی.")) return;
  const before = snapshotPlan();
  for (let d = 0; d < 7; d++) state.plan.template[d] = [];
  state.plan.overrides = {};
  state.backlog = [];
  closeWelcome();
  applyPlanQuietly();
  showToast("برنامه خالی شد؛ از تب «برنامه» بلوک‌های خودت را بساز", false, {
    label: "بازگرداندن",
    onClick: function () {
      const old = JSON.parse(before);
      state.plan = old.plan;
      state.backlog = old.backlog;
      applyPlanQuietly();
    }
  });
});

/* شروع از صفر یا برگرداندن نمونه اقدام صریح کاربر است و باید stamp بگیرد
   تا هنگام ادغام، برنامه قدیمی دستگاه دیگر جای خالی/نمونه تازه را نگیرد */
function applyPlanQuietly() {
  save();
  renderSchedule();
  renderPlanner();
  renderRestoreSample();
}

function renderRestoreSample() {
  $("sampleBtn").hidden = Object.keys(state.plan.template).some(function (d) { return state.plan.template[d].length; });
}

$("sampleBtn").addEventListener("click", function () {
  state.plan.template = defaultTemplate();
  applyPlanQuietly();
  showToast("برنامه نمونه برگشت");
});

/* بخش‌هایی که هر کاربر می‌تواند خاموش کند */
document.querySelectorAll("[data-show]").forEach(function (box) {
  box.addEventListener("change", function () {
    state.settings.show[box.getAttribute("data-show")] = box.checked;
    save();
    applyShown();
    applyNames();
    renderHeader();
    renderStudy();
    renderTasks();
    renderDailyLog();
    renderFloors();
    renderReport();
    renderSettings();
  });
});

function renderUpgrade() {
  applyShown();
  renderRestoreSample();
  renderWelcome();
  renderResume();
  renderNextStep();
  renderTopics();
  renderBackupReminder();
}

document.querySelectorAll("[data-start]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    if (timerRunning) {
      showToast("یک تایمر در حال اجراست.", true);
      return;
    }
    setTimerPreset(Number(btn.getAttribute("data-start")));
    startTimer();
    $("timerDisplay").scrollIntoView({ behavior: "smooth", block: "center" });
  });
});
// با هر حرف ذخیره می‌شود تا با بستن ناگهانی برنامه روی گوشی گم نشود
$("resumeNote").addEventListener("input", function () {
  state.settings.resumeNote = $("resumeNote").value.slice(0, 160);
  save();
  $("resumeText").hidden = !state.settings.resumeNote;
  $("resumeText").textContent = "ادامه از: " + state.settings.resumeNote;
});
$("quickLog").addEventListener("click", function () {
  addStudy("cfa", 30);
  showToast("۳۰ دقیقه برای امروز ثبت شد", false, {
    label: "بازگرداندن",
    onClick: function () { addStudy("cfa", -30); }
  });
});
$("backupNow").addEventListener("click", function () {
  $("exportBtn").click();
});

renderUpgrade();
