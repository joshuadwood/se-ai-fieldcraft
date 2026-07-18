import JSZip from "jszip";
import { type Skill, recordDownload, recordDownloads } from "./storage";
import { computeTokenWeight } from "./skillParser";
import { dependencyLabel } from "./skillRefs";

export function buildReadme(skill: Skill, allSkills: Skill[] = []): string {
  const tw = skill.token_weight ?? computeTokenWeight(skill.content);
  const lines: string[] = [
    `# ${skill.name}`,
    "",
    skill.description,
    "",
    "## Metadata",
    "",
    `| Field | Value |`,
    `|---|---|`,
    `| Source | ${skill.source} |`,
    `| Category | ${skill.category ?? "General"} |`,
    ...(skill.model ? [`| Model | ${skill.model} |`] : []),
    `| Version | v${skill.version ?? "1.0"} |`,
    `| Uploaded | ${new Date(skill.uploadedAt).toLocaleString()} |`,
    `| Lines | ${skill.bodyLineCount} |`,
    `| Size | ${skill.content.length} bytes |`,
    `| Token weight | ~${tw.toLocaleString()} tokens |`,
  ];

  if ((skill.tags ?? []).length > 0) {
    lines.push(`| Tags | ${skill.tags.join(", ")} |`);
  }
  if ((skill.tools ?? []).length > 0) {
    lines.push(`| Tools | ${skill.tools.join(", ")} |`);
  }
  if ((skill.tool_targets ?? []).length > 0) {
    lines.push(`| Tool targets | ${skill.tool_targets!.join(", ")} |`);
  }

  if ((skill.depends_on ?? []).length > 0) {
    lines.push("", "## Dependencies", "");
    for (const dep of skill.depends_on!) lines.push(`- ${dependencyLabel(dep, allSkills)}`);
  }

  if ((skill.context_triggers ?? []).length > 0) {
    lines.push("", "## Context Triggers", "");
    for (const t of skill.context_triggers!) lines.push(`- ${t}`);
  }

  if ((skill.references ?? []).length > 0) {
    lines.push("", "## References", "");
    for (const ref of skill.references!) lines.push(`- \`references/${ref.filename}\``);
  }

  return lines.join("\n");
}

export async function downloadSkillZip(skill: Skill, allSkills: Skill[] = []): Promise<void> {
  const zip = new JSZip();
  const folder = zip.folder(skill.name)!;

  folder.file("SKILL.md", skill.content);
  folder.file("README.md", buildReadme(skill, allSkills));

  if ((skill.references ?? []).length > 0) {
    const refs = folder.folder("references")!;
    for (const ref of skill.references!) {
      refs.file(ref.filename, ref.content);
    }
  }

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${skill.name}.zip`;
  a.click();
  URL.revokeObjectURL(url);
  // Record download asynchronously — don't block the download itself
  recordDownload(skill.id).catch(() => {});
}

export async function downloadAllSkillsZip(
  skills: Skill[],
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  const zip = new JSZip();
  for (let i = 0; i < skills.length; i++) {
    const skill = skills[i];
    const folder = zip.folder(skill.name)!;
    folder.file("SKILL.md", skill.content);
    folder.file("README.md", buildReadme(skill, skills));
    if ((skill.references ?? []).length > 0) {
      const refs = folder.folder("references")!;
      for (const ref of skill.references!) {
        refs.file(ref.filename, ref.content);
      }
    }
    onProgress?.(i + 1, skills.length);
  }
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `skills-catalog-${new Date().toISOString().slice(0, 10)}.zip`;
  a.click();
  URL.revokeObjectURL(url);
  recordDownloads(skills.map((s) => s.id)).catch(() => {});
}
