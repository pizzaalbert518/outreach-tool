import path from "node:path";
import { writeJson, writeText } from "./utils/fs.js";

export async function writeRunReport(rootDir, runData) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(rootDir, "reports", stamp);

  const summary = {
    generatedAt: new Date().toISOString(),
    mode: runData.mode,
    totalCandidates: runData.candidateCount,
    researchedLeads: runData.leads.length,
    skippedAsRepeat: runData.skippedAsRepeat ?? 0,
    draftsBuilt: runData.drafts.length,
    sent: runData.results.filter((r) => r.sent).length,
    failed: runData.results.filter((r) => !r.sent && !r.dryRun).length,
    dryRunItems: runData.results.filter((r) => r.dryRun).length,
    testInbox: runData.config.criteria.testInbox
  };

  await writeJson(path.join(dir, "summary.json"), summary);
  await writeJson(path.join(dir, "leads.json"), runData.leads);
  await writeJson(path.join(dir, "results.json"), runData.results);
  await writeText(path.join(dir, "summary.txt"), toTextSummary(summary, runData.results));

  return { dir, summary };
}

function toTextSummary(summary, results) {
  const lines = [
    "Builders Lab Outreach Run Report",
    `Generated: ${summary.generatedAt}`,
    `Mode: ${summary.mode}`,
    `Candidates: ${summary.totalCandidates}`,
    `Researched leads: ${summary.researchedLeads}`,
    `Skipped as repeat: ${summary.skippedAsRepeat}`,
    `Drafts built: ${summary.draftsBuilt}`,
    `Sent: ${summary.sent}`,
    `Failed: ${summary.failed}`,
    `Dry-run only: ${summary.dryRunItems}`,
    `Test inbox: ${summary.testInbox}`,
    "",
    "Messages:"
  ];

  for (const item of results) {
    lines.push(
      `- ${item.lead.companyName} | intended=${item.email.intendedTo} | actual=${item.email.to} | sent=${item.sent} | dryRun=${item.dryRun}`
    );
  }

  return lines.join("\n");
}
