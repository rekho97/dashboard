"use strict";

/* کارت «شخصی‌سازی»: پالت رنگ، عنوان، نوع فعالیت‌ها، کف‌های هفتگی و روزهای تعطیل. بعد از upgrade.js اجرا می‌شود. */

const PALETTE_KEY = "personal-os-palette";
const TYPE_DEFAULT_COLORS = {
  cfa: "#2563eb", phd: "#8b3fd1", free: "#0e7490", sport: "#16834a", fiancee: "#c43d6b", family: "#c2560f",
  rest: "#0f8a7e", duty: "#8a6d2f", sleep: "#56609a", commute: "#66667f", other: "#66667f"
};
/* این چهار نام در جاهای دیگر برنامه هم به کار می‌روند */
const NAMED_TYPES = { cfa: "main", phd: "second", fiancee: "partner", duty: "work" };

function applyPalette(name) {
  document.documentElement.setAttribute("data-palette", name);
  document.querySelectorAll("[data-palette-pick]").forEach(function (btn) {
    const active = btn.getAttribute("data-palette-pick") === name;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

document.querySelectorAll("[data-palette-pick]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    const name = btn.getAttribute("data-palette-pick");
    try { localStorage.setItem(PALETTE_KEY, name); } catch (e) {}
    applyPalette(name);
  });
});

function customChanged() {
  namesChanged();
  renderDailyLog();
}

/* رکورد تنظیم یک نوع؛ اگر نبود ساخته می‌شود */
function typeRecord(id) {
  let rec = state.settings.types.find(function (t) { return t.id === id; });
  if (!rec) {
    rec = { id: id, name: "", color: "", study: false };
    state.settings.types.push(rec);
  }
  return rec;
}

/* پیش از اولین تغییر، کف‌های پیش‌فرض به فهرست خود کاربر کپی می‌شوند */
function ownHabits() {
  if (!state.settings.habits) state.settings.habits = allHabits();
  return state.settings.habits;
}

function editInput(type, value, label, onChange) {
  const input = makeEl("input");
  input.type = type;
  input.value = value;
  input.setAttribute("aria-label", label);
  input.addEventListener("change", function () { onChange(input.value); });
  return input;
}

function editCheck(text, checked, onChange) {
  const label = makeEl("label", "check-line");
  const input = makeEl("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", function () { onChange(input.checked); });
  label.appendChild(input);
  label.appendChild(document.createTextNode(" " + text));
  return label;
}

function renderTypeRows() {
  const list = $("typeRows");
  list.innerHTML = "";
  Object.keys(BLOCK_TYPES).forEach(function (id) {
    const builtin = BUILTIN_TYPES.indexOf(id) !== -1;
    const rec = state.settings.types.find(function (t) { return t.id === id; }) || {};
    const li = makeEl("li");
    li.appendChild(editInput("color", rec.color || TYPE_DEFAULT_COLORS[id] || "#8b8ba3", "رنگ " + BLOCK_TYPES[id], function (value) {
      typeRecord(id).color = value;
      customChanged();
    }));
    const name = editInput("text", BLOCK_TYPES[id], "نام نوع فعالیت", function (value) {
      const text = cleanText(value, 30);
      if (NAMED_TYPES[id]) state.settings.names[NAMED_TYPES[id]] = text || GENERIC_NAMES[NAMED_TYPES[id]];
      else typeRecord(id).name = text;
      customChanged();
    });
    name.maxLength = 30;
    li.appendChild(name);
    if (!builtin) {
      li.appendChild(editCheck("درس", !!rec.study, function (on) {
        typeRecord(id).study = on;
        customChanged();
      }));
      li.appendChild(smallButton("حذف", function () {
        const recordedMinutes = Object.keys(state.study).reduce(function (sum, day) {
          return sum + (((state.study[day] || {})[id]) || 0);
        }, 0);
        const studyWarn = recordedMinutes > 0
          ? "\n" + faNum(recordedMinutes) + " دقیقه مطالعه برای این نوع ثبت شده و بعد از حذف در فهرست درس‌ها دیده نمی‌شود (در گزارش ماه با شناسه نوع می‌ماند)."
          : "";
        if (!window.confirm("نوع «" + BLOCK_TYPES[id] + "» حذف شود؟ بلوک‌های آن «سایر» نشان داده می‌شوند." + studyWarn)) return;
        const before = state.settings.types.slice();
        state.settings.types = state.settings.types.filter(function (t) { return t.id !== id; });
        customChanged();
        showToast("نوع حذف شد", false, {
          label: "بازگرداندن",
          onClick: function () { state.settings.types = before; customChanged(); }
        });
      }));
    }
    list.appendChild(li);
  });
}

function renderHabitRows() {
  const list = $("habitRows");
  list.innerHTML = "";
  allHabits().forEach(function (h) {
    const change = function (field, value) {
      const own = ownHabits().find(function (x) { return x.id === h.id; });
      own[field] = value;
      customChanged();
    };
    const li = makeEl("li");
    const label = editInput("text", fillNames(h.label), "عنوان", function (value) {
      const text = cleanText(value, 60);
      if (text) change("label", text);
      else renderHabitRows();
    });
    label.maxLength = 60;
    li.appendChild(label);
    const target = editInput("number", h.target, "هدف در هفته", function (value) {
      const n = Math.round(Number(value));
      if (n >= 1 && n <= 7) change("target", n);
      else renderHabitRows();
    });
    target.min = "1";
    target.max = "7";
    li.appendChild(target);
    const unit = editInput("text", h.unit, "واحد", function (value) {
      const text = cleanText(value, 12);
      if (text) change("unit", text);
      else renderHabitRows();
    });
    unit.maxLength = 12;
    li.appendChild(unit);
    li.appendChild(editCheck("خط قرمز", h.redline, function (on) { change("redline", on); }));
    li.appendChild(smallButton("حذف", function () {
      if (!window.confirm("«" + fillNames(h.label) + "» از کف‌ها و لاگ روزانه حذف شود؟")) return;
      state.settings.habits = ownHabits().filter(function (x) { return x.id !== h.id; });
      customChanged();
    }));
    list.appendChild(li);
  });
}

function renderOffDays() {
  const box = $("offDays");
  box.innerHTML = "";
  WEEK_ORDER.forEach(function (dow) {
    box.appendChild(editCheck(WEEKDAY_LONG[dow], state.settings.offDays.indexOf(dow) !== -1, function (on) {
      const rest = state.settings.offDays.filter(function (d) { return d !== dow; });
      state.settings.offDays = on ? rest.concat(dow).sort() : rest;
      customChanged();
    }));
  });
}

function renderCustom() {
  $("dashTitle").value = state.settings.title;
  renderTypeRows();
  renderHabitRows();
  renderOffDays();
}

$("dashTitle").addEventListener("change", function () {
  state.settings.title = cleanText($("dashTitle").value, 60);
  customChanged();
});

$("typeAdd").addEventListener("click", function () {
  state.settings.types.push({ id: newId("type"), name: "نوع تازه", color: "#64748b", study: false });
  customChanged();
});

$("habitAdd").addEventListener("click", function () {
  ownHabits().push({ id: newId("habit"), label: "مورد تازه", hint: "", target: 3, unit: "بار", redline: false });
  customChanged();
});

$("customReset").addEventListener("click", function () {
  if (!window.confirm("نوع‌ها، کف‌ها، تعطیلی‌ها و کارهای آماده به حالت اول برگردند؟")) return;
  Object.assign(state.settings, { types: [], habits: null, offDays: [4, 5], hiddenTasks: [], targets: {}, title: "" });
  customChanged();
});

let savedPalette = "";
try { savedPalette = localStorage.getItem(PALETTE_KEY) || ""; } catch (e) {}
applyPalette(savedPalette || "unisex");
renderCustom();
