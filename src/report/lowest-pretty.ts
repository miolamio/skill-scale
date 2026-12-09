import type { CriterionRecord } from "../score/score.ts";
import { bold, cyan, dim, ellipsizePath, red, visibleWidth, wrap, yellow } from "./term.ts";

const LABEL = 7;
const GAP = "  ";
const MIN_ISSUE = 20;

/** `file:line`, `file`, or "" when the first finding has no location. */
function locationOf(r: CriterionRecord): string {
  const e = r.evidence[0];
  return e?.file == null ? "" : `${e.file}${e.line == null ? "" : `:${e.line}`}`;
}

/** Short tags for what the plain report prints as parenthesised markers. */
function tagsOf(r: CriterionRecord): string[] {
  return [r.freshness === "stale-unconfirmed" ? "[stale]" : "", r.experimental ? "[experimental]" : "", r.judge?.unstable === true ? "[unstable]" : ""].filter((x) => x !== "");
}

function truncate(s: string, room: number): string {
  const chars = [...s];
  if (chars.length <= room) return s;
  return `${chars.slice(0, Math.max(0, room - 1)).join("").trimEnd()}…`;
}

const pad = (s: string, n: number): string => s + " ".repeat(Math.max(0, n - visibleWidth(s)));

/** The overview table: one row per record, never wrapping. */
function table(rs: CriterionRecord[], width: number, c: boolean): string[] {
  const nW = String(rs.length).length;
  const scoreW = 5;
  const idW = Math.max(8, ...rs.map((r) => r.id.length));
  const fixed = 2 + nW + 2 + scoreW + 2 + idW + 2;
  const locs = rs.map(locationOf);
  const whereMax = Math.max(5, width - fixed - 2 - MIN_ISSUE);
  const whereW = Math.min(whereMax, Math.max(5, ...locs.map((l) => [...l].length)));
  const issueRoom = Math.max(1, width - fixed - whereW - 2);
  const issueW = Math.min(issueRoom, Math.max(5, ...rs.map((r) => [...r.title].length)));
  const row = (cells: string[]): string => `  ${pad(cells[0] as string, nW)}${GAP}${pad(cells[1] as string, scoreW)}${GAP}${pad(cells[2] as string, idW)}${GAP}${pad(cells[3] as string, whereW)}${GAP}${cells[4]}`;
  const out = [dim(row(["#", "Score", "Practice", "Where", "Issue"]).trimEnd(), c)];
  out.push(dim(row(["─".repeat(nW), "─".repeat(scoreW), "─".repeat(idW), "─".repeat(whereW), "─".repeat(issueW)]), c));
  rs.forEach((r, i) => {
    const score = r.score ?? 0;
    const sign = score < 1 ? red(`✗ ${score}`, c) : yellow(`▲ ${score}`, c);
    const loc = locs[i] as string;
    const where = loc === "" ? dim("—", c) : ellipsizePath(loc, whereW);
    out.push(row([String(i + 1), sign, bold(r.id, c), where, truncate(r.title, issueW)]));
  });
  return out;
}

/** A labelled row: dim label in a fixed column, value wrapped under the value column. */
function labelled(label: string, value: string, width: number, style: (s: string) => string, c: boolean): string[] {
  const indent = 4 + LABEL;
  return wrap(value, width, indent, " ".repeat(indent)).map((l, i) => (i === 0 ? `    ${dim(label.padEnd(LABEL), c)}` : " ".repeat(indent)) + style(l.slice(indent)));
}

function card(r: CriterionRecord, n: number, width: number, c: boolean): string[] {
  const sign = (r.score ?? 0) < 1 ? red("✗", c) : yellow("▲", c);
  const plainPrefix = `  ${n} ✗ ${r.id} · `;
  const text = [r.title, ...tagsOf(r)].join(" ");
  const lines = wrap(text, width, 4, plainPrefix);
  const loc = locationOf(r);
  const last = lines[lines.length - 1] as string;
  const dimTags = (l: string): string => l.replace(/\[(stale|experimental|unstable)\]/g, (m) => dim(m, c));
  const out = lines.map((l, i) => (i === 0 ? `  ${n} ${sign} ${bold(r.id, c)} · ${dimTags(l.slice(plainPrefix.length))}` : dimTags(l)));
  if (loc !== "") {
    if (visibleWidth(last) + 2 + loc.length <= width) {
      const li = out.length - 1;
      out[li] = `${out[li]}${" ".repeat(width - visibleWidth(last) - loc.length)}${dim(loc, c)}`;
    } else out.push(`    ${dim(ellipsizePath(loc, width - 4), c)}`);
  }
  const e = r.evidence[0];
  if (e && e.message.trim() !== "") out.push(...labelled("Why", e.message, width, (s) => s, c));
  const quote = r.judge?.quote;
  if (quote) out.push(...labelled("Quote", `“${quote}”`, width, (s) => s, c));
  if (r.fix_hint) out.push(...labelled("Fix", r.fix_hint, width, (s) => cyan(s, c), c));
  return out;
}

/** The pretty body of "Lowest scores": an overview table, then one card per record. */
export function lowestPretty(rs: CriterionRecord[], width: number, c: boolean): string[] {
  const out = table(rs, width, c);
  out.push("");
  rs.forEach((r, i) => {
    if (i > 0) out.push(dim("┈".repeat(width), c));
    out.push(...card(r, i + 1, width, c));
  });
  return out;
}
