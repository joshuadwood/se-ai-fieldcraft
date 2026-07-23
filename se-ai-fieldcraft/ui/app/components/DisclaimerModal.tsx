import React, { useEffect, useState } from "react";
import { loadDisclaimerDismissed, saveDisclaimerDismissed } from "../../lib/storage";

// Boot-time "unofficial community app" notice. Shown on every load UNLESS the user
// has ticked "Don't show this again" — persisted per-user in the Document API (a
// private blob), so the choice follows them across devices and browsers.

const REPO_URL = "https://github.com/jwood1985/se-ai-fieldcraft";
const REPO_LABEL = "github.com/jwood1985/se-ai-fieldcraft";
const AMBER = "#E0A800";

export const DisclaimerModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [dontShow, setDontShow] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadDisclaimerDismissed()
      .then((dismissed) => {
        if (!cancelled && !dismissed) setOpen(true);
      })
      .catch(() => {
        if (!cancelled) setOpen(true); // err toward showing the notice
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!open) return null;

  const handleContinue = async () => {
    if (dontShow) {
      setSaving(true);
      try {
        await saveDisclaimerDismissed();
      } catch {
        /* ignore — worst case the notice shows again next boot */
      }
    }
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sefc-disclaimer-title"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.78)",
        zIndex: 2000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        style={{
          background: "#0d0f14",
          border: "1px solid #2a2d38",
          borderTop: `3px solid ${AMBER}`,
          borderRadius: 10,
          width: "min(560px, 94vw)",
          maxHeight: "90vh",
          overflow: "auto",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header */}
        <div style={{ padding: "20px 24px 16px", borderBottom: "1px solid #2a2d38" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span aria-hidden style={{ fontSize: 20, color: AMBER }}>⚠</span>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: AMBER }}>
              Important Notice
            </span>
          </div>
          <h2 id="sefc-disclaimer-title" style={{ margin: "10px 0 0", fontSize: 20, fontWeight: 700, color: "var(--fg)" }}>
            Unofficial Community Application
          </h2>
        </div>

        {/* Body */}
        <div style={{ padding: "18px 24px 8px", display: "flex", flexDirection: "column", gap: 14 }}>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--fg-2)" }}>
            This is <strong style={{ color: "var(--fg)" }}>not an official Dynatrace application</strong> and it is not
            something you can open a support ticket on.
          </p>

          <div style={{ fontSize: 14, color: "var(--fg-2)" }}>You may create an issue on the GitHub repository:</div>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 14px",
              background: "var(--bg-1)",
              border: "1px solid #2a2d38",
              borderRadius: 8,
              color: AMBER,
              textDecoration: "none",
              fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
              fontSize: 13,
              wordBreak: "break-all",
            }}
          >
            <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="currentColor" style={{ flexShrink: 0 }}>
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z" />
            </svg>
            {REPO_LABEL}
          </a>

          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--fg-2)" }}>
            Feel free to fork the repository for your own use as well.
          </p>
        </div>

        {/* Footer */}
        <div style={{ padding: "8px 24px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ borderTop: "1px solid #2a2d38", paddingTop: 14 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: "var(--fg-2)", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={dontShow}
                onChange={(e) => setDontShow(e.target.checked)}
                style={{ width: 16, height: 16, cursor: "pointer" }}
              />
              Don&apos;t show this again
            </label>
          </div>
          <button
            type="button"
            onClick={() => void handleContinue()}
            disabled={saving}
            style={{
              width: "100%",
              padding: "11px 16px",
              background: AMBER,
              border: "none",
              borderRadius: 8,
              color: "#1a1300",
              fontSize: 14,
              fontWeight: 700,
              cursor: saving ? "wait" : "pointer",
              opacity: saving ? 0.75 : 1,
            }}
          >
            {saving ? "Saving…" : "Continue"}
          </button>
        </div>
      </div>
    </div>
  );
};
