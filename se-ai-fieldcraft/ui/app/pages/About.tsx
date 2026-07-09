import React from "react";
import { APP_VERSION } from "../components/Header";

const FIELDS: { label: string; value: React.ReactNode }[] = [
  { label: "App", value: "SE AI Fieldcraft" },
  { label: "Version", value: <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace" }}>{APP_VERSION}</span> },
  { label: "Author", value: "Josh Wood" },
  {
    label: "Email",
    value: (
      <a href="mailto:josh.wood@dynatrace.com" target="_blank" rel="noopener noreferrer" style={{ color: "var(--dt-blue)", textDecoration: "none" }}>
        josh.wood@dynatrace.com
      </a>
    ),
  },
  {
    label: "Description",
    value:
      "An app for building a library of AI skills and system prompts. The skills include relationship topologies and dependencies, improving the skill usage in system prompts.",
  },
];

// Mirrors the scopes declared in app.config.json — kept in sync manually since
// app config isn't available to the UI bundle at runtime.
const PERMISSIONS: { scope: string; reason: string }[] = [
  { scope: "document:documents:read", reason: "Read persisted skills and prompt history" },
  { scope: "document:documents:write", reason: "Persist uploaded skills and saved prompts" },
  { scope: "document:documents:delete", reason: "Remove skills and prompts on user action" },
];

export const AboutPage = () => {
  return (
    <div
      style={{
        background: "var(--bg)",
        color: "var(--fg)",
        minHeight: "calc(100vh - 56px)",
        padding: "24px 36px 48px",
        overflowY: "auto",
      }}
    >
      {/* Page header */}
      <header style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 24 }}>
        <img src="./assets/se-fieldcraft-icon.svg" alt="SE AI Fieldcraft" width={40} height={40} style={{ borderRadius: 8 }} />
        <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-0.015em", margin: 0, color: "var(--fg)" }}>About</h1>
      </header>

      {/* Detail card */}
      <div
        style={{
          maxWidth: 820,
          background: "var(--bg-1)",
          border: "1px solid var(--border)",
          borderRadius: 12,
          padding: "28px 32px",
          display: "flex",
          flexDirection: "column",
          gap: 20,
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", rowGap: 20, columnGap: 24 }}>
          {FIELDS.map((f) => (
            <React.Fragment key={f.label}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: "var(--fg-mute)",
                  paddingTop: 1,
                }}
              >
                {f.label}
              </span>
              <span style={{ fontSize: 14, color: "var(--fg)", lineHeight: 1.5 }}>{f.value}</span>
            </React.Fragment>
          ))}
        </div>

        {/* Permissions */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 4, borderTop: "1px solid var(--border-soft)" }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "var(--fg-mute)",
            }}
          >
            Permissions required
          </span>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {PERMISSIONS.map((p) => (
              <div key={p.scope} style={{ display: "grid", gridTemplateColumns: "220px 1fr", columnGap: 24, rowGap: 2, alignItems: "baseline" }}>
                <code
                  style={{
                    fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
                    fontSize: 13,
                    color: "var(--dt-lime)",
                  }}
                >
                  {p.scope}
                </code>
                <span style={{ fontSize: 13, color: "var(--fg-2)" }}>{p.reason}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Disclaimer */}
        <div
          style={{
            background: "rgba(255, 159, 64, 0.06)",
            border: "1px solid var(--warn)",
            borderRadius: 8,
            padding: "12px 16px",
            fontSize: 13,
            color: "var(--warn)",
          }}
        >
          Disclaimer: field developed, not supported by Dynatrace. Use at your own risk.
        </div>
      </div>
    </div>
  );
};
