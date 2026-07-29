import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { type Skill, type SkillVersionSnapshot } from "../../lib/storage";

interface Props {
  skill: Skill;
  onClose: () => void;
}

function snapFromSkill(skill: Skill): SkillVersionSnapshot {
  return {
    version: skill.version ?? "1.0",
    versionedAt: skill.versionedAt ?? skill.uploadedAt,
    source: skill.source,
    category: skill.category,
    token_weight: skill.token_weight,
    tool_targets: skill.tool_targets ?? [],
    context_triggers: skill.context_triggers ?? [],
    depends_on: skill.depends_on ?? [],
    referenceFilenames: (skill.references ?? []).map((r) => r.filename),
  };
}

function diffFields(curr: SkillVersionSnapshot, prev: SkillVersionSnapshot | null): Set<string> {
  if (!prev) return new Set();
  const changed = new Set<string>();
  if (curr.category !== prev.category) changed.add("category");
  if (curr.source !== prev.source) changed.add("source");
  if (curr.token_weight !== prev.token_weight) changed.add("token_weight");
  if (JSON.stringify(curr.tool_targets) !== JSON.stringify(prev.tool_targets)) changed.add("tool_targets");
  if (JSON.stringify(curr.context_triggers) !== JSON.stringify(prev.context_triggers)) changed.add("context_triggers");
  if (JSON.stringify(curr.depends_on) !== JSON.stringify(prev.depends_on)) changed.add("depends_on");
  if (JSON.stringify(curr.referenceFilenames) !== JSON.stringify(prev.referenceFilenames)) changed.add("references");
  return changed;
}

const LABEL_STYLE: React.CSSProperties = {
  fontSize: 10, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" as const,
  color: "var(--dt-color-text-secondary)", minWidth: 110, flexShrink: 0,
};

function FieldRow({ label, value, changed, color }: { label: string; value: React.ReactNode; changed: boolean; color?: string }) {
  return (
    <div style={{
      display: "flex", alignItems: "flex-start", gap: 10, padding: "3px 8px",
      borderLeft: changed ? "2px solid #BEDF2A" : "2px solid transparent",
      borderRadius: 2,
    }}>
      <span style={{ ...LABEL_STYLE, color: color ?? "var(--dt-color-text-secondary)" }}>{label}</span>
      <span style={{ fontSize: 12, color: "var(--dt-color-text-primary)", flex: 1 }}>{value}</span>
    </div>
  );
}

export const VersionHistoryModal: React.FC<Props> = ({ skill, onClose }) => {
  const current = snapFromSkill(skill);
  // Build list newest → oldest: [current, ...history reversed]
  const historyAsc = skill.versionHistory ?? [];
  const allEntries: Array<{ snap: SkillVersionSnapshot; isCurrent: boolean }> = [
    { snap: current, isCurrent: true },
    ...historyAsc.slice().reverse().map((s) => ({ snap: s, isCurrent: false })),
  ];

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 1000,
      display: "flex", alignItems: "center", justifyContent: "center",
    }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{
        background: "#0d0f14",
        border: "1px solid #2a2d38",
        borderTop: "3px solid #9C67D7",
        borderRadius: 8, padding: 24, maxWidth: 860, width: "90vw",
        maxHeight: "85vh", overflow: "auto", display: "flex", flexDirection: "column", gap: 16,
      }}>
        <Flex justifyContent="space-between" alignItems="center">
          <span style={{ color: "#1496FF", fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase" }}>
            Version History — {skill.name}
          </span>
          <Button variant="default" onClick={onClose}>✕ Close</Button>
        </Flex>

        {allEntries.length === 1 && (historyAsc.length === 0) && (
          <Text color="secondary" style={{ fontSize: 12 }}>
            No prior versions recorded. History is captured from the next modification onward.
          </Text>
        )}

        <Flex flexDirection="column" gap={12}>
          {allEntries.map(({ snap, isCurrent }, idx) => {
            const olderSnap = allEntries[idx + 1]?.snap ?? null;
            const changed = diffFields(snap, olderSnap);
            return (
              <div key={idx} style={{
                background: "#161921",
                border: "1px solid #2a2d38",
                borderRadius: 6, padding: 16, display: "flex", flexDirection: "column", gap: 8,
              }}>
                <Flex alignItems="center" gap={8}>
                  <span style={{
                    background: "#9C67D722", border: "1px solid #9C67D755",
                    color: "#9C67D7", borderRadius: 3, padding: "2px 8px",
                    fontSize: 12, fontWeight: 700,
                  }}>
                    v{snap.version}
                  </span>
                  <Text color="secondary" style={{ fontSize: 12 }}>
                    {new Date(snap.versionedAt).toLocaleString()}
                  </Text>
                  {isCurrent && (
                    <span style={{
                      background: "#73BE2822", border: "1px solid #73BE2855",
                      color: "#73BE28", borderRadius: 3, padding: "2px 8px",
                      fontSize: 10, fontWeight: 700, letterSpacing: 0.5,
                    }}>
                      CURRENT
                    </span>
                  )}
                  {changed.size > 0 && (
                    <span style={{ color: "#BEDF2A", fontSize: 11, fontStyle: "italic" }}>
                      {changed.size} field{changed.size !== 1 ? "s" : ""} changed
                    </span>
                  )}
                </Flex>

                <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                  <FieldRow label="Source"       value={snap.source || "—"}             changed={changed.has("source")}       color="#1496FF" />
                  <FieldRow label="Category"     value={snap.category || "—"}            changed={changed.has("category")}     color="#9C67D7" />
                  <FieldRow label="Token Weight" value={snap.token_weight ? `~${snap.token_weight.toLocaleString()} tokens` : "—"} changed={changed.has("token_weight")} color="#BEDF2A" />
                  <FieldRow label="Tool Targets" value={(snap.tool_targets ?? []).length > 0 ? snap.tool_targets!.join(", ") : "None"} changed={changed.has("tool_targets")} color="#1496FF" />
                  <FieldRow label="Dependencies" value={(snap.depends_on ?? []).length > 0 ? snap.depends_on!.join(", ") : "None"} changed={changed.has("depends_on")} color="#73BE28" />
                  <FieldRow label="Triggers"     value={(snap.context_triggers ?? []).length > 0 ? (snap.context_triggers!.length + " trigger" + (snap.context_triggers!.length !== 1 ? "s" : "")) : "None"} changed={changed.has("context_triggers")} color="#9C67D7" />
                  <FieldRow label="References"   value={(snap.referenceFilenames ?? []).length > 0 ? snap.referenceFilenames!.join(", ") : "None"} changed={changed.has("references")} color="#BEDF2A" />
                </div>
              </div>
            );
          })}
        </Flex>
      </div>
    </div>
  );
};
