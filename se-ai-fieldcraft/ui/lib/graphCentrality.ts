import type { StoredGraphEdge } from "./storage";

// ── Graph centrality — "keystone" skills ──────────────────────────────────────
// Turns the skill relationship graph (already built as StoredGraphEdge[]) into a
// structural ranking: PageRank for overall influence, betweenness for the bridge
// skills whose removal would fragment the catalog. Pure and deterministic.
//
// Edges are treated as undirected for centrality — "which skills are central to
// how the catalog hangs together" is a symmetric question, and the graph mixes
// symmetric (co_occurs_with) and directed (depends_on/references) edges. Virtual
// ref:* nodes (external documents) are excluded — they aren't skills.

function skillEndpoints(edge: StoredGraphEdge): [string, string] | null {
  if (edge.source_id.startsWith("ref:") || edge.target_id.startsWith("ref:")) return null;
  if (edge.source_id === edge.target_id) return null;
  return [edge.source_id, edge.target_id];
}

// Builds an undirected adjacency map over skill ids, deduping reciprocal edges.
function buildAdjacency(edges: StoredGraphEdge[], skillIds: string[]): Map<string, Set<string>> {
  const idSet = new Set(skillIds);
  const adj = new Map<string, Set<string>>();
  for (const id of skillIds) adj.set(id, new Set());
  for (const edge of edges) {
    const pair = skillEndpoints(edge);
    if (!pair) continue;
    const [a, b] = pair;
    if (!idSet.has(a) || !idSet.has(b)) continue;
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  }
  return adj;
}

// PageRank over the undirected graph, weighted uniformly. Power iteration with
// damping 0.85; dangling nodes (no neighbors) redistribute their mass uniformly.
// Returns a score per skill id summing to ~1.
export function computePageRank(
  edges: StoredGraphEdge[],
  skillIds: string[],
  opts: { damping?: number; iterations?: number } = {}
): Record<string, number> {
  const damping = opts.damping ?? 0.85;
  const iterations = opts.iterations ?? 60;
  const n = skillIds.length;
  const out: Record<string, number> = {};
  if (n === 0) return out;

  const adj = buildAdjacency(edges, skillIds);
  let rank = new Map(skillIds.map((id) => [id, 1 / n]));

  for (let it = 0; it < iterations; it++) {
    const next = new Map(skillIds.map((id) => [id, (1 - damping) / n]));
    let dangling = 0;
    for (const id of skillIds) {
      const neighbors = adj.get(id)!;
      const share = rank.get(id)!;
      if (neighbors.size === 0) {
        dangling += share;
        continue;
      }
      const contribution = (damping * share) / neighbors.size;
      for (const nb of neighbors) next.set(nb, next.get(nb)! + contribution);
    }
    // Dangling mass spread uniformly across all nodes.
    if (dangling > 0) {
      const spread = (damping * dangling) / n;
      for (const id of skillIds) next.set(id, next.get(id)! + spread);
    }
    rank = next;
  }

  for (const id of skillIds) out[id] = rank.get(id)!;
  return out;
}

// Betweenness centrality via Brandes' algorithm on the unweighted undirected
// graph. Normalized to [0,1] by the max possible pair count (n-1)(n-2)/2 for
// undirected graphs, so scores are comparable across catalog sizes.
export function computeBetweenness(edges: StoredGraphEdge[], skillIds: string[]): Record<string, number> {
  const n = skillIds.length;
  const out: Record<string, number> = {};
  for (const id of skillIds) out[id] = 0;
  if (n < 3) return out; // no intermediary nodes possible

  const adj = buildAdjacency(edges, skillIds);

  for (const s of skillIds) {
    const stack: string[] = [];
    const pred = new Map<string, string[]>(skillIds.map((id) => [id, []]));
    const sigma = new Map<string, number>(skillIds.map((id) => [id, 0]));
    const dist = new Map<string, number>(skillIds.map((id) => [id, -1]));
    sigma.set(s, 1);
    dist.set(s, 0);
    const queue: string[] = [s];

    while (queue.length > 0) {
      const v = queue.shift()!;
      stack.push(v);
      for (const w of adj.get(v)!) {
        if (dist.get(w)! < 0) {
          dist.set(w, dist.get(v)! + 1);
          queue.push(w);
        }
        if (dist.get(w)! === dist.get(v)! + 1) {
          sigma.set(w, sigma.get(w)! + sigma.get(v)!);
          pred.get(w)!.push(v);
        }
      }
    }

    const delta = new Map<string, number>(skillIds.map((id) => [id, 0]));
    while (stack.length > 0) {
      const w = stack.pop()!;
      for (const v of pred.get(w)!) {
        delta.set(v, delta.get(v)! + (sigma.get(v)! / sigma.get(w)!) * (1 + delta.get(w)!));
      }
      if (w !== s) out[w] += delta.get(w)!;
    }
  }

  // Undirected: each shortest path counted twice; halve. Normalize by max pairs.
  const norm = ((n - 1) * (n - 2)) / 2;
  for (const id of skillIds) out[id] = norm > 0 ? out[id] / 2 / norm : 0;
  return out;
}

export interface Keystone {
  id: string;
  pageRank: number;
  betweenness: number;
  score: number; // combined rank, 0–1
}

// Combined keystone ranking: the mean of PageRank (rescaled to its own max) and
// betweenness. Highest-scoring first, capped at `limit`. Skills with no structural
// signal (score 0) are dropped.
export function keystoneSkills(edges: StoredGraphEdge[], skillIds: string[], limit = 8): Keystone[] {
  if (skillIds.length === 0) return [];
  const pr = computePageRank(edges, skillIds);
  const bt = computeBetweenness(edges, skillIds);
  const prMax = Math.max(...skillIds.map((id) => pr[id] ?? 0), 0);

  return skillIds
    .map((id) => {
      const pageRank = pr[id] ?? 0;
      const betweenness = bt[id] ?? 0;
      const prNorm = prMax > 0 ? pageRank / prMax : 0;
      return { id, pageRank, betweenness, score: (prNorm + betweenness) / 2 };
    })
    .filter((k) => k.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}
