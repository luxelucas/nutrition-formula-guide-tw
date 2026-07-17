import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the complete nutrition product explorer", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html lang="zh-Hant-TW">/);
  assert.match(html, /TFDA/);
  assert.match(html, /367/);
  assert.match(html, /og\.png/);
  assert.doesNotMatch(html, /Your site is taking shape|codex-preview/);
  assert.doesNotMatch(html, /OCR|無法辨識/i);
});

test("ships nutrient values for all 367 products", async () => {
  const productSource = await readFile(new URL("../app/data/products.json", import.meta.url), "utf8");
  const products = JSON.parse(productSource.replace(/^\uFEFF/, ""));
  const permits = new Set(products.map((item) => item.permit_no));

  const nutrientSource = await readFile(
    new URL("../app/data/nutrition_dataset.json", import.meta.url),
    "utf8",
  );
  const nutrientData = JSON.parse(nutrientSource.replace(/^\uFEFF/, ""));

  assert.equal(products.length, 367);
  assert.equal(nutrientData.total_products, 367);
  assert.equal(nutrientData.records.length, 367);
  assert.equal(nutrientData.missing.length, 0);
  assert.equal(new Set(nutrientData.records.map((item) => item.permit_no)).size, 367);
  assert.ok(nutrientData.records.every((item) => permits.has(item.permit_no)));
  assert.ok(nutrientData.records.every((item) => item.per_serving));
  assert.equal(nutrientData.records.filter((item) => item.per_100).length, 366);
  assert.ok(nutrientData.records.every((item) => item.features && item.applicable_population));
  assert.ok(nutrientData.records.every((item) => item.applicable_population_tags?.length > 0));
  assert.ok(nutrientData.records.every((item) => item.applicable_population_source?.title));
  assert.ok(nutrientData.records.every((item) => !item.applicable_population_verification));
  assert.ok(nutrientData.records.every((item) => Object.hasOwn(item, "osmolality")));
  assert.ok(nutrientData.records.every((item) => item.osmolality_status));
  assert.ok(nutrientData.records.every((item) => Array.isArray(item.highlighted_nutrients)));
  assert.equal(nutrientData.records.filter((item) => item.osmolality).length, 364);
  assert.equal(nutrientData.records.filter((item) => item.highlighted_nutrients.length).length, 30);
  assert.ok(nutrientData.records.every((item) => Number.isFinite(item.numeric_value_count)));
  assert.ok(nutrientData.records.every((item) => item.source && item.coverage && item.verification));

  const electrolyteCoverage = Object.fromEntries(
    ["sodium_mg", "potassium_mg", "phosphorus_mg"].map((key) => [
      key,
      nutrientData.records.filter(
        (item) => Number.isFinite(item.per_serving?.[key]) || Number.isFinite(item.per_100?.[key]),
      ).length,
    ]),
  );
  assert.equal(electrolyteCoverage.sodium_mg, 366);
  assert.equal(electrolyteCoverage.potassium_mg, 364);
  assert.equal(electrolyteCoverage.phosphorus_mg, 364);
  assert.doesNotMatch(nutrientSource, /OCR|無法辨識/i);

  const verifiedQuaker = nutrientData.records.find((item) => item.permit_no === "1140731702");
  assert.deepEqual(
    {
      sodium_mg: verifiedQuaker?.per_serving?.sodium_mg,
      potassium_mg: verifiedQuaker?.per_serving?.potassium_mg,
      phosphorus_mg: verifiedQuaker?.per_serving?.phosphorus_mg,
    },
    { sodium_mg: 205, potassium_mg: 270, phosphorus_mg: 200 },
  );

  const protisonFiberA = nutrientData.records.find((item) => item.permit_no === "1036067453");
  assert.deepEqual(protisonFiberA?.per_serving, {
    energy_kcal: 251,
    protein_g: 9.7,
    fat_g: 7.6,
    saturated_fat_g: 1,
    trans_fat_g: 0,
    carbohydrate_g: 38.1,
    sugar_g: 6.6,
    lactose_g: 0,
    fiber_g: 4.1,
    sodium_mg: 177,
    potassium_mg: 185,
    phosphorus_mg: 155,
  });
  assert.deepEqual(protisonFiberA?.per_100, {
    energy_kcal: 419,
    protein_g: 16.2,
    fat_g: 12.6,
    saturated_fat_g: 1.6,
    trans_fat_g: 0,
    carbohydrate_g: 63.5,
    sugar_g: 11,
    lactose_g: 0,
    fiber_g: 6.8,
    sodium_mg: 295,
    potassium_mg: 308,
    phosphorus_mg: 258,
  });

  const withDistribution = nutrientData.records.filter(
    (item) =>
      Number.isFinite(item.energy_distribution?.protein_pct) &&
      Number.isFinite(item.energy_distribution?.fat_pct) &&
      Number.isFinite(item.energy_distribution?.carbohydrate_pct),
  );
  assert.equal(withDistribution.length, nutrientData.records.length);
  assert.equal(withDistribution.length, 367);
  assert.ok(
    withDistribution.every(
      (item) =>
        Number.isFinite(item.energy_distribution.protein_pct) &&
        Number.isFinite(item.energy_distribution.fat_pct) &&
        Number.isFinite(item.energy_distribution.carbohydrate_pct) &&
        Number.isFinite(item.per_serving?.energy_kcal),
    ),
  );
});

test("uses the requested main nutrient fields and isolates label-emphasized nutrients", async () => {
  const source = await readFile(new URL("../app/NutritionExplorer.tsx", import.meta.url), "utf8");
  const rows = source.match(/const nutrientRows:[\s\S]*?\n\];/)?.[0] ?? "";

  for (const key of [
    "protein_g",
    "fat_g",
    "carbohydrate_g",
    "energy_kcal",
    "sodium_mg",
    "potassium_mg",
    "phosphorus_mg",
    "fiber_g",
  ]) {
    assert.match(rows, new RegExp(`key: "${key}"`));
  }
  for (const key of ["saturated_fat_g", "trans_fat_g", "sugar_g", "calcium_mg", "magnesium_mg"]) {
    assert.doesNotMatch(rows, new RegExp(`key: "${key}"`));
  }
  assert.doesNotMatch(source, /來源與品管/);
  assert.match(source, /totalKcal \* percentage \/ 100/);
  assert.match(source, /百分比依標籤；熱量依每份總熱量換算/);
  assert.doesNotMatch(source, /4-9-4/);
  assert.match(source, /<th>滲透壓<\/th>/);
  assert.match(source, /<th>其他營養素<\/th>/);
  assert.doesNotMatch(source, /OCR|無法辨識/i);
});

test("ships the complete TFDA product catalogue with traceable links", async () => {
  const source = await readFile(new URL("../app/data/products.json", import.meta.url), "utf8");
  const products = JSON.parse(source.replace(/^\uFEFF/, ""));

  assert.equal(products.length, 367);
  assert.equal(new Set(products.map((item) => item.permit_no)).size, 367);
  assert.ok(products.every((item) => item.name_zh && item.permit_no && item.detail_url));
  assert.ok(products.every((item) => item.detail_url.startsWith("https://consumer.fda.gov.tw/")));
  assert.ok(products.every((item) => item.ingredients_zh_tw !== undefined));
  assert.equal(products.filter((item) => item.ingredients_zh_tw).length, 358);
  assert.equal(products.filter((item) => !item.ingredients_zh_tw).length, 9);
});
