import React from "react";

interface SectionProps {
  title: string;
  right?: React.ReactNode;
}

export const Section: React.FC<SectionProps> = ({ title, right }) => (
  <div
    style={{
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      borderBottom: "1px solid var(--dt-color-border-default)",
      paddingBottom: 6,
      marginTop: 8,
    }}
  >
    <span
      style={{
        color: "#9C67D7",
        fontSize: 11,
        fontWeight: 500,
        letterSpacing: 2,
        textTransform: "uppercase",
      }}
    >
      {title}
    </span>
    {right && <div>{right}</div>}
  </div>
);
