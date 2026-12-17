/**
 * Claude pass: for every procedure variant, send its page range (as a small PDF, so Claude sees the
 * diagrams as images as well as the text) and get back a shop-floor summary plus every torque spec,
 * including values that only appear inside figure callouts.
 *
 * Results are cached in data/cache/<variant hash>.json; re-runs only send new/changed procedures.
 *
 *   npx tsx scripts/ingest/enrich.ts --sync --limit 5 --only shock   # quick test, standard API
 *   npx tsx scripts/ingest/enrich.ts                                  # everything, Message Batches API (50% cost)
 *   npx tsx scripts/ingest/enrich.ts --resume <batch_id>              # collect a submitted batch
 *   npx tsx scripts/ingest/enrich.ts --dry-run                        # count work, send nothing
 */
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import type { Manual } from "../../lib/types";
import { CONTENT, DATA, rawPdfPath, readJson, writeJson } from "./lib/paths";
import type { RawProcedure } from "./lib/segment";
import { enrichmentPath, type Enrichment } from "./lib/enrichment";
import { variantsPath } from "./extract";

const MODEL = "claude-opus-5-5";
/** Groups where a summary adds nothing (pure component-location graphics). */
const SKIP_GROUPS = new Set(["electrical-component-locations"]);
const BATCH_MAX_BYTES = 120 * 1024 * 1024;

const TorqueSchema = z.object({
  fastener: z.string().describe("Part being tightened, e.g. 'Shock absorber upper mounting nut'"),
  nm: z.string().describe("N·m value or range exactly as printed, e.g. '69-75' or '10'"),
  kgf: z.string().nullable().describe("kgf·m or kgf·cm value with unit as printed, e.g. '7.1-7.6 kgf·m'"),
  ftlbf: z.string().nullable().describe("ft·lbf value with unit, e.g. '50.9-55.3 ft·lbf'"),
  inlbf: z.string().nullable().describe("in·lbf value with unit, e.g. '89-123 in·lbf'"),
  source: z.enum(["text", "figure"]).describe("'figure' if the value is printed inside a diagram/callout"),
  excerptPage: z.number().int().describe("1-based page number within the attached excerpt"),
  figure: z.string().nullable().describe("Figure label such as 'Fig. 2' when source is 'figure'"),
});

const OutputSchema = z.object({
  overview: z.string().describe("1-3 sentences: what this procedure does and when it is needed"),
  removeFirst: z.array(z.string()).describe("Components/procedures that must be removed or done first"),
  specialTools: z.array(z.string()).describe("SSTs (with part numbers) and special equipment"),
  steps: z.array(z.string()).describe("Condensed ordered steps a technician can follow"),
  cautions: z.array(z.string()).describe("Safety-critical warnings/cautions, condensed"),
  notes: z.string().nullable().describe("Anything else important (fluids, one-time-use parts, alignment)"),
  torque: z.array(TorqueSchema),
});
type Output = z.infer<typeof OutputSchema>;

const SYSTEM = `You are a master Mazda technician writing shop-floor reference notes for the Mazda MX-5 Miata (NC chassis) from factory service manual excerpts (Mitchell1 printouts of the Mazda workshop manual).

You receive a PDF excerpt and the title of ONE procedure. The excerpt can begin with the end of the previous procedure and end with the start of the next one: use only the content from the named procedure's heading up to the next procedure heading.

Write for an experienced mechanic standing at the car:
- overview: what the procedure is for, in plain words.
- removeFirst: parts/assemblies that must come off (or procedures that must be done) before the main work, in order. Use the manual's names.
- specialTools: SSTs with their part numbers (e.g. "SST 49 D032 316 (angle gauge)") and other special equipment. Empty if none.
- steps: the work in order, condensed. Merge trivial steps, keep every step that matters, keep critical values inline (torques, tightening sequences and angles, clearances, fluid types and amounts, one-time-use parts). When the manual says "remove in the order indicated in the table/figure", read that table or figure and list the actual parts in order. When it says "install in the reverse order of removal", say so and add the installation notes that apply.
- cautions: the safety-critical WARNING/CAUTION content, condensed.
- notes: anything else a technician must not miss, or null.

torque: list EVERY tightening torque that belongs to this procedure, including values that appear only inside figures. Exploded-view figures marked "(With Torque Specifications)" print torques next to fasteners, usually as "N·m {kgf·m, ft·lbf}" or as bare numbers whose unit is given in the figure legend. Name each fastener from its callout/legend; if it cannot be identified, describe its position (e.g. "Lower arm ball joint nut (callout 3)"). Record values exactly as printed. Set source to "figure" for values read from a diagram and "text" for values in the body text, and give the 1-based page number within the excerpt.

Never invent or estimate a value. If a value is illegible or you are not sure which fastener it belongs to, omit it or describe the uncertainty in the fastener field. If the section has no procedure steps (a location index, specification table, or diagnostic chart), leave steps empty and use the overview to describe what the section contains.`;

interface Job {
  hash: string;
  manual: Manual;
  proc: RawProcedure;
}

function collectJobs(only?: string): Job[] {
  const manuals = readJson<Manual[]>(path.join(CONTENT, "manuals.json"));
  const jobs = new Map<string, Job>();
  for (const m of manuals) {
    if (m.unavailable || SKIP_GROUPS.has(m.group) || !fs.existsSync(variantsPath(m))) continue;
    for (const proc of readJson<RawProcedure[]>(variantsPath(m))) {
      if (only && !proc.title.toLowerCase().includes(only.toLowerCase())) continue;
      if (jobs.has(proc.hash) || fs.existsSync(enrichmentPath(proc.hash))) continue;
      jobs.set(proc.hash, { hash: proc.hash, manual: m, proc });
    }
  }
  return [...jobs.values()];
}

const pdfCache = new Map<string, PDFDocument>();
async function excerpt(job: Job): Promise<string> {
  const file = rawPdfPath(job.manual.sourceYears, job.manual.file);
  let src = pdfCache.get(file);
  if (!src) {
    src = await PDFDocument.load(fs.readFileSync(file));
    pdfCache.set(file, src);
  }
  const out = await PDFDocument.create();
  const idx = [];
  for (let p = job.proc.pageStart; p <= job.proc.pageEnd; p++) idx.push(p - 1);
  for (const page of await out.copyPages(src, idx)) out.addPage(page);
  return Buffer.from(await out.save()).toString("base64");
}

async function params(job: Job): Promise<Anthropic.MessageCreateParamsNonStreaming> {
  return {
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { effort: "high", format: zodOutputFormat(OutputSchema) },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data: await excerpt(job) },
          },
          {
            type: "text",
            text:
              `Procedure: "${job.proc.title}"\n` +
              `Manual: ${job.manual.title} (${job.manual.sourceYears} model-year source), ` +
              `excerpt = source pages ${job.proc.pageStart}-${job.proc.pageEnd}.`,
          },
        ],
      },
    ],
  };
}

function save(hash: string, out: Output) {
  const { torque, ...summary } = out;
  const enr: Enrichment = {
    summary: { ...summary, notes: summary.notes ?? undefined },
    torque: torque.map((t) => ({ ...t })),
    model: MODEL,
  };
  writeJson(enrichmentPath(hash), enr);
}

function parseMessage(msg: Anthropic.Message): Output {
  if (msg.stop_reason === "refusal") throw new Error("refusal");
  if (msg.stop_reason === "max_tokens") throw new Error("max_tokens");
  const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return OutputSchema.parse(JSON.parse(text));
}

async function runSync(client: Anthropic, jobs: Job[]) {
  let i = 0;
  const failures: string[] = [];
  const worker = async () => {
    while (i < jobs.length) {
      const job = jobs[i++];
      try {
        const msg = await client.messages.stream(await params(job)).finalMessage();
        save(job.hash, parseMessage(msg));
        console.log(`✓ ${job.manual.id} :: ${job.proc.title} (${msg.usage.input_tokens} in / ${msg.usage.output_tokens} out)`);
      } catch (e) {
        failures.push(`${job.manual.id} :: ${job.proc.title}: ${(e as Error).message}`);
        console.error(`✗ ${job.manual.id} :: ${job.proc.title}: ${(e as Error).message}`);
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (failures.length) console.log(`\n${failures.length} failed`);
}

async function collectBatch(client: Anthropic, batchId: string) {
  let batch = await client.messages.batches.retrieve(batchId);
  while (batch.processing_status !== "ended") {
    const c = batch.request_counts;
    console.log(`${batchId}: ${batch.processing_status} — processing ${c.processing}, done ${c.succeeded}, errored ${c.errored}`);
    await new Promise((r) => setTimeout(r, 60_000));
    batch = await client.messages.batches.retrieve(batchId);
  }
  let ok = 0,
    bad = 0;
  for await (const r of await client.messages.batches.results(batchId)) {
    if (r.result.type === "succeeded") {
      try {
        save(r.custom_id, parseMessage(r.result.message));
        ok++;
      } catch (e) {
        bad++;
        console.error(`✗ ${r.custom_id}: ${(e as Error).message}`);
      }
    } else {
      bad++;
      console.error(`✗ ${r.custom_id}: ${r.result.type}`);
    }
  }
  console.log(`${batchId}: saved ${ok}, failed ${bad} (failed items are retried on the next run)`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      sync: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      limit: { type: "string" },
      only: { type: "string" },
      resume: { type: "string" },
    },
  });
  const client = new Anthropic();
  if (values.resume) return collectBatch(client, values.resume);

  let jobs = collectJobs(values.only);
  if (values.limit) jobs = jobs.slice(0, parseInt(values.limit, 10));
  const pages = jobs.reduce((a, j) => a + j.proc.pageEnd - j.proc.pageStart + 1, 0);
  console.log(`${jobs.length} procedures to enrich (${pages} excerpt pages)`);
  if (values["dry-run"] || jobs.length === 0) return;

  if (values.sync) return runSync(client, jobs);

  // Batch mode: split into batches under the request-size limit, then wait for each.
  const batchDir = path.join(DATA, "batches");
  const ids: string[] = [];
  let reqs: Anthropic.Messages.BatchCreateParams.Request[] = [];
  let bytes = 0;
  const flush = async () => {
    if (!reqs.length) return;
    const b = await client.messages.batches.create({ requests: reqs });
    writeJson(path.join(batchDir, `${b.id}.json`), { id: b.id, created: new Date().toISOString(), hashes: reqs.map((r) => r.custom_id) });
    console.log(`submitted ${b.id} with ${reqs.length} requests`);
    ids.push(b.id);
    reqs = [];
    bytes = 0;
  };
  for (const job of jobs) {
    const p = await params(job);
    const size = JSON.stringify(p).length;
    if (bytes + size > BATCH_MAX_BYTES) await flush();
    reqs.push({ custom_id: job.hash, params: p });
    bytes += size;
  }
  await flush();
  for (const id of ids) await collectBatch(client, id);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
