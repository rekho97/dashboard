"use strict";

/* داده‌های برنامه قابل ویرایش: الگوی هفتگی، تغییرات تاریخ‌دار، کارهای عقب‌افتاده،
   ساعت مطالعه، موضوعات گفتگو و تنظیمات. پیش از app.js بارگذاری می‌شود.
   روزها مطابق Date.getDay هستند: ۰ یکشنبه تا ۶ شنبه. زمان‌ها «دقیقه از ابتدای روز»اند. */

const BLOCK_TYPES = {
  cfa: "CFA", phd: "دکتری", free: "مطالعه آزاد", sport: "ورزش", fiancee: "نامزد",
  family: "خانواده و دوستان", rest: "استراحت", duty: "خدمت", commute: "رفت‌وآمد",
  sleep: "خواب", other: "سایر"
};
const STUDY_SUBJECTS = { cfa: "CFA", phd: "دکتری", free: "مطالعه آزاد" };
/* نوع‌ها و درس‌های پایه؛ کاربر می‌تواند نوع تازه هم بسازد */
const BUILTIN_TYPES = Object.keys(BLOCK_TYPES);
const BASE_TYPE_NAMES = Object.assign({}, BLOCK_TYPES);
const BASE_SUBJECTS = Object.keys(STUDY_SUBJECTS);
const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]{0,48}$/;

/* کلیدهای درسِ یک یا چند رکورد مطالعه، به‌علاوه سه درس پایه */
function subjectKeys() {
  const seen = {};
  BASE_SUBJECTS.forEach(function (k) { seen[k] = true; });
  Array.prototype.forEach.call(arguments, function (rec) {
    Object.keys(rec || {}).forEach(function (k) { if (SAFE_ID.test(k)) seen[k] = true; });
  });
  return Object.keys(seen);
}

const EXTRA_KEYS = ["settings", "plan", "backlog", "study", "talks", "work", "cfaTopics", "studyParts", "stamps"];

function block(start, end, type, title, desc) {
  const toMin = function (t) {
    const p = t.split(":");
    return Number(p[0]) * 60 + Number(p[1]);
  };
  return { s: toMin(start), e: toMin(end), type: type, title: title, desc: desc || "" };
}

function dutyDay(dutyFocus, eveningBlocks) {
  return [
    block("06:00", "06:40", "other", "بیداری و آماده‌شدن"),
    block("06:40", "07:30", "commute", "رفت‌وآمد", "مترو حدود ۵۰ دقیقه (فرصت پادکست یا فلش‌کارت)، موتور حدود ۳۰ دقیقه."),
    block("07:30", "16:30", "duty", "خدمت — وقت خالی: " + dutyFocus, "از بانک کار بردار؛ اگر قطع شد یک خط بنویس که از کجا ادامه بدهی."),
    block("16:30", "17:20", "commute", "برگشت به خانه"),
    block("17:20", "18:30", "rest", "ریکاوری", "دوش، غذا و استراحت؛ بدون درس.")
  ].concat(eveningBlocks, [
    block("22:45", "23:30", "other", "آماده‌سازی فردا و خاموشی", "کیف، لباس ورزش و سه کار فردا."),
    block("23:30", "24:00", "sleep", "خواب", "هدف فعلی: ۲۳:۳۰ تا ۶.")
  ]);
}

function defaultTemplate() {
  const dinner = block("20:00", "22:45", "family", "شام، خانواده و تفریح سبک");
  const t = {};
  t[6] = dutyDay("CFA", [block("18:30", "20:00", "sport", "بدنسازی"), dinner]);
  t[0] = dutyDay("CFA", [block("18:30", "22:45", "fiancee", "وقت با نامزد", "دیدار و صحبت؛ بدون درس.")]);
  t[1] = dutyDay("CFA", [block("18:30", "20:00", "sport", "هوازی"), dinner]);
  t[2] = dutyDay("دکتری سبک", [block("18:30", "22:45", "fiancee", "وقت با نامزد", "دیدار و صحبت؛ بدون درس.")]);
  t[3] = dutyDay("مطالعه آزاد", [block("18:30", "22:45", "rest", "استراحت / خانواده", "بدون مطالعه اجباری.")]);
  t[4] = [
    block("07:00", "08:30", "other", "صبح آرام"),
    block("08:30", "11:45", "cfa", "CFA عمیق", "دو دور ۹۰ دقیقه‌ای با یک استراحت؛ همراه تمرین."),
    block("11:45", "13:00", "sport", "بدنسازی"),
    block("13:00", "17:00", "rest", "ناهار و استراحت"),
    block("17:00", "22:00", "family", "دوستان و خانواده"),
    block("22:00", "23:30", "rest", "وقت آزاد"),
    block("23:30", "24:00", "sleep", "خواب")
  ];
  t[5] = [
    block("07:00", "09:30", "other", "صبح آرام"),
    block("09:30", "11:30", "phd", "دکتری", "تست یا یک مبحث اصلی."),
    block("11:30", "15:00", "family", "ناهار خانواده و استراحت"),
    block("15:00", "21:00", "fiancee", "وقت با نامزد", "فرصت صحبت درباره موضوعات مهم."),
    block("21:00", "21:30", "other", "مرور هفته و چیدن هفته بعد"),
    block("21:30", "23:30", "rest", "آماده‌سازی فردا و تفریح سبک"),
    block("23:30", "24:00", "sleep", "خواب")
  ];
  return t;
}

/* نام‌هایی که هر کاربر برای خودش تنظیم می‌کند. متن‌ها با {main} و {second} و {partner} و {work} نوشته می‌شوند. */
const GENERIC_NAMES = { main: "آزمون اصلی", second: "آزمون دوم", partner: "همراه", work: "کار" };
/* داده‌ای که پیش از تنظیم‌پذیر شدن نام‌ها ذخیره شده، همان نام‌ها و مبحث‌های قبلی را نگه می‌دارد */
const LEGACY_NAMES = { main: "CFA", second: "دکتری", partner: "نامزد", work: "خدمت" };
const LEGACY_TOPICS = [
  ["ethics", "Ethics"], ["quant", "Quantitative Methods"], ["econ", "Economics"],
  ["fsa", "Financial Statement Analysis"], ["corp", "Corporate Issuers"], ["equity", "Equity"],
  ["fixed", "Fixed Income"], ["deriv", "Derivatives"], ["alt", "Alternative Investments"],
  ["pm", "Portfolio Management"]
];

function fillNames(text) {
  return text.replace(/\{(main|second|partner|work)\}/g, function (m, key) { return state.settings.names[key]; });
}

function defaultSettings() {
  return {
    targets: {},
    names: Object.assign({}, GENERIC_NAMES),
    topics: [], // [{ id, name }]
    show: { work: true, partner: true, second: true },
    resumeNote: "", // «دفعه بعد از کجا ادامه بدهم»
    title: "", // عنوان داشبورد؛ خالی یعنی عنوان پیش‌فرض
    types: [], // [{ id, name, color, study }] نوع‌های تازه یا تغییر‌یافته
    habits: null, // null یعنی کف‌های پیش‌فرض
    offDays: [4, 5], // مطابق getDay: پنجشنبه و جمعه
    hiddenTasks: [], // کارهای آماده‌ای که کاربر حذف کرده
    cfaWeeklyHours: 9,
    cfaTotalHours: 300,
    phdWeeklyHours: 3,
    dutyStart: 450, // ۷:۳۰
    dutyEnd: 990,   // ۱۶:۳۰
    trackStart: "", // اولین روز ثبت کارکرد و کسری مطالعه
    dutyUntil: "", // خالی یعنی تاریخ پایان ندارد
    leaveQuota: 0, // سهمیه مرخصی باقی‌مانده خدمت؛ صفر یعنی وارد نشده
    examPhd: "2028-02-01", // حدود بهمن ۱۴۰۶
    examCfa: "2027-08-25"  // تقریبی؛ بعد از ثبت‌نام دقیقش را وارد کن
  };
}

function extraDefaults() {
  return {
    settings: defaultSettings(),
    plan: { template: defaultTemplate(), overrides: {} },
    backlog: [],
    study: {},
    talks: [],
    work: {},
    cfaTopics: {},
    studyParts: {},
    stamps: {}
  };
}

function newId(prefix) {
  return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
}

function cleanText(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function normalizeBlock(raw) {
  if (!raw || typeof raw !== "object") return null;
  const s = Math.round(Number(raw.s));
  const e = Math.round(Number(raw.e));
  const title = cleanText(raw.title, 120);
  if (!title || !(s >= 0 && e > s && e <= 1440)) return null;
  return {
    s: s, e: e, title: title,
    type: SAFE_ID.test(raw.type) ? raw.type : "other",
    desc: cleanText(raw.desc, 300)
  };
}

function normalizeBlocks(list) {
  return list.map(normalizeBlock).filter(Boolean).sort(function (a, b) { return a.s - b.s; });
}

function normalizeExtras(raw, next) {
  const obj = function (v) { return !!v && typeof v === "object" && !Array.isArray(v); };
  const dayRe = /^\d{4}-\d{2}-\d{2}$/;

  const hasOldData = obj(raw.settings) || (obj(raw.daily) && Object.keys(raw.daily).length > 0);
  if (hasOldData && !(obj(raw.settings) && obj(raw.settings.names))) {
    next.settings.names = Object.assign({}, LEGACY_NAMES);
    next.settings.topics = LEGACY_TOPICS.map(function (t) { return { id: t[0], name: t[1] }; });
    next.settings.dutyUntil = "2027-07-22";
  }

  if (obj(raw.settings)) {
    const src = raw.settings;
    if (obj(src.names)) {
      Object.keys(GENERIC_NAMES).forEach(function (k) {
        next.settings.names[k] = cleanText(src.names[k], 30) || GENERIC_NAMES[k];
      });
    }
    if (obj(src.show)) {
      next.settings.show = { work: src.show.work !== false, partner: src.show.partner !== false, second: src.show.second !== false };
    }
    next.settings.resumeNote = cleanText(src.resumeNote, 160);
    next.settings.title = cleanText(src.title, 60);
    if (Array.isArray(src.types)) {
      const seenTypes = {};
      next.settings.types = src.types.filter(function (t) { return obj(t) && SAFE_ID.test(t.id); }).map(function (t) {
        let id = t.id;
        while (seenTypes[id]) id = newId("type");
        seenTypes[id] = true;
        return {
          id: id, name: cleanText(t.name, 30),
          color: /^#[0-9a-fA-F]{6}$/.test(t.color) ? t.color : "", study: t.study === true
        };
      }).slice(0, 40);
    }
    if (Array.isArray(src.habits)) {
      const seenHabits = {};
      next.settings.habits = src.habits.filter(function (h) {
        return obj(h) && SAFE_ID.test(h.id) && cleanText(h.label, 60);
      }).map(function (h) {
        if (seenHabits[h.id]) return null; // کف تکراری با همان شناسه جداگانه معنا ندارد
        seenHabits[h.id] = true;
        let label = cleanText(h.label, 60);
        // بلوک خواب برنامه نمونه ۲۳:۳۰ تا ۶:۰۰ است؛ نام قدیمی «۷ ساعته» با آن نمی‌خواند
        if (h.id === "sleep" && label === "خواب ۷ ساعته") label = "خواب شبانه";
        return {
          id: h.id, label: label, hint: cleanText(h.hint, 100),
          target: Math.max(1, Math.min(7, Math.round(Number(h.target)) || 1)),
          redline: h.redline === true, unit: cleanText(h.unit, 12) || "بار"
        };
      }).filter(Boolean).slice(0, 20);
    }
    if (Array.isArray(src.offDays)) {
      next.settings.offDays = [0, 1, 2, 3, 4, 5, 6].filter(function (d) { return src.offDays.indexOf(d) !== -1; });
    }
    if (Array.isArray(src.hiddenTasks)) {
      next.settings.hiddenTasks = src.hiddenTasks.filter(function (id) { return SAFE_ID.test(id); }).slice(0, 100);
    }
    if (Array.isArray(src.topics)) {
      const seenTopics = {};
      next.settings.topics = src.topics.filter(function (t) {
        return obj(t) && /^[A-Za-z0-9_-]+$/.test(t.id) && cleanText(t.name, 80);
      }).map(function (t) {
        let id = t.id;
        while (seenTopics[id]) id = newId("topic");
        seenTopics[id] = true;
        return { id: id, name: cleanText(t.name, 80) };
      }).slice(0, 60);
    }
    if (obj(src.targets)) {
      Object.keys(src.targets).forEach(function (k) {
        const n = Math.round(Number(src.targets[k]));
        if (n >= 1 && n <= 14) next.settings.targets[k] = n;
      });
    }
    if (Number(src.cfaWeeklyHours) > 0) next.settings.cfaWeeklyHours = Number(src.cfaWeeklyHours);
    if (Number(src.cfaTotalHours) > 0) next.settings.cfaTotalHours = Number(src.cfaTotalHours);
    if (dayRe.test(src.examPhd)) next.settings.examPhd = src.examPhd;
    if (dayRe.test(src.examCfa)) next.settings.examCfa = src.examCfa;
    if (Number(src.phdWeeklyHours) > 0) next.settings.phdWeeklyHours = Number(src.phdWeeklyHours);
    const start = Math.round(Number(src.dutyStart));
    const end = Math.round(Number(src.dutyEnd));
    if (start >= 0 && end > start && end <= 1440) {
      next.settings.dutyStart = start;
      next.settings.dutyEnd = end;
    }
    if (dayRe.test(src.trackStart)) next.settings.trackStart = src.trackStart;
    if (dayRe.test(src.dutyUntil)) next.settings.dutyUntil = src.dutyUntil;
    if (Number(src.leaveQuota) > 0) next.settings.leaveQuota = Math.round(Number(src.leaveQuota));
  }

  if (obj(raw.plan)) {
    if (obj(raw.plan.template)) {
      for (let d = 0; d < 7; d++) {
        if (Array.isArray(raw.plan.template[d])) next.plan.template[d] = normalizeBlocks(raw.plan.template[d]);
      }
    }
    if (obj(raw.plan.overrides)) {
      Object.keys(raw.plan.overrides).forEach(function (day) {
        if (dayRe.test(day) && Array.isArray(raw.plan.overrides[day])) {
          next.plan.overrides[day] = normalizeBlocks(raw.plan.overrides[day]);
        }
      });
    }
  }

  if (Array.isArray(raw.backlog)) {
    const seenBacklog = {};
    raw.backlog.forEach(function (item) {
      if (!obj(item)) return;
      const title = cleanText(item.title, 120);
      if (!title) return;
      let backlogId = /^[A-Za-z0-9_-]+$/.test(item.id) ? item.id : newId("b");
      while (seenBacklog[backlogId]) backlogId = newId("b");
      seenBacklog[backlogId] = true;
      next.backlog.push({
        id: backlogId,
        title: title,
        type: SAFE_ID.test(item.type) ? item.type : "other",
        desc: cleanText(item.desc, 300),
        minutes: Math.max(0, Math.min(1440, Math.round(Number(item.minutes) || 0))),
        from: dayRe.test(item.from) ? item.from : ""
      });
    });
  }

  if (obj(raw.study)) {
    Object.keys(raw.study).forEach(function (day) {
      if (!dayRe.test(day) || !obj(raw.study[day])) return;
      const entry = {};
      subjectKeys(raw.study[day]).forEach(function (k) {
        entry[k] = Math.max(0, Math.min(1440, Math.round(Number(raw.study[day][k]) || 0)));
      });
      next.study[day] = entry;
    });
  }

  if (obj(raw.work)) {
    const minute = function (v) {
      const n = Math.round(Number(v));
      return v !== null && v !== "" && n >= 0 && n <= 1440 ? n : null;
    };
    Object.keys(raw.work).forEach(function (day) {
      const w = raw.work[day];
      if (!dayRe.test(day) || !obj(w)) return;
      if (["present", "leave", "sick", "mission", "holiday", "absent"].indexOf(w.status) === -1) return;
      next.work[day] = {
        status: w.status, inMin: minute(w.inMin), outMin: minute(w.outMin),
        leaveMin: minute(w.leaveMin) || 0, note: cleanText(w.note, 200)
      };
    });
  }

  if (obj(raw.cfaTopics)) {
    Object.keys(raw.cfaTopics).forEach(function (key) {
      const t = raw.cfaTopics[key];
      if (!/^[A-Za-z0-9_-]+$/.test(key) || !obj(t)) return;
      next.cfaTopics[key] = { read: t.read === true, practice: t.practice === true, review: t.review === true };
    });
  }

  if (obj(raw.studyParts)) {
    Object.keys(raw.studyParts).forEach(function (day) {
      if (!dayRe.test(day) || !obj(raw.studyParts[day])) return;
      Object.keys(raw.studyParts[day]).forEach(function (device) {
        const part = raw.studyParts[day][device];
        if (!/^[A-Za-z0-9-]+$/.test(device) || !obj(part)) return;
        const entry = {};
        subjectKeys(part).forEach(function (k) {
          entry[k] = Math.max(-1440, Math.min(1440, Math.round(Number(part[k]) || 0)));
        });
        if (!next.studyParts[day]) next.studyParts[day] = {};
        next.studyParts[day][device] = entry;
      });
    });
  }

  if (obj(raw.stamps)) {
    Object.keys(raw.stamps).forEach(function (key) {
      const at = Number(raw.stamps[key]);
      if (at > 0 && key.indexOf("|") > 0) next.stamps[key] = at;
    });
  }

  if (Array.isArray(raw.talks)) {
    const seenTalks = {};
    raw.talks.forEach(function (item) {
      if (!obj(item)) return;
      const topic = cleanText(item.topic, 120);
      if (!topic) return;
      let talkId = /^[A-Za-z0-9_-]+$/.test(item.id) ? item.id : newId("t");
      while (seenTalks[talkId]) talkId = newId("t");
      seenTalks[talkId] = true;
      next.talks.push({
        id: talkId,
        topic: topic,
        status: ["open", "talking", "done"].indexOf(item.status) !== -1 ? item.status : "open",
        note: typeof item.note === "string" ? item.note.slice(0, 2000) : ""
      });
    });
  }
  return next;
}

function blocksFor(date) {
  return state.plan.overrides[dateKey(date)] || state.plan.template[date.getDay()] || [];
}

/* ---------- تاریخ شمسی: ذخیره میلادی می‌ماند، نمایش و ورود شمسی است ---------- */
const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
const JALALI_FORMAT = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { year: "numeric", month: "numeric", day: "numeric" });

function toJalali(date) {
  const out = {};
  JALALI_FORMAT.formatToParts(date).forEach(function (p) {
    if (p.type === "year" || p.type === "month" || p.type === "day") out[p.type] = parseInt(p.value, 10);
  });
  return out;
}

/* نتیجه تاریخ میلادی است؛ روزی که در آن ماه نیست (مثلاً ۳۰ اسفند سال عادی) به آخر ماه برمی‌گردد */
function fromJalali(jy, jm, jd) {
  const offset = (jm <= 6 ? (jm - 1) * 31 : 186 + (jm - 7) * 30) + jd - 1;
  for (let delta = -4; delta <= 4; delta++) {
    const date = new Date(jy + 621, 2, 21 + offset + delta, 12);
    const j = toJalali(date);
    if (j.year === jy && j.month === jm && j.day === jd) return date;
  }
  return jd > 29 ? fromJalali(jy, jm, jd - 1) : null;
}
