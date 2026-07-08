import JSZip from "jszip";
import { computeTokenWeight, isSkillFile, parseSkillFile, scanToolTargets } from "./skillParser";
import { saveSkill, type Skill, type SkillReference } from "./storage";

export interface ImportResult {
  imported: number;
  failures: string[];
  warnings: string[];
}

// Mirrors the exact structure downloadSkillZip()/downloadAllSkillsZip() produce:
// one top-level folder per skill, each containing SKILL.md (+ README.md, ignored
// on import) and an optional references/ subfolder.
export async function importSkillsZip(
  file: File,
  opts: { source: string; isPublic: boolean; onProgress?: (done: number, total: number) => void }
): Promise<ImportResult> {
  const zip = await JSZip.loadAsync(file);

  // Group entries by their top-level folder.
  const byFolder = new Map<string, JSZip.JSZipObject[]>();
  zip.forEach((relPath, entry) => {
    if (entry.dir) return;
    const parts = relPath.split("/").filter(Boolean);
    if (parts.length < 2) return; // not inside a skill folder
    const folder = parts[0];
    if (!byFolder.has(folder)) byFolder.set(folder, []);
    byFolder.get(folder)!.push(entry);
  });

  const result: ImportResult = { imported: 0, failures: [], warnings: [] };
  const folders = Array.from(byFolder.keys());

  for (let i = 0; i < folders.length; i++) {
    const folder = folders[i];
    const entries = byFolder.get(folder)!;
    try {
      const skillMdEntry = entries.find((e) => isSkillFile(e.name));
      if (!skillMdEntry) {
        result.failures.push(`${folder}: no SKILL.md found in this folder`);
        continue;
      }

      const content = await skillMdEntry.async("text");
      const parsed = parseSkillFile("SKILL.md", content, `${folder}/SKILL.md`);

      if (parsed.description === "No description provided." || parsed.description.trim().length < 10) {
        result.warnings.push(`${parsed.name}: missing or very short description`);
      }

      const references: SkillReference[] = [];
      for (const entry of entries) {
        const idx = entry.name.toLowerCase().indexOf("/references/");
        if (idx === -1) continue;
        const refContent = await entry.async("text");
        const filename = entry.name.split("/").pop() ?? entry.name;
        const relPath = entry.name.slice(idx + "/references/".length);
        references.push({ filename, path: relPath, content: refContent });
      }

      const skill: Skill = {
        id: "",
        name: parsed.name,
        description: parsed.description,
        source: opts.source,
        category: parsed.category,
        tags: parsed.tags,
        tools: parsed.tools,
        model: parsed.model,
        summary: parsed.summary,
        bodyLineCount: parsed.bodyLineCount,
        content: parsed.content,
        uploadedAt: new Date().toISOString(),
        token_weight: computeTokenWeight(content),
        tool_targets: scanToolTargets(content),
        context_triggers: [],
        depends_on: [],
        references,
      };
      await saveSkill(skill, opts.isPublic);
      result.imported++;
    } catch (e) {
      result.failures.push(`${folder}: ${e instanceof Error ? e.message : String(e)}`);
    }
    opts.onProgress?.(i + 1, folders.length);
  }

  return result;
}
