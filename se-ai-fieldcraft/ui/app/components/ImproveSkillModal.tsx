import React, { useState } from "react";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import type { Skill } from "../../lib/storage";
import type { SkillImprovement } from "../../lib/anthropicEnrich";
import { diffLines } from "../../lib/promptDiff";

interface Props {
  skill: Skill;
  improvement: SkillImprovement;
  applying: boolean;
  onCancel: () => void;
  onApply: (patch: Partial<Skill>) => void;
}

// Assembles the Markdown block appended to content when USE FOR / DO NOT USE FOR
// are accepted. Presence of these markers is exactly what the quality checks look
// for, so the block both documents the skill and lifts its score.
export function buildGuidanceBlock(useFor?: string, doNotUseFor?: string): string {
  const lines: string[] = [];
  if (useFor) lines.push(`**USE FOR:** ${useFor}`);
  if (doNotUseFor) lines.push(`**DO NOT USE FOR:** ${doNotUseFor}`);
  if (lines.length === 0) return "";
  return `\n\n## Usage guidance\n\n${lines.join("\n\n")}\n`;
}

const CARD: React.CSSProperties = {
  background: "#161921",
  border: "1px solid #2a2d38",
  borderRadius: 6,
  padding: 16,
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

function PartHeader({
  label,
  accepted,
  onToggle,
}: {
  label: string;
  accepted: boolean;
  onToggle: () => void;
}) {
  return (
    <Flex justifyContent="space-between" alignItems="center">
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", color: "#9C67D7" }}>
        {label}
      </span>
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer", color: "var(--dt-color-text-secondary)" }}>
        <input type="checkbox" checked={accepted} onChange={onToggle} />
        Apply
      </label>
    </Flex>
  );
}

export const ImproveSkillModal: React.FC<Props> = ({ skill, improvement, applying, onCancel, onApply }) => {
  const has = {
    description: typeof improvement.description === "string" && improvement.description.length > 0,
    use_for: typeof improvement.use_for === "string" && improvement.use_for.length > 0,
    do_not_use_for: typeof improvement.do_not_use_for === "string" && improvement.do_not_use_for.length > 0,
    triggers: (improvement.context_triggers?.length ?? 0) > 0,
  };

  // Everything the model returned is opted-in by default; the user unticks anything
  // they don't want before applying.
  const [accept, setAccept] = useState({
    description: has.description,
    use_for: has.use_for,
    do_not_use_for: has.do_not_use_for,
    triggers: has.triggers,
  });

  const nothingToApply = !Object.values(accept).some(Boolean);

  const handleApply = () => {
    const patch: Partial<Skill> = {};
    if (accept.description && improvement.description) patch.description = improvement.description;
    if (accept.triggers && improvement.context_triggers) patch.context_triggers = improvement.context_triggers;
    const block = buildGuidanceBlock(
      accept.use_for ? improvement.use_for : undefined,
      accept.do_not_use_for ? improvement.do_not_use_for : undefined
    );
    if (block) patch.content = `${skill.content}${block}`;
    onApply(patch);
  };

  const descDiff = diffLines(skill.description ?? "", improvement.description ?? "");

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
      onClick={(e) => { if (e.target === e.currentTarget && !applying) onCancel(); }}
    >
      <div style={{
        background: "#0d0f14", border: "1px solid #2a2d38", borderTop: "3px solid #9C67D7",
        borderRadius: 8, padding: 24, maxWidth: 820, width: "92vw", maxHeight: "86vh",
        overflow: "auto", display: "flex", flexDirection: "column", gap: 16,
      }}>
        <Flex justifyContent="space-between" alignItems="center">
          <span style={{ color: "#1496FF", fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase" }}>
            Suggested improvements — {skill.name}
          </span>
          <Button variant="default" disabled={applying} onClick={onCancel}>✕ Close</Button>
        </Flex>

        <Text color="secondary" style={{ fontSize: 12 }}>
          Drafted from this skill&apos;s content. Review each part, untick anything you don&apos;t want, then apply.
          Applying bumps the skill version — you can roll back from Version History.
        </Text>

        {has.description && (
          <div style={CARD}>
            <PartHeader label="Description" accepted={accept.description} onToggle={() => setAccept((a) => ({ ...a, description: !a.description }))} />
            <pre style={{
              margin: 0, fontSize: 12, lineHeight: 1.5,
              fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
              whiteSpace: "pre-wrap", wordBreak: "break-word",
            }}>
              {descDiff.map((ln, i) => (
                <div key={i} style={{
                  background: ln.type === "add" ? "rgba(115,190,40,0.12)" : ln.type === "del" ? "rgba(229,72,77,0.12)" : "transparent",
                  color: ln.type === "add" ? "#9FE05A" : ln.type === "del" ? "#F2777A" : "var(--dt-color-text-secondary)",
                }}>
                  <span style={{ userSelect: "none", opacity: 0.6, marginRight: 8 }}>
                    {ln.type === "add" ? "+" : ln.type === "del" ? "−" : " "}
                  </span>
                  {ln.text || " "}
                </div>
              ))}
            </pre>
          </div>
        )}

        {has.use_for && (
          <div style={CARD}>
            <PartHeader label="USE FOR" accepted={accept.use_for} onToggle={() => setAccept((a) => ({ ...a, use_for: !a.use_for }))} />
            <Text style={{ fontSize: 13 }}>{improvement.use_for}</Text>
          </div>
        )}

        {has.do_not_use_for && (
          <div style={CARD}>
            <PartHeader label="DO NOT USE FOR" accepted={accept.do_not_use_for} onToggle={() => setAccept((a) => ({ ...a, do_not_use_for: !a.do_not_use_for }))} />
            <Text style={{ fontSize: 13 }}>{improvement.do_not_use_for}</Text>
          </div>
        )}

        {(has.use_for || has.do_not_use_for) && (accept.use_for || accept.do_not_use_for) && (
          <Text color="secondary" style={{ fontSize: 11, fontStyle: "italic" }}>
            USE FOR / DO NOT USE FOR are appended to the skill content as a “Usage guidance” section.
          </Text>
        )}

        {has.triggers && (
          <div style={CARD}>
            <PartHeader label="Context triggers" accepted={accept.triggers} onToggle={() => setAccept((a) => ({ ...a, triggers: !a.triggers }))} />
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {improvement.context_triggers!.map((t, i) => (
                <li key={i} style={{ fontSize: 13, marginBottom: 2 }}>{t}</li>
              ))}
            </ul>
            <Text color="secondary" style={{ fontSize: 11 }}>Replaces the current triggers.</Text>
          </div>
        )}

        <Flex justifyContent="flex-end" gap={8} alignItems="center">
          {applying && <Text color="secondary" style={{ fontSize: 12 }}>Applying…</Text>}
          <Button variant="default" disabled={applying} onClick={onCancel}>Cancel</Button>
          <Button variant="accent" disabled={applying || nothingToApply} onClick={handleApply}>
            Apply selected
          </Button>
        </Flex>
      </div>
    </div>
  );
};
