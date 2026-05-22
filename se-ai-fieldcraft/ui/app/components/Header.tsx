import React from "react";
import { Link, useLocation } from "react-router-dom";

const NAV_ITEMS = [
  { to: "/skills", label: "Skills" },
  { to: "/prompt", label: "System Prompt" },
  { to: "/topology", label: "Topology" },
  { to: "/settings", label: "Settings" },
];

const APP_VERSION = "v0.20.1";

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
        gap: 24,
        height: 56,
        padding: "0 24px",
        borderBottom: "1px solid var(--dt-color-border-default)",
        background: "var(--dt-color-background-base-default)",
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: 18, fontWeight: 700, color: "var(--dt-color-text-primary)" }}>
          SE AI Fieldcraft
        </span>
        <span style={{ fontSize: 11, color: "var(--dt-color-text-secondary)" }}>
          {APP_VERSION}
        </span>
      </div>

      <nav style={{ flex: 1, display: "flex", justifyContent: "center", gap: 28 }}>
        {NAV_ITEMS.map((item) => {
          const isActive = pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              style={{
                textDecoration: "none",
                color: isActive ? "#1496FF" : "var(--dt-color-text-secondary)",
                fontSize: 13,
                fontWeight: 500,
                paddingBottom: 4,
                borderBottom: isActive
                  ? "2px solid #9C67D7"
                  : "2px solid transparent",
                transition: "color 120ms, border-color 120ms",
              }}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 80, justifyContent: "flex-end" }}>
        {right}
      </div>
    </div>
  );
};
