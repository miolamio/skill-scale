import { join } from "node:path";
import { loadCatalogue } from "../../src/catalog/load.ts";
import { AREAS } from "../../src/catalog/types.ts";
import { CHECKS_BY_PRACTICE } from "../../src/checks/index.ts";
import { loadSkill } from "../../src/loader/skill.ts";
import type { ConsoleReport } from "../../src/report/console.ts";
import { STRINGS_EN } from "../../src/report/strings.ts";
import type { CriterionRecord, JudgeDetail } from "../../src/score/score.ts";
import { buildRecords, summarise } from "../../src/score/score.ts";
import { GOOD_DIR, GOOD_FILES, writeSkill } from "./skills.ts";

const cat = loadCatalogue(new URL("../../catalog/", import.meta.url).pathname);

const judgeDetail = (quote: string | null, file: string, line: number, reason: string): JudgeDetail => ({
  model: "m-1",
  repeats: 1,
  scores: [0],
  unstable: false,
  stability_measured: false,
  quote,
  file,
  line,
  reason,
  not_run_code: null,
});

interface Item {
  id: string;
  score: number;
  file: string | null;
  line: number | null;
  message: string;
  quote?: string;
  stale?: boolean;
}

/** An invented `--judge` example: judge findings carry a quote, mechanical ones do not. */
export const SAMPLE_ITEMS: Item[] = [
  { id: "BODY-19", score: 0, file: "SKILL.md", line: 57, message: "Absolute rule with no hook named.", quote: "Never leave a draft URL in the final report." },
  { id: "DESC-09", score: 0, file: "SKILL.md", line: 3, message: "No exclusion clause.", quote: "description: Turn sales exports into a weekly team report - cleaned tables, regional totals, trend charts, summary notes as formatted pages", stale: true },
  { id: "STRUCT-10", score: 0, file: "SKILL.md", line: 6, message: "../reporting/references/plugin-installation.md points outside the skill folder" },
  { id: "TEST-02", score: 0, file: null, line: null, message: "found 0 eval cases under evals/; at least 3 are expected" },
  { id: "BODY-05", score: 1, file: "SKILL.md", line: 46, message: "Emphasis in capitals is used, and the 'Never leave a draft URL' rule has no reason.", quote: "## Totals: figures are ESTIMATES, not actuals" },
];

/** A full report whose lowest scores are exactly `items`; every other scored record is set to 3. */
export function judgedReport(root: string, items: Item[] = SAMPLE_ITEMS): ConsoleReport {
  const skill = loadSkill(writeSkill(join(root, "judged"), GOOD_DIR, GOOD_FILES));
  const records: CriterionRecord[] = buildRecords(cat, skill, "claude-code", CHECKS_BY_PRACTICE);
  for (const r of records) {
    if (r.status === "scored") {
      r.score = 3;
      r.evidence = [];
    }
  }
  for (const it of items) {
    const r = records.find((x) => x.id === it.id) as CriterionRecord;
    r.status = "scored";
    r.score = it.score;
    if (it.stale) r.freshness = "stale-unconfirmed";
    r.evidence = [{ practice: it.id, message: it.message, file: it.file, line: it.line, evidence: it.quote ?? null }];
    if (it.quote !== undefined) r.judge = judgeDetail(it.quote, it.file as string, it.line as number, it.message);
  }
  const summary = summarise(records, AREAS);
  return { ctx: { version: "1.2.3", revision: 4, profile: "claude-code", skillPath: skill.root, skillName: "demo-skill" }, records, summary, strings: STRINGS_EN };
}
