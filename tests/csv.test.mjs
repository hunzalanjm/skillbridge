import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, rowsToCsv } from "../src/lib/reports/csv.mjs";
import { reportAllowed, validDateRange } from "../src/lib/reports/access.mjs";

test("CSV quotes commas, quotes and line breaks", () => {
  assert.equal(csvCell('line, "quoted"\nnext'), '"line, ""quoted""\nnext"');
});

test("CSV prevents spreadsheet formula execution", () => {
  assert.equal(csvCell("=1+1"), "\"'=1+1\"");
  assert.equal(csvCell("  @SUM(A1)"), "\"'  @SUM(A1)\"");
});

test("CSV exports stable union columns and empty values", () => {
  assert.equal(rowsToCsv([{ a: "x" }, { b: 2 }]), '"a","b"\r\n"x",""\r\n"","2"');
  assert.equal(rowsToCsv([]), "");
});

test("report access keeps platform exports Admin-only", () => {
  assert.equal(reportAllowed("learner", "users"), false);
  assert.equal(reportAllowed("mentor", "institutions"), false);
  assert.equal(reportAllowed("learner", "skills"), true);
  assert.equal(reportAllowed("mentor", "evaluations"), true);
  assert.equal(reportAllowed("admin", "memberships"), true);
  assert.equal(reportAllowed("unknown", "skills"), false);
});

test("report date range rejects invalid or reversed dates", () => {
  assert.equal(validDateRange("2026-01-01", "2026-01-31"), true);
  assert.equal(validDateRange("2026-02-30", null), false);
  assert.equal(validDateRange("2026-03-02", "2026-03-01"), false);
});
