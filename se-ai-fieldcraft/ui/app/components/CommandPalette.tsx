import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { emitCommand } from "../../lib/commandBus";

interface CommandItem {
  id: string;
  label: string;
  group: "Navigate" | "Actions";
  run: (navigate: ReturnType<typeof useNavigate>) => void;
}

const COMMANDS: CommandItem[] = [
  { id: "nav-skills", label: "Go to Skills", group: "Navigate", run: (nav) => nav("/skills") },
  { id: "nav-prompt", label: "Go to System Prompt", group: "Navigate", run: (nav) => nav("/prompt") },
  { id: "nav-topology", label: "Go to Topology", group: "Navigate", run: (nav) => nav("/topology") },
  { id: "nav-adoption", label: "Go to Adoption", group: "Navigate", run: (nav) => nav("/adoption") },
  { id: "nav-field-notes", label: "Go to Field Notes", group: "Navigate", run: (nav) => nav("/field-notes") },
  { id: "nav-feedback", label: "Go to Feedback", group: "Navigate", run: (nav) => nav("/feedback") },
  { id: "nav-settings", label: "Go to Settings", group: "Navigate", run: (nav) => nav("/settings") },
  { id: "nav-about", label: "Go to About", group: "Navigate", run: (nav) => nav("/about") },
  {
    id: "add-skill",
    label: "Add skill",
    group: "Actions",
    run: (nav) => {
      nav("/skills");
      setTimeout(() => emitCommand("add-skill"), 80);
    },
  },
  {
    id: "download-all",
    label: "Download all skills",
    group: "Actions",
    run: (nav) => {
      nav("/skills");
      setTimeout(() => emitCommand("download-all-skills"), 80);
    },
  },
  {
    id: "save-prompt",
    label: "Save prompt",
    group: "Actions",
    run: (nav) => {
      nav("/prompt");
      setTimeout(() => emitCommand("save-prompt"), 80);
    },
  },
];

export const CommandPalette: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const filtered = useMemo(
    () => COMMANDS.filter((c) => c.label.toLowerCase().includes(query.toLowerCase())),
    [query]
  );

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setSelected(0);
  }, []);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Close automatically on route change (an action fired and navigated away)
  useEffect(() => {
    close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  const runSelected = useCallback(
    (item: CommandItem) => {
      item.run(navigate);
      close();
    },
    [navigate, close]
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={close}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 2000, display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: "12vh" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: 480, maxWidth: "90vw", background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 12, boxShadow: "0 20px 60px rgba(0,0,0,0.5)", overflow: "hidden" }}
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setSelected(0); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") { close(); return; }
            if (e.key === "ArrowDown") { e.preventDefault(); setSelected((s) => Math.min(s + 1, filtered.length - 1)); return; }
            if (e.key === "ArrowUp") { e.preventDefault(); setSelected((s) => Math.max(s - 1, 0)); return; }
            if (e.key === "Enter" && filtered[selected]) { e.preventDefault(); runSelected(filtered[selected]); }
          }}
          placeholder="Type a command…"
          style={{ width: "100%", boxSizing: "border-box", padding: "16px 18px", background: "transparent", border: "none", borderBottom: "1px solid var(--border-soft)", color: "var(--fg)", fontSize: 15, outline: "none" }}
        />
        <div style={{ maxHeight: 320, overflowY: "auto", padding: 6 }}>
          {filtered.length === 0 && (
            <div style={{ padding: "14px 12px", color: "var(--fg-mute)", fontSize: 13 }}>No matching commands.</div>
          )}
          {filtered.map((item, i) => (
            <div
              key={item.id}
              role="button"
              tabIndex={-1}
              onMouseEnter={() => setSelected(i)}
              onClick={() => runSelected(item)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "9px 12px",
                borderRadius: 6,
                cursor: "pointer",
                background: i === selected ? "rgba(111, 45, 168, 0.18)" : "transparent",
                color: i === selected ? "var(--fg)" : "var(--fg-2)",
              }}
            >
              <span style={{ fontSize: 13 }}>{item.label}</span>
              <span style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--fg-mute)" }}>{item.group}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
