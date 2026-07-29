import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  backfillUsageFromHistory,
  listSkills,
  loadDownloadEvents,
  loadGraphCentrality,
  loadUsageEvents,
  type DownloadEvent,
  type Skill,
  type StoredCentrality,
  type UsageEvent,
} from "../../lib/storage";
import {
  downloadedNeverUsed,
  mostUsedSkills,
  neverUsedSkills,
  summarizeAdoption,
} from "../../lib/adoptionStats";
import { Kpi } from "../components/Kpi";
import { Panel } from "../components/Panel";

function SkillLink({ skill }: { skill: Skill }) {
  return (
    <Link to={`/skills/${skill.id}`} style={{ color: "#1496FF", textDecoration: "none", fontSize: 13 }}>
      {skill.name}
    </Link>
  );
}

// A compact list of skills with an optional right-aligned count, or an empty note.
function SkillList({
  rows,
  empty,
  countLabel,
  countColor,
}: {
  rows: Array<{ skill: Skill; count?: number }>;
  empty: string;
  countLabel?: string;
  countColor?: string;
}) {
  if (rows.length === 0) {
    return <span style={{ fontSize: 12, color: "var(--dt-color-text-secondary)" }}>{empty}</span>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {rows.map(({ skill, count }) => (
        <div
          key={skill.id}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            padding: "7px 0",
            borderBottom: "1px solid var(--dt-color-border-default)",
          }}
        >
          <SkillLink skill={skill} />
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {skill.source && (
              <span style={{ fontSize: 10, color: "var(--dt-color-text-secondary)" }}>{skill.source}</span>
            )}
            {typeof count === "number" && (
              <span
                style={{
                  fontSize: 12,
                  fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
                  color: countColor ?? "var(--dt-color-text-primary)",
                }}
                title={countLabel}
              >
                {count}
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

export const AdoptionPage = () => {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [usage, setUsage] = useState<UsageEvent[]>([]);
  const [downloads, setDownloads] = useState<DownloadEvent[]>([]);
  const [centrality, setCentrality] = useState<StoredCentrality | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        await backfillUsageFromHistory();
        const [s, u, d, c] = await Promise.all([
          listSkills(),
          loadUsageEvents(),
          loadDownloadEvents(),
          loadGraphCentrality(),
        ]);
        setSkills(s);
        setUsage(u);
        setDownloads(d);
        setCentrality(c);
      } catch (e) {
        setError(String(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const summary = useMemo(() => summarizeAdoption(skills, usage, downloads), [skills, usage, downloads]);
  const neverUsed = useMemo(() => neverUsedSkills(skills, usage), [skills, usage]);
  const mostUsed = useMemo(() => mostUsedSkills(skills, usage, 10), [skills, usage]);
  const gap = useMemo(() => downloadedNeverUsed(skills, usage, downloads), [skills, usage, downloads]);
  const keystones = useMemo(() => {
    if (!centrality) return [];
    const byId = new Map(skills.map((s) => [s.id, s]));
    return Object.entries(centrality.scores)
      .map(([id, sc]) => ({ skill: byId.get(id), score: sc.score }))
      .filter((r): r is { skill: Skill; score: number } => !!r.skill && r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }, [centrality, skills]);

  return (
    <div
      style={{
        background: "var(--bg)",
        color: "var(--fg)",
        minHeight: "calc(100vh - 56px)",
        padding: "24px 36px 48px",
        overflowY: "auto",
      }}
    >
      <header style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-0.015em", margin: 0, color: "var(--fg)" }}>Adoption</h1>
        <p style={{ fontSize: 14, color: "var(--fg-3)", marginTop: 6 }}>
          Which skills are pulling real weight — used in saved prompts — versus sitting unused or merely downloaded.
        </p>
      </header>

      {loading && <span style={{ fontSize: 13, color: "var(--fg-3)" }}>Loading adoption data…</span>}
      {error && <span style={{ fontSize: 13, color: "#E5484D" }}>{error}</span>}

      {!loading && !error && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Kpi label="Total skills" value={summary.totalSkills} accent="#1496FF" />
            <Kpi label="Never used" value={summary.neverUsedCount} hint="in any saved prompt" accent="#E5484D" />
            <Kpi label="Adoption gap" value={summary.adoptionGapCount} hint="downloaded, never used" accent="#FF9F40" />
            <Kpi
              label="Most used"
              value={summary.mostUsed ? summary.mostUsed.skill.name : "—"}
              hint={summary.mostUsed ? `${summary.mostUsed.count} uses` : "no usage yet"}
              accent="#73BE28"
            />
            <Kpi label="Avg quality" value={`${summary.avgQuality}/100`} accent="#BEDF2A" />
          </div>

          <Panel title="Keystone skills" accentColor="#6F2DA8">
            <span style={{ fontSize: 12, color: "var(--dt-color-text-secondary)" }}>
              Structurally central in the topology graph — high influence and bridge skills whose
              removal would fragment the catalog. {keystones.length === 0 && "Recompute the graph on the Topology page to populate this."}
            </span>
            <SkillList
              rows={keystones.map((k) => ({ skill: k.skill, count: Math.round(k.score * 100) }))}
              empty="No keystone scores yet — recompute the graph on Topology."
              countLabel="keystone score"
              countColor="#9C67D7"
            />
          </Panel>

          <Panel title="Most referenced" accentColor="#73BE28">
            <span style={{ fontSize: 12, color: "var(--dt-color-text-secondary)" }}>
              Skills referenced most often across saved system prompts.
            </span>
            <SkillList
              rows={mostUsed.map((r) => ({ skill: r.skill, count: r.count }))}
              empty="No skills have been used in a saved prompt yet."
              countLabel="prompt uses"
              countColor="#73BE28"
            />
          </Panel>

          <Panel title="Adoption gap" accentColor="#FF9F40">
            <span style={{ fontSize: 12, color: "var(--dt-color-text-secondary)" }}>
              Downloaded but never referenced in a prompt — discovered, not yet adopted.
            </span>
            <SkillList
              rows={gap.map((r) => ({ skill: r.skill, count: r.count }))}
              empty="No gap — everything downloaded has been used."
              countLabel="downloads"
              countColor="#FF9F40"
            />
          </Panel>

          <Panel title="Never used" accentColor="#E5484D">
            <span style={{ fontSize: 12, color: "var(--dt-color-text-secondary)" }}>
              Not referenced in any saved prompt — candidates for review or removal.
            </span>
            <SkillList rows={neverUsed.map((skill) => ({ skill }))} empty="Every skill has been used at least once." />
          </Panel>
        </div>
      )}
    </div>
  );
};
