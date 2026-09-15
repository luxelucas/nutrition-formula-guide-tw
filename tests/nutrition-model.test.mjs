import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../app/lib/nutrition-model.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { productStatus, taipeiDate, valuesForBasis, caloriesFromPercentage, buildSearchIndex, deriveDisease } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("expiry uses calendar dates, including the full expiry day and Taiwan midnight", () => {
  assert.equal(productStatus("2026/09/14", "2026-09-15"), "許可狀態待更新");
  assert.equal(productStatus("2026/09/15", "2026-09-15"), "有效");
  assert.equal(productStatus("2031/07/07", "2026-09-15"), "有效");
  assert.equal(productStatus("展延申請中", "2026-09-15"), "展延申請中");
  for (const invalid of ["", "2026/02/30", "2026/13/01", "2026/00/15"]) {
    assert.equal(productStatus(invalid, "2026-09-15"), "日期待確認");
  }
  assert.equal(taipeiDate(new Date("2026-09-14T15:59:59Z")), "2026-09-14");
  assert.equal(taipeiDate(new Date("2026-09-14T16:00:00Z")), "2026-09-15");
});

test("comparison calories switch with the selected basis and preserve missing/zero values", () => {
  const record = { per_serving: { energy_kcal: 250, phosphorus_mg: 160 }, per_100: { energy_kcal: 100, phosphorus_mg: 64 } };
  assert.equal(caloriesFromPercentage(valuesForBasis(record, "per_serving").energy_kcal, 16.8), 42);
  assert.equal(caloriesFromPercentage(valuesForBasis(record, "per_100").energy_kcal, 16.8), 16.8);
  assert.equal(valuesForBasis(record, "per_100").phosphorus_mg, 64);
  assert.equal(valuesForBasis({ per_serving: record.per_serving, per_100: null }, "per_100"), null);
  assert.equal(caloriesFromPercentage(undefined, 16.8), null);
  assert.equal(caloriesFromPercentage(0, 16.8), 0);
  assert.equal(caloriesFromPercentage(100, 0), 0);
});

test("precomputed search keeps product, English name, company, permit and population searchable", () => {
  const index = buildSearchIndex([{ permit_no: "1096009673", name_zh: "雙蛋白", name_en: "Dual Protein", company: "佳格", nutrition: { features: "低糖", applicable_population: "營養不良" } }]);
  for (const query of ["雙蛋白", "dual protein", "佳格", "1096009673", "低糖", "營養不良"]) {
    assert.ok(index.get("1096009673").includes(query));
  }
  assert.equal(deriveDisease(["慢性腎臟病未透析"]), "ckd");
  assert.equal(deriveDisease(["透析"]), "dialysis");
});
