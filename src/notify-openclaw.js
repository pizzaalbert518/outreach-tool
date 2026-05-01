import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeJson } from "./utils/fs.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");
const openclawRoot = path.resolve(root, "..", "..");

function parseArgs(argv) {
  const args = {
    status: "done",
    task: "outreach-tool-run",
    project: "builders-lab",
    startedAt: null,
    completedAt: new Date().toISOString(),
    note: "Cursor task completed."
  };
  const tokens = argv.slice(2);
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t === "--status") args.status = tokens[i + 1] || args.status;
    if (t === "--task") args.task = tokens[i + 1] || args.task;
    if (t === "--startedAt") args.startedAt = tokens[i + 1] || args.startedAt;
    if (t === "--completedAt") args.completedAt = tokens[i + 1] || args.completedAt;
    if (t === "--note") args.note = tokens[i + 1] || args.note;
  }
  return args;
}

function buildPayload(args) {
  const startedMs = args.startedAt ? Date.parse(args.startedAt) : null;
  const completedMs = Date.parse(args.completedAt);
  const durationMinutes =
    startedMs && Number.isFinite(startedMs) && Number.isFinite(completedMs)
      ? Math.max(0, Math.round((completedMs - startedMs) / 60000))
      : null;

  return {
    status: args.status,
    task: args.task,
    project: args.project,
    startedAt: args.startedAt,
    completedAt: args.completedAt,
    durationMinutes,
    durationHuman: durationMinutes === null ? null : `${durationMinutes}m`,
    workspacePath: "C:/Users/tygos/.openclaw/.cursor/outreach-tool",
    notify: {
      channel: "whatsapp",
      requestedByUser: true
    },
    notes: [
      args.note,
      "Use this file as OpenClaw completion trigger"
    ]
  };
}

async function main() {
  const args = parseArgs(process.argv);
  const payload = buildPayload(args);

  const paths = [
    path.join(openclawRoot, ".cursor", "cursor-status.json"),
    path.join(openclawRoot, ".cursor", "cursor-done.json"),
    path.join(openclawRoot, "workspace", "business-factory", "cursor-status.json")
  ];

  for (const p of paths) {
    await writeJson(p, payload);
    console.log(`[notify] wrote ${p}`);
  }
}

main().catch((error) => {
  console.error("[notify] fatal:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
