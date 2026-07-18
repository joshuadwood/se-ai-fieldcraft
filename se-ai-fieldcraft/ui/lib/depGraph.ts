import type { Skill } from "./storage";
import { resolveDependency } from "./skillRefs";

// ── Dependency graph analysis ─────────────────────────────────────────────────
// `depends_on` forms a directed graph over skills that should be acyclic. These
// pure helpers detect cycles (a design smell), compute the transitive closure of
// a skill's dependencies, and produce a dependency (topological) load order.
// All operate on resolved skill ids — dangling/unresolved deps are dropped.

// id → resolved dependency ids (self-edges and unresolved entries removed).
export function buildDepAdjacency(skills: Skill[]): Map<string, string[]> {
  const adj = new Map<string, string[]>();
  for (const skill of skills) {
    const deps: string[] = [];
    const seen = new Set<string>();
    for (const dep of skill.depends_on ?? []) {
      const target = resolveDependency(dep, skills);
      if (!target || target.id === skill.id || seen.has(target.id)) continue;
      seen.add(target.id);
      deps.push(target.id);
    }
    adj.set(skill.id, deps);
  }
  return adj;
}

// Every dependency cycle as a list of skill ids, via Tarjan's strongly-connected
// components. Returns SCCs of size > 1, plus any self-loop (a skill depending on
// itself survives adjacency filtering only if declared by name→same id, which we
// already drop — so self-loops won't appear here; they're prevented upstream).
export function detectCycles(skills: Skill[]): string[][] {
  const adj = buildDepAdjacency(skills);
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  let counter = 0;

  const ids = skills.map((s) => s.id);

  function strongConnect(v: string): void {
    index.set(v, counter);
    low.set(v, counter);
    counter++;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) ?? []) {
      if (!index.has(w)) {
        strongConnect(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v)!, index.get(w)!));
      }
    }

    if (low.get(v) === index.get(v)) {
      const component: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        component.push(w);
      } while (w !== v);
      if (component.length > 1) cycles.push(component.reverse());
    }
  }

  for (const id of ids) if (!index.has(id)) strongConnect(id);
  return cycles;
}

// The transitive set of dependency ids reachable from a skill (excluding itself).
// Cycle-safe via a visited set.
export function transitiveDeps(skillId: string, skills: Skill[]): string[] {
  const adj = buildDepAdjacency(skills);
  const visited = new Set<string>();
  const out: string[] = [];
  const walk = (id: string) => {
    for (const dep of adj.get(id) ?? []) {
      if (visited.has(dep)) continue;
      visited.add(dep);
      out.push(dep);
      walk(dep);
    }
  };
  walk(skillId);
  return out.filter((id) => id !== skillId);
}

// Topological (dependency) order of the given skill ids via Kahn's algorithm over
// the induced subgraph: a skill's dependencies come before it. Reports hasCycle
// when the subgraph can't be fully ordered (nodes remain with in-edges).
export function topoOrder(skillIds: string[], skills: Skill[]): { order: string[]; hasCycle: boolean } {
  const wanted = new Set(skillIds);
  const adj = buildDepAdjacency(skills);
  // Edge dep → skill (dependency points to dependant) for "deps first" ordering.
  const indegree = new Map<string, number>();
  const dependants = new Map<string, string[]>();
  for (const id of skillIds) {
    indegree.set(id, 0);
    dependants.set(id, []);
  }
  for (const id of skillIds) {
    for (const dep of adj.get(id) ?? []) {
      if (!wanted.has(dep)) continue;
      dependants.get(dep)!.push(id);
      indegree.set(id, indegree.get(id)! + 1);
    }
  }

  const queue = skillIds.filter((id) => indegree.get(id) === 0).sort();
  const order: string[] = [];
  while (queue.length > 0) {
    const v = queue.shift()!;
    order.push(v);
    for (const d of dependants.get(v) ?? []) {
      indegree.set(d, indegree.get(d)! - 1);
      if (indegree.get(d) === 0) queue.push(d);
    }
  }

  return { order, hasCycle: order.length < skillIds.length };
}
