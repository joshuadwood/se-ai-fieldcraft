// Post-deploy smoke test for SE AI Fieldcraft.
// Reuses dt-vision's DTBrowser/handleSSO directly (not the LLM-driven agent
// loop) so this runs deterministically. Requires DT_USERNAME/DT_PASSWORD
// (and optionally DT_TENANT or DT_ENV) in the environment — see
// ../../dt-vision/.env.example.
//
// Usage: npm run smoke   (from the app root)

import { DTBrowser } from "../../dt-vision/browser.js";
import { handleSSO } from "../../dt-vision/auth.js";

const tenantURL = process.env.DT_ENV || `https://${process.env.DT_TENANT || "qof78400"}.apps.dynatrace.com`;
const appBase = `${tenantURL}/ui/apps/my.se.ai.fieldcraft`;

const ROUTES = [
  { path: "/skills", label: "Skills", expectText: "Skills catalog" },
  { path: "/prompt", label: "System Prompt", expectText: "Sections" },
  { path: "/topology", label: "Topology", expectText: "Skill topology" },
  { path: "/adoption", label: "Adoption", expectText: "Adoption" },
  { path: "/settings", label: "Settings", expectText: "Settings" },
  { path: "/about", label: "About", expectText: "SE AI Fieldcraft" },
];

async function main() {
  if (!process.env.DT_USERNAME || !process.env.DT_PASSWORD) {
    console.error("Missing DT_USERNAME/DT_PASSWORD in the environment. See ../../dt-vision/.env.example.");
    process.exit(1);
  }

  const browser = new DTBrowser({ headless: true, tenantURL, artifactsDir: "./smoke/artifacts" });
  await browser.launch();

  let consoleErrors = [];
  browser.page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await browser.navigate("/ui/apps/dynatrace.logs");
  await browser.page.waitForTimeout(3000);
  const authed = await handleSSO(browser.page, null, {
    tenantURL,
    credentials: { username: process.env.DT_USERNAME, password: process.env.DT_PASSWORD },
  });
  if (!authed) {
    console.error("✗ Authentication failed — check DT_USERNAME/DT_PASSWORD.");
    await browser.close();
    process.exit(1);
  }
  await browser.page.waitForTimeout(2000);

  const results = [];
  for (const route of ROUTES) {
    consoleErrors = [];
    await browser.navigate(`${appBase}${route.path}`);
    await browser.page.waitForTimeout(9000);
    const content = await browser.getPageContent();
    const textOk = content.text.includes(route.expectText);
    const noErrors = consoleErrors.length === 0;
    results.push({ route: route.label, textOk, noErrors, errors: [...consoleErrors] });
    await browser.screenshot(route.label.toLowerCase().replace(/\s+/g, "-"));
  }

  await browser.close();

  console.log("\n=== Smoke Test Results ===");
  let failed = false;
  for (const r of results) {
    const pass = r.textOk && r.noErrors;
    if (!pass) failed = true;
    console.log(
      `${pass ? "✓" : "✗"} ${r.route} — text:${r.textOk ? "ok" : "MISSING"} console:${r.noErrors ? "clean" : `${r.errors.length} error(s)`}`
    );
    for (const e of r.errors) console.log(`    ! ${e}`);
  }
  console.log("===========================\n");

  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error("Smoke test crashed:", e);
  process.exit(1);
});
