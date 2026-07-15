import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Markdown, ProgressBar } from "@dynatrace/strato-components/content";
import {
  getSkill,
  listSkills,
  loadAnthropicKey,
  loadDownloadEvents,
  loadSettings,
  loadUsageEvents,
  patchSkill,
  recordUsages,
  type DownloadEvent,
  type Skill,
  type UsageEvent,
} from "../../lib/storage";
import { downloadSkillZip } from "../../lib/skillDownload";
import { computeTokenWeight, scanToolTargets } from "../../lib/skillParser";
import { DEFAULT_ANTHROPIC_MODEL, enrichContextTriggers, enrichDependsOn } from "../../lib/anthropicEnrich";
import { Section } from "../components/Section";
import { Panel, Badge } from "../components/Panel";
import { VersionHistoryModal } from "../components/VersionHistoryModal";
import { computeSkillQuality } from "../../lib/skillQuality";
import { similarSkillsFor } from "../../lib/skillSimilarity";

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
  const [showHistory, setShowHistory] = useState(false);
  const [downloadEvents, setDownloadEvents] = useState<DownloadEvent[]>([]);
  const [usageEvents, setUsageEvents] = useState<UsageEvent[]>([]);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [allSkills, setAllSkills] = useState<Skill[]>([]);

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

    listSkills().then(setAllSkills).catch(() => {});
    loadAnthropicKey().then((k) => setHasApiKey(!!k)).catch(() => {});
    loadDownloadEvents()
      .then((all) => setDownloadEvents(all.filter((e) => e.skillId === id)))
      .catch(() => {});
    loadUsageEvents()
      .then((all) => setUsageEvents(all.filter((e) => e.skillId === id)))
      .catch(() => {});
  }, [id]);

  const handleCopySkillMd = async () => {
    if (!skill) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(skill.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      await recordUsages([skill.id]);
      setUsageEvents((prev) => [...prev, { skillId: skill.id, timestamp: new Date().toISOString() }]);
    } catch (e) {
      setCopyError(`Copy failed: ${String(e)}`);
    }
  };

  const handleReenrich = async () => {
    if (!skill) return;
    setEnriching(true);
    setEnrichError(null);
    try {
      const [apiKey, catalog, settings] = await Promise.all([
        loadAnthropicKey(),
        listSkills(),
        loadSettings(),
      ]);
      if (!apiKey) throw new Error("No Anthropic API key configured in Settings.");
      setAllSkills(catalog);
      const config = { model: settings.anthropicModel ?? DEFAULT_ANTHROPIC_MODEL };
      const existingNames = catalog.map((s) => s.name).filter((n) => n !== skill.name);
      const [triggers, deps] = await Promise.all([
        enrichContextTriggers(skill.content, config),
        enrichDependsOn(skill.content, existingNames, config),
      ]);
      // Also recompute parse-time fields from content
      const tokenWeight = computeTokenWeight(skill.content);
      const toolTargets = scanToolTargets(skill.content);
      const patched = await patchSkill({
        ...skill,
        token_weight: tokenWeight,
        tool_targets: toolTargets,
        context_triggers: triggers,
        depends_on: deps,
      });
      setSkill(patched);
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

  // Feature 3 + 4: quality score and near-duplicates (need the full catalog).
  const catalogForAnalysis = allSkills.length > 0 ? allSkills : skill ? [skill] : [];
  const quality = useMemo(
    () => (skill ? computeSkillQuality(skill, catalogForAnalysis) : null),
    [skill, catalogForAnalysis]
  );
  const similar = useMemo(
    () => (skill ? similarSkillsFor(skill.id, catalogForAnalysis) : []),
    [skill, catalogForAnalysis]
  );

  return (
    <Flex flexDirection="column" padding={24} gap={20}>
      <Flex alignItems="center" gap={16}>
        <Button variant="default" onClick={() => navigate("/skills")}>
          ← Back to catalog
        </Button>
        <Heading level={2} style={{ margin: 0, color: "#1496FF", flex: 1 }}>
          {skill?.name ?? "Skill"}
        </Heading>
        {skill && (
          <Button variant="default" onClick={() => {
            downloadSkillZip(skill);
            setDownloadEvents((prev) => [...prev, { skillId: skill.id, timestamp: new Date().toISOString() }]);
          }}>
            ↓ Download ZIP
          </Button>
        )}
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
                <span
                  onClick={() => setShowHistory(true)}
                  title="View version history"
                  style={{ cursor: "pointer" }}
                >
                  <Badge label={`v${displaySkill.version ?? "1.0"}`} color="#9C67D7" />
                </span>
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
                {!hasApiKey ? (
                  <Text color="secondary" style={{ fontSize: 11 }}>
                    No API key —{" "}
                    <Link to="/settings" style={{ color: "#1496FF" }}>configure in Settings</Link>
                  </Text>
                ) : !hasEnrichmentData ? (
                  <Text color="secondary" style={{ fontSize: 11 }}>
                    AI fields not computed yet
                  </Text>
                ) : null}
                <Button
                  variant={hasEnrichmentData ? "default" : "accent"}
                  disabled={enriching || !hasApiKey}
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

            <FieldRow label="downloads">
              <Flex alignItems="center" gap={12}>
                <Text style={{ fontSize: 13, fontFamily: "monospace" }}>
                  {downloadEvents.length} total
                </Text>
                {downloadEvents.length > 0 && (() => {
                  const DAYS = 30, now = Date.now();
                  const buckets = Array<number>(DAYS).fill(0);
                  for (const e of downloadEvents) {
                    const di = DAYS - 1 - Math.floor((now - new Date(e.timestamp).getTime()) / 86400000);
                    if (di >= 0 && di < DAYS) buckets[di]++;
                  }
                  const max = Math.max(...buckets, 1);
                  const W = 160, H = 24;
                  const pts = buckets.map((v, i) =>
                    `${((i / (DAYS - 1)) * W).toFixed(1)},${(H - (v / max) * (H - 2)).toFixed(1)}`
                  ).join(" ");
                  return (
                    <svg width={W} height={H}>
                      <polygon points={`0,${H} ${pts} ${W},${H}`} fill="#1496FF22" />
                      <polyline points={pts} fill="none" stroke="#1496FF" strokeWidth={1.5} strokeLinejoin="round" />
                    </svg>
                  );
                })()}
              </Flex>
            </FieldRow>

            <FieldRow label="used_in_prompts">
              <Flex alignItems="center" gap={12}>
                <Text style={{ fontSize: 13, fontFamily: "monospace" }}>
                  {usageEvents.length} total
                </Text>
                {usageEvents.length > 0 && (() => {
                  const DAYS = 30, now = Date.now();
                  const buckets = Array<number>(DAYS).fill(0);
                  for (const e of usageEvents) {
                    const di = DAYS - 1 - Math.floor((now - new Date(e.timestamp).getTime()) / 86400000);
                    if (di >= 0 && di < DAYS) buckets[di]++;
                  }
                  const max = Math.max(...buckets, 1);
                  const W = 160, H = 24;
                  const pts = buckets.map((v, i) =>
                    `${((i / (DAYS - 1)) * W).toFixed(1)},${(H - (v / max) * (H - 2)).toFixed(1)}`
                  ).join(" ");
                  return (
                    <svg width={W} height={H}>
                      <polygon points={`0,${H} ${pts} ${W},${H}`} fill="#9C67D722" />
                      <polyline points={pts} fill="none" stroke="#9C67D7" strokeWidth={1.5} strokeLinejoin="round" />
                    </svg>
                  );
                })()}
              </Flex>
            </FieldRow>
          </Panel>

          {quality && (
            <>
              <Section title="Quality" />
              <Panel
                title="Skill quality"
                accentColor="#BEDF2A"
                right={
                  <Badge
                    label={`${quality.score} / 100 · ${quality.grade}`}
                    color={quality.grade === "good" ? "#73BE28" : quality.grade === "fair" ? "#FF9F40" : "#E5484D"}
                  />
                }
              >
                <Text color="secondary" style={{ fontSize: 12 }}>
                  Graded on the properties that drive whether an agent selects this skill correctly.
                </Text>
                {quality.checks.map((c) => (
                  <FieldRow key={c.id} label={c.label}>
                    <Flex alignItems="center" gap={8}>
                      <span style={{ color: c.pass ? "#73BE28" : "#E5484D", fontSize: 13, fontWeight: 700 }}>
                        {c.pass ? "✓" : "✗"}
                      </span>
                      <Text style={{ fontSize: 12, color: c.pass ? "var(--dt-color-text-secondary)" : "var(--dt-color-text-primary)" }}>
                        {c.detail}
                      </Text>
                    </Flex>
                  </FieldRow>
                ))}
              </Panel>
            </>
          )}

          {similar.length > 0 && (
            <>
              <Section title="Similar skills" />
              <Panel title="Possible duplicates" accentColor="#9C67D7">
                <Text color="secondary" style={{ fontSize: 12 }}>
                  These skills share a lot of vocabulary with this one — consider consolidating.
                </Text>
                {similar.slice(0, 8).map((sim) => (
                  <FieldRow key={sim.skill.id} label={`${Math.round(sim.score * 100)}% overlap`}>
                    <Link to={`/skills/${sim.skill.id}`} style={{ color: "#1496FF", textDecoration: "none", fontSize: 13 }}>
                      {sim.skill.name}
                    </Link>
                  </FieldRow>
                ))}
              </Panel>
            </>
          )}

          {(displaySkill.references?.length ?? 0) > 0 && (
            <>
              <Section title="References" />
              <Panel accentColor="#BEDF2A">
                <Text color="secondary" style={{ fontSize: 12 }}>
                  {displaySkill.references!.length} file{displaySkill.references!.length !== 1 ? "s" : ""} from the <code>references/</code> directory
                </Text>
                <Flex flexDirection="column" gap={8}>
                  {displaySkill.references!.map((ref, i) => (
                    <details
                      key={i}
                      style={{
                        border: "1px solid var(--dt-color-border-default)",
                        borderRadius: 4,
                        overflow: "hidden",
                      }}
                    >
                      <summary
                        style={{
                          cursor: "pointer",
                          padding: "8px 12px",
                          background: "var(--dt-color-background-container-default)",
                          fontSize: 12,
                          fontWeight: 600,
                          color: "#BEDF2A",
                          letterSpacing: 0.5,
                          userSelect: "none",
                          listStyle: "none",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <span style={{ fontSize: 10, opacity: 0.7 }}>▶</span>
                        {ref.filename}
                        <span style={{ fontWeight: 400, color: "var(--dt-color-text-secondary)", marginLeft: "auto", fontSize: 11 }}>
                          {ref.content.length} bytes
                        </span>
                      </summary>
                      <div
                        style={{
                          background: "var(--dt-color-background-base-default)",
                          borderTop: "1px solid var(--dt-color-border-default)",
                          padding: 16,
                          maxHeight: 480,
                          overflow: "auto",
                        }}
                      >
                        <Markdown>{ref.content}</Markdown>
                      </div>
                    </details>
                  ))}
                </Flex>
              </Panel>
            </>
          )}

          <Section title="Skill Content" />
          <Panel
            accentColor="#73BE28"
            right={
              <Flex alignItems="center" gap={8}>
                {copyError && (
                  <Text color="critical" style={{ fontSize: 11 }}>{copyError}</Text>
                )}
                <Button variant="default" onClick={handleCopySkillMd}>
                  {copied ? "Copied ✓" : "Copy SKILL.md"}
                </Button>
              </Flex>
            }
          >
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
      {showHistory && skill && (
        <VersionHistoryModal skill={skill} onClose={() => setShowHistory(false)} />
      )}
    </Flex>
  );
};
