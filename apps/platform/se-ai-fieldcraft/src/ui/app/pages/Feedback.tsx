import React, { useEffect, useState } from "react";
import { loadSettings, DEFAULT_FEEDBACK_EMAIL } from "../../lib/storage";
import { APP_VERSION } from "../components/Header";

export const FeedbackPage = () => {
  const [email, setEmail] = useState(DEFAULT_FEEDBACK_EMAIL);

  useEffect(() => {
    loadSettings()
      .then((s) => setEmail(s.feedbackEmail ?? DEFAULT_FEEDBACK_EMAIL))
      .catch(() => setEmail(DEFAULT_FEEDBACK_EMAIL));
  }, []);

  const subject = encodeURIComponent(`SE AI Fieldcraft feedback (${APP_VERSION})`);
  const mailtoHref = `mailto:${email}?subject=${subject}`;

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
      <header style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-0.015em", margin: 0, color: "var(--fg)" }}>Feedback</h1>
        <p style={{ fontSize: 14, color: "var(--fg-3)", marginTop: 6 }}>
          Found a bug, have a feature request, or want to flag a skill that's missing? Send it straight to the maintainer.
        </p>
      </header>

      <div
        style={{
          maxWidth: 640,
          background: "var(--bg-1)",
          border: "1px solid var(--border)",
          borderRadius: 12,
          padding: "28px 32px",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "var(--fg-mute)",
            }}
          >
            Sends to
          </span>
          <span style={{ fontSize: 14, fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--fg)" }}>{email}</span>
        </div>

        <a
          href={mailtoHref}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            width: "fit-content",
            background: "var(--dt-purple)",
            color: "#fff",
            fontSize: 13,
            fontWeight: 600,
            padding: "10px 18px",
            borderRadius: 8,
            textDecoration: "none",
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 6l-10 7L2 6" />
            <rect x="2" y="4" width="20" height="16" rx="2" />
          </svg>
          Send feedback
        </a>

        <p style={{ fontSize: 12, color: "var(--fg-3)", margin: 0 }}>
          Opens your default email client with the app version pre-filled in the subject line. Change the recipient in{" "}
          <span style={{ color: "var(--fg-2)" }}>Settings → Feedback</span>.
        </p>
      </div>
    </div>
  );
};
