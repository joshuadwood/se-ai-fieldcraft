import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Markdown, ProgressBar } from "@dynatrace/strato-components/content";
import { getSkill, listSkills, loadAnthropicKey, loadSettings, patchSkill, type Skill } from "../../lib/storage";
import { computeTokenWeight, scanToolTargets } from "../../lib/skillParser";
import { DEFAULT_ANTHROPIC_MODEL, enrichContextTriggers, enrichDependsOn } from "../../lib/anthropicEnrich";
import { Section } from "../components/Section";
import { Panel, Badge } from "../components/Panel";

const CHIP_BASE: React.CSSProperties = {
  display: "inline-block",
  borderRadius: 4,
  padding: "2px 8px",
  fontSize: 11,
  fontWeight: 600,
  marginRight: 4,
  marginBottom: 4,
};

function Chip({ label, color }: { label: string; color?: string }) {
  const c = color ?? "#1496FF";
  return (
    <span style={{ ...CHIP_BASE, background: `${c}22`, border: `1px solid ${c}55`, color: c }}>
      {label}
    </span>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Flex gap={12} style={{ borderBottom: "1px solid var(--dt-color-border-default)", padding: "8px 0" }}>
      <Text style={{ fontWeight: 600, fontSize: 12, minWidth: 140, color: "var(--dt-color-text-secondary)", flexShrink: 0 }}>
        {label}
      </Text>
      <div style={{ flex: 1 }}>{children}</div>
    </Flex>
  );
}

export const SkillDetailsPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [skill, setSkill] = useState<Skill | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const [hasApiKey, setHasApiKey] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getSkill(id)
      .then((s) => {
        if (!s) setError("Skill not found.");
        setSkill(s);
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));

    loadAnthropicKey().then((k) => setHasApiKey(!!k)).catch(() => {});
  }, [id]);

  const handleReenrich = async () => {
    if (!skill) return;
    setEnriching(true);
    setEnrichError(null);
    try {
      const [apiKey, allSkills, settings] = await Promise.all([
        loadAnthropicKey(),
        listSkills(),
        loadSettings(),
      ]);
      if (!apiKey) throw new Error("No Anthropic API key configured in Settings.");
      const config = { apiKey, model: settings.anthropicModel ?? DEFAULT_ANTHROPIC_MODEL };
      const existingNames = allSkills.map((s) => s.name).filter((n) => n !== skill.name);
      const [triggers, deps] = await Promise.all([
        enrichContextTriggers(skill.content, config),
        enrichDependsOn(skill.content, existingNames, config),
      ]);
      // Also recompute parse-time fields from content
      const tokenWeight = computeTokenWeight(skill.content);
      const toolTargets = scanToolTargets(skill.content);
      const updated: Skill = {
        ...skill,
        token_weight: tokenWeight,
        tool_targets: toolTargets,
        context_triggers: triggers,
        depends_on: deps,
      };
      await patchSkill(updated);
      setSkill(updated);
    } catch (e) {
      setEnrichError(String(e));
    } finally {
      setEnriching(false);
    }
  };

  // Derive parse-time fields from content if missing (no API needed)
  const displaySkill = skill
    ? {
        ...skill,
        token_weight: skill.token_weight ?? computeTokenWeight(skill.content),
        tool_targets: skill.tool_targets ?? scanToolTargets(skill.content),
      }
    : null;

  const hasEnrichmentData =
    skill &&
    ((skill.context_triggers?.length ?? 0) > 0 || (skill.depends_on?.length ?? 0) > 0);

  return (
    <Flex flexDirection="column" padding={24} gap={20}>
      <Flex alignItems="center" gap={16}>
        <Button variant="default" onClick={() => navigate("/skills")}>
          ← Back to catalog
        </Button>
        <Heading level={2} style={{ margin: 0, color: "#1496FF" }}>
          {skill?.name ?? "Skill"}
        </Heading>
      </Flex>

      {loading && <ProgressBar aria-label="Loading skill…" />}
      {error && (
        <Text color="critical" style={{ fontSize: 13 }}>
          {error} <Link to="/skills">Return to catalog</Link>
        </Text>
      )}

      {displaySkill && (
        <>
          <Section title="Metadata" />
          <Panel
            title={displaySkill.name}
            subtitle={displaySkill.description}
            accentColor="#1496FF"
            badges={
              <>
                <Badge label={displaySkill.source} />
                {displaySkill.category && <Badge label={displaySkill.category} />}
                {displaySkill.model && <Badge label={displaySkill.model} />}
              </>
            }
          >
            {(displaySkill.tags.length > 0 || displaySkill.tools.length > 0) && (
              <Flex gap={4} flexWrap="wrap">
                {displaySkill.tags.map((t) => (
                  <Badge key={`tag-${t}`} label={`#${t}`} />
                ))}
                {displaySkill.tools.map((t) => (
                  <Badge key={`tool-${t}`} label={`tool: ${t}`} />
                ))}
              </Flex>
            )}
            <Text color="secondary" style={{ fontSize: 12 }}>
              Uploaded {new Date(displaySkill.uploadedAt).toLocaleString()} ·{" "}
              {displaySkill.bodyLineCount} lines · {displaySkill.content.length} bytes
            </Text>
          </Panel>

          <Section title="Enrichment" />
          <Panel
            title="Computed metadata"
            accentColor="#9C67D7"
            right={
              <Flex gap={8} alignItems="center">
                {!hasEnrichmentData && (
                  <Text color="secondary" style={{ fontSize: 11 }}>
                    AI fields not computed yet
                  </Text>
                )}
                <Button
                  variant={hasEnrichmentData ? "default" : "accent"}
                  disabled={enriching || !hasApiKey}
                  title={!hasApiKey ? "Configure Anthropic API key in Settings first" : "Re-run AI enrichment for this skill"}
                  onClick={handleReenrich}
                >
                  {enriching ? "Enriching…" : hasEnrichmentData ? "Re-enrich" : "Enrich now"}
                </Button>
              </Flex>
            }
          >
            {enriching && <ProgressBar aria-label="Enriching skill…" />}
            {enrichError && (
              <Text color="critical" style={{ fontSize: 12, marginBottom: 8 }}>{enrichError}</Text>
            )}

            <FieldRow label="token_weight">
              <Text style={{ fontSize: 13, fontFamily: "monospace" }}>
                ~{displaySkill.token_weight.toLocaleString()} tokens
              </Text>
            </FieldRow>

            <FieldRow label="tool_targets">
              {displaySkill.tool_targets.length > 0 ? (
                <div>
                  {displaySkill.tool_targets.map((t) => (
                    <Chip key={t} label={t} color="#BEDF2A" />
                  ))}
                </div>
              ) : (
                <Text color="secondary" style={{ fontSize: 12 }}>None detected</Text>
              )}
            </FieldRow>

            <FieldRow label="context_triggers">
              {(displaySkill.context_triggers?.length ?? 0) > 0 ? (
                <ul style={{ margin: 0, paddingLeft: 16 }}>
                  {displaySkill.context_triggers!.map((t, i) => (
                    <li key={i} style={{ fontSize: 12, color: "var(--dt-color-text-primary)", marginBottom: 2 }}>{t}</li>
                  ))}
                </ul>
              ) : (
                <Text color="secondary" style={{ fontSize: 12 }}>Not enriched yet</Text>
              )}
            </FieldRow>

            <FieldRow label="depends_on">
              {(displaySkill.depends_on?.length ?? 0) > 0 ? (
                <div>
                  {displaySkill.depends_on!.map((name) => (
                    <Chip key={name} label={name} color="#73BE28" />
                  ))}
                </div>
              ) : (
                <Text color="secondary" style={{ fontSize: 12 }}>
                  {hasEnrichmentData ? "No dependencies identified" : "Not enriched yet"}
                </Text>
              )}
            </FieldRow>
          </Panel>

          <Section title="Skill Content" />
          <Panel accentColor="#73BE28">
            <div
              style={{
                background: "var(--dt-color-background-base-default)",
                border: "1px solid var(--dt-color-border-default)",
                borderRadius: 4,
                padding: 16,
                maxHeight: 720,
                overflow: "auto",
              }}
            >
              <Markdown>{displaySkill.content}</Markdown>
            </div>
          </Panel>
        </>
      )}
    </Flex>
  );
};
