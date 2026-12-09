import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { renderConsolePretty } from "../../src/report/console-pretty.ts";
import { stripAnsi, visibleWidth } from "../../src/report/term.ts";
import { judgedReport } from "../helpers/judged-records.ts";
import { tempDir } from "../helpers/skills.ts";

const tmp = tempDir();
after(() => tmp.cleanup());

const out = (width: number, color = false): string => renderConsolePretty(judgedReport(tmp.path), { width, home: "/x", color });
const lowest = (text: string): string[] => stripAnsi(text).split("Lowest scores\n")[1]!.split("\n\nNot scored")[0]!.split("\n");

describe("lowest scores: table then cards", () => {
  it("starts with a table: header, rule and one row per item with score, id, where and issue", () => {
    const l = lowest(out(100));
    assert.match(l[0] as string, /^ {2}# {2}Score {2}Practice +Where +Issue$/);
    assert.match(l[1] as string, /^ {2}─+ {2}─{5} {2}─+ {2}─+ {2}─+$/);
    const rows = l.slice(2, 7);
    assert.match(rows[0] as string, /^ {2}1 {2}✗ 0 +BODY-19 +SKILL\.md:57 +Rules that must/);
    assert.match(rows[1] as string, /^ {2}2 {2}✗ 0 +DESC-09 /);
    assert.match(rows[4] as string, /^ {2}5 {2}▲ 1 +BODY-05 +SKILL\.md:46 /);
    assert.match(rows[3] as string, /TEST-02 +— +\S/);
  });
  it("colours the score, bolds the id and dims the header, rule and a missing location", () => {
    const t = out(100, true);
    assert.match(t, /\x1b\[31m✗ 0\x1b\[39m/);
    assert.match(t, /\x1b\[33m▲ 1\x1b\[39m/);
    assert.match(t, /\x1b\[1mBODY-19\x1b\[22m/);
    assert.match(t, /\x1b\[2m—\x1b\[22m/);
    assert.match(t, /\x1b\[2m {2}#/);
    assert.match(t, /\x1b\[2m[ ─]+\x1b\[22m/);
  });
  for (const width of [60, 100])
    it(`truncates the Issue with an ellipsis and never wraps a table row at ${width}`, () => {
      const l = lowest(out(width));
      for (const row of l.slice(0, 7)) assert.ok(visibleWidth(row) <= width, `${visibleWidth(row)}: ${row}`);
      if (width === 60) assert.ok(l.slice(2, 7).some((r) => r.endsWith("…")));
      assert.ok(l.slice(2, 7).every((r) => /^ {2}\d /.test(r)));
    });
  it("prints a card per item in the same order, separated by a dim full-width ┈ rule", () => {
    const t = out(80, true);
    const plain = lowest(out(80));
    const heads = plain.filter((x) => /^ {2}\d [✗▲] [A-Z]+-\d+ · /.test(x));
    assert.equal(heads.length, 5);
    assert.match(heads[0] as string, /^ {2}1 ✗ BODY-19 · Rules that must always hold belong in hooks/);
    assert.equal(plain.filter((x) => x === "┈".repeat(80)).length, 4);
    assert.ok(t.includes(`\x1b[2m${"┈".repeat(80)}\x1b[22m`));
  });
  it("labels Why, Quote and Fix; the quote is in curly quotes and wrapped values align under the value column", () => {
    const l = lowest(out(60));
    const i = l.findIndex((x) => /^ {2}1 ✗ BODY-19/.test(x));
    const card = l.slice(i, l.findIndex((x, k) => k > i && x.startsWith("┈")));
    assert.ok(card.some((x) => x === "    Why    Absolute rule with no hook named."));
    assert.ok(card.some((x) => x === "    Quote  “Never leave a draft URL in the final report.”"));
    const fix = card.findIndex((x) => x.startsWith("    Fix    "));
    assert.ok(fix > 0);
    assert.match(card[fix + 1] as string, /^ {11}\S/);
  });
  it("omits Quote for a mechanical finding and Why/Fix rows when empty", () => {
    const l = lowest(out(80));
    const i = l.findIndex((x) => /^ {2}3 ✗ STRUCT-10/.test(x));
    const card = l.slice(i, l.findIndex((x, k) => k > i && x.startsWith("┈")));
    assert.ok(card.some((x) => x.startsWith("    Why ")));
    assert.ok(!card.some((x) => x.startsWith("    Quote")));
  });
  it("turns the stale marker into a dim [stale] suffix, not parenthesised title text", () => {
    const t = out(80, true);
    const plain = stripAnsi(t);
    assert.ok(!plain.includes("(stale, unconfirmed)") || plain.indexOf("(stale, unconfirmed)") > plain.indexOf("Not scored"));
    assert.match(plain, /DESC-09 · [^\n]*\[stale\]/);
    assert.match(t, /\x1b\[2m\[stale\]\x1b\[22m/);
  });
  it("right-aligns the location on the header's last line when it fits, else puts it on its own line", () => {
    const wide = lowest(out(100));
    const h = wide.find((x) => /^ {2}1 ✗ BODY-19/.test(x)) as string;
    assert.ok(h.endsWith("SKILL.md:57"));
    assert.equal(visibleWidth(h), 100);
    const narrow = lowest(out(60));
    const j = narrow.findIndex((x) => /^ {2}2 ✗ DESC-09/.test(x));
    const head = narrow.slice(j, narrow.findIndex((x, k) => k > j && x.startsWith("    Why")));
    assert.ok(head.length >= 2);
    const body = head.join("\n");
    assert.ok(body.includes("SKILL.md:3"));
    for (const line of head.slice(0, -1)) assert.ok(!line.endsWith("SKILL.md:3") || visibleWidth(line) === 60);
  });
  it("ellipsizes a location too long for its own line", () => {
    const file = "references/platform-specific/installation/troubleshooting-and-known-issues-for-plugins.md";
    const items = [{ id: "STRUCT-10", score: 0, file, line: 1234, message: "points outside the skill folder" }];
    for (const width of [60, 80, 100]) {
      const text = renderConsolePretty(judgedReport(tmp.path, items), { width, home: "/x", color: false });
      for (const line of text.split("\n")) assert.ok(visibleWidth(line) <= width, line);
      const own = lowest(text).find((x) => /^ {4}\S.*plugins\.md:1234$/.test(x));
      assert.ok(own !== undefined, text);
      assert.equal(own.startsWith("    …/"), width < 100, own);
    }
  });
  it("replaces control and bidi-override characters from the skill, in pretty and plain output", async () => {
    const { renderConsole } = await import("../../src/report/console.ts");
    const evil = "\x1b]0;PWNED\x07\x1b[2J\x1b[31m\x08\x7f\x9b\u202e\r";
    const items = [{ id: "BODY-19", score: 0, file: `a${evil}.md`, line: 1, message: `why ${evil} end`, quote: `quote ${evil} end` }];
    const report = judgedReport(tmp.path, items);
    report.ctx.skillName = `name${evil}`;
    const pretty = renderConsolePretty(report, { width: 80, home: "/x", color: false });
    const plain = renderConsole(report.ctx, report.records, report.summary, report.strings);
    for (const text of [pretty, plain]) {
      assert.doesNotMatch(text, /[\x00-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/);
      assert.ok(text.includes("why \ufffd]0;PWNED\ufffd"), text);
    }
    const coloured = renderConsolePretty(report, { width: 80, home: "/x", color: true });
    assert.doesNotMatch(stripAnsi(coloured), /[\x00-\x09\x0b-\x1f\x7f-\x9f]/);
    assert.ok(!coloured.includes("\x1b[2J") && !coloured.includes("\x1b]"));
  });
  it("shows no location for a record without evidence location", () => {
    const l = lowest(out(80));
    const i = l.findIndex((x) => /^ {2}4 ✗ TEST-02/.test(x));
    assert.ok(!/SKILL\.md|—/.test(l[i] as string));
  });
  for (const width of [60, 80, 100])
    it(`keeps every line within ${width} columns, no ESC with colour off`, () => {
      const on = out(width, true);
      for (const line of on.split("\n")) assert.ok(visibleWidth(line) <= width, stripAnsi(line));
      assert.ok(!out(width).includes("\x1b"));
      assert.equal(out(width), stripAnsi(on));
    });
});
