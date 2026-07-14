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
  assert.equal(nutrientData.records.filter((item) => item.per_100).length, 346);
  assert.ok(nutrientData.records.every((item) => item.features && item.applicable_population));
  assert.ok(nutrientData.records.every((item) => Number.isFinite(item.numeric_value_count)));
  assert.ok(nutrientData.records.every((item) => item.source && item.coverage && item.verification));

  const withDistribution = nutrientData.records.filter(
    (item) =>
      Number.isFinite(item.energy_distribution?.protein_pct) &&
      Number.isFinite(item.energy_distribution?.fat_pct) &&
      Number.isFinite(item.energy_distribution?.carbohydrate_pct),
  );
  assert.equal(withDistribution.length, 318);
  assert.ok(
    withDistribution.every(
      (item) =>
        Number.isFinite(item.energy_distribution.protein_pct) &&
        Number.isFinite(item.energy_distribution.fat_pct) &&
        Number.isFinite(item.energy_distribution.carbohydrate_pct),
    ),
  );
});

test("ships the complete TFDA product catalogue with traceable links", async () => {
  const source = await readFile(new URL("../app/data/products.json", import.meta.url), "utf8");
  const products = JSON.parse(source.replace(/^\uFEFF/, ""));

  assert.equal(products.length, 367);
  assert.equal(new Set(products.map((item) => item.permit_no)).size, 367);
  assert.ok(products.every((item) => item.name_zh && item.permit_no && item.detail_url));
  assert.ok(products.every((item) => item.detail_url.startsWith("https://consumer.fda.gov.tw/")));
  assert.ok(products.every((item) => item.ingredients_zh_tw !== undefined));
});
