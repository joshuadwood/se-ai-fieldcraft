import React from "react";

interface KpiProps {
  label: string;
  value: string | number;
  hint?: string;
  accent?: string;
}

export const Kpi: React.FC<KpiProps> = ({ label, value, hint, accent }) => (
  <div
    style={{
      background: "var(--dt-color-background-container-default)",
      border: "1px solid var(--dt-color-border-default)",
      borderLeft: `3px solid ${accent ?? "#1496FF"}`,
      borderRadius: 6,
      padding: "12px 16px",
      flex: "1 1 160px",
      minWidth: 140,
      display: "flex",
      flexDirection: "column",
      gap: 4,
    }}
  >
    <span
      style={{
        color: "var(--dt-color-text-secondary)",
        fontSize: 10,
        fontWeight: 500,
        letterSpacing: 1.5,
        textTransform: "uppercase",
      }}
    >
      {label}
    </span>
    <span
      style={{
        color: "var(--dt-color-text-primary)",
        fontSize: 24,
        fontWeight: 600,
        lineHeight: 1.1,
      }}
    >
      {value}
    </span>
    {hint && (
      <span style={{ color: "var(--dt-color-text-secondary)", fontSize: 11 }}>{hint}</span>
    )}
  </div>
);
