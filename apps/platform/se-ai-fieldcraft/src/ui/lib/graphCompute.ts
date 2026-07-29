import type { PromptEntry, Skill, StoredGraphEdge, StoredCluster, CooccurrenceMatrix } from "./storage";

// ── Co-occurrence matrix ──────────────────────────────────────────────────────

export function buildCooccurrenceMatrix(history: PromptEntry[]): CooccurrenceMatrix {
  const matrix: Record<string, Record<string, number>> = {};
  const skillFrequency: Record<string, number> = {};
  let totalPrompts = 0;

  for (const entry of history) {
    const ids = entry.skill_ids ?? [];
    if (ids.length === 0) continue;
    totalPrompts++;
    for (const a of ids) {
      skillFrequency[a] = (skillFrequency[a] ?? 0) + 1;
      if (!matrix[a]) matrix[a] = {};
      for (const b of ids) {
        if (a === b) continue;
        matrix[a][b] = (matrix[a][b] ?? 0) + 1;
      }
    }
  }

  return {
    matrix,
    skill_frequency: skillFrequency,
    total_prompts: totalPrompts,
    computed_at: new Date().toISOString(),
  };
}

// ── PMI computation ───────────────────────────────────────────────────────────

export interface PMIResult {
  scores: Record<string, Record<string, number>>;
  maxScore: number;
}

export function computePMI(data: CooccurrenceMatrix): PMIResult {
  const { matrix, skill_frequency, total_prompts } = data;
  if (total_prompts === 0) return { scores: {}, maxScore: 0 };

  const scores: Record<string, Record<string, number>> = {};
  let maxScore = 0;

  for (const a of Object.keys(matrix)) {
    scores[a] = {};
    for (const b of Object.keys(matrix[a])) {
      const pA = skill_frequency[a] / total_prompts;
      const pB = skill_frequency[b] / total_prompts;
      const pAB = matrix[a][b] / total_prompts;
      if (pA === 0 || pB === 0 || pAB === 0) continue;
      const pmi = Math.log2(pAB / (pA * pB));
      scores[a][b] = Math.max(0, pmi);
      if (scores[a][b] > maxScore) maxScore = scores[a][b];
    }
  }

  // Normalize to [0, 1]
  if (maxScore > 0) {
    for (const a of Object.keys(scores)) {
      for (const b of Object.keys(scores[a])) {
        scores[a][b] = scores[a][b] / maxScore;
      }
    }
  }

  return { scores, maxScore: 1 };
}

// ── Edge table construction ───────────────────────────────────────────────────

export function buildEdgeTable(
  skills: Skill[],
  pmi: PMIResult,
  coMatrix: CooccurrenceMatrix
): StoredGraphEdge[] {
  const edges: StoredGraphEdge[] = [];
  const seen = new Set<string>();
  const skillByName = new Map<string, string>(); // name → id
  const skillIds = new Set<string>();
  for (const s of skills) {
    skillByName.set(s.name.toLowerCase(), s.id);
    skillIds.add(s.id);
  }

  // Behavioral edges from PMI
  for (const [aId, targets] of Object.entries(pmi.scores)) {
    for (const [bId, score] of Object.entries(targets)) {
      if (score <= 0) continue;
      const key = [aId, bId].sort().join("||");
      if (seen.has(key)) continue;
      seen.add(key);
      const count = coMatrix.matrix[aId]?.[bId] ?? 0;
      edges.push({
        source_id: aId,
        target_id: bId,
        relationship_type: "co_occurs_with",
        pmi_score: score,
        co_occurrence_count: count,
        derived_by: "behavioral",
        confidence: score >= 0.7 ? "high" : score >= 0.4 ? "medium" : "low",
      });
    }
  }

  // Declared edges from depends_on and references
  for (const skill of skills) {
    for (const dep of skill.depends_on ?? []) {
      // depends_on holds ids; fall back to a name match for pre-migration data.
      const targetId = skillIds.has(dep) ? dep : skillByName.get(dep.toLowerCase());
      if (!targetId || targetId === skill.id) continue;
      const key = `depends:${skill.id}→${targetId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({
        source_id: skill.id,
        target_id: targetId,
        relationship_type: "depends_on",
        pmi_score: 1,
        co_occurrence_count: 0,
        derived_by: "declared",
        confidence: "high",
      });
    }
    for (const ref of skill.references ?? []) {
      const refName = ref.filename.replace(/\.[^.]+$/, "").toLowerCase();
      const targetId = skillByName.get(refName);
      if (targetId) {
        if (targetId === skill.id) continue;
        const key = `ref:${skill.id}→${targetId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({
          source_id: skill.id,
          target_id: targetId,
          relationship_type: "references",
          pmi_score: 0.5,
          co_occurrence_count: 0,
          derived_by: "declared",
          confidence: "medium",
        });
      } else {
        // External document not in catalog — virtual ref node
        const virtualId = `ref:${refName}`;
        const key = `extref:${skill.id}→${virtualId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({
          source_id: skill.id,
          target_id: virtualId,
          relationship_type: "references",
          pmi_score: 0.5,
          co_occurrence_count: 0,
          derived_by: "declared",
          confidence: "medium",
        });
      }
    }
  }

  return edges;
}

// ── Cluster detection (threshold connected components) ────────────────────────

export function detectClusters(
  edges: StoredGraphEdge[],
  allSkillIds: string[],
  threshold = 0.4
): StoredCluster[] {
  const parent: Record<string, string> = {};
  for (const id of allSkillIds) parent[id] = id;

  function find(x: string): string {
    if (parent[x] !== x) parent[x] = find(parent[x]);
    return parent[x];
  }
  function union(x: string, y: string) {
    const px = find(x), py = find(y);
    if (px !== py) parent[px] = py;
  }

  for (const edge of edges) {
    if (edge.pmi_score >= threshold && edge.relationship_type !== "mutually_exclusive") {
      if (parent[edge.source_id] !== undefined && parent[edge.target_id] !== undefined) {
        union(edge.source_id, edge.target_id);
      }
    }
  }

  // Group by root
  const groups: Record<string, string[]> = {};
  for (const id of allSkillIds) {
    const root = find(id);
    if (!groups[root]) groups[root] = [];
    groups[root].push(id);
  }

  // Compute avg PMI per cluster, build StoredCluster
  const clusters: StoredCluster[] = [];
  let idx = 1;
  for (const [root, members] of Object.entries(groups)) {
    if (members.length < 2) continue; // singletons are not clusters

    const memberSet = new Set(members);
    const internalEdges = edges.filter(
      (e) => memberSet.has(e.source_id) && memberSet.has(e.target_id)
    );
    const avgPmi =
      internalEdges.length > 0
        ? internalEdges.reduce((s, e) => s + e.pmi_score, 0) / internalEdges.length
        : 0;

    clusters.push({
      cluster_id: `cluster-${String(idx).padStart(3, "0")}`,
      cluster_name: `Cluster ${idx}`,
      skill_ids: members,
      avg_pmi: avgPmi,
      computed_at: new Date().toISOString(),
    });
    idx++;
    void root; // suppress unused var warning
  }

  return clusters;
}

// ── Skill extraction from prompt sections ────────────────────────────────────
// Matches lines written by addSkillToSection: "- Consider using /skillName ..."

export function extractSkillIdsFromSections(
  sections: Array<{ name: string; content: string }>,
  skills: Skill[]
): { skill_ids: string[]; section_placements: Record<string, string>; persist_flagged: string[] } {
  const skillByName = new Map<string, Skill>();
  for (const s of skills) skillByName.set(s.name.toLowerCase(), s);

  const skill_ids: string[] = [];
  const section_placements: Record<string, string> = {};
  const persist_flagged: string[] = [];
  const seen = new Set<string>();

  for (const section of sections) {
    const lines = section.content.split("\n");
    for (const line of lines) {
      // A skill can be referenced two ways: slash-prefixed ("/skillName", the
      // manual/legacy form) or backtick-wrapped (`skill-name`, what the skill
      // picker inserts). Collect both. Backtick content only counts when it
      // exactly matches a catalog skill name, so wrapped paths/code don't false-match.
      const candidates: string[] = [];
      for (const m of line.matchAll(/\/([A-Za-z0-9_\-.]+)/g)) candidates.push(m[1].toLowerCase());
      for (const m of line.matchAll(/`([^`]+)`/g)) candidates.push(m[1].trim().toLowerCase());
      for (const candidate of candidates) {
        const skill = skillByName.get(candidate);
        if (!skill || seen.has(skill.id)) continue;
        seen.add(skill.id);
        skill_ids.push(skill.id);
        section_placements[skill.id] = section.name.toUpperCase() || "UNKNOWN";
        if (skill.pinned) persist_flagged.push(skill.id);
      }
    }
  }

  return { skill_ids, section_placements, persist_flagged };
}

// ── Convex hull (gift-wrapping, pure math) ────────────────────────────────────

export type Point = [number, number];

function cross(O: Point, A: Point, B: Point): number {
  return (A[0] - O[0]) * (B[1] - O[1]) - (A[1] - O[1]) * (B[0] - O[0]);
}

export function convexHull(points: Point[]): Point[] {
  const n = points.length;
  if (n < 3) return points;
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const lower: Point[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

export function expandHull(hull: Point[], padding: number): Point[] {
  if (hull.length < 2) return hull;
  // Find centroid
  const cx = hull.reduce((s, p) => s + p[0], 0) / hull.length;
  const cy = hull.reduce((s, p) => s + p[1], 0) / hull.length;
  return hull.map(([x, y]) => {
    const dx = x - cx, dy = y - cy;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    return [x + (dx / len) * padding, y + (dy / len) * padding] as Point;
  });
}
