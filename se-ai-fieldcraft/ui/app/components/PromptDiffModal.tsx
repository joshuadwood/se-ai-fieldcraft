import React from "react";
import type { PromptEntry } from "../../lib/storage";
import { diffSections, summarize, type SectionStatus } from "../../lib/promptDiff";

interface Props {
  current: PromptEntry;
  previous: PromptEntry;
  onClose: () => void;
}

const STATUS_COLOR: Record<SectionStatus, string> = {
  added: "#73BE28",
  removed: "#E5484D",
  changed: "#BEDF2A",
  unchanged: "var(--dt-color-text-secondary)",
};

export const PromptDiffModal: React.FC<Props> = ({ current, previous, onClose }) => {
  const diffs = diffSections(previous.sections, current.sections);
  const summary = summarize(diffs);

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{
        background: "#0d0f14", border: "1px solid #2a2d38", borderTop: "3px solid #1496FF",
        borderRadius: 8, padding: 24, maxWidth: 900, width: "92vw", maxHeight: "86vh",
        overflow: "auto", display: "flex", flexDirection: "column", gap: 16,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <span style={{ color: "#1496FF", fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase" }}>
            Prompt diff — {current.name}
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "1px solid var(--border)", color: "var(--fg-2)", borderRadius: 6, padding: "5px 12px", fontSize: 12, cursor: "pointer" }}
          >
            ✕ Close
          </button>
        </div>

        <div style={{ fontSize: 12, color: "var(--fg-3)", display: "flex", gap: 14, flexWrap: "wrap" }}>
          <span>{new Date(previous.createdAt).toLocaleString()} → {new Date(current.createdAt).toLocaleString()}</span>
          <span style={{ color: "#73BE28" }}>+{summary.added} added</span>
          <span style={{ color: "#BEDF2A" }}>~{summary.changed} changed</span>
          <span style={{ color: "#E5484D" }}>−{summary.removed} removed</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {diffs.map((d) => (
            <div key={d.name} style={{ background: "#161921", border: "1px solid #2a2d38", borderRadius: 6, overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderBottom: d.status === "unchanged" ? "none" : "1px solid #2a2d38" }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--dt-color-text-primary)" }}>{d.name}</span>
                <span style={{
                  background: `${STATUS_COLOR[d.status]}22`, border: `1px solid ${STATUS_COLOR[d.status]}55`,
                  color: STATUS_COLOR[d.status], borderRadius: 3, padding: "1px 8px",
                  fontSize: 10, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase",
                }}>
                  {d.status}
                </span>
              </div>
              {d.status !== "unchanged" && (
                <pre style={{
                  margin: 0, padding: "10px 14px", fontSize: 12, lineHeight: 1.5,
                  fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
                  whiteSpace: "pre-wrap", wordBreak: "break-word", overflowX: "auto",
                }}>
                  {d.lines.map((ln, i) => (
                    <div key={i} style={{
                      background: ln.type === "add" ? "rgba(115,190,40,0.12)" : ln.type === "del" ? "rgba(229,72,77,0.12)" : "transparent",
                      color: ln.type === "add" ? "#9FE05A" : ln.type === "del" ? "#F2777A" : "var(--dt-color-text-secondary)",
                    }}>
                      <span style={{ userSelect: "none", opacity: 0.6, marginRight: 8 }}>
                        {ln.type === "add" ? "+" : ln.type === "del" ? "−" : " "}
                      </span>
                      {ln.text || " "}
                    </div>
                  ))}
                </pre>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
