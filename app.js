// Gym Scheduler (PWA-ready)
// Data model: { days: [ {id, name, exercises:[{id,name,weight,unit,sets,reps,note}]} ] }

const STORAGE_KEY = "gym_scheduler_v2";

let state = loadState();

const els = {
  dayName: document.getElementById("dayName"),
  addDayBtn: document.getElementById("addDayBtn"),
  days: document.getElementById("days"),

  exportBtn: document.getElementById("exportBtn"),
  importFileBtn: document.getElementById("importFileBtn"),
  importFile: document.getElementById("importFile"),
  clearBtn: document.getElementById("clearBtn"),
  ioStatus: document.getElementById("ioStatus"),

  copyPromptBtn: document.getElementById("copyPromptBtn"),
  importTextBtn: document.getElementById("importTextBtn"),
  replaceToggleBtn: document.getElementById("replaceToggleBtn"),
  importText: document.getElementById("importText"),
  pasteStatus: document.getElementById("pasteStatus"),
  promptPreview: document.getElementById("promptPreview"),
};

let importMode = "replace"; // replace | append
updateImportModeButton();

els.addDayBtn.addEventListener("click", () => {
  const name = (els.dayName.value || "").trim();
  if (!name) return;

  state.days.push({ id: uid(), name, exercises: [] });
  els.dayName.value = "";
  saveAndRender();
});

els.dayName.addEventListener("keydown", (e) => {
  if (e.key === "Enter") els.addDayBtn.click();
});

// Export current state as JSON file
els.exportBtn.addEventListener("click", () => {
  try {
    const data = JSON.stringify(state, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const stamp = new Date().toISOString().slice(0, 10);
    a.download = `gym-schedule-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus(els.ioStatus, "Exported JSON file.", "ok");
  } catch (err) {
    setStatus(els.ioStatus, `Export failed: ${err?.message || err}`, "bad");
  }
});

// Import from file
els.importFileBtn.addEventListener("click", () => els.importFile.click());
els.importFile.addEventListener("change", async () => {
  const file = els.importFile.files?.[0];
  els.importFile.value = "";
  if (!file) return;

  try {
    const text = await file.text();
    const imported = parseAndValidateState(text);
    applyImported(imported);
    setStatus(els.ioStatus, `Imported from file: ${file.name}`, "ok");
  } catch (err) {
    setStatus(els.ioStatus, `Import failed: ${err?.message || err}`, "bad");
  }
});

// Clear all
els.clearBtn.addEventListener("click", () => {
  if (!confirm("Clear all days and exercises on this device?")) return;
  state = { days: [] };
  saveAndRender();
  setStatus(els.ioStatus, "Cleared.", "ok");
});

// Manual paste import
els.importTextBtn.addEventListener("click", () => {
  try {
    const imported = parseAndValidateState(els.importText.value);
    applyImported(imported);
    setStatus(els.pasteStatus, "Imported pasted JSON.", "ok");
  } catch (err) {
    setStatus(els.pasteStatus, `Paste import failed: ${err?.message || err}`, "bad");
  }
});

// Toggle replace/append
els.replaceToggleBtn.addEventListener("click", () => {
  importMode = importMode === "replace" ? "append" : "replace";
  updateImportModeButton();
});

// Copy prompt for ChatGPT
els.copyPromptBtn.addEventListener("click", async () => {
  const prompt = buildChatGPTPrompt();
  try {
    await navigator.clipboard.writeText(prompt);
    setStatus(els.pasteStatus, "Copied prompt to clipboard.", "ok");
  } catch {
    // Fallback: select the pre block
    const range = document.createRange();
    range.selectNodeContents(els.promptPreview);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    setStatus(els.pasteStatus, "Select + copy the prompt shown below.", "ok");
  }
});

function updateImportModeButton() {
  els.replaceToggleBtn.textContent = `Mode: ${importMode === "replace" ? "Replace" : "Append"}`;
}

function applyImported(importedState) {
  if (importMode === "replace") {
    state = importedState;
  } else {
    // Append: add imported days with fresh ids to avoid collisions
    const cloned = deepClone(importedState);
    for (const d of cloned.days) {
      d.id = uid();
      for (const e of d.exercises) e.id = uid();
      state.days.push(d);
    }
  }
  saveAndRender();
}

function render() {
  els.days.innerHTML = "";

  // Update prompt preview every render so it matches the schema
  els.promptPreview.textContent = buildChatGPTPrompt();

  if (!state.days.length) {
    const empty = document.createElement("div");
    empty.className = "card";
    empty.textContent = "No days yet. Add one above, or import a JSON.";
    els.days.appendChild(empty);
    return;
  }

  for (const day of state.days) {
    const card = document.createElement("div");
    card.className = "card";

    const head = document.createElement("div");
    head.className = "day-head";

    const left = document.createElement("div");
    const title = document.createElement("div");
    title.className = "day-title";
    title.textContent = day.name;

    const count = document.createElement("div");
    count.className = "pill";
    count.textContent = `${day.exercises.length} exercise${day.exercises.length === 1 ? "" : "s"}`;

    left.appendChild(title);
    left.appendChild(count);

    const actions = document.createElement("div");
    actions.className = "row";

    const addExBtn = document.createElement("button");
    addExBtn.className = "secondary";
    addExBtn.textContent = "Add exercise";
    addExBtn.addEventListener("click", () => {
      const exName = prompt(`Add exercise for "${day.name}" (e.g. Bench Press)`);
      if (!exName) return;
      day.exercises.push({
        id: uid(),
        name: exName.trim(),
        weight: "",
        unit: "kg",
        sets: "",
        reps: "",
        note: ""
      });
      saveAndRender();
    });

    const renameBtn = document.createElement("button");
    renameBtn.className = "secondary";
    renameBtn.textContent = "Rename";
    renameBtn.addEventListener("click", () => {
      const next = prompt("Rename day:", day.name);
      if (!next) return;
      day.name = next.trim();
      saveAndRender();
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "danger";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => {
      if (!confirm(`Delete "${day.name}" and all its exercises?`)) return;
      state.days = state.days.filter(d => d.id !== day.id);
      saveAndRender();
    });

    actions.appendChild(addExBtn);
    actions.appendChild(renameBtn);
    actions.appendChild(deleteBtn);

    head.appendChild(left);
    head.appendChild(actions);

    card.appendChild(head);

    if (!day.exercises.length) {
      const msg = document.createElement("div");
      msg.className = "muted";
      msg.style.marginTop = "10px";
      msg.textContent = "No exercises yet. Tap “Add exercise”.";
      card.appendChild(msg);
    } else {
      for (const ex of day.exercises) {
        card.appendChild(renderExercise(day, ex));
      }
    }

    els.days.appendChild(card);
  }
}

function renderExercise(day, ex) {
  const wrap = document.createElement("div");
  wrap.className = "exercise";

  const exHead = document.createElement("div");
  exHead.className = "ex-head";

  const name = document.createElement("div");
  name.className = "ex-name";
  name.textContent = ex.name;

  const right = document.createElement("div");
  right.className = "row";

  const rename = document.createElement("button");
  rename.className = "secondary";
  rename.textContent = "Rename";
  rename.addEventListener("click", () => {
    const next = prompt("Rename exercise:", ex.name);
    if (!next) return;
    ex.name = next.trim();
    saveAndRender();
  });

  const del = document.createElement("button");
  del.className = "danger";
  del.textContent = "Remove";
  del.addEventListener("click", () => {
    if (!confirm(`Remove "${ex.name}" from "${day.name}"?`)) return;
    day.exercises = day.exercises.filter(e => e.id !== ex.id);
    saveAndRender();
  });

  right.appendChild(rename);
  right.appendChild(del);

  exHead.appendChild(name);
  exHead.appendChild(right);

  const grid = document.createElement("div");
  grid.className = "grid";

  const weight = inputField("Current weight", ex.weight, (v) => { ex.weight = v; autosave(); }, "number");
  weight.input.step = "0.25";
  weight.input.min = "0";

  const unit = selectField("Unit", ex.unit, ["kg", "lb"], (v) => { ex.unit = v; autosave(); });

  const sets = inputField("Sets", ex.sets, (v) => { ex.sets = v; autosave(); }, "text");
  const reps = inputField("Reps", ex.reps, (v) => { ex.reps = v; autosave(); }, "text");

  const note = textareaField("Note", ex.note, (v) => { ex.note = v; autosave(); });
  note.wrap.classList.add("full");

  grid.appendChild(weight.wrap);
  grid.appendChild(unit.wrap);
  grid.appendChild(sets.wrap);
  grid.appendChild(reps.wrap);
  grid.appendChild(note.wrap);

  wrap.appendChild(exHead);
  wrap.appendChild(grid);

  return wrap;
}

function inputField(label, value, onChange, type = "text") {
  const wrap = document.createElement("div");

  const l = document.createElement("div");
  l.className = "muted";
  l.textContent = label;

  const input = document.createElement("input");
  input.type = type;
  input.value = value ?? "";
  input.addEventListener("input", () => onChange(input.value));

  wrap.appendChild(l);
  wrap.appendChild(input);

  return { wrap, input };
}

function selectField(label, value, options, onChange) {
  const wrap = document.createElement("div");

  const l = document.createElement("div");
  l.className = "muted";
  l.textContent = label;

  const select = document.createElement("select");
  for (const opt of options) {
    const o = document.createElement("option");
    o.value = opt;
    o.textContent = opt;
    if (opt === value) o.selected = true;
    select.appendChild(o);
  }
  select.addEventListener("change", () => onChange(select.value));

  wrap.appendChild(l);
  wrap.appendChild(select);

  return { wrap, select };
}

function textareaField(label, value, onChange) {
  const wrap = document.createElement("div");

  const l = document.createElement("div");
  l.className = "muted";
  l.textContent = label;

  const ta = document.createElement("textarea");
  ta.value = value ?? "";
  ta.addEventListener("input", () => onChange(ta.value));

  wrap.appendChild(l);
  wrap.appendChild(ta);

  return { wrap, ta };
}

function autosave() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function saveAndRender() {
  autosave();
  render();
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { days: [] };
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.days)) return { days: [] };

    // Minimal normalization
    for (const d of parsed.days) {
      d.id ||= uid();
      d.name = String(d.name ?? "Day");
      if (!Array.isArray(d.exercises)) d.exercises = [];
      for (const e of d.exercises) {
        e.id ||= uid();
        e.name = String(e.name ?? "Exercise");
        e.weight = e.weight ?? "";
        e.unit = e.unit === "lb" ? "lb" : "kg";
        e.sets = e.sets ?? "";
        e.reps = e.reps ?? "";
        e.note = e.note ?? "";
      }
    }

    return parsed;
  } catch {
    return { days: [] };
  }
}

function parseAndValidateState(text) {
  const raw = (text || "").trim();
  if (!raw) throw new Error("Empty input.");

  let obj;
  try {
    obj = JSON.parse(raw);
  } catch {
    throw new Error("That isn't valid JSON.");
  }

  if (!obj || typeof obj !== "object") throw new Error("JSON must be an object.");
  if (!Array.isArray(obj.days)) throw new Error("JSON must have a 'days' array.");

  // Normalize + validate
  const out = { days: [] };
  for (const d of obj.days) {
    const dayName = String(d?.name ?? "Day").trim() || "Day";
    const exs = Array.isArray(d?.exercises) ? d.exercises : [];
    const day = { id: uid(), name: dayName, exercises: [] };

    for (const e of exs) {
      const exName = String(e?.name ?? "Exercise").trim() || "Exercise";
      day.exercises.push({
        id: uid(),
        name: exName,
        weight: e?.weight ?? "",
        unit: e?.unit === "lb" ? "lb" : "kg",
        sets: e?.sets ?? "",
        reps: e?.reps ?? "",
        note: e?.note ?? ""
      });
    }

    out.days.push(day);
  }

  return out;
}

function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function deepClone(x) {
  return JSON.parse(JSON.stringify(x));
}

function setStatus(el, msg, kind) {
  el.textContent = msg;
  el.className = "status" + (kind ? ` ${kind}` : "");
}

function buildChatGPTPrompt() {
  return `You are converting a gym plan into JSON for my offline workout schedule app.

Rules:
- Output ONLY valid JSON. No markdown, no commentary.
- JSON schema must be exactly: {
  "days": [
    {
      "name": string,
      "exercises": [
        {
          "name": string,
          "weight": string,
          "unit": "kg" | "lb",
          "sets": string,
          "reps": string,
          "note": string
        }
      ]
    }
  ]
}
- Leave "weight" blank unless the user explicitly provides a weight.
- If units aren't specified, default to kg.
- Convert common formats like "3x8" into sets="3", reps="8".
- Rep ranges like "6-10" should be reps="6-10".
- If sets/reps aren't given, leave them blank.

Input plan (convert this):
<<<PASTE_PLAN_HERE>>>`;
}

render();

// Optional: service worker placeholder (add sw.js if you want offline caching on iOS)
if ("serviceWorker" in navigator) {
  // navigator.serviceWorker.register("sw.js");
}
