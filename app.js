"use strict";

const STORAGE_KEY = "personal-os-dashboard-v1";
const CORRUPT_BACKUP_KEY = STORAGE_KEY + "-corrupt-backup";
const THEME_KEY = "personal-os-theme";
const TIMER_KEY = "personal-os-timer";
const MAX_TASK_LENGTH = 160;
const REPORT_DAYS = 30;
const BASE_TITLE = "داشبورد شخصی | سیستم من";

const defaultTasks = [
  { id: "d30-1", dur: 30, tag: "{second}", text: "فلش‌کارت نکته‌ها و فرمول‌ها را مرور کن" },
  { id: "d30-2", dur: 30, tag: "{second}", text: "خلاصه دیروز را از حفظ بازنویسی کن؛ هرجا گیر کردی علامت بزن" },
  { id: "d30-3", dur: 30, tag: "برنامه‌ریزی", text: "سه سؤال مبهم از مبحث جاری بنویس تا در جلسه عمیق بعدی حل شود" },
  { id: "d30-4", dur: 30, tag: "{main}", text: "فرمول‌ها و نکته‌های کلیدی امروز {main} را مرور کن" },
  { id: "d30-5", dur: 30, tag: "مطالعه", text: "۸ تا ۱۰ صفحه از منبع جاری بخوان و در یک خط خلاصه کن" },

  { id: "d60-1", dur: 60, tag: "{second}", text: "دو دور ۲۵ دقیقه‌ای: حل حدود ۱۲ تست مبحث جاری و ثبت اشتباه‌ها" },
  { id: "d60-2", dur: 60, tag: "{main}", text: "یک زیرمبحث {main} بخوان، مثال‌ها را حل کن و ۵ خط خلاصه بنویس" },
  { id: "d60-3", dur: 60, tag: "{second}", text: "یک مفهوم اصلی را رسم کن و با زبان خودت توضیح بده" },
  { id: "d60-4", dur: 60, tag: "مرور", text: "مرور خلاصه‌های دو جلسه قبل + فلش‌کارت؛ بدون بازکردن درس جدید" },

  { id: "d90-1", dur: 90, tag: "{second}", text: "ست تست زمان‌دار ۴۵ دقیقه + تصحیح و تحلیل خطاها" },
  { id: "d90-2", dur: 90, tag: "{second}", text: "یک بخش کوچک از فصل + تمرین‌های پایان همان بخش" },
  { id: "d90-3", dur: 90, tag: "برنامه‌ریزی", text: "طرح درس یک مبحث را برای جلسه عمیق بعدی آماده کن" },
  { id: "d90-4", dur: 90, tag: "{main}", text: "جمع‌بندی یک ماژول پایه {main} همراه تمرین، نه فقط خواندن" }
];

/* کف‌های پیش‌فرض؛ کاربر می‌تواند همه را ویرایش، حذف یا اضافه کند */
const DEFAULT_HABITS = [
  { id: "sleep", label: "خواب شبانه", target: 5, unit: "شب", redline: false, hint: "حداقل ۵ شب از ۷ شب" },
  { id: "phdDeep", label: "بلوک عمیق {second}", target: 1, unit: "بلوک", redline: false, hint: "جمعه صبح" },
  { id: "cfa", label: "جلسه {main}", target: 3, unit: "جلسه", redline: false, hint: "اولویت اول درس؛ همراه تمرین" },
  { id: "sport", label: "جلسه ورزش", target: 3, unit: "جلسه", redline: true, hint: "خط قرمز" },
  { id: "fiancee", label: "دیدار معنادار با {partner}", target: 3, unit: "دیدار", redline: true, hint: "خط قرمز: بدون درس و موبایل" },
  { id: "recovery", label: "بازه ریکاوری کامل", target: 2, unit: "بازه", redline: false, hint: "عصر چهارشنبه + پنجشنبه" }
];

/* همه کف‌ها (حتی پنهان‌ها) با هدف‌هایی که کاربر پیش‌تر تنظیم کرده */
function allHabits() {
  if (state.settings.habits) return state.settings.habits;
  return DEFAULT_HABITS.map(function (h) {
    const saved = state.settings.targets[h.id === "cfa" ? "cfaSessions" : h.id];
    return Object.assign({}, h, { target: Math.min(7, saved || h.target) });
  });
}

function activeHabits() {
  return allHabits().filter(function (h) {
    return (state.settings.show.partner || h.id !== "fiancee") && (state.settings.show.second || h.id !== "phdDeep");
  }).map(function (h) {
    return Object.assign({}, h, { label: fillNames(h.label), hint: fillNames(h.hint) });
  });
}

function applyShown() {
  const show = state.settings.show;
  document.body.classList.toggle("no-work", !show.work);
  document.body.classList.toggle("no-partner", !show.partner);
  document.body.classList.toggle("no-second", !show.second);
  document.querySelectorAll("[data-show]").forEach(function (box) {
    box.checked = show[box.getAttribute("data-show")];
  });
  if ((!show.work && location.hash === "#work") || (!show.partner && location.hash === "#talks")) location.hash = "#today";
}

/* نوع‌های بلوک و درس‌ها را از تنظیمات کاربر می‌سازد */
function applyTypes() {
  const names = state.settings.names;
  Object.keys(BLOCK_TYPES).forEach(function (k) {
    if (BUILTIN_TYPES.indexOf(k) === -1) delete BLOCK_TYPES[k];
    else BLOCK_TYPES[k] = BASE_TYPE_NAMES[k];
  });
  Object.keys(STUDY_SUBJECTS).forEach(function (k) {
    if (BASE_SUBJECTS.indexOf(k) === -1) delete STUDY_SUBJECTS[k];
  });
  state.settings.types.forEach(function (t) {
    const builtin = BUILTIN_TYPES.indexOf(t.id) !== -1;
    if (t.name) BLOCK_TYPES[t.id] = t.name;
    else if (!builtin) BLOCK_TYPES[t.id] = "بی‌نام";
    if (!builtin && t.study) STUDY_SUBJECTS[t.id] = BLOCK_TYPES[t.id];
  });
  BLOCK_TYPES.cfa = STUDY_SUBJECTS.cfa = names.main;
  BLOCK_TYPES.phd = STUDY_SUBJECTS.phd = names.second;
  BLOCK_TYPES.fiancee = names.partner;
  BLOCK_TYPES.duty = names.work;
  STUDY_SUBJECTS.free = BLOCK_TYPES.free;

  // رنگ انتخابی کاربر روی رنگ پیش‌فرض می‌نشیند؛ در حالت شب کمی روشن‌تر
  let css = "";
  state.settings.types.forEach(function (t) {
    if (!t.color) return;
    css += '[data-type="' + t.id + '"][data-type] { --type: ' + t.color + "; }\n" +
      '[data-theme="dark"] [data-type="' + t.id + '"][data-type] { --type: color-mix(in srgb, ' + t.color + " 60%, #fff); }\n";
  });
  let style = document.getElementById("typeColors");
  if (!style) {
    style = document.createElement("style");
    style.id = "typeColors";
    document.head.appendChild(style);
  }
  style.textContent = css;

  ["timerSubject", "studySubject"].forEach(function (id) {
    const select = document.getElementById(id);
    const value = select.value;
    select.innerHTML = "";
    if (id === "timerSubject") select.appendChild(new Option("هیچ‌کدام", ""));
    Object.keys(STUDY_SUBJECTS).forEach(function (k) {
      if (k !== "phd" || state.settings.show.second) select.appendChild(new Option(STUDY_SUBJECTS[k], k));
    });
    select.value = value;
    if (select.selectedIndex < 0) select.value = "cfa";
  });
}

/* نام‌های کاربر را در کارها و متن‌های صفحه می‌نشاند */
function applyNames() {
  defaultTasks.forEach(function (item) {
    ["text", "tag"].forEach(function (field) {
      const source = field + "Source";
      if (item[source] === undefined) item[source] = item[field];
      item[field] = fillNames(item[source]);
    });
  });
  applyTypes();
  document.querySelector(".brand-text h1").textContent = state.settings.title || "داشبورد شخصی من";
  document.querySelectorAll("[data-text]").forEach(function (el) {
    el.textContent = fillNames(el.getAttribute("data-text"));
  });
}

const LOG_BOOL_KEYS = DEFAULT_HABITS.map(function (h) { return h.id; });
const COUNTER_KEYS = ["sleep", "phdDeep", "dutyBlocks", "cfaSessions", "sport", "fiancee", "recovery"];
const STATE_KEYS = ["customTasks", "daily", "taskDone", "weeks", "weeklyNotes"].concat(EXTRA_KEYS);
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

let memoryState = null;
let storageOk = true;
let lastStorageRaw = null;
let skipPreSaveMerge = false;
let persistentStorageRequested = false;
let corruptDataDetected = false;
let corruptBackupRaw = null;
let storageWarningDefaultText = null;

function defaultState() {
  return {
    customTasks: [],
    daily: {},
    taskDone: {},
    weeks: {},
    weeklyNotes: {},
    ...extraDefaults()
  };
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function normalizeState(raw) {
  const next = defaultState();
  if (!isPlainObject(raw)) return next;

  const usedIds = {};
  const seenCustomIds = {};
  const duplicateIdRemap = {};
  defaultTasks.forEach(function (t) { usedIds[t.id] = true; });

  if (Array.isArray(raw.customTasks)) {
    raw.customTasks.forEach(function (t) {
      if (!isPlainObject(t)) return;
      const dur = Number(t.dur);
      if (dur !== 30 && dur !== 60 && dur !== 90) return;
      const text = typeof t.text === "string" ? t.text.trim().slice(0, MAX_TASK_LENGTH) : "";
      if (!text) return;
      const originalId = typeof t.id === "string" && t.id ? t.id : "";
      let id = originalId;
      if (!id || usedIds[id]) {
        let n = next.customTasks.length + 1;
        while (usedIds["custom-" + n]) n += 1;
        id = "custom-" + n;
        // شناسه تکراری بین دو کار شخصی: سابقه انجام‌شدن به شناسه جدید هم منتقل می‌شود تا گم نشود
        if (originalId && seenCustomIds[originalId]) {
          if (!duplicateIdRemap[originalId]) duplicateIdRemap[originalId] = [];
          duplicateIdRemap[originalId].push(id);
        }
      }
      usedIds[id] = true;
      if (originalId) seenCustomIds[originalId] = true;
      next.customTasks.push({
        id: id,
        dur: dur,
        tag: typeof t.tag === "string" && t.tag.trim() ? t.tag.trim().slice(0, 32) : "شخصی",
        text: text
      });
    });
  }

  if (isPlainObject(raw.daily)) {
    Object.keys(raw.daily).forEach(function (day) {
      if (!DAY_KEY_RE.test(day)) return;
      const src = raw.daily[day];
      if (!isPlainObject(src)) return;
      const entry = {};
      LOG_BOOL_KEYS.forEach(function (k) { entry[k] = src[k] === true; });
      Object.keys(src).forEach(function (k) { if (src[k] === true && SAFE_ID.test(k)) entry[k] = true; });
      const energy = Number(src.energy);
      entry.energy = Number.isFinite(energy) ? Math.max(0, Math.min(5, Math.round(energy))) : 0;
      next.daily[day] = entry;
    });
  }

  if (isPlainObject(raw.taskDone)) {
    Object.keys(raw.taskDone).forEach(function (day) {
      if (!DAY_KEY_RE.test(day)) return;
      const list = raw.taskDone[day];
      if (!Array.isArray(list)) return;
      const ids = [];
      list.forEach(function (id) {
        if (typeof id !== "string") return;
        const candidates = [id];
        if (usedIds[id] && duplicateIdRemap[id]) {
          duplicateIdRemap[id].forEach(function (extraId) { candidates.push(extraId); });
        }
        candidates.forEach(function (candidate) {
          if (usedIds[candidate] && ids.indexOf(candidate) === -1) ids.push(candidate);
        });
      });
      next.taskDone[day] = ids;
    });
  }

  if (isPlainObject(raw.weeks)) {
    Object.keys(raw.weeks).forEach(function (wk) {
      if (!DAY_KEY_RE.test(wk)) return;
      const src = raw.weeks[wk];
      if (!isPlainObject(src)) return;
      const entry = {};
      COUNTER_KEYS.forEach(function (k) {
        const n = Number(src[k]);
        entry[k] = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
      });
      next.weeks[wk] = entry;
    });
  }

  if (isPlainObject(raw.weeklyNotes)) {
    Object.keys(raw.weeklyNotes).forEach(function (wk) {
      if (!DAY_KEY_RE.test(wk)) return;
      if (typeof raw.weeklyNotes[wk] === "string") next.weeklyNotes[wk] = raw.weeklyNotes[wk];
    });
  }

  return normalizeExtras(raw, next);
}

function extractBackupState(parsed) {
  if (!isPlainObject(parsed)) return null;
  if (isPlainObject(parsed.data) && (parsed.app === "personal-os-dashboard" || STATE_KEYS.some(function (k) { return k in parsed.data; }))) {
    return parsed.data;
  }
  if (STATE_KEYS.some(function (k) { return k in parsed; })) return parsed;
  return null;
}

function fallbackState() {
  return memoryState ? normalizeState(memoryState) : defaultState();
}

function preserveCorruptRaw(raw) {
  corruptDataDetected = true;
  if (corruptBackupRaw === raw) return;
  corruptBackupRaw = raw;
  try {
    localStorage.setItem(CORRUPT_BACKUP_KEY, raw);
  } catch (e) {}
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    lastStorageRaw = raw;
    if (!raw) return defaultState();
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      preserveCorruptRaw(raw);
      return fallbackState();
    }
    if (!isPlainObject(parsed)) {
      preserveCorruptRaw(raw);
      return fallbackState();
    }
    return normalizeState(parsed);
  } catch (e) {
    return fallbackState();
  }
}

function detectStorage() {
  try {
    const probe = "__personal_os_probe__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return true;
  } catch (e) {
    return false;
  }
}

function updateStorageWarning() {
  const el = document.getElementById("storageWarning");
  if (!el) return;
  if (storageWarningDefaultText === null) storageWarningDefaultText = el.textContent;
  if (corruptDataDetected) {
    el.textContent =
      "داده ذخیره‌شده قبلی خوانا نبود و داشبورد با داده تازه شروع کرد؛ " +
      "نسخه خام آن در صورت امکان در کلید «" + CORRUPT_BACKUP_KEY + "» نگه داشته شده است. " +
      "برای بازیابی، آن را از ابزار توسعه مرورگر بردارید و با «بازیابی پشتیبان» برگردانید.";
    el.hidden = false;
    return;
  }
  el.textContent = storageWarningDefaultText;
  el.hidden = storageOk;
}

function save() {
  stampChanges(state);
  memoryState = state;
  let serialized = JSON.stringify(state);
  try {
    if (!skipPreSaveMerge) {
      // اگر تب دیگری از آخرین خواندن/نوشتن ما چیزی ذخیره کرده، قبل از نوشتن ادغامش کن تا lost-update نشود
      const rawNow = localStorage.getItem(STORAGE_KEY);
      if (rawNow && rawNow !== lastStorageRaw) {
        try {
          const remote = normalizeState(JSON.parse(rawNow));
          state = normalizeState(mergeStates(remote, state));
          memoryState = state;
          rememberState(state);
          serialized = JSON.stringify(state);
        } catch (e) {}
      }
    }
    localStorage.setItem(STORAGE_KEY, serialized);
    lastStorageRaw = serialized;
    storageOk = true;
  } catch (e) {
    storageOk = false;
  }
  updateStorageWarning();
  requestPersistentStorageSoon();
}

function currentDataStats() {
  const dailyCount = Object.keys(state.daily || {}).length;
  const studyCount = Object.keys(state.study || {}).length;
  const workCount = Object.keys(state.work || {}).length;
  return {
    records: dailyCount + studyCount + workCount + (state.customTasks || []).length,
    bytes: JSON.stringify(state).length
  };
}

function markExported() {
  try {
    localStorage.setItem("personal-os-last-export", String(Date.now()));
    localStorage.setItem("personal-os-last-export-stats", JSON.stringify(currentDataStats()));
  } catch (e) {}
  if (typeof renderBackupReminder === "function") renderBackupReminder();
  updateStorageEstimate();
}

function requestPersistentStorageSoon() {
  if (persistentStorageRequested || !storageOk) return;
  let meaningful = false;
  try { meaningful = hasUserChanges(state); } catch (e) {}
  if (!meaningful) return;
  persistentStorageRequested = true;
  try {
    if (navigator.storage && navigator.storage.persist) {
      const p = navigator.storage.persist();
      if (p && p.catch) p.catch(function () {});
    }
  } catch (e) {}
  updateStorageEstimate();
}

function updateStorageEstimate() {
  const el = document.getElementById("storageEstimate");
  if (!el) return;
  try {
    if (!navigator.storage || !navigator.storage.estimate) {
      el.textContent = "برآورد فضای ذخیره در این مرورگر در دسترس نیست.";
      return;
    }
    navigator.storage.estimate().then(function (est) {
      const usage = Number(est && est.usage) || 0;
      const quota = Number(est && est.quota) || 0;
      if (!quota) {
        el.textContent = "برآورد فضای ذخیره در دسترس نیست.";
        return;
      }
      const mb = function (v) { return toFaDigits((v / 1048576).toFixed(1)).replace(".", "٫"); };
      el.textContent = "فضای ذخیره مرورگر: حدود " + mb(usage) + " مگابایت از " + mb(quota) + " مگابایت";
    }).catch(function () {
      el.textContent = "برآورد فضای ذخیره در دسترس نیست.";
    });
  } catch (e) {}
}

let state = loadState();
rememberState(state);

function pad2(n) {
  return String(n).padStart(2, "0");
}

function dateKey(date) {
  const d = date || new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

function saturdayKey(date) {
  const d = new Date(date || new Date());
  d.setHours(0, 0, 0, 0);
  const diff = (d.getDay() + 1) % 7; // شنبه=۰، یکشنبه=۱، ... جمعه=۶
  d.setDate(d.getDate() - diff);
  return dateKey(d);
}

function localDateOffset(daysAgo) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
}

function faShortDate(key) {
  const p = key.split("-").map(Number);
  return new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "long" }).format(new Date(p[0], p[1] - 1, p[2]));
}

function toFaDigits(value) {
  return String(value).replace(/\d/g, function (ch) {
    return "۰۱۲۳۴۵۶۷۸۹"[Number(ch)];
  });
}

function faNum(n) {
  return toFaDigits(Number(n).toLocaleString("en-US"));
}

function faDecimal(value) {
  return toFaDigits(Number(value).toFixed(1)).replace(".", "٫");
}

function toEnglishDigits(value) {
  return String(value).replace(/[۰-۹]/g, function (ch) { return String("۰۱۲۳۴۵۶۷۸۹".indexOf(ch)); })
    .replace(/[٠-٩]/g, function (ch) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(ch)); });
}

function normalizeSearchText(value) {
  return String(value || "")
    .replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/ة/g, "ه")
    .replace(/\u200c/g, " ")
    .toLowerCase();
}

function makeEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function fmtTime(decimalHour) {
  const totalMinutes = Math.max(0, Math.min(24 * 60, Math.round(decimalHour * 60)));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return toFaDigits(pad2(h)) + ":" + toFaDigits(pad2(m));
}

function fmtClock(date) {
  const d = date || new Date();
  return toFaDigits(pad2(d.getHours())) + ":" + toFaDigits(pad2(d.getMinutes()));
}

function isSafeSelectorValue(value) {
  return /^[A-Za-z0-9_-]+$/.test(value || "");
}

function captureControlFocus(container) {
  const active = document.activeElement;
  if (!active || !container.contains(active)) return null;
  if (active.hasAttribute("data-pip-key") && isSafeSelectorValue(active.getAttribute("data-pip-key")) && isSafeSelectorValue(active.getAttribute("data-set-count"))) {
    return 'button[data-pip-key="' + active.getAttribute("data-pip-key") + '"][data-set-count="' + active.getAttribute("data-set-count") + '"]';
  }
  if (active.hasAttribute("data-task-delete") && isSafeSelectorValue(active.getAttribute("data-task-delete"))) {
    return 'button[data-task-delete="' + active.getAttribute("data-task-delete") + '"]';
  }
  if (active.hasAttribute("data-task-id") && isSafeSelectorValue(active.getAttribute("data-task-id"))) {
    return 'input[data-task-id="' + active.getAttribute("data-task-id") + '"]';
  }
  if (active.hasAttribute("data-key") && isSafeSelectorValue(active.getAttribute("data-key")) && isSafeSelectorValue(active.getAttribute("data-delta"))) {
    return 'button[data-key="' + active.getAttribute("data-key") + '"][data-delta="' + active.getAttribute("data-delta") + '"]';
  }
  return null;
}

function restoreControlFocus(selector, fallbackSelector) {
  if (!selector) return;
  try {
    let el = document.querySelector(selector);
    if (!el && fallbackSelector) el = document.querySelector(fallbackSelector);
    if (el) el.focus({ preventScroll: true });
  } catch (e) {}
}

/* بعد از تاریخ پایان (اگر تنظیم شده باشد) دیگر روز کاری نیست */
function servedOut(date) {
  return !!state.settings.dutyUntil && dateKey(date) > state.settings.dutyUntil;
}

function isDutyDay(date) {
  const day = (date || new Date()).getDay();
  // روزهای تعطیل را کاربر تعیین می‌کند؛ بعد از تاریخ پایان هیچ روزی روز کاری نیست
  return state.settings.offDays.indexOf(day) === -1 && !servedOut(date);
}

/* کاری «انجام‌شده» است اگر تیک خورده باشد یا ساعت مطالعه‌اش ثبت شده باشد */
const STUDY_LOGS = { cfa: "cfa", phdDeep: "phd" };

function studiedEnough(key, logKey) {
  const subject = STUDY_LOGS[logKey];
  return !!subject && ((state.study[key] || {})[subject] || 0) >= 60;
}

function dayDone(key, logKey) {
  return !!(state.daily[key] || {})[logKey] || studiedEnough(key, logKey);
}

/* شمارنده‌های هفته از لاگ روزها و ساعت مطالعه حساب می‌شوند و جداگانه ذخیره نمی‌شوند */
function getWeekCounters(weekKey) {
  const p = (weekKey || saturdayKey()).split("-").map(Number);
  const counters = {};
  allHabits().forEach(function (h) {
    let n = 0;
    for (let i = 0; i < 7; i++) {
      if (dayDone(dateKey(new Date(p[0], p[1] - 1, p[2] + i)), h.id)) n += 1;
    }
    counters[h.id] = n;
  });
  return counters;
}

function getTodayLog() {
  const tk = dateKey();
  if (!state.daily[tk]) {
    state.daily[tk] = {
      sleep: false, phdDeep: false, cfa: false,
      sport: false, fiancee: false, recovery: false, energy: 0
    };
  }
  return state.daily[tk];
}

function getDoneTasksToday() {
  const tk = dateKey();
  if (!Array.isArray(state.taskDone[tk])) state.taskDone[tk] = []; // لیست خالی در ادغام حساب نمی‌شود
  return state.taskDone[tk];
}

function entryHasLog(entry) {
  if (!isPlainObject(entry)) return false;
  if (entry.energy >= 1 && entry.energy <= 5) return true;
  return Object.keys(entry).some(function (k) { return k !== "energy" && !!entry[k]; });
}

function countLoggedDays(data) {
  if (!isPlainObject(data) || !isPlainObject(data.daily)) return 0;
  return Object.keys(data.daily).filter(function (day) {
    return entryHasLog(data.daily[day]);
  }).length;
}

/* ---------- پیام کوتاه ---------- */
let toastTimer = null;
let toastActionHandler = null;

function hideToastAction() {
  const actionEl = document.getElementById("toastAction");
  const el = document.getElementById("toast");
  toastActionHandler = null;
  if (el) el.classList.remove("has-action");
  if (!actionEl) return;
  actionEl.hidden = true;
  actionEl.textContent = "";
  actionEl.onclick = null;
}

function hideToast() {
  const el = document.getElementById("toast");
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (el) el.classList.remove("show");
  hideToastAction();
}

function showToast(message, isError, action) {
  const el = document.getElementById("toast");
  if (!el) return;
  const msgEl = document.getElementById("toastMsg");
  if (msgEl) msgEl.textContent = message;
  else el.textContent = message;
  el.classList.toggle("error", !!isError);
  hideToastAction();
  const actionEl = document.getElementById("toastAction");
  let duration = isError ? 5000 : 2800;
  if (action && actionEl && action.label && typeof action.onClick === "function") {
    actionEl.textContent = action.label;
    actionEl.hidden = false;
    el.classList.add("has-action");
    toastActionHandler = action.onClick;
    actionEl.onclick = function () {
      const fn = toastActionHandler;
      hideToast();
      if (fn) fn();
    };
    duration = 7000;
  }
  el.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, duration);
}

/* ---------- هدر و شمارش معکوس ---------- */
function renderHeader() {
  const now = new Date();
  try {
    document.getElementById("todayDate").textContent =
      new Intl.DateTimeFormat("fa-IR", {
        weekday: "long", day: "numeric", month: "long", year: "numeric"
      }).format(now);
  } catch (e) {
    document.getElementById("todayDate").textContent = dateKey(now);
  }

  const utcDay = function (d) { return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  const daysTo = function (key) {
    const p = key.split("-").map(Number);
    return Math.round((utcDay(new Date(p[0], p[1] - 1, p[2])) - utcDay(now)) / 86400000);
  };
  document.getElementById("examCountdown").textContent =
    [[state.settings.names.main, state.settings.examCfa], [state.settings.names.second, state.settings.examPhd]]
      .slice(0, state.settings.show.second ? 2 : 1).map(function (x) {
      const days = daysTo(x[1]);
      return x[0] + ": " + (days > 0 ? faNum(days) + " روز" : "رسیده");
    }).join(" • ");

  const wk = saturdayKey(now);
  document.getElementById("weekLabel").textContent = "شروع هفته از شنبه " + faShortDate(wk);
}

/* ---------- برنامه امروز ---------- */
function getSchedule(date) {
  const served = servedOut(date);
  return blocksFor(date).filter(function (b) {
    return !(served && (b.type === "duty" || b.type === "commute"));
  }).map(function (b) {
    return { s: b.s / 60, e: b.e / 60, title: b.title, desc: b.desc, type: b.type };
  });
}

function updatePastToggle() {
  const list = document.getElementById("scheduleList");
  const btn = document.getElementById("pastToggle");
  const count = list.querySelectorAll("li.done").length;
  const open = list.classList.contains("show-past");
  btn.hidden = !count;
  btn.textContent = open ? "پنهان کردن بلوک‌های گذشته" : "نمایش " + faNum(count) + " بلوک گذشته";
  btn.setAttribute("aria-expanded", open ? "true" : "false");
}

document.getElementById("pastToggle").addEventListener("click", function () {
  document.getElementById("scheduleList").classList.toggle("show-past");
  updatePastToggle();
});

function renderSchedule() {
  const now = new Date();
  const nowHour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  const blocks = getSchedule(now);
  const list = document.getElementById("scheduleList");
  list.innerHTML = "";

  const currentBlock = blocks.find(function (b) { return nowHour >= b.s && nowHour < b.e; });
  const nextBlock = blocks.find(function (b) { return b.s > nowHour; });
  const currentTitle = currentBlock ? currentBlock.title : (nowHour < 6 ? "خواب / قبل از شروع برنامه" : "بین برنامه‌ها");
  blocks.forEach(function (b) {
    const li = document.createElement("li");
    let cls = "";
    let badge = "";
    if (currentBlock === b) {
      cls = "current";
      badge = '<span class="badge now">الان</span>';
    } else if (nowHour >= b.e) {
      cls = "done";
      badge = '<span class="badge">انجام شده</span>';
    } else if (nextBlock === b) {
      cls = "next";
      badge = '<span class="badge next">بعدی</span>';
    } else {
      badge = '<span class="badge">پیش رو</span>';
    }
    li.className = cls;
    li.setAttribute("data-type", b.type);
    li.innerHTML =
      '<span class="time">' + fmtTime(b.s) + " تا " + fmtTime(b.e) + "</span>" + badge +
      '<span class="title"></span>' +
      (b.desc ? '<span class="desc"></span>' : "");
    li.querySelector(".title").textContent = b.title;
    const descEl = li.querySelector(".desc");
    if (descEl) descEl.textContent = b.desc;
    list.appendChild(li);
  });
  updatePastToggle();

  document.getElementById("nowBlock").textContent = currentTitle;
  const nowRangeEl = document.getElementById("nowRange");
  if (nowRangeEl) {
    nowRangeEl.textContent = currentBlock
      ? "از " + fmtTime(currentBlock.s) + " تا " + fmtTime(currentBlock.e)
      : "";
  }

  const nextEl = document.getElementById("nextBlock");
  if (nextEl) {
    let nextText = nextBlock
      ? "ساعت " + fmtTime(nextBlock.s) + " — " + nextBlock.title
      : "برنامه امروز تمام شده است";
    if (currentBlock) {
      const remainingMin = Math.max(1, Math.ceil((currentBlock.e - nowHour) * 60));
      let remainText;
      if (remainingMin >= 60) {
        const remainHours = Math.floor(remainingMin / 60);
        const remainMins = remainingMin % 60;
        remainText = faNum(remainHours) + " ساعت" + (remainMins ? " و " + faNum(remainMins) + " دقیقه" : "") + " تا پایان بلوک فعلی";
      } else {
        remainText = faNum(remainingMin) + " دقیقه تا پایان بلوک فعلی";
      }
      // حتی وقتی بلوک فعلی آخرین بلوک روز است، مدت باقی‌مانده نشان داده می‌شود
      nextText = nextBlock ? nextText + " • " + remainText : remainText + " • پایان برنامه امروز";
    }
    nextEl.textContent = nextText;
  }

  const modeEl = document.getElementById("dayMode");
  const descEl = document.getElementById("dayModeDesc");
  if (servedOut(now)) {
    modeEl.textContent = fillNames("دوره {work} تمام شده است");
    descEl.textContent = "برنامه را از تب «برنامه» بازچینی کن.";
  } else if (isDutyDay(now)) {
    modeEl.textContent = fillNames("امروز روز {work} است");
    descEl.textContent = "وقت‌های خالی را با بانک کار پر کن؛ عصر برای خودت و اطرافیانت است.";
  } else {
    modeEl.textContent = "امروز " + WEEKDAY_LONG[now.getDay()] + "، روز آزاد است";
    descEl.textContent = now.getDay() === 5
      ? "برنامه امروز را پایین ببین و شب هفته را مرور کن."
      : "برنامه امروز را پایین ببین.";
  }
}

/* ---------- لاگ روزانه ---------- */
let logDayOffset = 0; // ۰ امروز، ۱ دیروز

function logDayKey() {
  return dateKey(localDateOffset(logDayOffset));
}

function getLog(key) {
  if (!state.daily[key]) {
    state.daily[key] = {
      sleep: false, phdDeep: false, cfa: false,
      sport: false, fiancee: false, recovery: false, energy: 0
    };
  }
  return state.daily[key];
}

function renderDailyLog() {
  const key = logDayKey();
  const log = state.daily[key] || {};
  const checks = document.getElementById("logChecks");
  checks.innerHTML = "";
  let anyAuto = false;
  activeHabits().forEach(function (h) {
    const auto = studiedEnough(key, h.id);
    if (auto) anyAuto = true;
    const label = makeEl("label");
    const input = makeEl("input");
    input.type = "checkbox";
    input.setAttribute("data-log", h.id);
    input.checked = auto || !!log[h.id];
    input.disabled = auto;
    if (auto) input.setAttribute("aria-describedby", "autoLogHint");
    label.title = auto ? "از ساعت مطالعه ثبت شده است" : "";
    label.appendChild(input);
    label.appendChild(document.createTextNode(" " + h.label));
    checks.appendChild(label);
  });
  const autoHint = document.getElementById("autoLogHint");
  if (autoHint) autoHint.hidden = !anyAuto;
  document.querySelectorAll("[data-log-day]").forEach(function (btn) {
    const active = Number(btn.getAttribute("data-log-day")) === logDayOffset;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
  document.querySelectorAll(".energy-btn").forEach(function (btn) {
    const active = Number(btn.getAttribute("data-energy")) === Number(log.energy || 0);
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

document.getElementById("logChecks").addEventListener("change", function (event) {
  const input = event.target;
  getLog(logDayKey())[input.getAttribute("data-log")] = input.checked;
  save();
  renderFloors();
  renderReport();
});

document.querySelectorAll("[data-log-day]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    logDayOffset = Number(btn.getAttribute("data-log-day"));
    renderDailyLog();
  });
});

document.querySelectorAll(".energy-btn").forEach(function (btn) {
  btn.addEventListener("click", function () {
    const log = getLog(logDayKey());
    const value = Number(btn.getAttribute("data-energy"));
    // زدن دوباره روی همان شماره، انتخاب انرژی را پاک می‌کند
    log.energy = Number(log.energy) === value ? 0 : value;
    save();
    renderDailyLog();
    renderReport();
  });
});

/* ---------- بانک کار ---------- */
let selectedDur = "30";
let taskSearchQuery = "";

function setTaskFilter(dur) {
  selectedDur = String(dur);
  document.querySelectorAll(".task-filter").forEach(function (b) {
    const active = b.getAttribute("data-dur") === selectedDur;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function allTasks() {
  return defaultTasks.filter(function (t) { return state.settings.hiddenTasks.indexOf(t.id) === -1 &&
    (state.settings.show.second || t.tagSource !== "{second}"); })
    .concat(state.customTasks || []);
}

function makeCustomId() {
  let id;
  do {
    id = "custom-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
  } while (allTasks().some(function (t) { return t.id === id; }));
  return id;
}

let editingTaskId = "";

function setTaskForm(task) {
  editingTaskId = task ? task.id : "";
  document.getElementById("taskText").value = task ? task.text : "";
  document.getElementById("taskTag").value = task ? task.tag : "";
  if (task) document.getElementById("taskDur").value = String(task.dur);
  document.getElementById("taskSubmit").textContent = task ? "ذخیره تغییر" : "افزودن به بانک کار";
  document.getElementById("taskCancel").hidden = !task;
}

/* کار آماده پنهان می‌شود و کار شخصی پاک؛ هر دو قابل بازگرداندن */
function deleteTask(id) {
  const task = allTasks().find(function (t) { return t.id === id; });
  if (!task) return;
  const before = JSON.stringify([state.customTasks, state.settings.hiddenTasks]);
  if (state.customTasks.indexOf(task) === -1) state.settings.hiddenTasks = state.settings.hiddenTasks.concat(id);
  else state.customTasks = state.customTasks.filter(function (t) { return t.id !== id; });
  if (editingTaskId === id) setTaskForm(null);
  save();
  renderTasks();
  showToast("کار حذف شد", false, {
    label: "بازگرداندن",
    onClick: function () {
      const old = JSON.parse(before);
      state.customTasks = old[0];
      state.settings.hiddenTasks = old[1];
      save();
      renderTasks();
    }
  });
}

function renderTasks() {
  const done = new Set(getDoneTasksToday());
  const doneCountEl = document.getElementById("tasksDoneToday");
  if (doneCountEl) {
    doneCountEl.textContent = "امروز " + faNum(done.size) + " کار از بانک انجام شده است";
  }
  const list = document.getElementById("taskList");
  const focusSelector = captureControlFocus(list);
  list.innerHTML = "";

  const query = normalizeSearchText(taskSearchQuery);
  const rank = function (t) { return t.tag === state.settings.names.main ? 0 : 1; };
  const tasks = allTasks().sort(function (a, b) { return rank(a) - rank(b); }).filter(function (t) {
    if (selectedDur !== "all" && String(t.dur) !== String(selectedDur)) return false;
    if (!query) return true;
    return normalizeSearchText(t.text + " " + (t.tag || "")).indexOf(query) !== -1;
  });

  if (!tasks.length) {
    const li = document.createElement("li");
    li.className = "empty-state";
    li.textContent = query
      ? "کاری با این جست‌وجو پیدا نشد؛ عبارت دیگری امتحان کن."
      : "برای این مدت کاری ثبت نشده است. از فرم پایین کار خودت را اضافه کن.";
    list.appendChild(li);
    restoreControlFocus(focusSelector, "#taskText");
    return;
  }

  tasks.forEach(function (task) {
    const li = document.createElement("li");
    li.className = (done.has(task.id) ? "done " : "") + "dur-" + task.dur;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = done.has(task.id);
    checkbox.setAttribute("data-task-id", task.id);
    checkbox.setAttribute("aria-label", "انجام شد: " + task.text);
    checkbox.addEventListener("change", function () {
      const doneToday = getDoneTasksToday();
      const idx = doneToday.indexOf(task.id);
      if (checkbox.checked && idx === -1) {
        doneToday.push(task.id);
      } else if (!checkbox.checked && idx !== -1) {
        doneToday.splice(idx, 1);
      }
      save();
      renderTasks();
      renderFloors();
      renderReport();
    });

    const span = document.createElement("span");
    span.className = "text";
    span.textContent = task.text;

    const meta = document.createElement("span");
    meta.className = "meta";
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = task.tag || "شخصی";
    const dur = document.createElement("span");
    dur.className = "tag dur-chip dur-" + task.dur;
    dur.textContent = faNum(task.dur) + " دقیقه";
    meta.appendChild(tag);
    meta.appendChild(dur);

    const edit = makeEl("button", "task-delete neutral", "ویرایش");
    edit.type = "button";
    edit.setAttribute("aria-label", "ویرایش کار: " + task.text);
    edit.addEventListener("click", function () {
      setTaskForm(task);
      document.getElementById("taskText").focus();
    });
    const del = makeEl("button", "task-delete", "حذف");
    del.type = "button";
    del.setAttribute("data-task-delete", task.id);
    del.setAttribute("aria-label", "حذف کار: " + task.text);
    del.addEventListener("click", function () { deleteTask(task.id); });
    meta.appendChild(edit);
    meta.appendChild(del);

    li.appendChild(checkbox);
    li.appendChild(span);
    li.appendChild(meta);
    list.appendChild(li);
  });
  restoreControlFocus(focusSelector, "#taskList input, #taskList button");
}

document.querySelectorAll(".task-filter").forEach(function (btn) {
  btn.addEventListener("click", function () {
    setTaskFilter(btn.getAttribute("data-dur"));
    renderTasks();
  });
});

const taskSearchEl = document.getElementById("taskSearch");
if (taskSearchEl) {
  taskSearchEl.addEventListener("input", function () {
    taskSearchQuery = taskSearchEl.value;
    renderTasks();
  });
}


document.getElementById("addTaskForm").addEventListener("submit", function (event) {
  event.preventDefault();
  const input = document.getElementById("taskText");
  const dur = Number(document.getElementById("taskDur").value);
  const text = input.value.trim().slice(0, MAX_TASK_LENGTH);
  if (!text) {
    input.value = "";
    input.focus();
    showToast("متن کار خالی است؛ اول عنوان کار را بنویس.", true);
    return;
  }
  const tag = cleanText(document.getElementById("taskTag").value, 32) || "شخصی";
  const own = state.customTasks.find(function (t) { return t.id === editingTaskId; });
  if (own) {
    Object.assign(own, { dur: dur, tag: tag, text: text });
  } else {
    // ویرایش کار آماده: اصلش پنهان و نسخه تازه اضافه می‌شود
    if (editingTaskId) state.settings.hiddenTasks = state.settings.hiddenTasks.concat(editingTaskId);
    state.customTasks.push({ id: makeCustomId(), dur: dur, tag: tag, text: text });
  }
  const edited = !!editingTaskId;
  save();
  setTaskForm(null);
  setTaskFilter(dur);
  renderTasks();
  showToast(edited ? "کار ذخیره شد" : "به بانک کار اضافه شد");
});
document.getElementById("taskCancel").addEventListener("click", function () { setTaskForm(null); });

/* ---------- کف‌های هفتگی ---------- */
function renderFloors() {
  const counters = getWeekCounters();
  const grid = document.getElementById("floorsGrid");
  const focusSelector = captureControlFocus(grid);
  grid.innerHTML = "";

  const redlineEl = document.getElementById("redlineSummary");
  if (redlineEl) {
    const redDefs = activeHabits().filter(function (d) { return d.redline; });
    const allRedMet = redDefs.every(function (d) { return (counters[d.id] || 0) >= d.target; });
    const parts = redDefs.map(function (d) {
      const value = counters[d.id] || 0;
      return d.label + " " + faNum(value) + " از " + faNum(d.target) + (value >= d.target ? " ✓" : "");
    });
    redlineEl.hidden = !redDefs.length;
    redlineEl.textContent = "خط قرمزها — " + parts.join(" • ");
    redlineEl.classList.toggle("ok", allRedMet);
  }

  activeHabits().forEach(function (def) {
    const current = counters[def.id] || 0;
    const percent = Math.min(100, Math.round((current / def.target) * 100));
    const colorClass = current >= def.target ? "green" : (current >= Math.ceil(def.target / 2) ? "amber" : "");

    const card = document.createElement("div");
    card.className = "floor-card" + (current >= def.target ? " complete" : "");

    const title = document.createElement("h3");
    title.textContent = def.label;
    if (def.redline) {
      const badge = document.createElement("span");
      badge.className = "badge redline";
      badge.textContent = "خط قرمز";
      title.appendChild(document.createTextNode(" "));
      title.appendChild(badge);
    }

    const value = document.createElement("div");
    value.className = "floor-value";
    value.textContent = faNum(current) + " از " + faNum(def.target) + " " + def.unit;

    const bar = document.createElement("div");
    bar.className = "floor-bar";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", def.label);
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.setAttribute("aria-valuenow", String(percent));
    bar.setAttribute("aria-valuetext", faNum(current) + " از " + faNum(def.target) + " " + def.unit);
    const fill = document.createElement("div");
    fill.className = "floor-fill " + colorClass;
    fill.style.width = percent + "%";
    bar.appendChild(fill);

    const hint = document.createElement("span");
    hint.className = "hint";
    hint.textContent = def.hint;

    card.appendChild(title);
    card.appendChild(value);
    card.appendChild(bar);
    card.appendChild(hint);
    if (current >= def.target) {
      const doneLabel = document.createElement("span");
      doneLabel.className = "complete-label";
      doneLabel.textContent = "✓ کامل شد";
      card.appendChild(doneLabel);
    }
    grid.appendChild(card);
  });
  restoreControlFocus(focusSelector);
}

/* ---------- هفته‌های گذشته ---------- */
function renderHistory() {
  const list = document.getElementById("historyList");
  const open = Array.prototype.map.call(list.querySelectorAll("details[open]"), function (d) { return d.dataset.week; });
  list.innerHTML = "";
  const p = saturdayKey().split("-").map(Number);
  const habits = activeHabits();
  const reds = habits.filter(function (h) { return h.redline; });
  for (let w = 1; w <= 8; w++) {
    const key = dateKey(new Date(p[0], p[1] - 1, p[2] - 7 * w));
    const counters = getWeekCounters(key);
    let minutes = 0;
    for (let i = 0; i < 7; i++) {
      minutes += (state.study[dateKey(new Date(p[0], p[1] - 1, p[2] - 7 * w + i))] || {}).cfa || 0;
    }
    const note = (state.weeklyNotes[key] || "").trim();
    if (!minutes && !note && !habits.some(function (h) { return counters[h.id]; })) continue;
    const met = reds.filter(function (h) { return counters[h.id] >= h.target; }).length;
    const li = makeEl("li");
    const head = makeEl("div", "row wrap");
    head.appendChild(makeEl("strong", "", "هفته " + faShortDate(key)));
    head.appendChild(makeEl("span", "spacer"));
    head.appendChild(makeEl("span", "tag", state.settings.names.main + ": " + toFaDigits(String(Math.round(minutes / 6) / 10)).replace(".", "٫") + " ساعت"));
    if (reds.length) head.appendChild(makeEl("span", "tag" + (met < reds.length ? " owed" : ""), "خط قرمز " + faNum(met) + " از " + faNum(reds.length)));
    li.appendChild(head);
    const more = makeEl("details", "settings");
    more.dataset.week = key;
    more.open = open.indexOf(key) !== -1;
    more.appendChild(makeEl("summary", "", "جزئیات"));
    habits.forEach(function (h) {
      more.appendChild(makeEl("div", "hint", h.label + ": " + faNum(counters[h.id] || 0) + " از " + faNum(h.target)));
    });
    if (note) more.appendChild(makeEl("p", "history-note", note));
    li.appendChild(more);
    list.appendChild(li);
  }
  if (!list.children.length) list.appendChild(makeEl("li", "empty-state", "بعد از تمام شدن اولین هفته، خلاصه‌اش اینجا می‌آید."));
}

/* ---------- گزارش ۳۰ روز اخیر ---------- */
const WEEKDAY_SHORT = ["ی", "د", "س", "چ", "پ", "ج", "ش"]; // یکشنبه تا شنبه
const WEEKDAY_LONG = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];

function renderTrend() {
  const trendEl = document.getElementById("reportTrend");
  if (!trendEl) return;
  trendEl.innerHTML = "";
  // از شش روز قبل تا امروز؛ امروز آخرین ستون (سمت چپ در چیدمان راست‌به‌چپ) است
  for (let i = 6; i >= 0; i--) {
    const d = localDateOffset(i);
    const entry = state.daily[dateKey(d)];
    const energy = entry && entryHasLog(entry) && entry.energy >= 1 && entry.energy <= 5 ? entry.energy : 0;
    const item = makeEl("div", "trend-day-col" + (i === 0 ? " today" : "") + (energy ? " level-" + energy : " empty"));
    item.setAttribute("role", "listitem");
    let shortDate;
    try {
      shortDate = new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "short" }).format(d);
    } catch (e) {
      shortDate = toFaDigits(pad2(d.getMonth() + 1)) + "/" + toFaDigits(pad2(d.getDate()));
    }
    const dateLabel = WEEKDAY_LONG[d.getDay()] + " " + shortDate;
    const energyLabel = energy ? "انرژی " + faNum(energy) + " از ۵" : "انرژی ثبت نشده";
    item.setAttribute("aria-label", (i === 0 ? "امروز، " : "") + dateLabel + " — " + energyLabel);
    item.title = dateLabel + " — " + energyLabel;

    const track = makeEl("div", "trend-track");
    const bar = makeEl("div", "trend-bar");
    bar.style.height = energy ? (energy * 20) + "%" : "0%";
    if (energy) track.appendChild(bar);
    const dayLabel = makeEl("span", "trend-day", WEEKDAY_SHORT[d.getDay()]);
    const valLabel = makeEl("span", "trend-val", energy ? faNum(energy) : "—");
    item.appendChild(track);
    item.appendChild(dayLabel);
    item.appendChild(valLabel);
    trendEl.appendChild(item);
  }
}

function renderReport() {
  const kpisEl = document.getElementById("reportKpis");
  const habitsEl = document.getElementById("reportHabits");
  const pillEl = document.getElementById("reportDaysPill");
  if (!kpisEl || !habitsEl || !pillEl) return;
  renderTrend();
  renderHistory();

  let loggedDays = 0;
  let energySum = 0;
  let energyDays = 0;
  let tasksDone = 0;
  const habitCounts = {};
  const habits = activeHabits();
  habits.forEach(function (h) { habitCounts[h.id] = 0; });

  for (let i = 0; i < REPORT_DAYS; i++) {
    const key = dateKey(localDateOffset(i));
    const entry = state.daily[key] || {};
    if (entryHasLog(entry) || studiedEnough(key, "cfa") || studiedEnough(key, "phdDeep")) {
      loggedDays += 1;
      habits.forEach(function (h) {
        if (dayDone(key, h.id)) habitCounts[h.id] += 1;
      });
      if (entry.energy >= 1 && entry.energy <= 5) {
        energySum += entry.energy;
        energyDays += 1;
      }
    }
    const doneList = state.taskDone[key];
    if (Array.isArray(doneList)) tasksDone += doneList.length;
  }

  pillEl.textContent = faNum(loggedDays) + " روز ثبت‌شده";

  kpisEl.innerHTML = "";
  const avgEnergy = energyDays ? energySum / energyDays : 0;

  function addKpi(label, value, sub) {
    const box = makeEl("div", "kpi");
    box.appendChild(makeEl("span", "kpi-label", label));
    box.appendChild(makeEl("strong", "kpi-value", value));
    box.appendChild(makeEl("span", "kpi-sub", sub));
    kpisEl.appendChild(box);
  }

  addKpi("روزهای ثبت‌شده", faNum(loggedDays) + " از " + faNum(REPORT_DAYS), "روزهایی با حداقل یک لاگ");
  addKpi(
    "میانگین انرژی",
    energyDays ? faDecimal(avgEnergy) + " از ۵" : "—",
    energyDays ? "از " + faNum(energyDays) + " روز با ثبت انرژی" : "هنوز انرژی ثبت نشده"
  );
  addKpi("کارهای بانک انجام‌شده", faNum(tasksDone), "در " + faNum(REPORT_DAYS) + " روز اخیر");

  habitsEl.innerHTML = "";
  if (!loggedDays) {
    habitsEl.appendChild(makeEl("div", "report-empty",
      "هنوز لاگی ثبت نشده است؛ با تیک‌های «لاگ دو دقیقه‌ای امروز» شروع کن تا گزارش شکل بگیرد."));
    return;
  }

  habits.forEach(function (def) {
    const count = habitCounts[def.id] || 0;
    const percent = Math.round((count / loggedDays) * 100);
    const row = makeEl("div", "report-row");

    const head = makeEl("div", "report-row-head");
    const title = makeEl("span", "report-row-title", def.label);
    if (def.redline) {
      title.appendChild(document.createTextNode(" "));
      title.appendChild(makeEl("span", "badge redline", "خط قرمز"));
    }
    head.appendChild(title);
    head.appendChild(makeEl("strong", "", faNum(count) + " روز • " + faNum(percent) + "٪"));

    const bar = makeEl("div", "report-bar");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", def.label + " در " + faNum(REPORT_DAYS) + " روز اخیر");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.setAttribute("aria-valuenow", String(percent));
    const fill = makeEl("div", "report-fill" + (percent >= 70 ? " high" : (percent >= 40 ? " mid" : "")));
    fill.style.width = percent + "%";
    bar.appendChild(fill);

    row.appendChild(head);
    row.appendChild(bar);
    habitsEl.appendChild(row);
  });
}

/* ---------- تایمر ---------- */
function addStudy(subject, minutes, date) {
  if (!STUDY_SUBJECTS[subject] || !minutes) return;
  const key = dateKey(date);
  if (!state.study[key]) state.study[key] = { cfa: 0, phd: 0, free: 0 };
  const before = state.study[key][subject] || 0;
  state.study[key][subject] = Math.max(0, before + minutes);
  // سهم همین دستگاه، تا ادغام دو دستگاه ساعت‌ها را درست جمع بزند
  const device = deviceId();
  if (!state.studyParts[key]) state.studyParts[key] = {};
  if (!state.studyParts[key][device]) state.studyParts[key][device] = { cfa: 0, phd: 0, free: 0 };
  state.studyParts[key][device][subject] = (state.studyParts[key][device][subject] || 0) + state.study[key][subject] - before;
  save();
  if (typeof renderStudy === "function") renderStudy();
  // پیش از پایان بارگذاری، اجرای اولیه خودش همه چیز را می‌کشد
  if (typeof renderUpgrade === "function") {
    renderNextStep();
    renderDailyLog();
    renderFloors();
    renderReport();
  }
}

let timerTotalSec = 30 * 60;
let timerRemainingSec = timerTotalSec;
let timerEndAt = 0;
let timerInterval = null;
let timerRunning = false;
let audioCtx = null;
let timerLoggedSec = 0; // بخشی از این تایمر که قبلاً در ساعت مطالعه نشسته است
let timerSegmentSubject = ""; // درس سگمنت جاری؛ وسط اجرا با تغییر select عوض نمی‌شود
let timerSegmentStartAt = 0;
let timerSegmentStartKey = "";
let timerSegmentStartElapsedSec = 0;
let lastLoggedEntries = []; // دقیقه‌های ثبت‌شده در آخرین توقف، برای «ثبت نشود» دقیق

function segmentDate() {
  const p = String(timerSegmentStartKey || "").split("-").map(Number);
  if (p.length === 3 && p.every(Number.isFinite)) return new Date(p[0], p[1] - 1, p[2]);
  return new Date(timerSegmentStartAt || Date.now());
}

function nextMidnightMs(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

function beginTimerSegment() {
  timerSegmentSubject = document.getElementById("timerSubject").value || "";
  timerSegmentStartAt = Date.now();
  timerSegmentStartKey = dateKey(new Date(timerSegmentStartAt));
  timerSegmentStartElapsedSec = Math.max(0, timerTotalSec - timerRemainingSec);
}

function logElapsed(remaining) {
  lastLoggedEntries = [];
  if (!timerSegmentSubject) return;
  let guard = 0;
  while (guard++ < 5) {
    const elapsedSec = timerTotalSec - remaining;
    const unloggedSec = elapsedSec - timerLoggedSec;
    if (unloggedSec < 60) return;
    const segStartMs = timerSegmentStartAt || Date.now();
    const boundaryMs = nextMidnightMs(segStartMs);
    const boundaryElapsedSec = timerSegmentStartElapsedSec + Math.max(0, Math.floor((boundaryMs - segStartMs) / 1000));
    if (elapsedSec > boundaryElapsedSec && boundaryElapsedSec > timerLoggedSec) {
      const beforeMinutes = Math.floor((boundaryElapsedSec - timerLoggedSec) / 60);
      if (beforeMinutes >= 1) {
        const date = segmentDate();
        timerLoggedSec += beforeMinutes * 60;
        lastLoggedEntries.push({ subject: timerSegmentSubject, minutes: beforeMinutes, date: new Date(date.getTime()) });
        addStudy(timerSegmentSubject, beforeMinutes, date);
      }
      timerSegmentStartAt = boundaryMs;
      timerSegmentStartKey = dateKey(new Date(boundaryMs));
      timerSegmentStartElapsedSec = boundaryElapsedSec;
      continue;
    }
    const minutes = Math.floor(unloggedSec / 60);
    if (minutes < 1) return;
    const date = segmentDate();
    timerLoggedSec += minutes * 60;
    lastLoggedEntries.push({ subject: timerSegmentSubject, minutes: minutes, date: new Date(date.getTime()) });
    addStudy(timerSegmentSubject, minutes, date);
    return;
  }
}

function fmtTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return toFaDigits(pad2(m) + ":" + pad2(s));
}

const TIMER_RING_C = 2 * Math.PI * 72;

function setTimerStatus(text) {
  const el = document.getElementById("timerStatus");
  if (el) el.textContent = text;
}

function computeRemaining() {
  return Math.max(0, Math.min(timerTotalSec, Math.ceil((timerEndAt - Date.now()) / 1000)));
}

function persistTimer() {
  try {
    localStorage.setItem(TIMER_KEY, JSON.stringify({
      totalSec: timerTotalSec,
      remainingSec: timerRemainingSec,
      endAt: timerRunning ? timerEndAt : 0,
      running: timerRunning,
      subject: document.getElementById("timerSubject").value,
      loggedSec: timerLoggedSec,
      segmentSubject: timerSegmentSubject,
      segmentStartAt: timerSegmentStartAt,
      segmentStartKey: timerSegmentStartKey,
      segmentStartElapsedSec: timerSegmentStartElapsedSec,
      status: document.getElementById("timerStatus").textContent
    }));
  } catch (e) {}
}

function renderTimer() {
  document.getElementById("timerDisplay").textContent = fmtTimer(timerRemainingSec);
  const elapsed = timerTotalSec > 0 ? (timerTotalSec - timerRemainingSec) / timerTotalSec : 0;
  const ring = document.getElementById("timerRingFg");
  if (ring) {
    ring.style.strokeDashoffset = String(TIMER_RING_C * (1 - elapsed));
    ring.classList.toggle("done", timerRemainingSec === 0 && timerTotalSec > 0);
    ring.classList.toggle("idle", elapsed <= 0);
  }
  document.getElementById("timerToggle").textContent = timerRunning ? "توقف" : "شروع";
  document.title = timerRunning ? "⏱ " + fmtTimer(timerRemainingSec) + " | داشبورد شخصی" : BASE_TITLE;
  const endEl = document.getElementById("timerEnd");
  if (endEl) {
    if (timerRunning && timerEndAt > 0) {
      endEl.textContent = "پایان حدوداً ساعت " + fmtClock(new Date(timerEndAt));
      endEl.hidden = false;
    } else {
      endEl.textContent = "";
      endEl.hidden = true;
    }
  }
}

function stopTimer(statusText) {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = null;
  lastLoggedEntries = [];
  if (timerRunning) {
    timerRemainingSec = computeRemaining();
    logElapsed(timerRemainingSec);
  }
  timerRunning = false;
  timerEndAt = 0;
  if (typeof statusText === "string") setTimerStatus(statusText);
  renderTimer();
}

function unlockAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended" && audioCtx.resume) {
      const p = audioCtx.resume();
      if (p && p.catch) p.catch(function () {});
    }
  } catch (e) {}
}

function requestTimerNotificationPermission() {
  try {
    if ("Notification" in window && Notification.permission === "default") {
      const p = Notification.requestPermission();
      if (p && p.catch) p.catch(function () {});
    }
  } catch (e) {}
}

function notifyTimerFinished() {
  try {
    if (!("Notification" in window) || Notification.permission !== "granted" || !document.hidden) return;
    const note = new Notification("تایمر تمام شد", {
      body: "یک خط بنویس ادامه کار از کجاست",
      tag: "personal-os-timer"
    });
    note.onclick = function () {
      window.focus();
      note.close();
    };
  } catch (e) {}
}

function beep() {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended" && audioCtx.resume) {
      const p = audioCtx.resume();
      if (p && p.catch) p.catch(function () {});
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.35);
  } catch (e) {}
}

function tickTimer() {
  if (!timerRunning) return;
  const remaining = computeRemaining();
  if (remaining !== timerRemainingSec) {
    timerRemainingSec = remaining;
    renderTimer();
  }
  if (remaining <= 0) {
    stopTimer("تمام شد؛ یک خط بنویس ادامه کار از کجاست");
    persistTimer();
    beep();
    showToast("تایمر تمام شد");
    notifyTimerFinished();
    const activeEl = document.activeElement;
    if (!activeEl || activeEl === document.body || activeEl.id === "timerToggle") document.getElementById("resumeNote").focus();
  }
}

function startTimer() {
  if (timerRemainingSec <= 0) {
    timerRemainingSec = timerTotalSec;
    timerLoggedSec = 0;
  }
  unlockAudio();
  requestTimerNotificationPermission();
  beginTimerSegment();
  timerEndAt = Date.now() + timerRemainingSec * 1000;
  timerRunning = true;
  setTimerStatus("در حال انجام…");
  renderTimer();
  persistTimer();
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(tickTimer, 250);
}

/* توقف تایمر در حال اجرا زمانش را ثبت می‌کند؛ این پیام اجازه می‌دهد پسش بگیری */
function offerDiscard(entries) {
  const list = (entries || []).slice();
  const added = list.reduce(function (sum, e) { return sum + e.minutes; }, 0);
  if (added < 1) return;
  showToast(faNum(added) + " دقیقه ثبت شد", false, {
    label: "ثبت نشود",
    onClick: function () {
      list.forEach(function (e) { addStudy(e.subject, -e.minutes, new Date(e.date.getTime())); });
    }
  });
}

function setTimerPreset(min, statusText) {
  const minutes = Number(min);
  stopTimer(typeof statusText === "string" ? statusText : "تنظیم شد: " + faNum(minutes) + " دقیقه");
  timerTotalSec = minutes * 60;
  offerDiscard(lastLoggedEntries);
  timerRemainingSec = timerTotalSec;
  timerLoggedSec = 0;
  document.querySelectorAll(".timer-preset").forEach(function (b) {
    const active = Number(b.getAttribute("data-min")) === minutes;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", active ? "true" : "false");
  });
  renderTimer();
  persistTimer();
}

function restoreTimerState() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(TIMER_KEY) || "null");
  } catch (e) {
    saved = null;
  }
  const total = saved && typeof saved === "object" ? Number(saved.totalSec) : NaN;
  if (!saved || typeof saved !== "object" || !Number.isFinite(total) || total < 60 || total > 86400) {
    setTimerPreset(30, "آماده");
    return;
  }

  timerTotalSec = total;
  document.getElementById("timerSubject").value = saved.subject === undefined ? "cfa" : saved.subject;
  timerLoggedSec = Math.max(0, Number(saved.loggedSec) || 0);
  timerSegmentSubject = saved.segmentSubject !== undefined ? saved.segmentSubject : saved.subject || "";
  timerSegmentStartAt = Number(saved.segmentStartAt) || 0;
  timerSegmentStartKey = typeof saved.segmentStartKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(saved.segmentStartKey) ? saved.segmentStartKey : "";
  timerSegmentStartElapsedSec = Math.max(0, Number(saved.segmentStartElapsedSec) || 0);
  if (!timerSegmentStartAt && saved.running && Number(saved.endAt) > 0) {
    timerSegmentStartAt = Math.max(0, Number(saved.endAt) - total * 1000);
  }
  if (!timerSegmentStartKey) timerSegmentStartKey = dateKey(new Date(timerSegmentStartAt || Date.now()));
  if (saved.running && Number(saved.endAt) > 0) {
    timerEndAt = Number(saved.endAt);
    timerRemainingSec = computeRemaining();
    if (timerRemainingSec <= 0) {
      // تایمر وقتی صفحه بسته بود تمام شده است؛ با همان سگمنت قفل‌شده و split نیمه‌شب ثبتش کن
      logElapsed(0);
      timerRunning = false;
      timerEndAt = 0;
      timerRemainingSec = 0;
      setTimerStatus("تمام شد؛ یک خط بنویس ادامه کار از کجاست");
      renderTimer();
      persistTimer();
    } else {
      timerRunning = true;
      setTimerStatus(typeof saved.status === "string" && saved.status ? saved.status : "در حال انجام…");
      renderTimer();
      timerInterval = setInterval(tickTimer, 250);
    }
  } else {
    timerRunning = false;
    timerEndAt = 0;
    const rem = Number(saved.remainingSec);
    timerRemainingSec = Number.isFinite(rem) ? Math.max(0, Math.min(total, Math.round(rem))) : total;
    setTimerStatus(typeof saved.status === "string" && saved.status ? saved.status : "آماده");
    renderTimer();
  }

  document.querySelectorAll(".timer-preset").forEach(function (b) {
    const active = Number(b.getAttribute("data-min")) * 60 === timerTotalSec;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

document.querySelectorAll(".timer-preset").forEach(function (btn) {
  btn.addEventListener("click", function () {
    setTimerPreset(btn.getAttribute("data-min"), "تنظیم شد: " + btn.textContent);
  });
});

// تغییر درس وسط اجرا فقط برای سگمنت بعدی ذخیره می‌شود؛ سگمنت جاری قفل است
document.getElementById("timerSubject").addEventListener("change", function () {
  persistTimer();
});

function applyCustomTimer() {
  const input = document.getElementById("customTimerInput");
  if (!input) return;
  const minutes = Number(toEnglishDigits(input.value).trim());
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) {
    showToast("مدت سفارشی باید عددی بین ۱ تا ۲۴۰ دقیقه باشد.", true);
    input.focus();
    return;
  }
  setTimerPreset(minutes, "تنظیم شد: " + faNum(minutes) + " دقیقه سفارشی");
}

const customTimerBtn = document.getElementById("customTimerBtn");
if (customTimerBtn) customTimerBtn.addEventListener("click", applyCustomTimer);
const customTimerInput = document.getElementById("customTimerInput");
if (customTimerInput) {
  customTimerInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      applyCustomTimer();
    }
  });
}

document.getElementById("timerToggle").addEventListener("click", function () {
  if (timerRunning) {
    stopTimer("متوقف شد؛ ادامه از همین‌جا");
    persistTimer();
    return;
  }
  startTimer();
});

document.getElementById("timerReset").addEventListener("click", function () {
  stopTimer("تنظیم مجدد شد");
  offerDiscard(lastLoggedEntries);
  timerRemainingSec = timerTotalSec;
  timerLoggedSec = 0;
  renderTimer();
  persistTimer();
});

/* ---------- مرور هفتگی، خروجی و شروع هفته جدید ---------- */
const weeklyNoteEl = document.getElementById("weeklyNote");
const noteStatusEl = document.getElementById("noteStatus");

function loadWeeklyNote(preserveWhileFocused) {
  if (preserveWhileFocused && document.activeElement === weeklyNoteEl) return;
  weeklyNoteEl.value = state.weeklyNotes[saturdayKey()] || "";
  noteStatusEl.textContent = "تغییرات خودکار ذخیره می‌شوند";
}

function updateNoteStatus() {
  if (!storageOk) {
    noteStatusEl.textContent = "ذخیره‌سازی مرورگر در دسترس نیست؛ متن فقط تا بسته‌شدن صفحه می‌ماند";
    return;
  }
  const now = new Date();
  let dateText;
  try {
    dateText = new Intl.DateTimeFormat("fa-IR").format(now);
  } catch (e) {
    dateText = dateKey(now);
  }
  noteStatusEl.textContent = "ذخیره شد؛ " + dateText + " — ساعت " + fmtClock(now);
}

weeklyNoteEl.addEventListener("input", function () {
  state.weeklyNotes[saturdayKey()] = weeklyNoteEl.value;
  save();
  updateNoteStatus();
});

const insertTemplateBtn = document.getElementById("insertTemplateBtn");
if (insertTemplateBtn) {
  insertTemplateBtn.addEventListener("click", function () {
    const counters = getWeekCounters();
    const lines = activeHabits().map(function (d) {
      return "- " + d.label + ": " + faNum(counters[d.id] || 0) + " از " + faNum(d.target) + " " + d.unit;
    });
    const tpl =
      "\n\nمرور هفته — شروع شنبه " + faShortDate(saturdayKey()) + "\n" +
      lines.join("\n") + "\n" +
      "سبز بود:\nقرمز شد:\nهفته بعد فقط این تغییر را می‌دهم:\n";
    weeklyNoteEl.value = (weeklyNoteEl.value.trim() ? weeklyNoteEl.value.replace(/\s*$/, "\n") : "") + tpl;
    weeklyNoteEl.dispatchEvent(new Event("input"));
    weeklyNoteEl.focus();
    weeklyNoteEl.scrollTop = weeklyNoteEl.scrollHeight;
  });
}

document.getElementById("exportBtn").addEventListener("click", function () {
  const payload = {
    app: "personal-os-dashboard",
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    data: state
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const today = toJalali(new Date());
  a.download = "personal-os-backup-" + today.year + "-" + pad2(today.month) + "-" + pad2(today.day) + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  markExported();
  showToast("فایل پشتیبان دانلود شد");
});

const restoreInput = document.getElementById("restoreInput");
const PRE_RESTORE_KEY = STORAGE_KEY + "-pre-restore";

function renderUndoImport() {
  let has = false;
  try { has = !!localStorage.getItem(PRE_RESTORE_KEY); } catch (e) {}
  document.getElementById("undoImportBtn").hidden = !has;
}

function undoImport() {
  let previous = null;
  try { previous = localStorage.getItem(PRE_RESTORE_KEY); } catch (e) {}
  if (!previous) return;
  try { localStorage.removeItem(PRE_RESTORE_KEY); } catch (e) {}
  applyRestoredState(normalizeState(JSON.parse(previous)), null, "به حالت قبل برگشت");
}

document.getElementById("undoImportBtn").addEventListener("click", function () {
  if (window.confirm("داده‌ها به حالت پیش از آخرین ادغام یا بازیابی برگردد؟ ثبت‌های بعد از آن پاک می‌شود.")) undoImport();
});

/* «فرستادن» فقط جایی که مرورگر اشتراک‌گذاری فایل دارد؛ فایل متنی است چون JSON را قبول نمی‌کنند */
function backupTextFile() {
  const payload = { app: "personal-os-dashboard", exportVersion: 1, exportedAt: new Date().toISOString(), data: state };
  const t = toJalali(new Date());
  return new File([JSON.stringify(payload)], "personal-os-backup-" + t.year + "-" + pad2(t.month) + "-" + pad2(t.day) + ".txt", { type: "text/plain" });
}

(function () {
  const btn = document.getElementById("shareBtn");
  if (!navigator.share || !navigator.canShare || !navigator.canShare({ files: [backupTextFile()] })) return;
  btn.hidden = false;
  btn.addEventListener("click", function () {
    navigator.share({ files: [backupTextFile()] }).then(function () {
      markExported();
    }).catch(function () {});
  });
})();
renderUndoImport();

function applyImport(data, message, stampFrom) {
  const previous = JSON.stringify(state);
  try {
    localStorage.setItem(PRE_RESTORE_KEY, previous);
  } catch (e) {
    showToast("حافظه مرورگر پر است و نسخه برگشت ذخیره نشد؛ کاری انجام نشد.", true);
    return;
  }
  applyRestoredState(data, { label: "بازگرداندن", onClick: undoImport }, message, stampFrom);
  renderUndoImport();
}

function mergePreview(incoming) {
  const merged = normalizeState(mergeStates(state, incoming));
  const before = fingerprints(state);
  const after = fingerprints(merged);
  let changed = 0, added = 0, removed = 0;
  Object.keys(before).forEach(function (k) {
    if (!(k in after)) removed += 1;
    else if (before[k] !== after[k]) changed += 1;
  });
  Object.keys(after).forEach(function (k) {
    if (!(k in before)) added += 1;
  });
  return { total: changed + added + removed, changed: changed, added: added, removed: removed };
}

function mergeBackup(incoming) {
  applyImport(normalizeState(mergeStates(state, incoming)), "داده دو دستگاه ادغام شد");
}

function applyRestoredState(restored, undo, message, stampFrom) {
  state = restored;
  // بازیابی روی دستگاهی که تغییر داشته، خودش «تغییر تازه» است تا ادغام بعدی آن را برنگرداند
  rememberState(stampFrom || state);
  memoryState = state;
  skipPreSaveMerge = true;
  try { save(); } finally { skipPreSaveMerge = false; }
  applyNames();
  renderUndoImport();
  activeDayKey = dateKey();
  activeWeekKey = saturdayKey();
  renderHeader();
  renderSchedule();
  renderDailyLog();
  renderTasks();
  renderFloors();
  loadWeeklyNote();
  renderReport();
  renderExtras();
  if (typeof renderUpgrade === "function") renderUpgrade();
  showToast(message || "پشتیبان با موفقیت بازیابی شد", false, undo);
}

let importMode = "replace";

document.getElementById("mergeBtn").addEventListener("click", function () {
  importMode = "merge";
  restoreInput.value = "";
  restoreInput.click();
});

document.getElementById("restoreBtn").addEventListener("click", function () {
  importMode = "replace";
  restoreInput.value = "";
  restoreInput.click();
});

restoreInput.addEventListener("change", function () {
  const file = restoreInput.files && restoreInput.files[0];
  restoreInput.value = "";
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    showToast("حجم فایل پشتیبان بیش از حد مجاز است.", true);
    return;
  }
  const reader = new FileReader();
  reader.onload = function () {
    let parsed;
    try {
      parsed = JSON.parse(String(reader.result).replace(/^\uFEFF/, ""));
    } catch (e) {
      showToast("فایل انتخاب‌شده JSON معتبر نیست.", true);
      return;
    }
    const exportVersion = parsed && typeof parsed === "object" ? parsed.exportVersion : undefined;
    if (typeof exportVersion === "number" && exportVersion > 1) {
      showToast("نسخه فایل پشتیبان (" + faNum(exportVersion) + ") از نسخه پشتیبانی‌شده جدیدتر است؛ اول داشبورد را به‌روز کن.", true);
      return;
    }
    const raw = extractBackupState(parsed);
    if (!raw) {
      showToast("ساختار فایل پشتیبان با این داشبورد سازگار نیست.", true);
      return;
    }
    const restored = normalizeState(raw);
    if (importMode === "merge") {
      const preview = mergePreview(restored);
      if (!preview.total) {
        showToast("ادغام تغییری ایجاد نمی‌کند؛ داده این دستگاه با فایل یکی است.");
        return;
      }
      const okMerge = window.confirm(
        "با ادغام این فایل، " + faNum(preview.total) + " رکورد تغییر می‌کند (" +
        faNum(preview.added) + " افزوده، " + faNum(preview.changed) + " جایگزین با تغییر تازه‌تر، " +
        faNum(preview.removed) + " حذف).\nادامه بدهم؟ وضعیت فعلی قبل از ادغام قابل برگرداندن است."
      );
      if (!okMerge) return;
      mergeBackup(restored);
      return;
    }
    const nearlyEmpty = !raw.plan && !countLoggedDays(restored) && !Object.keys(restored.study).length &&
      !Object.keys(restored.work).length;
    const summary = (nearlyEmpty ? "هشدار: این فایل تقریباً خالی است.\n" : "") +
      "داده‌های فعلی با این پشتیبان جایگزین شوند؟\n" +
      faNum(countLoggedDays(restored)) + " روز لاگ، " +
      faNum(restored.customTasks.length) + " کار شخصی و " +
      faNum(Object.keys(restored.study).length) + " روز مطالعه و " +
      faNum(Object.keys(restored.work).length) + " روز کارکرد در فایل است.\n" +
      "الان داری: " + faNum(countLoggedDays(state)) + " روز لاگ، " + faNum(Object.keys(state.study).length) +
      " روز مطالعه و " + faNum(Object.keys(state.work).length) + " روز کارکرد.";
    if (!window.confirm(summary)) return;
    // اگر این دستگاه تغییر ثبت‌شده داشته، تفاوت‌های بازیابی زمان تازه می‌گیرند
    const stampFrom = hasUserChanges(state) ? state : null;
    applyImport(restored, "پشتیبان با موفقیت بازیابی شد", stampFrom);
  };
  reader.onerror = function () {
    showToast("خواندن فایل پشتیبان ممکن نشد.", true);
  };
  reader.readAsText(file, "utf-8");
});

/* ---------- حالت شب / روز ---------- */
function updateThemeToggle() {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  const btn = document.getElementById("themeToggle");
  if (btn) {
    const labelEl = document.getElementById("themeToggleLabel");
    if (labelEl) labelEl.textContent = dark ? "حالت روز" : "حالت شب";
    else btn.textContent = dark ? "حالت روز" : "حالت شب";
    btn.setAttribute("aria-pressed", dark ? "true" : "false");
    btn.title = dark ? "رفتن به حالت روز" : "رفتن به حالت شب";
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#0d0c18" : "#1d1b36");
}

function applyTheme(dark) {
  if (dark) {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  try { localStorage.setItem(THEME_KEY, dark ? "dark" : "light"); } catch (e) {}
  updateThemeToggle();
}

function applySystemThemePreference() {
  const prefersDark = !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  if (prefersDark) {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

const themeBtn = document.getElementById("themeToggle");
if (themeBtn) {
  themeBtn.addEventListener("click", function () {
    const dark = document.documentElement.getAttribute("data-theme") !== "dark";
    applyTheme(dark);
  });
}

if (window.matchMedia) {
  const darkMq = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystemThemeChange = function () {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    if (saved) return;
    applySystemThemePreference();
    updateThemeToggle();
  };
  if (darkMq.addEventListener) darkMq.addEventListener("change", onSystemThemeChange);
  else if (darkMq.addListener) darkMq.addListener(onSystemThemeChange);
}

/* ---------- همگام‌سازی بین تب‌ها و ناوبری ---------- */
function syncThemeFromStorage() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark") document.documentElement.setAttribute("data-theme", "dark");
    else if (saved === "light") document.documentElement.removeAttribute("data-theme");
    else applySystemThemePreference();
  } catch (e) {}
  updateThemeToggle();
}

window.addEventListener("storage", function (event) {
  if (event.key === THEME_KEY) {
    syncThemeFromStorage();
    return;
  }
  if (event.key === TIMER_KEY) {
    restoreTimerState();
    return;
  }
  if (event.key === STORAGE_KEY || event.key === null) {
    if (event.key === null) {
      syncThemeFromStorage();
      restoreTimerState();
    }
    state = loadState();
    rememberState(state);
    memoryState = state;
    activeDayKey = dateKey();
    activeWeekKey = saturdayKey();
    refreshAll();
    renderExtras();
    if (typeof renderUpgrade === "function") renderUpgrade();
  }
});

/* تب‌ها: هر بخش با data-view به یک تب تعلق دارد؛ آدرس (#plan و …) تب را نگه می‌دارد */
const navLinks = Array.prototype.slice.call(document.querySelectorAll(".quick-nav a"));

function showView(name) {
  navLinks.forEach(function (link) {
    if (link.getAttribute("data-tab") === name) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
    link.classList.toggle("active", link.getAttribute("data-tab") === name);
  });
  document.querySelectorAll("[data-view]").forEach(function (el) {
    el.classList.toggle("view-off", el.getAttribute("data-view") !== name);
  });
}

function viewFromHash() {
  const id = location.hash.slice(1);
  if (navLinks.some(function (l) { return l.getAttribute("data-tab") === id; })) return id;
  const el = id && document.getElementById(id);
  const holder = el && el.closest("[data-view]");
  return holder ? holder.getAttribute("data-view") : "";
}

navLinks.forEach(function (link) {
  link.addEventListener("click", function (event) {
    event.preventDefault();
    const name = link.getAttribute("data-tab");
    history.replaceState(null, "", "#" + name);
    showView(name);
    window.scrollTo({ top: 0, behavior: "instant" });
  });
});
window.addEventListener("hashchange", function () {
  const name = viewFromHash();
  if (name) showView(name);
});
showView(viewFromHash() || "today");

/* ---------- به‌روزرسانی خودکار زمان و تغییر روز ---------- */
let activeDayKey = dateKey();
let activeWeekKey = saturdayKey();

function refreshAll() {
  applyNames();
  renderHeader();
  renderSchedule();
  renderDailyLog();
  renderTasks();
  renderFloors();
  loadWeeklyNote(true);
  renderReport();
}

function onDayChanged() {
  if (typeof syncPlanDayToToday === "function") syncPlanDayToToday();
  if (typeof syncWorkMonthToToday === "function") syncWorkMonthToToday();
  renderExtras();
  if (typeof renderUpgrade === "function") renderUpgrade();
  renderDailyLog();
  renderTasks();
  renderFloors();
  loadWeeklyNote();
  renderReport();
}

let lastClockMinuteKey = "";

function refreshClockDrivenUI() {
  const now = new Date();
  const dayNow = dateKey();
  const weekNow = saturdayKey();
  const minuteKey = dayNow + " " + now.getHours() + ":" + now.getMinutes();
  if (minuteKey !== lastClockMinuteKey) {
    lastClockMinuteKey = minuteKey;
    renderHeader();
    renderSchedule();
  }
  if (dayNow !== activeDayKey || weekNow !== activeWeekKey) {
    activeDayKey = dayNow;
    activeWeekKey = weekNow;
    onDayChanged();
  }
}

document.addEventListener("visibilitychange", function () {
  if (document.hidden) return;
  if (timerRunning) tickTimer();
  refreshClockDrivenUI();
});

window.addEventListener("focus", function () {
  if (timerRunning) tickTimer();
  refreshClockDrivenUI();
});

/* ---------- اجرا ---------- */
storageOk = detectStorage();
updateStorageWarning();
updateStorageEstimate();
requestPersistentStorageSoon();
updateThemeToggle();
applyNames();
restoreTimerState();
setTaskFilter(selectedDur);
renderHeader();
renderSchedule();
renderDailyLog();
renderTasks();
renderFloors();
loadWeeklyNote();
renderReport();
setInterval(refreshClockDrivenUI, 15000);

if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  });
}
