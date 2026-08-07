import { useState, useCallback, useEffect, useMemo } from "react";
import "./index.css";
import { DATA, DATA_VERSION, buildTasks, buildCollapsed } from "./checklist-data";

export default function App() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("dark");
    if (saved !== null) return saved === "true";
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useEffect(() => {
    document.documentElement.className = dark ? "dark" : "";
    localStorage.setItem("dark", String(dark));
  }, [dark]);

  const [tasks, setTasks] = useState(() => {
    const saved = JSON.parse(localStorage.getItem("checklist") || "null");
    return saved || buildTasks(DATA);
  });

  const [collapsed, setCollapsed] = useState(() => {
    const saved = JSON.parse(localStorage.getItem("collapsed") || "null");
    return saved || buildCollapsed(DATA);
  });

  const [bgImage, setBgImage] = useState(() => {
    return localStorage.getItem("bgImage") || "";
  });

  useEffect(() => {
    localStorage.setItem("checklist", JSON.stringify(tasks));
    localStorage.setItem("collapsed", JSON.stringify(collapsed));
  }, [tasks, collapsed]);

  const toggle = useCallback((cat, index) => {
    setTasks((prev) => {
      const updated = { ...prev };
      updated[cat] = [...prev[cat]];
      updated[cat][index] = { ...updated[cat][index], done: !updated[cat][index].done };
      return updated;
    });
  }, []);

  const toggleCollapse = useCallback((cat) => {
    setCollapsed((prev) => ({ ...prev, [cat]: !prev[cat] }));
  }, []);

  const handleBgFile = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result;
      if (typeof dataUrl === "string") {
        setBgImage(dataUrl);
        localStorage.setItem("bgImage", dataUrl);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }, []);

  const clearBg = useCallback(() => {
    setBgImage("");
    localStorage.removeItem("bgImage");
  }, []);

  const allTasks = Object.values(tasks).flat();
  const doneTasks = allTasks.filter((t) => t.done).length;
  const totalTasks = allTasks.length;
  const percent = totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100);

  return (
    <div className={`app-container${dark ? " dark" : ""}`}
      style={bgImage ? {
        backgroundImage: `url(${bgImage})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      } : {}}>

      {/* Шапка */}
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 24,
        flexWrap: "wrap",
        gap: 12,
      }}>
        <div>
          <h1 style={{ margin: 0, color: dark ? "#fff" : "#111" }}>
            Чек-лист
          </h1>
          <div style={{ color: dark ? "#aaa" : "#555", fontSize: 13 }}>
            {doneTasks} / {totalTasks} · {percent}%
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn" onClick={() => setDark((v) => !v)}>
            {dark ? "☀️" : "🌙"}
          </button>
          <button className="btn" onClick={() => document.getElementById("bg-input").click()}>
            🖼️ Фон
          </button>
          <input
            id="bg-input"
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleBgFile}
          />
          {bgImage && (
            <button className="btn" onClick={clearBg}>
              ✖️ Убрать
            </button>
          )}
        </div>
      </div>

      {/* Категории */}
      {Object.keys(tasks).map((cat) => (
        <div key={cat} style={{ marginBottom: 16 }}>
          <div
            className="category-header"
            onClick={() => toggleCollapse(cat)}
          >
            <span>{collapsed[cat] ? "▶" : "▼"}</span>
            <span>{cat}</span>
            <span style={{
              fontSize: 12,
              padding: "2px 8px",
              borderRadius: 999,
              background: dark ? "rgba(255,255,255,0.1)" : "#e5e7eb",
              minWidth: 36,
              textAlign: "center",
            }}>
              {tasks[cat].filter((t) => t.done).length}/{tasks[cat].length}
            </span>
          </div>
          {!collapsed[cat] && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {tasks[cat].map((task, i) => (
                <label key={`${cat}-${i}`} className="task-card">
                  <input
                    type="checkbox"
                    checked={task.done}
                    onChange={() => toggle(cat, i)}
                    style={{ marginTop: 2, cursor: "pointer" }}
                  />
                  <span className="task-text" style={task.done ? {
                    textDecoration: "line-through",
                    opacity: 0.6,
                  } : {}}>
                    {task.text}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}