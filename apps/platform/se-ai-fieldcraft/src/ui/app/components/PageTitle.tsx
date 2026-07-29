import React from "react";

interface PageTitleProps {
  title: string;
}

export const PageTitle: React.FC<PageTitleProps> = ({ title }) => (
  <div
    style={{
      background: "rgba(255, 98, 0, 0.12)",
      borderLeft: "3px solid #FF6200",
      margin: "-24px -24px 0 -24px",
      padding: "14px 24px",
    }}
  >
    <span
      style={{
        color: "var(--dt-color-text-primary)",
        fontSize: 20,
        fontWeight: 700,
        letterSpacing: 2,
        textTransform: "uppercase",
      }}
    >
      {title}
    </span>
  </div>
);
