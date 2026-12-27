"use strict";

/* ادغام داده دو دستگاه. هر «رکورد» (مثلاً کارکرد یک روز) زمان آخرین تغییرش را نگه می‌دارد
   و هنگام ادغام، تازه‌تر برنده است؛ حذف هم تغییر حساب می‌شود. بعد از plan-data.js و پیش از app.js. */

const DEVICE_KEY = "personal-os-device";
/* [مسیر در داده، آیا فهرستِ دارای شناسه است] */
const RECORD_GROUPS = [
  ["weeklyNotes"], ["work"], ["cfaTopics"],
  ["plan.template"], ["plan.overrides"], ["settings"], ["settings.targets"],
  ["settings.names"], ["settings.show"],
  ["customTasks", true], ["backlog", true], ["talks", true]
];

let lastRecords = {};

function deviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = newId("dev");
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch (e) {
    return "dev-memory";
  }
}

function stable(value) {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(function (k) { return JSON.stringify(k) + ":" + stable(value[k]); }).join(",") + "}";
  }
  return JSON.stringify(value);
}

function atPath(data, path) {
  return path.split(".").reduce(function (o, k) { return o[k]; }, data);
}

function flatten(data) {
  const out = {};
  RECORD_GROUPS.forEach(function (group) {
    const path = group[0];
    const box = atPath(data, path);
    if (group[1]) {
      box.forEach(function (item) { out[path + "|" + item.id] = item; });
      return;
    }
    Object.keys(box).forEach(function (k) {
      // trackStart خودکار است و در ادغام جداگانه حساب می‌شود
      if (path === "settings" && (k === "targets" || k === "names" || k === "show" || k === "trackStart")) return;
      out[path + "|" + k] = box[k];
    });
  });
  // لاگ روزانه تیک به تیک ادغام می‌شود؛ مقدار خالی رکورد حساب نمی‌شود
  Object.keys(data.daily).forEach(function (day) {
    Object.keys(data.daily[day]).forEach(function (field) {
      if (data.daily[day][field]) out["daily|" + day + "|" + field] = data.daily[day][field];
    });
  });
  Object.keys(data.taskDone).forEach(function (day) {
    (data.taskDone[day] || []).forEach(function (id) { out["taskDone|" + day + "|" + id] = true; });
  });
  Object.keys(data.studyParts).forEach(function (day) {
    Object.keys(data.studyParts[day]).forEach(function (device) {
      out["studyParts|" + day + "|" + device] = data.studyParts[day][device];
    });
  });
  return out;
}

/* آیا کاربر خودش چیزی را تغییر داده است؟ */
function hasUserChanges(data) {
  return Object.keys(data.stamps).some(function (k) { return k !== "settings|trackStart"; });
}

function fingerprints(data) {
  const flat = flatten(data);
  const out = {};
  Object.keys(flat).forEach(function (k) { out[k] = stable(flat[k]); });
  return out;
}

/* بعد از بارگذاری یا جایگزینی داده، تا همه رکوردها «تازه تغییرکرده» حساب نشوند */
function rememberState(data) {
  lastRecords = fingerprints(data);
}

function stampChanges(data) {
  const now = fingerprints(data);
  const at = Date.now();
  Object.keys(Object.assign({}, lastRecords, now)).forEach(function (k) {
    if (lastRecords[k] !== now[k]) data.stamps[k] = at;
  });
  lastRecords = now;
}

function partsSum(data, day, subject) {
  const parts = data.studyParts[day] || {};
  return Object.keys(parts).reduce(function (sum, d) { return sum + (parts[d][subject] || 0); }, 0);
}

function mergeStates(mine, theirs) {
  const result = JSON.parse(JSON.stringify(mine));
  const a = flatten(mine);
  const b = flatten(theirs);
  const keys = Object.assign({}, a, b, mine.stamps, theirs.stamps);
  const fresh = flatten(normalizeState({}));

  Object.keys(keys).forEach(function (key) {
    if (key === "settings|trackStart") return;
    const ta = mine.stamps[key] || 0;
    const tb = theirs.stamps[key] || 0;
    // بدون زمان تغییر در هر دو طرف: اگر این دستگاه هنوز مقدار پیش‌فرض دارد، داده طرف دیگر می‌ماند
    // «برنامه خالی» هم مثل نمونه، مقدار اولیه است: برنامه واقعی طرف دیگر را پاک نمی‌کند
    const blank = function (v) { return Array.isArray(v) && !v.length; };
    const untouched = !ta && !tb && b[key] !== undefined && !blank(b[key]) &&
      (blank(a[key]) || stable(a[key]) === stable(fresh[key]));
    const takeTheirs = tb > ta || (tb === ta && a[key] === undefined) || untouched;
    if (!takeTheirs) return;
    if (tb) result.stamps[key] = tb;
    const cut = key.indexOf("|");
    const path = key.slice(0, cut);
    const id = key.slice(cut + 1);
    const value = b[key] === undefined ? undefined : JSON.parse(JSON.stringify(b[key]));

    if (path === "taskDone") {
      const at = id.indexOf("|");
      if (at < 0) return;
      const day = id.slice(0, at);
      const task = id.slice(at + 1);
      const list = (result.taskDone[day] || []).filter(function (x) { return x !== task; });
      if (value) list.push(task);
      result.taskDone[day] = list;
      return;
    }
    if (path === "daily") {
      const parts = id.split("|");
      if (!result.daily[parts[0]]) {
        result.daily[parts[0]] = { sleep: false, phdDeep: false, cfa: false, sport: false, fiancee: false, recovery: false, energy: 0 };
      }
      result.daily[parts[0]][parts[1]] = value !== undefined ? value : parts[1] === "energy" ? 0 : false;
      return;
    }
    if (path === "studyParts") {
      const split = id.split("|");
      if (value === undefined) {
        // حذف صریح سهم یک دستگاه هم رکورد است و باید اعمال شود
        if (result.studyParts[split[0]]) delete result.studyParts[split[0]][split[1]];
        return;
      }
      if (!result.studyParts[split[0]]) result.studyParts[split[0]] = {};
      result.studyParts[split[0]][split[1]] = value;
      return;
    }
    const group = RECORD_GROUPS.find(function (g) { return g[0] === path; });
    if (!group) return;
    const box = atPath(result, path);
    if (group[1]) {
      const index = box.findIndex(function (item) { return item.id === id; });
      if (value === undefined) { if (index >= 0) box.splice(index, 1); }
      else if (index >= 0) box[index] = value;
      else box.push(value);
    } else if (value === undefined) {
      delete box[id];
    } else {
      box[id] = value;
    }
  });

  // ساعت مطالعه: سهم هر دستگاه جدا جمع می‌شود؛ بخش قدیمیِ بدون دستگاه یک بار حساب می‌شود
  const days = Object.assign({}, mine.study, theirs.study, result.studyParts);
  Object.keys(days).forEach(function (day) {
    const entry = {};
    subjectKeys(mine.study[day], theirs.study[day]).forEach(function (subject) {
      const base = function (data) { return ((data.study[day] || {})[subject] || 0) - partsSum(data, day, subject); };
      entry[subject] = Math.max(0, Math.max(base(mine), base(theirs)) + partsSum(result, day, subject));
    });
    result.study[day] = entry;
  });

  // ثبت کسری و کارکرد از زودترین روزی شروع می‌شود که یکی از دو دستگاه شروع کرده است
  const starts = [mine.settings.trackStart, theirs.settings.trackStart].filter(Boolean).sort();
  if (starts.length) result.settings.trackStart = starts[0];
  return result;
}
