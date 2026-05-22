import React from "react";

interface PanelProps {
  title?: string;
  subtitle?: string;
  badges?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  accentColor?: string;
  noPadding?: boolean;
  style?: React.CSSProperties;
}

export const Panel: React.FC<PanelProps> = ({
  title,
  subtitle,
  badges,
  right,
  children,
  accentColor,
  noPadding,
  style,
}) => (
  <div
    style={{
      background: "var(--dt-color-background-container-default)",
      border: "1px solid var(--dt-color-border-default)",
      borderTop: accentColor ? `2px solid ${accentColor}` : undefined,
      borderRadius: 6,
      padding: noPadding ? 0 : 20,
      display: "flex",
      flexDirection: "column",
      gap: 12,
      minWidth: 0,
      ...style,
    }}
  >
    {(title || right) && (
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
          padding: noPadding ? "16px 20px 0" : 0,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
          {title && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span
                style={{
                  color: "var(--dt-color-text-primary)",
                  fontSize: 13,
                  fontWeight: 500,
                  letterSpacing: 1,
                  textTransform: "uppercase",
                }}
              >
                {title}
              </span>
              {badges}
            </div>
          )}
          {subtitle && (
            <span style={{ color: "var(--dt-color-text-secondary)", fontSize: 12 }}>
              {subtitle}
            </span>
          )}
        </div>
        {right}
      </div>
    )}
    <div
      style={{
        padding: noPadding ? "0 20px 20px" : 0,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        minWidth: 0,
      }}
    >
      {children}
    </div>
  </div>
);

interface BadgeProps {
  label: string;
  color?: string;
}

export const Badge: React.FC<BadgeProps> = ({ label, color }) => (
  <span
    style={{
      background: color ?? "var(--dt-color-background-base-default)",
      color: color ? "#000" : "var(--dt-color-text-secondary)",
      border: color ? "none" : "1px solid var(--dt-color-border-default)",
      borderRadius: 3,
      padding: "1px 6px",
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: 0.5,
      textTransform: "uppercase",
      whiteSpace: "nowrap",
    }}
  >
    {label}
  </span>
);
