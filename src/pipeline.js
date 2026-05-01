import { searchCandidateWebsites } from "./leadgen/search.js";
import { researchCandidates } from "./leadgen/research.js";
import { buildEmailDrafts } from "./writer.js";
import { sendDraftsWithGmail } from "./sender/gmail.js";
import { writeRunReport } from "./report.js";
import path from "node:path";
import { readFile, writeFile, mkdir } from "node:fs/promises";

export async function runPipeline({
  rootDir,
  config,
  limit = 3,
  send = false
}) {
  const mode = send ? "send" : "dry-run";
  const historyPath = path.join(rootDir, config.state?.historyFile ?? "state/sent-history.json");
  const sentHistory = await loadSentHistory(historyPath);
  const excludedWebsites = getWebsiteHistory(sentHistory);

  const candidates = await searchCandidateWebsites(config, limit, excludedWebsites);
  const leads = await researchCandidates(candidates, config, limit);
  const sortedLeads = leads
    .sort((a, b) => b.score - a.score)
    .filter((lead) => {
      if (!config.state?.preventRepeatLeads) return true;
      return !sentHistory.has(makeLeadKey(lead));
    })
    .slice(0, limit);
  const skippedAsRepeat = Math.max(0, leads.length - sortedLeads.length);
  const drafts = buildEmailDrafts(sortedLeads, config);
  const results = await sendDraftsWithGmail(drafts, config, { dryRun: !send });

  if (send) {
    for (const item of results) {
      if (item.sent) sentHistory.add(makeLeadKey(item.lead));
    }
    await saveSentHistory(historyPath, sentHistory);
  }

  const report = await writeRunReport(rootDir, {
    mode,
    candidateCount: candidates.length,
    leads: sortedLeads,
    drafts,
    results,
    skippedAsRepeat,
    config
  });

  return {
    report,
    candidates,
    leads: sortedLeads,
    drafts,
    results,
    skippedAsRepeat
  };
}

function makeLeadKey(lead) {
  return `${String(lead.website).toLowerCase()}|${String(lead.intendedCompanyEmail).toLowerCase()}`;
}

function getWebsiteHistory(historySet) {
  const seen = new Set();
  for (const key of historySet) {
    if (typeof key !== "string") continue;
    const website = key.split("|")[0]?.trim();
    if (website) seen.add(website.toLowerCase());
  }
  return seen;
}

async function loadSentHistory(filePath) {
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    const values = Array.isArray(parsed?.keys) ? parsed.keys : [];
    return new Set(values.filter((x) => typeof x === "string"));
  } catch {
    return new Set();
  }
}

async function saveSentHistory(filePath, keys) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const payload = {
    updatedAt: new Date().toISOString(),
    count: keys.size,
    keys: [...keys].sort()
  };
  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}
