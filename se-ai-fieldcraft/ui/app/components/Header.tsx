import React from "react";
import { Link, useLocation } from "react-router-dom";

const NAV_ITEMS = [
  { to: "/skills", label: "Skills" },
  { to: "/prompt", label: "System Prompt" },
  { to: "/topology", label: "Topology" },
  { to: "/settings", label: "Settings" },
];

const APP_VERSION = "v0.27.0";

interface HeaderProps {
  right?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({ right }) => {
  const { pathname } = useLocation();

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 28,
        height: 56,
        padding: "0 36px",
        borderBottom: "1px solid var(--border-soft)",
        background: "var(--bg)",
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
        <span
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            background: "linear-gradient(135deg, var(--dt-purple) 0%, var(--dt-blue) 100%)",
            display: "inline-block",
            position: "relative",
            top: 4,
          }}
        />
        <span style={{ fontSize: 15, fontWeight: 600, color: "var(--fg)", letterSpacing: "-0.005em" }}>
          SE AI Fieldcraft
        </span>
        <span style={{ fontSize: 11, color: "var(--fg-mute)", fontFamily: "ui-monospace, 'IBM Plex Mono', monospace" }}>
          {APP_VERSION}
        </span>
      </div>

      <nav style={{ display: "flex", gap: 4, marginLeft: 12 }}>
        {NAV_ITEMS.map((item) => {
          const isActive = pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              style={{
                textDecoration: "none",
                fontSize: 13,
                padding: "8px 14px",
                borderRadius: 6,
                color: isActive ? "var(--fg)" : "var(--fg-3)",
                background: isActive ? "rgba(111, 45, 168, 0.18)" : "transparent",
                border: isActive ? "1px solid rgba(111, 45, 168, 0.45)" : "1px solid transparent",
                fontWeight: isActive ? 500 : 400,
                transition: "background 120ms, color 120ms, border-color 120ms",
              }}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, justifyContent: "flex-end" }}>
        {right}
      </div>
    </div>
  );
};
