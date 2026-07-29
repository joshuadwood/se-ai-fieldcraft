import React, { useState } from "react";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import type { Skill } from "../../lib/storage";
import type { MergeField, MergePicks } from "../../lib/skillMerge";

type Side = "a" | "b";

interface Props {
  current: Skill; // side "a" — the skill being viewed
  other: Skill; // side "b" — the near-duplicate to fold in
  merging: boolean;
  onCancel: () => void;
  onMerge: (survivor: Skill, removed: Skill, picks: MergePicks) => void;
}

const FIELDS: { key: MergeField; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "description", label: "Description" },
  { key: "category", label: "Category" },
  { key: "source", label: "Source" },
  { key: "platform", label: "Platform" },
  { key: "tags", label: "Tags" },
  { key: "tools", label: "Tools" },
  { key: "context_triggers", label: "Triggers" },
  { key: "depends_on", label: "Depends on" },
  { key: "content", label: "Content" },
];

function preview(skill: Skill, field: MergeField): string {
  switch (field) {
    case "tags":
      return skill.tags?.join(", ") || "—";
    case "tools":
      return skill.tools?.join(", ") || "—";
    case "context_triggers":
      return (skill.context_triggers ?? []).join(" · ") || "—";
    case "depends_on":
      return (skill.depends_on ?? []).join(", ") || "—";
    case "content": {
      const c = skill.content ?? "";
      return `${c.length} bytes — ${c.slice(0, 80).replace(/\s+/g, " ")}${c.length > 80 ? "…" : ""}`;
    }
    default: {
      const v = skill[field];
      return typeof v === "string" && v ? v : "—";
    }
  }
}

export const MergeSkillsModal: React.FC<Props> = ({ current, other, merging, onCancel, onMerge }) => {
  const [survivorSide, setSurvivorSide] = useState<Side>("a");
  // Per-field winning side. Defaults to the survivor's side; changing survivor
  // does not clobber explicit per-field choices the user already made.
  const [winner, setWinner] = useState<Record<MergeField, Side>>(() => {
    const init = {} as Record<MergeField, Side>;
    for (const f of FIELDS) init[f.key] = "a";
    return init;
  });

  const bySide = (side: Side) => (side === "a" ? current : other);

  const handleMerge = () => {
    const survivor = bySide(survivorSide);
    const removed = bySide(survivorSide === "a" ? "b" : "a");
    const picks: MergePicks = {};
    for (const f of FIELDS) {
      picks[f.key] = winner[f.key] === survivorSide ? "survivor" : "removed";
    }
    onMerge(survivor, removed, picks);
  };

  const HeaderCell = ({ side, skill }: { side: Side; skill: Skill }) => (
    <label
      style={{
        flex: 1, display: "flex", alignItems: "center", gap: 6, cursor: "pointer",
        fontSize: 12, fontWeight: 700, color: survivorSide === side ? "#73BE28" : "var(--dt-color-text-secondary)",
      }}
    >
      <input type="radio" name="survivor" checked={survivorSide === side} onChange={() => setSurvivorSide(side)} />
      {skill.name}
      {survivorSide === side && <span style={{ fontSize: 10 }}>· kept</span>}
    </label>
  );

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
      onClick={(e) => { if (e.target === e.currentTarget && !merging) onCancel(); }}
    >
      <div style={{
        background: "#0d0f14", border: "1px solid #2a2d38", borderTop: "3px solid #73BE28",
        borderRadius: 8, padding: 24, maxWidth: 900, width: "94vw", maxHeight: "88vh",
        overflow: "auto", display: "flex", flexDirection: "column", gap: 14,
      }}>
        <Flex justifyContent="space-between" alignItems="center">
          <span style={{ color: "#1496FF", fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase" }}>
            Merge skills
          </span>
          <Button variant="default" disabled={merging} onClick={onCancel}>✕ Close</Button>
        </Flex>

        <Text color="secondary" style={{ fontSize: 12 }}>
          Pick which skill survives (it keeps its id and version history), then choose the winning value for each field.
          The other skill is deleted and any dependants are repointed to the survivor.
        </Text>

        <Flex gap={12} style={{ padding: "8px 0", borderBottom: "1px solid #2a2d38" }}>
          <span style={{ minWidth: 110, flexShrink: 0 }} />
          <HeaderCell side="a" skill={current} />
          <HeaderCell side="b" skill={other} />
        </Flex>

        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {FIELDS.map((f) => {
            const cell = (side: Side) => {
              const selected = winner[f.key] === side;
              return (
                <label
                  key={side}
                  onClick={() => setWinner((w) => ({ ...w, [f.key]: side }))}
                  style={{
                    flex: 1, cursor: "pointer", fontSize: 12, borderRadius: 4, padding: "6px 8px",
                    background: selected ? "rgba(115,190,40,0.12)" : "transparent",
                    border: selected ? "1px solid #73BE2855" : "1px solid transparent",
                    color: selected ? "var(--dt-color-text-primary)" : "var(--dt-color-text-secondary)",
                    display: "flex", gap: 6, alignItems: "flex-start",
                  }}
                >
                  <input type="radio" name={`field-${f.key}`} checked={selected} readOnly style={{ marginTop: 2 }} />
                  <span style={{ wordBreak: "break-word" }}>{preview(bySide(side), f.key)}</span>
                </label>
              );
            };
            return (
              <Flex key={f.key} gap={12} alignItems="stretch">
                <span style={{
                  minWidth: 110, flexShrink: 0, fontSize: 10, fontWeight: 700, letterSpacing: 0.5,
                  textTransform: "uppercase", color: "var(--dt-color-text-secondary)", paddingTop: 8,
                }}>
                  {f.label}
                </span>
                {cell("a")}
                {cell("b")}
              </Flex>
            );
          })}
        </div>

        <Flex justifyContent="flex-end" gap={8} alignItems="center">
          {merging && <Text color="secondary" style={{ fontSize: 12 }}>Merging…</Text>}
          <Button variant="default" disabled={merging} onClick={onCancel}>Cancel</Button>
          <Button variant="accent" disabled={merging} onClick={handleMerge}>Merge & delete other</Button>
        </Flex>
      </div>
    </div>
  );
};
