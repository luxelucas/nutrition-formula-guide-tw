"use client";

import { useEffect, useMemo, useState } from "react";
import rawProducts from "./data/products.json";
import rawNutritionDataset from "./data/nutrition_dataset.json";

type RawProduct = {
  item: number;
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

type NutrientValues = {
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

type NutrientKey = keyof NutrientValues;

type EnergyDistribution = {
  protein_pct: number | null;
  fat_pct: number | null;
  carbohydrate_pct: number | null;
  method: string;
};

type Osmolality = {
  value: number;
  unit: string;
  raw_text?: string;
  source?: string;
  source_file?: string;
  verification?: string;
  occurrences?: number;
};

type HighlightedNutrient = {
  name: string;
  value?: number;
  unit?: string;
  basis?: string;
  reason: string;
};

type NutritionRecord = {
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

type Product = RawProduct & {
  nutrition: NutritionRecord;
  diseaseId: DiseaseId;
  ingredientText: string;
  featureIds: string[];
  featureLabels: string[];
  status: "有效" | "展延申請中" | "日期待確認";
};

type DiseaseId =
  | "all"
  | "diabetes"
  | "ckd"
  | "dialysis"
  | "oncology"
  | "liver"
  | "lung"
  | "pediatric"
  | "tube"
  | "swallowing"
  | "general";

type DiseaseDefinition = {
  id: DiseaseId;
  label: string;
  shortLabel: string;
  match: (tags: string[]) => boolean;
};

type FeatureDefinition = {
  id: string;
  label: string;
  match: (text: string) => boolean;
};

const nutrientRows: Array<{ key: NutrientKey; label: string; unit: string }> = [
  { key: "protein_g", label: "Protein 蛋白質", unit: "g" },
  { key: "fat_g", label: "Fat 脂肪", unit: "g" },
  { key: "carbohydrate_g", label: "CHO 碳水化合物", unit: "g" },
  { key: "energy_kcal", label: "Kcal 熱量", unit: "kcal" },
  { key: "sodium_mg", label: "Na 鈉", unit: "mg" },
  { key: "potassium_mg", label: "K 鉀", unit: "mg" },
  { key: "phosphorus_mg", label: "P 磷", unit: "mg" },
  { key: "fiber_g", label: "Fiber 膳食纖維", unit: "g" },
];

const diseases: DiseaseDefinition[] = [
  { id: "all", label: "全部產品", shortLabel: "全部", match: () => true },
  { id: "diabetes", label: "糖尿病／血糖管理", shortLabel: "糖尿病", match: (tags) => tags.some((tag) => tag.includes("糖尿病")) },
  { id: "ckd", label: "慢性腎臟病（未透析）", shortLabel: "未透析腎臟病", match: (tags) => tags.some((tag) => tag.includes("未透析")) },
  { id: "dialysis", label: "透析／洗腎", shortLabel: "透析／洗腎", match: (tags) => tags.some((tag) => tag.includes("透析") || tag.includes("洗腎")) },
  { id: "oncology", label: "癌症／腫瘤照護", shortLabel: "癌症／腫瘤", match: (tags) => tags.some((tag) => tag.includes("癌症") || tag.includes("腫瘤")) },
  { id: "liver", label: "肝臟疾病", shortLabel: "肝臟疾病", match: (tags) => tags.some((tag) => tag.includes("肝臟")) },
  { id: "lung", label: "肺部／呼吸照護", shortLabel: "肺部照護", match: (tags) => tags.some((tag) => tag.includes("肺部") || tag.includes("呼吸")) },
  { id: "pediatric", label: "兒童特殊營養", shortLabel: "兒童營養", match: (tags) => tags.some((tag) => tag.includes("兒童")) },
  { id: "tube", label: "管灌營養", shortLabel: "管灌營養", match: (tags) => tags.some((tag) => tag.includes("管灌")) },
  { id: "swallowing", label: "吞嚥／咀嚼需求", shortLabel: "吞嚥需求", match: (tags) => tags.some((tag) => tag.includes("吞嚥") || tag.includes("咀嚼")) },
  { id: "general", label: "一般均衡／其他需求", shortLabel: "一般均衡／其他", match: () => false },
];

const diseasePriority = diseases.filter((item) => item.id !== "all" && item.id !== "general");

const featureDefinitions: FeatureDefinition[] = [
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

const nutritionRecords = (rawNutritionDataset.records as NutritionRecord[]);
const nutritionByPermit = new Map(nutritionRecords.map((record) => [record.permit_no, record]));
const fallbackNutrition = (product: RawProduct): NutritionRecord => ({
  item: String(product.item),
  permit_no: product.permit_no,
  serving: { amount: 0, unit: "g" },
  per_serving: {},
  source: { title: "TFDA 公開資料", url: product.detail_url },
  coverage: "資料待確認",
  verification: "待確認",
  notes: "尚未建立定量營養紀錄。",
  record_origin: "待確認",
  disease_tags: [],
  applicable_population: "依醫療專業人員評估需使用特定配方者",
  applicable_population_tags: ["依醫療專業人員評估需使用特定配方者"],
  highlighted_nutrients: [],
  osmolality: null,
  features: "資料待確認",
  energy_distribution: { protein_pct: null, fat_pct: null, carbohydrate_pct: null, method: "核心巨量營養素不足，未計算" },
  numeric_value_count: 0,
});

function deriveDisease(tags: string[]): DiseaseId {
  return diseasePriority.find((definition) => definition.match(tags))?.id ?? "general";
}

function productStatus(expiry: string): Product["status"] {
  if (expiry.includes("展延")) return "展延申請中";
  if (/^20\d{2}\/\d{2}\/\d{2}$/.test(expiry.trim())) return "有效";
  return "日期待確認";
}

function humanFeatureLabels(record: NutritionRecord) {
  const parts = record.features.split("；").map((part) => part.trim()).filter(Boolean);
  return parts.filter((part) => !part.startsWith("TFDA 分類") && !part.startsWith("每份")).slice(0, 4);
}

const products: Product[] = (rawProducts as RawProduct[]).map((raw) => {
  const nutrition = nutritionByPermit.get(raw.permit_no) ?? fallbackNutrition(raw);
  const matchText = `${raw.name_zh} ${nutrition.features} ${nutrition.coverage} ${raw.category}`;
  return {
    ...raw,
    nutrition,
    diseaseId: deriveDisease(nutrition.disease_tags || []),
    ingredientText: raw.ingredients_zh_tw?.trim() || raw.ingredients_official?.trim() || "官方頁面未列成分",
    featureIds: featureDefinitions.filter((definition) => definition.match(matchText)).map((definition) => definition.id),
    featureLabels: humanFeatureLabels(nutrition),
    status: productStatus(raw.expiry),
  };
});

const categoryOptions = Array.from(new Set(products.map((product) => product.category))).sort();
const dosageOptions = Array.from(new Set(products.map((product) => product.dosage_form || "未標示"))).sort();

function shortCategory(category: string) {
  return category
    .replace(/^特定疾病配方食品[（(]/, "")
    .replace(/[）)]$/, "")
    .replace("配方食品", "配方");
}

function diseaseLabel(id: DiseaseId) {
  return diseases.find((item) => item.id === id)?.label ?? "一般均衡／其他需求";
}

function displayNumber(value: number | undefined | null) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toLocaleString("zh-TW", { maximumFractionDigits: 3 })
    : "—";
}

function nutrientValue(values: NutrientValues | undefined | null, key: NutrientKey, unit: string) {
  const value = values?.[key];
  return typeof value === "number" ? `${displayNumber(value)} ${unit}` : "—";
}

function osmolalityValue(record: NutritionRecord) {
  return record.osmolality
    ? `${displayNumber(record.osmolality.value)} ${record.osmolality.unit}`
    : record.osmolality_status || "標籤未列示";
}

function populationTags(record: NutritionRecord) {
  return record.applicable_population_tags?.length
    ? record.applicable_population_tags
    : record.applicable_population.split("；").map((tag) => tag.trim()).filter(Boolean);
}

function PopulationTagList({ record, compact = false }: { record: NutritionRecord; compact?: boolean }) {
  return <span className={`population-tags ${compact ? "compact" : ""}`}>{populationTags(record).map((tag) => <span key={tag}>{tag}</span>)}</span>;
}

function otherNutrientValue(nutrient: HighlightedNutrient) {
  if (typeof nutrient.value !== "number") return nutrient.name;
  const basis = nutrient.basis ? `／${nutrient.basis}` : "";
  return `${nutrient.name} ${displayNumber(nutrient.value)} ${nutrient.unit || ""}${basis}`.trim();
}

function OtherNutrients({ record, compact = false }: { record: NutritionRecord; compact?: boolean }) {
  const nutrients = record.highlighted_nutrients || [];
  if (!nutrients.length) return <span className="missing-value">標籤未特別強調</span>;
  return <span className={`other-nutrient-list ${compact ? "compact" : ""}`}>{nutrients.map((nutrient) => <span key={nutrient.name}>{otherNutrientValue(nutrient)}</span>)}</span>;
}

function EnergyBar({ distribution, perServing, compact = false }: { distribution: EnergyDistribution; perServing: NutrientValues; compact?: boolean }) {
  const available = distribution?.protein_pct != null && distribution.fat_pct != null && distribution.carbohydrate_pct != null;
  if (!available) {
    return <div className={`energy-empty ${compact ? "compact" : ""}`}>核心營養素不足，未計算</div>;
  }
  const totalKcal = typeof perServing.energy_kcal === "number" ? perServing.energy_kcal : null;
  const caloriesFromLabelPercentage = (percentage: number) => totalKcal == null ? null : totalKcal * percentage / 100;
  const proteinKcal = caloriesFromLabelPercentage(distribution.protein_pct!);
  const fatKcal = caloriesFromLabelPercentage(distribution.fat_pct!);
  const carbohydrateKcal = caloriesFromLabelPercentage(distribution.carbohydrate_pct!);
  const kcalText = (value: number | null) => value == null
    ? "—"
    : value.toLocaleString("zh-TW", { maximumFractionDigits: 1 });
  return (
    <div className={`energy-distribution ${compact ? "compact" : ""}`}>
      <div className="energy-track" aria-label={`蛋白質 ${distribution.protein_pct}%（${kcalText(proteinKcal)} kcal），脂肪 ${distribution.fat_pct}%（${kcalText(fatKcal)} kcal），碳水化合物 ${distribution.carbohydrate_pct}%（${kcalText(carbohydrateKcal)} kcal）`}>
        <span className="protein" style={{ width: `${distribution.protein_pct}%` }} />
        <span className="fat" style={{ width: `${distribution.fat_pct}%` }} />
        <span className="carb" style={{ width: `${distribution.carbohydrate_pct}%` }} />
      </div>
      <div className="energy-legend">
        <span><i className="protein" />蛋白質 {distribution.protein_pct}%（{kcalText(proteinKcal)} kcal）</span>
        <span><i className="fat" />脂肪 {distribution.fat_pct}%（{kcalText(fatKcal)} kcal）</span>
        <span><i className="carb" />碳水 {distribution.carbohydrate_pct}%（{kcalText(carbohydrateKcal)} kcal）</span>
      </div>
    </div>
  );
}

function StatusBadge({ product }: { product: Product }) {
  return <span className={`status-badge ${product.status === "展延申請中" ? "pending" : ""}`}><i />{product.status}</span>;
}

export default function NutritionExplorer() {
  const [disease, setDisease] = useState<DiseaseId>("all");
  const [featureFilters, setFeatureFilters] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [dosage, setDosage] = useState("all");
  const [category, setCategory] = useState("all");
  const [distributionOnly, setDistributionOnly] = useState(false);
  const [electrolytesOnly, setElectrolytesOnly] = useState(false);
  const [sort, setSort] = useState("item");
  const [visibleCount, setVisibleCount] = useState(18);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareBasis, setCompareBasis] = useState<"per_serving" | "per_100">("per_serving");
  const [notice, setNotice] = useState("");

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("zh-TW");
    const result = products.filter((product) => {
      const searchable = `${product.name_zh} ${product.name_en} ${product.company} ${product.permit_no} ${product.nutrition.features} ${product.nutrition.applicable_population}`.toLocaleLowerCase("zh-TW");
      const matchesDisease = disease === "all" || product.diseaseId === disease;
      const matchesFeatures = featureFilters.every((id) => product.featureIds.includes(id));
      const matchesQuery = !normalizedQuery || searchable.includes(normalizedQuery);
      const matchesDosage = dosage === "all" || (product.dosage_form || "未標示") === dosage;
      const matchesCategory = category === "all" || product.category === category;
      const matchesDistribution = !distributionOnly || product.nutrition.energy_distribution?.protein_pct != null;
      const values = product.nutrition.per_serving;
      const matchesElectrolytes = !electrolytesOnly || [values.sodium_mg, values.potassium_mg, values.phosphorus_mg].every((value) => typeof value === "number");
      return matchesDisease && matchesFeatures && matchesQuery && matchesDosage && matchesCategory && matchesDistribution && matchesElectrolytes;
    });
    return result.sort((a, b) => {
      if (sort === "name") return a.name_zh.localeCompare(b.name_zh, "zh-Hant");
      if (sort === "company") return a.company.localeCompare(b.company, "zh-Hant");
      if (sort === "energy") return (a.nutrition.per_serving.energy_kcal ?? Number.POSITIVE_INFINITY) - (b.nutrition.per_serving.energy_kcal ?? Number.POSITIVE_INFINITY);
      return a.item - b.item;
    });
  }, [category, disease, distributionOnly, dosage, electrolytesOnly, featureFilters, query, sort]);

  const comparedProducts = compareIds.map((permit) => products.find((product) => product.permit_no === permit)).filter(Boolean) as Product[];
  const activeAdvancedCount = featureFilters.length + (dosage !== "all" ? 1 : 0) + (category !== "all" ? 1 : 0) + (distributionOnly ? 1 : 0) + (electrolytesOnly ? 1 : 0);

  useEffect(() => {
    const overlayOpen = Boolean(detailProduct || compareOpen || advancedOpen);
    if (!overlayOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDetailProduct(null);
        setCompareOpen(false);
        setAdvancedOpen(false);
      }
    };
    document.body.classList.add("modal-open");
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove("modal-open");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [advancedOpen, compareOpen, detailProduct]);

  function chooseDisease(id: DiseaseId) {
    setDisease(id);
    setVisibleCount(18);
  }

  function toggleFeature(id: string) {
    setFeatureFilters((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    setVisibleCount(18);
  }

  function toggleCompare(product: Product) {
    setNotice("");
    setCompareIds((current) => {
      if (current.includes(product.permit_no)) return current.filter((permit) => permit !== product.permit_no);
      if (current.length >= 4) {
        setNotice("一次最多比較 4 項產品");
        return current;
      }
      return [...current, product.permit_no];
    });
  }

  function clearAllFilters() {
    setDisease("all");
    setFeatureFilters([]);
    setQuery("");
    setDosage("all");
    setCategory("all");
    setDistributionOnly(false);
    setElectrolytesOnly(false);
    setVisibleCount(18);
  }

  return (
    <main id="top">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="營養配方指南首頁"><span className="brand-mark">十</span><span>營養配方指南</span></a>
        <nav aria-label="主要導覽">
          <a href="#products">產品查詢</a>
          <a href="#method">資料說明</a>
          <button className="nav-compare" type="button" onClick={() => setCompareOpen(true)} disabled={!compareIds.length}>比較清單 {compareIds.length ? <span>{compareIds.length}</span> : null}</button>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">TFDA 特定疾病配方食品資料庫</p>
          <h1>依照需求，<br />找到合適的營養配方</h1>
          <p className="hero-lead">依單一疾病或照護需求分類瀏覽，查看主要營養數值、適用對象與三大營養素熱量分布。</p>
          <div className="hero-search">
            <span aria-hidden="true">⌕</span>
            <input aria-label="搜尋產品、廠商或許可證字號" placeholder="搜尋產品、廠商或許可證字號" value={query} onChange={(event) => { setQuery(event.target.value); setVisibleCount(18); }} />
            <a href="#products">查看結果</a>
          </div>
          <p className="hero-note">篩選結果是資料整理工具，不取代醫師或營養師的個別建議。</p>
        </div>
      </section>

      <section className="filter-workspace" id="products">
        <div className="disease-heading">
          <div><p className="eyebrow">第一步</p><h2>選擇一個疾病／需求分類</h2></div>
          <p>分類為單選；一般均衡與未明示疾病的產品歸入「一般均衡／其他」。</p>
        </div>
        <div className="disease-tabs" role="radiogroup" aria-label="疾病與需求分類">
          {diseases.map((definition) => {
            const count = definition.id === "all" ? products.length : products.filter((product) => product.diseaseId === definition.id).length;
            return (
              <button key={definition.id} type="button" role="radio" aria-checked={disease === definition.id} className={disease === definition.id ? "selected" : ""} onClick={() => chooseDisease(definition.id)}>
                <span>{definition.shortLabel}</span><small>{count}</small>
              </button>
            );
          })}
        </div>

        <div className="filter-toolbar">
          <label className="toolbar-search"><span aria-hidden="true">⌕</span><input aria-label="在結果中搜尋" placeholder="在結果中搜尋" value={query} onChange={(event) => { setQuery(event.target.value); setVisibleCount(18); }} /></label>
          <button className={`advanced-button ${activeAdvancedCount ? "active" : ""}`} type="button" onClick={() => setAdvancedOpen(true)}>調整進階條件 {activeAdvancedCount ? <b>{activeAdvancedCount}</b> : null}</button>
          <label className="sort-select">排序<select value={sort} onChange={(event) => setSort(event.target.value)}><option value="item">TFDA 順序</option><option value="name">產品名稱</option><option value="company">申請廠商</option><option value="energy">每份熱量</option></select></label>
        </div>

        {(disease !== "all" || activeAdvancedCount > 0 || query) ? (
          <div className="active-filters">
            <span>目前條件</span>
            {disease !== "all" ? <button type="button" onClick={() => chooseDisease("all")}>{diseaseLabel(disease)} ×</button> : null}
            {featureFilters.map((id) => <button type="button" onClick={() => toggleFeature(id)} key={id}>{featureDefinitions.find((item) => item.id === id)?.label} ×</button>)}
            {dosage !== "all" ? <button type="button" onClick={() => setDosage("all")}>{dosage} ×</button> : null}
            {category !== "all" ? <button type="button" onClick={() => setCategory("all")}>{shortCategory(category)} ×</button> : null}
            {distributionOnly ? <button type="button" onClick={() => setDistributionOnly(false)}>有熱量分布 ×</button> : null}
            {electrolytesOnly ? <button type="button" onClick={() => setElectrolytesOnly(false)}>鈉鉀磷齊全 ×</button> : null}
            {query ? <button type="button" onClick={() => setQuery("")}>搜尋：{query} ×</button> : null}
            <button className="clear-filter" type="button" onClick={clearAllFilters}>全部清除</button>
          </div>
        ) : null}
      </section>

      <section className="results-section">
        <div className="results-heading">
          <div><p className="eyebrow">篩選結果</p><h2><strong>{filteredProducts.length}</strong> 項產品</h2></div>
          <p>{disease === "all" ? "目前顯示全部分類" : `目前分類：${diseaseLabel(disease)}`}<br /><span>適用對象優先依 TFDA 核准標籤整理；標籤未列示或資料待確認者另行註記</span></p>
        </div>

        {filteredProducts.length ? (
          <div className="product-grid">
            {filteredProducts.slice(0, visibleCount).map((product) => {
              const values = product.nutrition.per_serving;
              const compared = compareIds.includes(product.permit_no);
              return (
                <article className="product-card" key={product.permit_no}>
                  <div className="card-topline"><StatusBadge product={product} /><button className={`compare-toggle ${compared ? "active" : ""}`} type="button" aria-pressed={compared} onClick={() => toggleCompare(product)}>{compared ? "✓ 已加入" : "＋ 加入比較"}</button></div>
                  <p className="product-company">{product.company || "申請廠商未標示"}</p>
                  <h3>{product.name_zh}</h3>
                  <div className="tag-list"><span className="disease-tag">{diseaseLabel(product.diseaseId)}</span>{product.featureLabels.slice(0, 2).map((label) => <span key={label}>{label}</span>)}</div>
                  <p className="applicable"><b>適用對象</b><PopulationTagList record={product.nutrition} compact /></p>
                  <div className="nutrition-preview">
                    <div><strong>{displayNumber(values.energy_kcal)}</strong><span>kcal</span><small>每份熱量</small></div>
                    <div><strong>{displayNumber(values.protein_g)}</strong><span>g</span><small>蛋白質</small></div>
                    <div><strong>{displayNumber(values.fiber_g)}</strong><span>{typeof values.fiber_g === "number" ? "g" : ""}</span><small>膳食纖維</small></div>
                  </div>
                  <EnergyBar distribution={product.nutrition.energy_distribution} perServing={product.nutrition.per_serving} compact />
                  <div className="card-meta"><span>每份 {product.nutrition.serving.amount || "—"} {product.nutrition.serving.amount ? product.nutrition.serving.unit : ""}</span></div>
                  <button className="detail-button" type="button" onClick={() => setDetailProduct(product)}>查看主要營養資料 <span>→</span></button>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state"><strong>0</strong><h3>目前沒有符合的產品</h3><p>可以清除進階條件，或改用產品、廠商與許可證字號搜尋。</p><button type="button" onClick={clearAllFilters}>清除所有條件</button></div>
        )}

        {visibleCount < filteredProducts.length ? <button className="load-more" type="button" onClick={() => setVisibleCount((count) => count + 18)}>顯示更多產品 <span>＋{Math.min(18, filteredProducts.length - visibleCount)}</span></button> : null}
      </section>

      <section className="method-section" id="method">
        <div><p className="eyebrow">資料與判讀原則</p><h2>每個數字都保留來源與限制</h2><p>網站整理 TFDA 特定疾病配方食品公開資料。適用對象優先依核准標籤整理；標籤未列示或資料待確認時，會明確標示核對狀態。</p></div>
        <div className="method-cards">
          <article><span>01</span><h3>367 項均有定量紀錄</h3><p>缺少的營養素保留空白，不以零代替，也不從成分名稱自行推估含量。</p></article>
          <article><span>02</span><h3>熱量分布可追溯</h3><p>三大營養素百分比依產品標籤列示，對應熱量以每份總熱量換算。</p></article>
        </div>
      </section>

      <footer><div className="brand footer-brand"><span className="brand-mark">十</span><span>營養配方指南</span></div><p>產品資料來源：TFDA｜資料整理：2026.07.16</p><p>本網站僅供資料查詢與比較，不取代醫師或營養師的個別建議。</p></footer>

      {advancedOpen ? (
        <div className="drawer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAdvancedOpen(false); }}>
          <aside className="filter-drawer" role="dialog" aria-modal="true" aria-label="進階篩選">
            <div className="drawer-header"><div><p className="eyebrow">進階條件</p><h2>縮小產品範圍</h2></div><button type="button" onClick={() => setAdvancedOpen(false)} aria-label="關閉">×</button></div>
            <div className="drawer-section"><h3>產品特色</h3><div className="drawer-features">{featureDefinitions.map((definition) => <label key={definition.id}><input type="checkbox" checked={featureFilters.includes(definition.id)} onChange={() => toggleFeature(definition.id)} /><span>{definition.label}</span></label>)}</div></div>
            <div className="drawer-section two-columns"><label>劑型<select value={dosage} onChange={(event) => { setDosage(event.target.value); setVisibleCount(18); }}><option value="all">全部劑型</option>{dosageOptions.map((option) => <option key={option} value={option}>{option}</option>)}</select></label><label>TFDA 配方類型<select value={category} onChange={(event) => { setCategory(event.target.value); setVisibleCount(18); }}><option value="all">全部類型</option>{categoryOptions.map((option) => <option key={option} value={option}>{shortCategory(option)}</option>)}</select></label></div>
            <div className="drawer-section"><h3>資料完整度</h3><label className="switch-row"><input type="checkbox" checked={distributionOnly} onChange={(event) => setDistributionOnly(event.target.checked)} /><span><b>只顯示有熱量分布</b><small>蛋白質、脂肪與碳水化合物均有數值</small></span></label><label className="switch-row"><input type="checkbox" checked={electrolytesOnly} onChange={(event) => setElectrolytesOnly(event.target.checked)} /><span><b>只顯示鈉、鉀、磷齊全</b><small>適合需要進一步比較電解質的情境</small></span></label></div>
            <div className="drawer-actions"><button type="button" onClick={() => { setFeatureFilters([]); setDosage("all"); setCategory("all"); setDistributionOnly(false); setElectrolytesOnly(false); }}>清除進階條件</button><button className="primary" type="button" onClick={() => setAdvancedOpen(false)}>查看 {filteredProducts.length} 項結果</button></div>
          </aside>
        </div>
      ) : null}

      {compareIds.length ? (
        <div className="compare-bar" role="status"><div><span className="compare-symbol">⇄</span><p><strong>已選 {compareIds.length} 項產品</strong><small>最多比較 4 項</small></p><div className="compare-dots">{comparedProducts.map((product) => <button type="button" key={product.permit_no} onClick={() => toggleCompare(product)} title={`移除 ${product.name_zh}`}>{product.name_zh.slice(0, 1)}<i>×</i></button>)}</div></div><div>{notice ? <span className="compare-notice">{notice}</span> : null}<button className="quiet" type="button" onClick={() => setCompareIds([])}>清空</button><button className="primary" type="button" disabled={compareIds.length < 2} onClick={() => setCompareOpen(true)}>開始比較{compareIds.length < 2 ? "（再選 1 項）" : ""}</button></div></div>
      ) : null}

      {detailProduct ? (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetailProduct(null); }}>
          <section className="detail-modal" role="dialog" aria-modal="true" aria-label={detailProduct.name_zh}>
            <button className="modal-close" type="button" onClick={() => setDetailProduct(null)} aria-label="關閉">×</button>
            <div className="detail-hero"><p className="eyebrow">產品完整資料</p><h2>{detailProduct.name_zh}</h2><p>{detailProduct.company}</p><div className="tag-list"><span className="disease-tag">{diseaseLabel(detailProduct.diseaseId)}</span>{detailProduct.featureLabels.map((label) => <span key={label}>{label}</span>)}</div></div>
            <div className="detail-layout">
              <div className="detail-main">
                <section className="detail-summary"><div><span>適用對象</span><p><PopulationTagList record={detailProduct.nutrition} /></p>{detailProduct.nutrition.applicable_population_verification && <small className="population-verification">{detailProduct.nutrition.applicable_population_verification}</small>}</div><div><span>產品特色</span><p>{detailProduct.nutrition.features}</p></div></section>
                <section><div className="section-title"><h3>三大營養素熱量分布</h3><span>百分比依標籤；熱量依每份總熱量換算</span></div><EnergyBar distribution={detailProduct.nutrition.energy_distribution} perServing={detailProduct.nutrition.per_serving} /><p className="source-note">{detailProduct.nutrition.energy_distribution.method}</p></section>
                <section><div className="section-title"><h3>主要營養數值</h3><span>空白不等於零</span></div><div className="nutrient-table-wrap"><table className="nutrient-table"><thead><tr><th>營養素</th><th>每份（{detailProduct.nutrition.serving.amount || "—"} {detailProduct.nutrition.serving.amount ? detailProduct.nutrition.serving.unit : ""}）</th><th>每 100 {detailProduct.nutrition.per_100_unit || "單位"}</th></tr></thead><tbody><tr><th>滲透壓</th><td colSpan={2} className={detailProduct.nutrition.osmolality ? "" : "missing-value"}>{osmolalityValue(detailProduct.nutrition)}</td></tr>{nutrientRows.map((row) => <tr key={row.key}><th>{row.label}</th><td className={typeof detailProduct.nutrition.per_serving[row.key] === "number" ? "" : "missing-value"}>{nutrientValue(detailProduct.nutrition.per_serving, row.key, row.unit)}</td><td className={typeof detailProduct.nutrition.per_100?.[row.key] === "number" ? "" : "missing-value"}>{nutrientValue(detailProduct.nutrition.per_100, row.key, row.unit)}</td></tr>)}<tr><th>其他營養素</th><td colSpan={2}><OtherNutrients record={detailProduct.nutrition} /></td></tr></tbody></table></div><p className="source-note">主要營養數值來源：{detailProduct.nutrition.source.title}。TFDA 核准標示為第一順位；只有 TFDA 未列的欄位才採正式補充來源。滲透壓為固定值，不隨「每份／每 100 g 或 mL」換算。</p></section>
                <section><div className="section-title"><h3>完整成分（繁體中文）</h3><span>{detailProduct.translation_status.includes("machine") ? "由 TFDA 官方原文翻譯整理" : "TFDA 公開內容"}</span></div><p className="ingredient-copy">{detailProduct.ingredientText}</p><p className="source-note">完整成分來源：TFDA 特定疾病配方食品產品詳細頁的「成分」欄；若官方原文不是繁體中文，網站提供繁中整理並保留原文。</p>{detailProduct.ingredients_official && detailProduct.ingredients_official !== detailProduct.ingredientText ? <details><summary>查看官方成分原文</summary><p className="ingredient-copy official">{detailProduct.ingredients_official}</p></details> : null}</section>
              </div>
              <aside className="detail-meta"><h3>資料來源</h3><dl><div><dt>許可證字號</dt><dd>{detailProduct.permit_no}</dd></div><div><dt>TFDA 配方類型</dt><dd>{shortCategory(detailProduct.category)}</dd></div><div><dt>營養數值來源</dt><dd>{detailProduct.nutrition.source.title}</dd></div><div><dt>適用對象來源</dt><dd>{detailProduct.nutrition.applicable_population_source?.title || "TFDA 核准標籤"}</dd></div><div><dt>完整成分來源</dt><dd>TFDA 產品詳細頁「成分」欄</dd></div><div><dt>劑型</dt><dd>{detailProduct.dosage_form || "未標示"}</dd></div><div><dt>包裝規格</dt><dd>{detailProduct.package_spec || "未標示"}</dd></div><div><dt>有效期限</dt><dd>{detailProduct.expiry}</dd></div></dl><a className="official-link" href={detailProduct.nutrition.source.url || detailProduct.detail_url} target="_blank" rel="noreferrer">查看營養數值來源 ↗</a><a className="official-link secondary" href={detailProduct.detail_url} target="_blank" rel="noreferrer">前往 TFDA 產品頁 ↗</a><button className={`modal-compare ${compareIds.includes(detailProduct.permit_no) ? "active" : ""}`} type="button" onClick={() => toggleCompare(detailProduct)}>{compareIds.includes(detailProduct.permit_no) ? "✓ 已加入比較" : "＋ 加入產品比較"}</button></aside>
            </div>
          </section>
        </div>
      ) : null}

      {compareOpen ? (
        <div className="modal-backdrop compare-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCompareOpen(false); }}>
          <section className="compare-modal" role="dialog" aria-modal="true" aria-label="產品比較">
            <button className="modal-close" type="button" onClick={() => setCompareOpen(false)} aria-label="關閉">×</button>
            <div className="compare-header"><p className="eyebrow">產品比較</p><h2>並排查看營養數值</h2><div className="basis-toggle" role="group" aria-label="比較基準"><button type="button" className={compareBasis === "per_serving" ? "selected" : ""} onClick={() => setCompareBasis("per_serving")}>每份</button><button type="button" className={compareBasis === "per_100" ? "selected" : ""} onClick={() => setCompareBasis("per_100")}>每 100 g／mL</button></div></div>
            {comparedProducts.length >= 2 ? (
              <>
                <div className="comparison-warning"><b>請先確認比較基準。</b>粉劑與液劑、不同份量不可只用單一數字判定優劣；空白不等於零。</div>
                <div className="compare-scroll"><table>
                  <thead><tr><th>比較項目</th>{comparedProducts.map((product) => <th key={product.permit_no}><button type="button" onClick={() => toggleCompare(product)} aria-label={`移除 ${product.name_zh}`}>×</button><span>{product.company}</span><strong>{product.name_zh}</strong></th>)}</tr></thead>
                  <tbody>
                    <tr><th>疾病／需求分類</th>{comparedProducts.map((product) => <td key={product.permit_no}><span className="disease-tag">{diseaseLabel(product.diseaseId)}</span></td>)}</tr>
                    <tr><th>適用對象</th>{comparedProducts.map((product) => <td key={product.permit_no}><PopulationTagList record={product.nutrition} compact /></td>)}</tr>
                    <tr><th>產品特色</th>{comparedProducts.map((product) => <td key={product.permit_no}>{product.nutrition.features}</td>)}</tr>
                    <tr><th>比較基準</th>{comparedProducts.map((product) => <td key={product.permit_no}><b>{compareBasis === "per_serving" ? `每份 ${product.nutrition.serving.amount || "—"} ${product.nutrition.serving.amount ? product.nutrition.serving.unit : ""}` : `每 100 ${product.nutrition.per_100_unit || "單位"}`}</b></td>)}</tr>
                    <tr><th>熱量分布</th>{comparedProducts.map((product) => <td key={product.permit_no}><EnergyBar distribution={product.nutrition.energy_distribution} perServing={product.nutrition.per_serving} compact /></td>)}</tr>
                    <tr className="numeric-row"><th>滲透壓</th>{comparedProducts.map((product) => <td className={product.nutrition.osmolality ? "" : "missing-value"} key={product.permit_no}>{osmolalityValue(product.nutrition)}</td>)}</tr>
                    {nutrientRows.map((row) => <tr className="numeric-row" key={row.key}><th>{row.label}</th>{comparedProducts.map((product) => { const values = compareBasis === "per_serving" ? product.nutrition.per_serving : product.nutrition.per_100; return <td className={typeof values?.[row.key] === "number" ? "" : "missing-value"} key={product.permit_no}>{nutrientValue(values, row.key, row.unit)}</td>; })}</tr>)}
                    <tr><th>其他營養素</th>{comparedProducts.map((product) => <td key={product.permit_no}><OtherNutrients record={product.nutrition} compact /></td>)}</tr>
                    <tr><th>營養數值來源</th>{comparedProducts.map((product) => <td key={product.permit_no}><a href={product.nutrition.source.url || product.detail_url} target="_blank" rel="noreferrer">{product.nutrition.source.title} ↗</a></td>)}</tr>
                    <tr><th>完整成分</th>{comparedProducts.map((product) => <td key={product.permit_no}><details><summary>展開成分</summary><p className="compare-ingredients">{product.ingredientText}</p></details></td>)}</tr>
                    <tr><th>許可證字號</th>{comparedProducts.map((product) => <td key={product.permit_no}><a href={product.detail_url} target="_blank" rel="noreferrer">{product.permit_no} ↗</a></td>)}</tr>
                  </tbody>
                </table></div>
              </>
            ) : <div className="empty-state compare-empty"><strong>⇄</strong><h3>至少選擇 2 項產品</h3><p>回到產品列表點選「加入比較」。</p><button type="button" onClick={() => setCompareOpen(false)}>返回產品列表</button></div>}
          </section>
        </div>
      ) : null}
    </main>
  );
}
