import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const workerPromise = import(new URL("../dist/server/index.js", import.meta.url).href);

async function render(path = "/") {
  const { default: worker } = await workerPromise;

  return worker.fetch(
    new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }),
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

test("on-demand detail endpoint preserves all 367 products' nutrition and ingredients", async () => {
  const products = JSON.parse((await readFile(new URL("../app/data/products.json", import.meta.url), "utf8")).replace(/^\uFEFF/, ""));
  const dataset = JSON.parse((await readFile(new URL("../app/data/nutrition_dataset.json", import.meta.url), "utf8")).replace(/^\uFEFF/, ""));
  const byPermit = new Map(dataset.records.map(record => [record.permit_no, record]));
  for (const product of products) {
    const response = await render(`/api/products/${product.permit_no}`);
    assert.equal(response.status, 200, product.permit_no);
    const detail = await response.json();
    const nutrition = byPermit.get(product.permit_no);
    for (const key of ["serving", "per_serving", "per_100", "per_100_unit", "energy_distribution", "osmolality", "osmolality_status", "highlighted_nutrients", "applicable_population", "applicable_population_tags", "source", "features"]) {
      assert.deepEqual(detail.nutrition[key], nutrition[key], `${product.permit_no}: ${key}`);
    }
    assert.equal(detail.ingredients_official, product.ingredients_official);
    assert.equal(detail.ingredients_zh_tw, product.ingredients_zh_tw);
    assert.equal(detail.ingredientText, product.ingredients_zh_tw?.trim() || product.ingredients_official?.trim() || "官方頁面未列成分");
    assert.equal(detail.item, Number(product.item));
    assert.equal(Object.hasOwn(detail.nutrition, "tfda_label_override"), false);
  }
  assert.equal((await render("/api/products/0000000000")).status, 404);
  assert.equal((await render("/api/products/not-a-permit")).status, 404);
});

test("initial page and explorer bundle omit full ingredient and audit records", async () => {
  const html = await (await render()).text();
  assert.doesNotMatch(html, /ingredients_official|ingredients_zh_tw|tfda_label_override|electrolyte_sources/);
  const assets = new URL("../dist/client/assets/", import.meta.url);
  const explorer = (await readdir(assets)).find(name => /^NutritionExplorer.*\.js$/.test(name));
  assert.ok(explorer);
  const script = await readFile(new URL(explorer, assets));
  assert.ok(script.byteLength < 100_000, `Explorer bundle unexpectedly grew to ${script.byteLength} bytes`);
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
  const recordsWithoutPopulationTags = nutrientData.records.filter(
    (item) => !item.applicable_population_tags?.length,
  );
  assert.deepEqual(
    recordsWithoutPopulationTags.map((item) => item.permit_no),
    ["1096020240"],
  );
  assert.match(recordsWithoutPopulationTags[0].applicable_population, /核准附件缺檔|無可核實/);
  assert.ok(nutrientData.records.every((item) => item.applicable_population_source?.title));
  assert.ok(nutrientData.records.every((item) => !item.applicable_population_verification));
  assert.ok(nutrientData.records.every((item) => Object.hasOwn(item, "osmolality")));
  assert.ok(nutrientData.records.every((item) => item.osmolality_status));
  assert.ok(nutrientData.records.every((item) => Array.isArray(item.highlighted_nutrients)));
  assert.equal(nutrientData.records.filter((item) => item.osmolality).length, 365);
  assert.equal(nutrientData.records.filter((item) => item.highlighted_nutrients.length).length, 236);
  assert.ok(
    nutrientData.records.every((item) =>
      item.highlighted_nutrients.every((nutrient) => nutrient.name && nutrient.reason),
    ),
  );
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
  assert.equal(electrolyteCoverage.potassium_mg, 363);
  assert.equal(electrolyteCoverage.phosphorus_mg, 364);
  assert.doesNotMatch(nutrientSource, /OCR|無法辨識|簡報|slideshare|presentation/i);

  assert.deepEqual(
    [...new Set(nutrientData.records.map((item) => item.permit_no))].sort(),
    [...permits].sort(),
  );

  const verifiedQuaker = nutrientData.records.find((item) => item.permit_no === "1140731702");
  assert.deepEqual(
    {
      sodium_mg: verifiedQuaker?.per_serving?.sodium_mg,
      potassium_mg: verifiedQuaker?.per_serving?.potassium_mg,
      phosphorus_mg: verifiedQuaker?.per_serving?.phosphorus_mg,
    },
    { sodium_mg: 205, potassium_mg: 270, phosphorus_mg: 200 },
  );

  const sentosaLowResidue = nutrientData.records.find((item) => item.permit_no === "1159012173");
  assert.deepEqual(
    {
      serving: sentosaLowResidue?.serving,
      sodium_mg: sentosaLowResidue?.per_serving?.sodium_mg,
      potassium_mg: sentosaLowResidue?.per_serving?.potassium_mg,
      phosphorus_mg: sentosaLowResidue?.per_serving?.phosphorus_mg,
    },
    { serving: { amount: 22.5, unit: "g" }, sodium_mg: 81, potassium_mg: 116, phosphorus_mg: 77.6 },
  );

  const livStrong14 = nutrientData.records.find((item) => item.permit_no === "1096034687");
  assert.deepEqual(
    {
      sodium_mg: livStrong14?.per_serving?.sodium_mg,
      potassium_mg: livStrong14?.per_serving?.potassium_mg,
      phosphorus_mg: livStrong14?.per_serving?.phosphorus_mg,
    },
    { sodium_mg: 247, potassium_mg: 425, phosphorus_mg: 180 },
  );

  const protisonFiberA = nutrientData.records.find((item) => item.permit_no === "1036067453");
  assert.deepEqual(protisonFiberA?.serving, { amount: 24, unit: "g" });
  assert.deepEqual(protisonFiberA?.per_serving, {
    energy_kcal: 101,
    protein_g: 3.9,
    fat_g: 3,
    saturated_fat_g: 0.4,
    trans_fat_g: 0,
    carbohydrate_g: 15.2,
    sugar_g: 2.6,
    lactose_g: 0,
    fiber_g: 1.6,
    sodium_mg: 71,
    potassium_mg: 73.9,
    phosphorus_mg: 61.9,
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

  const regSuOriginal = nutrientData.records.find((item) => item.permit_no === "1076015494");
  assert.deepEqual(regSuOriginal?.serving, { amount: 60, unit: "g" });
  assert.deepEqual(
    {
      energy_kcal: regSuOriginal?.per_serving?.energy_kcal,
      sodium_mg: regSuOriginal?.per_serving?.sodium_mg,
      potassium_mg: regSuOriginal?.per_serving?.potassium_mg,
      phosphorus_mg: regSuOriginal?.per_serving?.phosphorus_mg,
      fiber_g: regSuOriginal?.per_serving?.fiber_g,
      osmolality: regSuOriginal?.osmolality?.value,
    },
    { energy_kcal: 245, sodium_mg: 295, potassium_mg: 290, phosphorus_mg: 200, fiber_g: 4, osmolality: 328 },
  );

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
  assert.doesNotMatch(source, /來源與品管|資料與判讀原則|367 項均有定量紀錄|method-section/);
  assert.match(source, /valuesForBasis\(product.nutrition, compareBasis\)/);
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
