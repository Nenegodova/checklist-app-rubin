import {
  DATA,
  DATA_VERSION,
  PRESET_LABELS,
  buildContentFilters,
  getPresetData,
} from "./checklist-data";
import {
  buildCollapsed,
  buildTasks,
  getHiddenByFiltersCount,
  getOverallProgress,
  getRelevantTasks,
  getVisibleTasks,
} from "./lib/checklist-state";
import { readStorageJSON } from "./lib/storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const METHODICHKA_URL = "#";

function renderText(text, dark) {
  if (!text) return null;
  const parts = text.split(/(\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/g);
  return parts.map((part, i) => {
    if (part.startsWith("*") && part.endsWith("*")) {
      return <strong key={i}>{part.slice(1, -1)}</strong>;
    }
    const match = part.match(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/);
    if (match) {
      const [, label, url] = match;
      return (
        <a key={i} href={url} target="_blank" rel="noreferrer"
          style={{
            display: "inline-flex", alignItems: "center", padding: "2px 8px", marginLeft: 6,
            borderRadius: 8, background: dark ? "#33334b" : "#e8e8ea", color: dark ? "#7ab7ff" : "#2563eb",
            textDecoration: "none", fontSize: 13, fontWeight: 500
          }}
        >{label}</a>
      );
    }
    return <span key={i}>{part}</span>;
  });
};

export default function App() {
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem("dark");
      if (saved !== null) return saved === "true";
      return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
    } catch {
      return false;
    }
  });

  const [preset, setPreset] = useState(() => localStorage.getItem("preset") || "default");
  const currentData = useMemo(() => getPresetData(preset), [preset]);
  const [contentFilters, setContentFilters] = useState(() => readStorageJSON("contentFilters") || buildContentFilters());
  const [focusMode, setFocusMode] = useState(false);
  const [notes, setNotesState] = useState(() => localStorage.getItem("notes") || "");
  const [notesOpen, setNotesOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState("saved");
  const [toast, setToast] = useState(null);
  const [undoState, setUndoState] = useState(null);
  const [bgImage, setBgImage] = useState(() => localStorage.getItem("bgImage") || "");
  const [tasks, setTasks] = useState(() => {
    const savedVersion = localStorage.getItem("version");
    const saved = readStorageJSON("checklist");
    if (savedVersion !== DATA_VERSION) {
      localStorage.removeItem("checklist");
      localStorage.removeItem("collapsed");
      localStorage.setItem("version", DATA_VERSION);
      return buildTasks(currentData);
    }
    return saved || buildTasks(currentData);
  });
  const [collapsed, setCollapsed] = useState(() => readStorageJSON("collapsed") || buildCollapsed(currentData));
  const [r, setR] = useState({ titleSize: 22, progressSize: 13, btnPad: "6px 10px", btnSize: 12 });

  const notesFabRef = useRef(null);
  const notesTextareaRef = useRef(null);
  const notesPopoverRef = useRef(null);
  const saveTimerRef = useRef(null);

  const markSaving = useCallback(() => {
    window.clearTimeout(saveTimerRef.current);
    setSaveStatus("saving");
  }, []);
  const scheduleSaved = useCallback(() => {
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => setSaveStatus("saved"), 420);
  }, []);
  const reportSaveError = useCallback(() => {
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => setSaveStatus("error"), 0);
  }, []);

  useEffect(() => {
    document.documentElement.className = dark ? "dark" : "";
    try {
      localStorage.setItem("dark", String(dark));
      scheduleSaved();
    } catch { reportSaveError(); }
  }, [dark, scheduleSaved, reportSaveError]);

  useEffect(() => {
    try {
      localStorage.setItem("preset", preset);
      localStorage.setItem("contentFilters", JSON.stringify(contentFilters));
      localStorage.setItem("checklist", JSON.stringify(tasks));
      localStorage.setItem("collapsed", JSON.stringify(collapsed));
      localStorage.setItem("notes", notes);
      localStorage.setItem("version", DATA_VERSION);
      scheduleSaved();
    } catch { reportSaveError(); }
  }, [preset, contentFilters, tasks, collapsed, notes, scheduleSaved, reportSaveError]);

  useEffect(() => {
    if (!notesOpen) return;
    notesTextareaRef.current?.focus();
    const closeOnEscape = (e) => { if (e.key === "Escape") setNotesOpen(false); };
    const closeOnOutside = (e) => {
      if (!notesPopoverRef.current?.contains(e.target) && !notesFabRef.current?.contains(e.target))
        setNotesOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("mousedown", closeOnOutside);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("mousedown", closeOnOutside);
    };
  }, [notesOpen]);

  useEffect(() => { if (!notesOpen) notesFabRef.current?.focus(); }, [notesOpen]);
  useEffect(() => () => window.clearTimeout(saveTimerRef.current), []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), toast.canUndo ? 8000 : 4200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const toggle = useCallback((cat, index) => {
    markSaving();
    setTasks((prev) => {
      const updated = prev[cat].map((t, i) => i === index ? { ...t, done: !t.done } : t);
      return { ...prev, [cat]: updated };
    });
  }, [markSaving]);

  const toggleFilter = useCallback((key) => {
    markSaving();
    setContentFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  }, [markSaving]);

  const enableAllFilters = useCallback(() => {
    markSaving();
    setContentFilters(buildContentFilters());
  }, [markSaving]);

  const switchPreset = useCallback((nextPreset) => {
    const nextData = getPresetData(nextPreset);
    markSaving();
    setPreset(nextPreset);
    setTasks(buildTasks(nextData));
    setCollapsed(buildCollapsed(nextData));
    setFocusMode(false);
    setToast({ message: `Формат «${PRESET_LABELS[nextPreset]}» выбран`, canUndo: false });
  }, [markSaving]);

  const resetFiltersAndCheckboxes = useCallback(() => {
    markSaving();
    setUndoState({ tasks, contentFilters });
    setContentFilters(buildContentFilters());
    setTasks(buildTasks(currentData));
    setToast({ message: "Отметки сняты, фильтры включены", canUndo: true });
  }, [contentFilters, currentData, markSaving, tasks]);

  const undoClear = useCallback(() => {
    if (!undoState) return;
    markSaving();
    setTasks(undoState.tasks);
    setContentFilters(undoState.contentFilters);
    setUndoState(null);
    setToast({ message: "Отметки и фильтры восстановлены", canUndo: false });
  }, [markSaving, undoState]);

  const hardReset = useCallback(() => {
    markSaving();
    setPreset("default");
    setContentFilters(buildContentFilters());
    setNotesState("");
    setFocusMode(false);
    setTasks(buildTasks(DATA));
    setCollapsed(buildCollapsed(DATA));
    setUndoState(null);
    setToast({ message: "Чек-лист сброшен, тема сохранена", canUndo: false });
  }, [markSaving]);

  const toggleCollapse = useCallback((cat) => {
    markSaving();
    setCollapsed((prev) => ({ ...prev, [cat]: !prev[cat] }));
  }, [markSaving]);

  const setNotes = useCallback((updater) => {
    markSaving();
    setNotesState((value) => typeof updater === "function" ? updater(value) : updater);
  }, [markSaving]);

  const handleBgFile = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const url = event.target?.result;
      if (typeof url === "string") {
        setBgImage(url);
        localStorage.setItem("bgImage", url);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const border = dark ? "#2F343C" : "#E5E7EB";
  const bg = dark ? "#111315" : "#F6F7F9";
  const titleColor = dark ? "#FFFFFF" : "#111827";
  const categoryColor = dark ? "#F3F4F6" : "#111827";
  const mutedColor = dark ? "#a1a1aa" : "#555";
  const controlBase = {
    height: 30,
    padding: r.btnPad,
    borderRadius: 8,
    fontSize: r.btnSize,
    lineHeight: "18px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    transition: "all 0.15s ease",
    boxShadow: "none",
    outline: "none",
  };
  const makeControl = (isDark) => ({
    ...controlBase,
    border: `1px solid ${isDark ? "#2a2a2e" : "#d1d5db"}`,
    background: isDark ? "#1A1D21" : "#ffffff",
    color: isDark ? "#e8e8ea" : "#111827",
  });
  const btn = makeControl(dark);

  const relevantTasks = useMemo(() => getRelevantTasks(tasks, contentFilters), [tasks, contentFilters]);
  const visibleTasks = useMemo(() => getVisibleTasks(relevantTasks, focusMode), [relevantTasks, focusMode]);
  const hiddenByFilters = getHiddenByFiltersCount(tasks, relevantTasks);
  const { done: doneTasks, total: totalTasks, percent } = getOverallProgress(relevantTasks);

  return (
    <div className={`app-container${dark ? " dark" : ""}`}
      style={{
        minHeight: "100vh",
        background: bgImage
          ? `url(${bgImage}) center/cover fixed`
          : bg,
        color: dark ? "#e8e8ea" : "#111",
        fontFamily: "system-ui, -apple-system, sans-serif",
        padding: "20px 0",
      }}
    >
      <div style={{ maxWidth: 1000, margin: "0 auto", padding: "0 20px" }}>

        {/* Шапка */}
        <div style={{
          display: "flex", alignItems: "flex-start", gap: 16,
          marginBottom: 20, flexWrap: "wrap",
        }}>
          <div style={{ flex: "1 1 300px" }}>
            <h1 style={{
              margin: 0, fontSize: r.titleSize, fontWeight: 700,
              lineHeight: 1.1, color: titleColor,
              textShadow: bgImage
                ? dark ? "0 2px 8px rgba(0,0,0,0.6)" : "0 2px 8px rgba(255,255,255,0.6)"
                : "none",
            }}>
              Чек-лист проверки
            </h1>
            <div style={{
              marginTop: 2, fontSize: r.progressSize, color: mutedColor,
              lineHeight: 1.4, display: "inline-flex", alignItems: "center", gap: 8
            }}>
              <span>{doneTasks}/{totalTasks} ({percent}%)</span>
              <a href={METHODICHKA_URL} target="_blank" rel="noreferrer"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 4,
                  fontSize: r.progressSize, fontWeight: 500,
                  color: dark ? "#7ab7ff" : "#2563eb",
                  textDecoration: "none",
                }}>
                📖 Методичка
              </a>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10, marginLeft: "auto" }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <button style={btn} onClick={() => setDark((v) => !v)}>
                {dark ? "☀️ Светлая" : "🌙 Тёмная"}
              </button>
              <button style={btn} onClick={() => document.getElementById("bg-input").click()}>
                🖼️ Загрузить фон
              </button>
              <input id="bg-input" type="file" accept="image/*" style={{ display: "none" }} onChange={handleBgFile} />
              {bgImage && (
                <button style={{ ...btn, color: "red" }} onClick={() => { setBgImage(""); localStorage.removeItem("bgImage"); }}>
                  ✖️ Убрать
                </button>
              )}
              <div style={{ position: "relative" }}>
                <select
                  style={{
                    height: 30, border: `1px solid ${dark ? "#2a2a2e" : "#d1d5db"}`,
                    borderRadius: 8, padding: "0 30px 0 10px",
                    background: dark ? "#1A1D21" : "#fff", color: dark ? "#e8e8ea" : "#111",
                    fontSize: r.btnSize, cursor: "pointer",
                  }}
                  value={preset}
                  onChange={(e) => switchPreset(e.target.value)}
                >
                  {Object.entries(PRESET_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>
              <button style={{ ...btn, color: "red" }} onClick={resetFiltersAndCheckboxes}>Сбросить</button>
              <button style={{ ...btn, color: "red" }} onClick={hardReset}>Полный сброс</button>
            </div>

            {/* Фильтры */}
            <div style={{ marginTop: 8, width: "100%" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: mutedColor, marginBottom: 4, textAlign: "center" }}>
                Контент
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4, justifyContent: "flex-end" }}>
                {Object.entries(contentFilters).map(([key, value]) => (
                  <button
                    key={key}
                    onClick={() => toggleFilter(key)}
                    style={{
                      ...btn, height: 26, padding: "3px 8px", fontSize: 11, fontWeight: value ? 700 : 400,
                      background: value ? "#FFDD2D" : dark ? "#1A1D21" : "#fff",
                      color: value ? "#111" : dark ? "#e8e8ea" : "#111",
                      borderColor: value ? "#FFDD2D" : dark ? "#2a2a2e" : "#d1d5db",
                    }}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Категории */}
        {Object.keys(visibleTasks).map((cat) => (
          <div key={cat} style={{ marginBottom: 16 }}>
            <div
              style={{
                cursor: "pointer", marginBottom: 10, fontSize: 14, fontWeight: 600,
                color: categoryColor, display: "flex", alignItems: "center", gap: 12,
              }}
              onClick={() => toggleCollapse(cat)}
            >
              <span>{collapsed[cat] ? "▶" : "▼"}</span>
              <span>{cat}</span>
              <span style={{
                fontSize: 12, padding: "2px 8px", borderRadius: 999,
                background: dark ? "rgba(255,255,255,0.1)" : "#e5e7eb",
                minWidth: 36, textAlign: "center",
              }}>
                {visibleTasks[cat].filter((t) => t.done).length}/{visibleTasks[cat].length}
              </span>
            </div>
            {!collapsed[cat] && (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {visibleTasks[cat].map((task, i) => {
                  const actualIndex = tasks[cat].findIndex((t) => t.id === task.id);
                  return (
                    <label
                      key={`${cat}-${i}`}
                      style={{
                        display: "flex", alignItems: "flex-start", gap: 10,
                        padding: "10px 14px",
                        border: `1px solid ${dark ? "#2F343C" : "#E5E7EB"}`,
                        background: dark ? "#1A1D21" : "#ffffff",
                        borderRadius: 12, cursor: "default",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={task.done}
                        onChange={() => toggle(cat, actualIndex)}
                        style={{ marginTop: 2, cursor: "pointer", accentColor: "#FFDD2D" }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{
                          fontSize: 13, lineHeight: "18px",
                          color: dark ? "#e8e8ea" : "#111",
                          textDecoration: task.done ? "line-through" : "none",
                          opacity: task.done ? 0.6 : 1,
                        }}>
                          {renderText(task.text, dark)}
                        </div>
                        {task.links && task.links.length > 0 && (
                          <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                            {task.links.map((link, li) => (
                              <a key={li} href={link.url} target="_blank" rel="noreferrer"
                                style={{
                                  padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 600,
                                  textDecoration: "none",
                                  background: dark ? "#27272a" : "#eef2f7",
                                  color: dark ? "#93c5fd" : "#2563eb",
                                  border: `1px solid ${dark ? "#3f3f46" : "#d1d5db"}`,
                                }}
                              >{link.label}</a>
                            ))}
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Заметки */}
      <div style={{ position: "fixed", right: 24, bottom: 24, zIndex: 999 }}>
        {notesOpen && (
          <div ref={notesPopoverRef}
            style={{
              marginBottom: 12, padding: 16, borderRadius: 18,
              border: `1px solid ${border}`, background: dark ? "#1A1D21" : "#fff",
              boxShadow: dark
                ? "0 12px 40px rgba(0,0,0,0.45)"
                : "0 12px 30px rgba(0,0,0,0.12)",
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 10, color: titleColor, fontSize: 15 }}>
              📝 Заметки
            </div>
            <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
              <button
                style={{
                  padding: "6px 10px", borderRadius: 10, border: "none", fontSize: 12,
                  cursor: "pointer", background: dark ? "#27272a" : "#eef2f7",
                  color: dark ? "#e8e8ea" : "#111",
                }}
                onClick={() => setNotes((prev) => prev.trim() ? prev : "Вопросы к редакции:\n—\nПоставить блокер:\n—\nПравки для фотореда/дизайнера:\n—")}
              >
                Шаблон
              </button>
              <button
                style={{
                  padding: "6px 10px", borderRadius: 10, border: "none", fontSize: 12,
                  cursor: "pointer", background: dark ? "#3a1f1f" : "#fee2e2",
                  color: dark ? "#fca5a5" : "#991b1b",
                }}
                onClick={() => setNotes("")}
              >
                Очистить
              </button>
            </div>
            <textarea
              ref={notesTextareaRef}
              style={{
                width: "100%", height: 120, padding: 12, borderRadius: 12,
                border: `1px solid ${border}`, background: dark ? "#111315" : "#F6F7F9",
                color: dark ? "#e8e8ea" : "#111",
                fontSize: 14, lineHeight: "20px", resize: "none", outline: "none", boxSizing: "border-box",
              }}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Заметки по ходу проверки..."
            />
          </div>
        )}
        <button
          ref={notesFabRef}
          onClick={() => setNotesOpen((v) => !v)}
          style={{
            width: 56, height: 56, borderRadius: "50%", border: "none",
            background: "#FFDD2D", color: "#111",
            boxShadow: "0 8px 24px rgba(255,221,45,0.35)",
            fontSize: 22, cursor: "pointer", display: "flex",
            alignItems: "center", justifyContent: "center",
          }}
        >
          {notesOpen ? "✕" : "📝"}
        </button>
      </div>

      {/* Toast */}
      {toast && (
        <div style={{
          position: "fixed", bottom: 80, left: "50%", transform: "translateX(-50%)",
          background: dark ? "#1A1D21" : "#fff",
          border: `1px solid ${border}`, borderRadius: 12,
          boxShadow: dark ? "0 4px 16px rgba(0,0,0,0.5)" : "0 4px 16px rgba(0,0,0,0.1)",
          padding: "10px 18px", display: "flex", alignItems: "center", gap: 12,
          zIndex: 1000, fontSize: 13,
        }}>
          <span>{toast.message}</span>
          {toast.canUndo && (
            <button
              onClick={undoClear}
              style={{
                ...btn, height: 28, padding: "3px 10px", fontSize: 12,
                background: dark ? "#27272a" : "#eef2f7",
              }}
            >
              ↩️ Отменить
            </button>
          )}
          <button onClick={dismissToast} style={{
            border: "none", background: "none", cursor: "pointer",
            color: dark ? "#a1a1aa" : "#555", fontSize: 16,
          }}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
