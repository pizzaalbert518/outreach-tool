#!/usr/bin/env node
import { loadRuntimeConfig, getRootDir } from "./config.js";
import { runPipeline } from "./pipeline.js";

function parseArgs(argv) {
  const args = { command: "run", limit: 3, send: false };
  const list = argv.slice(2);

  if (list[0] && !list[0].startsWith("--")) {
    args.command = list[0];
  }

  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (item === "--send") args.send = true;
    if (item === "--limit") {
      const next = Number(list[i + 1]);
      if (Number.isFinite(next) && next > 0) args.limit = next;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.command !== "run") {
    console.error(`Unknown command: ${args.command}`);
    process.exit(1);
  }

  const rootDir = getRootDir();
  const config = await loadRuntimeConfig();
  const limit = Math.max(1, Math.min(args.limit, config.criteria.batchSizePerRun));

  console.log(`[outreach] Starting run (send=${args.send}, limit=${limit})`);
  const result = await runPipeline({
    rootDir,
    config,
    limit,
    send: args.send
  });

  console.log(`[outreach] Candidate websites: ${result.candidates.length}`);
  console.log(`[outreach] Leads selected: ${result.leads.length}`);
  if (result.skippedAsRepeat > 0) {
    console.log(`[outreach] Skipped repeat leads: ${result.skippedAsRepeat}`);
  }
  for (const item of result.results) {
    console.log(
      `[outreach] ${item.lead.companyName} => intended ${item.email.intendedTo} | actual ${item.email.to} | sent=${item.sent} dryRun=${item.dryRun}`
    );
    if (item.error) {
      console.log(`[outreach]   error: ${item.error}`);
    }
  }

  console.log(`[outreach] Report written to: ${result.report.dir}`);
}

main().catch((error) => {
  console.error("[outreach] Fatal error:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
