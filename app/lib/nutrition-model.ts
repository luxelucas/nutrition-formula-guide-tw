export type RawProduct = {
  item: string;
  permit_no: string;
  name_zh: string;
  name_en: string;
  expiry: string;
  company: string;
  detail_url: string;
  category: string;
  issue_date: string;
  dosage_form: string;
  package_spec: string;
  ingredients_official: string;
  ingredients_zh_tw: string;
  origin: string;
  review_document_no: string;
  translation_status: string;
};

export type NutrientValues = {
  energy_kcal?: number;
  protein_g?: number;
  fat_g?: number;
  saturated_fat_g?: number;
  trans_fat_g?: number;
  carbohydrate_g?: number;
  sugar_g?: number;
  lactose_g?: number;
  fiber_g?: number;
  sodium_mg?: number;
  potassium_mg?: number;
  phosphorus_mg?: number;
  calcium_mg?: number;
  magnesium_mg?: number;
  epa_g?: number;
  dha_mg?: number;
  glutamine_mg?: number;
  arginine_mg?: number;
  taurine_mg?: number;
};

export type NutrientKey = keyof NutrientValues;

export type EnergyDistribution = {
  protein_pct: number | null;
  fat_pct: number | null;
  carbohydrate_pct: number | null;
  method: string;
};

export type Osmolality = {
  value: number;
  unit: string;
  raw_text?: string;
  source?: string;
  source_file?: string;
  verification?: string;
  occurrences?: number;
};

export type HighlightedNutrient = {
  name: string;
  value?: number;
  unit?: string;
  basis?: string;
  reason: string;
};

export type NutritionRecord = {
  item: string;
  permit_no: string;
  serving: { amount: number; unit: "mL" | "g" };
  per_serving: NutrientValues;
  per_100?: NutrientValues | null;
  per_100_unit?: "mL" | "g" | null;
  reference_values?: Record<string, number>;
  source: { title: string; url: string; page?: number };
  coverage: string;
  verification: string;
  notes: string;
  record_origin: string;
  disease_tags: string[];
  applicable_population: string;
  applicable_population_tags?: string[];
  applicable_population_source?: { title: string; file?: string; method: string };
  applicable_population_verification?: string;
  osmolality?: Osmolality | null;
  osmolality_status?: string;
  highlighted_nutrients?: HighlightedNutrient[];
  features: string;
  energy_distribution: EnergyDistribution;
  numeric_value_count: number;
};

export type Product = Omit<RawProduct, "item"> & {
  item: number;
  nutrition: NutritionRecord;
  diseaseId: DiseaseId;
  ingredientText: string;
  featureIds: string[];
  featureLabels: string[];
};

export type DiseaseId =
  | "all"
  | "diabetes"
  | "ckd"
  | "dialysis"
  | "oncology"
  | "lung"
  | "pediatric"
  | "tube"
  | "general";

export type DiseaseDefinition = {
  id: DiseaseId;
  label: string;
  shortLabel: string;
  match: (tags: string[]) => boolean;
};

export type FeatureDefinition = {
  id: string;
  label: string;
  match: (text: string) => boolean;
};


export type ProductSummary = Pick<Product, "item" | "permit_no" | "name_zh" | "name_en" | "company" | "category" | "dosage_form" | "expiry" | "diseaseId" | "featureIds" | "featureLabels"> & {
  nutrition: Pick<NutritionRecord, "serving" | "per_serving" | "features" | "applicable_population" | "applicable_population_tags" | "energy_distribution">;
};

export type ComparisonBasis = "per_serving" | "per_100";

export function valuesForBasis(record: Pick<NutritionRecord, "per_serving" | "per_100">, basis: ComparisonBasis) {
  return basis === "per_100" ? record.per_100 : record.per_serving;
}

export function caloriesFromPercentage(totalKcal: number | null | undefined, percentage: number) {
  return typeof totalKcal === "number" && Number.isFinite(totalKcal) ? totalKcal * percentage / 100 : null;
}

export function taipeiDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function productStatus(expiry: string, today: string) {
  const value = expiry.trim();
  if (value.includes("展延")) return "展延申請中";
  const match = /^(20\d{2})\/(\d{2})\/(\d{2})$/.exec(value);
  if (!match) return "日期待確認";
  const [, year, month, day] = match;
  const iso = `${year}-${month}-${day}`;
  const parsed = new Date(iso + "T00:00:00Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) return "日期待確認";
  return iso < today ? "許可狀態待更新" : "有效";
}

export function buildSearchIndex(products: ProductSummary[]) {
  return new Map(products.map(product => [product.permit_no,
    `${product.name_zh} ${product.name_en} ${product.company} ${product.permit_no} ${product.nutrition.features} ${product.nutrition.applicable_population}`.toLocaleLowerCase("zh-TW")
  ]));
}

export const diseases: DiseaseDefinition[] = [
  { id: "all", label: "全部產品", shortLabel: "全部", match: () => true },
  { id: "diabetes", label: "糖尿病／血糖管理", shortLabel: "糖尿病", match: (tags) => tags.some((tag) => tag.includes("糖尿病")) },
  { id: "ckd", label: "慢性腎臟病（未透析）", shortLabel: "未透析腎臟病", match: (tags) => tags.some((tag) => tag.includes("未透析")) },
  { id: "dialysis", label: "透析／洗腎", shortLabel: "透析／洗腎", match: (tags) => tags.some((tag) => tag.includes("透析") || tag.includes("洗腎")) },
  { id: "oncology", label: "癌症／腫瘤照護", shortLabel: "癌症／腫瘤", match: (tags) => tags.some((tag) => tag.includes("癌症") || tag.includes("腫瘤")) },
  { id: "lung", label: "肺部／呼吸照護", shortLabel: "肺部照護", match: (tags) => tags.some((tag) => tag.includes("肺部") || tag.includes("呼吸")) },
  { id: "pediatric", label: "兒童特殊營養", shortLabel: "兒童營養", match: (tags) => tags.some((tag) => tag.includes("兒童")) },
  { id: "tube", label: "管灌營養", shortLabel: "管灌營養", match: (tags) => tags.some((tag) => tag.includes("管灌")) },
  { id: "general", label: "一般均衡／其他需求", shortLabel: "一般均衡／其他", match: () => false },
];

const diseasePriority = diseases.filter((item) => item.id !== "all" && item.id !== "general");

export const featureDefinitions: FeatureDefinition[] = [
  { id: "high-protein", label: "蛋白質強化", match: (text) => /蛋白質強化|高蛋白|優蛋白|雙蛋白|乳清蛋白|精緻蛋白/.test(text) },
  { id: "fiber", label: "高纖／含纖", match: (text) => /高纖|含纖|纖維|優纖|雙纖|纖穀/.test(text) },
  { id: "low-sugar", label: "低糖／減糖／無糖", match: (text) => /低糖|減糖|少甜|無糖/.test(text) },
  { id: "low-protein", label: "低蛋白", match: (text) => /低蛋白/.test(text) },
  { id: "low-residue", label: "低渣", match: (text) => /低渣/.test(text) },
  { id: "dense", label: "高熱量／濃縮", match: (text) => /高熱量|高營養密度|濃縮|雙卡|1\.5/.test(text) },
  { id: "peptide", label: "胜肽／胺基酸", match: (text) => /胜肽|胺基酸|麩醯胺酸/.test(text) },
  { id: "plant", label: "植物蛋白", match: (text) => /植物蛋白/.test(text) },
  { id: "complete", label: "營養完整配方", match: (text) => /營養均衡完整|營養調整完整/.test(text) },
  { id: "supplement", label: "營養補充配方", match: (text) => /營養調整補充/.test(text) },
];

export function deriveDisease(tags: string[]): DiseaseId {
  return diseasePriority.find((definition) => definition.match(tags))?.id ?? "general";
}

export function humanFeatureLabels(record: NutritionRecord) {
  const parts = record.features.split("；").map((part) => part.trim()).filter(Boolean);
  return parts.filter((part) => !part.startsWith("TFDA 分類") && !part.startsWith("每份")).slice(0, 4);
}
