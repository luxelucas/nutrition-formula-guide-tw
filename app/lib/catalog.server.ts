import rawProducts from "../data/products.json";
import rawDataset from "../data/nutrition_dataset.json";
import { deriveDisease, featureDefinitions, humanFeatureLabels, type NutritionRecord, type Product, type ProductSummary } from "./nutrition-model";

const records = new Map((rawDataset.records as NutritionRecord[]).map(record => [record.permit_no, record]));

// Explicit projections keep archival evidence out of responses and client bundles.
const products: Product[] = rawProducts.map(raw => {
  const record = records.get(raw.permit_no);
  if (!record) throw new Error(`產品 ${raw.permit_no} 缺少營養資料`);
  const { item, permit_no, serving, per_serving, per_100, per_100_unit, source, coverage, verification, notes, record_origin, disease_tags, applicable_population, applicable_population_tags, applicable_population_source, applicable_population_verification, osmolality, osmolality_status, highlighted_nutrients, features, energy_distribution, numeric_value_count } = record;
  const nutrition: NutritionRecord = { item, permit_no, serving, per_serving, per_100, per_100_unit, source, coverage, verification, notes, record_origin, disease_tags, applicable_population, applicable_population_tags, applicable_population_source, applicable_population_verification, osmolality, osmolality_status, highlighted_nutrients, features, energy_distribution, numeric_value_count };
  const matchText = `${raw.name_zh} ${features} ${coverage} ${raw.category}`;
  return {
    ...raw, item: Number(raw.item), nutrition,
    diseaseId: deriveDisease(disease_tags || []),
    ingredientText: raw.ingredients_zh_tw?.trim() || raw.ingredients_official?.trim() || "官方頁面未列成分",
    featureIds: featureDefinitions.filter(definition => definition.match(matchText)).map(definition => definition.id),
    featureLabels: humanFeatureLabels(nutrition),
  };
});

const byPermit = new Map(products.map(product => [product.permit_no, product]));
export const datasetCheckedAt = rawDataset.checked_at.replaceAll("-", ".");

export const productSummaries: ProductSummary[] = products.map(product => {
  const { item, permit_no, name_zh, name_en, company, category, dosage_form, expiry, diseaseId, featureIds, featureLabels } = product;
  const { serving, features, applicable_population, applicable_population_tags, energy_distribution } = product.nutrition;
  const { energy_kcal, protein_g, fat_g, carbohydrate_g, fiber_g, sodium_mg, potassium_mg, phosphorus_mg } = product.nutrition.per_serving;
  return { item, permit_no, name_zh, name_en, company, category, dosage_form, expiry, diseaseId, featureIds, featureLabels, nutrition: {
    serving, features, applicable_population, applicable_population_tags, energy_distribution,
    per_serving: { energy_kcal, protein_g, fat_g, carbohydrate_g, fiber_g, sodium_mg, potassium_mg, phosphorus_mg },
  } };
});

export function getProduct(permit: string) { return byPermit.get(permit); }
