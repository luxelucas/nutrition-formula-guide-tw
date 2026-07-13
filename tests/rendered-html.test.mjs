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

test("server-renders the nutrition product explorer", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>營養配方指南/);
  assert.match(html, /TFDA 特定疾病配方食品資料庫/);
  assert.match(html, /367/);
  assert.match(html, /產品查詢/);
  assert.match(html, /完整成分/);
  assert.match(html, /重要營養數值/);
  assert.match(html, /25/);
  assert.match(html, /多選採「全部符合」/);
  assert.doesNotMatch(html, /Your site is taking shape|codex-preview/);
});

test("ships verified per-serving nutrient values with traceable sources", async () => {
  const productSource = await readFile(new URL("../app/data/products.json", import.meta.url), "utf8");
  const products = JSON.parse(productSource.replace(/^\uFEFF/, ""));
  const permits = new Set(products.map((item) => item.permit_no));
  const nutrientSource = await readFile(new URL("../app/data/nutrients.json", import.meta.url), "utf8");
  const nutrientData = JSON.parse(nutrientSource);
  const records = Object.entries(nutrientData.records);

  assert.equal(records.length, 25);
  assert.ok(records.every(([permit]) => permits.has(permit)));
  assert.ok(records.every(([, record]) => record.serving.amount > 0 && record.serving.unit));
  assert.ok(records.every(([, record]) => Number.isFinite(record.per_serving.energy_kcal)));
  assert.ok(records.every(([, record]) => Number.isFinite(record.per_serving.protein_g)));
  assert.ok(records.every(([, record]) => record.source.url.startsWith("https://") && record.source.page > 0));
  assert.equal(nutrientData.records["1106001055"].per_serving.energy_kcal, 475);
  assert.equal(nutrientData.records["1110700566"].per_serving.protein_g, 10);
});

test("ships the complete TFDA dataset with traceable source fields", async () => {
  const source = await readFile(new URL("../app/data/products.json", import.meta.url), "utf8");
  const products = JSON.parse(source.replace(/^\uFEFF/, ""));
  assert.equal(products.length, 367);
  assert.equal(new Set(products.map((item) => item.permit_no)).size, 367);
  assert.ok(products.every((item) => item.name_zh && item.permit_no && item.detail_url));
  assert.ok(products.every((item) => item.detail_url.startsWith("https://consumer.fda.gov.tw/")));

  const translated = products.filter((item) => item.translation_status.startsWith("machine_translation"));
  const official = products.filter((item) => item.translation_status === "official_zh_or_mixed");
  const blank = products.filter((item) => item.translation_status === "official_empty");
  assert.equal(translated.length, 144);
  assert.equal(official.length, 214);
  assert.equal(blank.length, 9);
  assert.ok(translated.every((item) => item.ingredients_zh_tw && item.ingredients_official));
});
