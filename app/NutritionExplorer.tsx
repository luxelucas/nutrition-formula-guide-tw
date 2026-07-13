"use client";

import { useEffect, useMemo, useState } from "react";
import rawProducts from "./data/products.json";
import rawNutrients from "./data/nutrients.json";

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

type FilterGroup = "疾病／族群" | "配方／照護需求";

type FilterDefinition = {
  id: string;
  label: string;
  group: FilterGroup;
  description: string;
  matches: (name: string) => boolean;
};

type Product = RawProduct & {
  filters: string[];
  nutrientSignals: string[];
  ingredientText: string;
  nutrients?: NutrientRecord;
  status: "有效" | "展延申請中" | "日期待確認";
};

type NutrientValues = {
  energy_kcal?: number;
  protein_g?: number;
  fat_g?: number;
  saturated_fat_g?: number;
  carbohydrate_g?: number;
  sugar_g?: number;
  lactose_g?: number;
  fiber_g?: number;
  sodium_mg?: number;
  potassium_mg?: number;
  phosphorus_mg?: number;
  epa_g?: number;
};

type NutrientRecord = {
  serving: { amount: number; unit: "mL" | "g" };
  per_serving: NutrientValues;
  per_100?: NutrientValues;
  per_100_unit?: "mL" | "g";
  source: { title: string; url: string; page: number };
};

type NutrientKey = keyof NutrientValues;

const nutrientRecords = rawNutrients.records as Record<string, NutrientRecord>;
const nutrientRows: Array<{ key: NutrientKey; label: string; unit: string }> = [
  { key: "energy_kcal", label: "熱量", unit: "kcal" },
  { key: "protein_g", label: "蛋白質", unit: "g" },
  { key: "fat_g", label: "脂肪", unit: "g" },
  { key: "saturated_fat_g", label: "飽和脂肪", unit: "g" },
  { key: "carbohydrate_g", label: "碳水化合物", unit: "g" },
  { key: "sugar_g", label: "糖", unit: "g" },
  { key: "fiber_g", label: "膳食纖維", unit: "g" },
  { key: "sodium_mg", label: "鈉", unit: "mg" },
  { key: "potassium_mg", label: "鉀", unit: "mg" },
  { key: "phosphorus_mg", label: "磷", unit: "mg" },
  { key: "epa_g", label: "EPA", unit: "g" },
];

function nutrientValue(values: NutrientValues | undefined, key: NutrientKey, unit: string) {
  const value = values?.[key];
  return typeof value === "number" ? `${value.toLocaleString("zh-TW")} ${unit}` : "—";
}

const filterDefinitions: FilterDefinition[] = [
  {
    id: "diabetes",
    label: "糖尿病",
    group: "疾病／族群",
    description: "品名明示糖尿病、穩糖或相關專用配方",
    matches: (name) =>
      /(糖尿病|糖尿|葡勝納|穩糖|定糖|鉻100|佳鉻|鉻護|低糖配方)/i.test(name),
  },
  {
    id: "ckd",
    label: "慢性腎臟病（未透析）",
    group: "疾病／族群",
    description: "品名明示未洗腎、未透析、低蛋白或慢性腎臟病配方",
    matches: (name) =>
      /(未洗腎|未透析|低蛋白|慎選|慢性腎臟病配方)/i.test(name) &&
      !/(透析|洗腎)/i.test(name.replace(/未洗腎|未透析/g, "")),
  },
  {
    id: "dialysis",
    label: "透析／洗腎",
    group: "疾病／族群",
    description: "品名明示透析或洗腎適用配方",
    matches: (name) =>
      /(透析|洗腎)/i.test(name) && !/(未洗腎|未透析)/i.test(name),
  },
  {
    id: "oncology",
    label: "癌症／腫瘤",
    group: "疾病／族群",
    description: "品名明示癌症或腫瘤專用／適用配方",
    matches: (name) => /(癌症|腫瘤|消化道癌)/i.test(name),
  },
  {
    id: "lung",
    label: "慢性肺部疾病",
    group: "疾病／族群",
    description: "品名明示慢性阻塞性肺病或肺部疾病配方",
    matches: (name) => /(慢性阻塞性肺病|肺部疾病)/i.test(name),
  },
  {
    id: "pediatric",
    label: "兒童特殊營養",
    group: "疾病／族群",
    description: "品名明示兒童配方",
    matches: (name) => /(兒童|小兒)/i.test(name),
  },
  {
    id: "surgery",
    label: "手術／消化道照護",
    group: "疾病／族群",
    description: "品名明示手術前後或消化道照護配方",
    matches: (name) => /(手術|消化道)/i.test(name),
  },
  {
    id: "low-protein",
    label: "低蛋白",
    group: "配方／照護需求",
    description: "品名明示低蛋白配方",
    matches: (name) => /低蛋白/i.test(name),
  },
  {
    id: "low-residue",
    label: "低渣／管灌",
    group: "配方／照護需求",
    description: "品名明示低渣或管灌配方",
    matches: (name) => /(低渣|管灌)/i.test(name),
  },
  {
    id: "fiber",
    label: "高纖／含纖",
    group: "配方／照護需求",
    description: "品名明示高纖、含纖或纖維配方",
    matches: (name) => /(高纖|含纖|纖維|沛纖|優纖)/i.test(name),
  },
  {
    id: "calorie-dense",
    label: "高熱量濃縮",
    group: "配方／照護需求",
    description: "品名明示熱量濃縮、1.5 或雙卡配方",
    matches: (name) => /(熱量濃縮|高營養密度|雙卡|1\.5|千卡)/i.test(name),
  },
  {
    id: "balanced",
    label: "均衡完整營養",
    group: "配方／照護需求",
    description: "品名明示均衡或完整營養配方",
    matches: (name) => /(均衡|完整配方|全護配方)/i.test(name),
  },
  {
    id: "peptide",
    label: "胺基酸／胜肽",
    group: "配方／照護需求",
    description: "品名明示胺基酸、胜肽或麩醯胺酸配方",
    matches: (name) => /(胺基酸|胜肽|麩醯胺酸)/i.test(name),
  },
];

const filterMap = new Map(filterDefinitions.map((item) => [item.id, item]));

function ingredientSignals(text: string) {
  const signals: string[] = [];
  const rules: Array<[string, RegExp]> = [
    ["蛋白質來源", /(乳清|酪蛋白|大豆蛋白|蛋白|胜肽|胺基酸)/i],
    ["膳食纖維來源", /(纖維|菊糖|果寡糖|FOS|難消化性麥芽糊精)/i],
    ["中鏈脂肪（MCT）", /(中鏈三酸甘油酯|中鏈甘油三酯|中鏈脂肪|MCT)/i],
    ["魚油／Omega-3 來源", /(魚油|EPA|DHA|Omega.?3|ω.?3)/i],
    ["維生素來源", /(維生素|Vitamin)/i],
    ["礦物質來源", /(碳酸鈣|檸檬酸鈣|氧化鎂|氯化鉀|硫酸鋅|磷酸鈣|葡萄糖酸鋅)/i],
  ];
  rules.forEach(([label, pattern]) => {
    if (pattern.test(text)) signals.push(label);
  });
  return signals;
}

function productStatus(expiry: string): Product["status"] {
  if (expiry.includes("展延")) return "展延申請中";
  if (/^20\d{2}\/\d{2}\/\d{2}$/.test(expiry.trim())) return "有效";
  return "日期待確認";
}

const products: Product[] = (rawProducts as RawProduct[]).map((product) => {
  const ingredientText =
    product.ingredients_zh_tw?.trim() ||
    product.ingredients_official?.trim() ||
    "官方頁面未列成分";
  return {
    ...product,
    ingredientText,
    nutrients: nutrientRecords[product.permit_no],
    filters: filterDefinitions
      .filter((definition) => definition.matches(product.name_zh))
      .map((definition) => definition.id),
    nutrientSignals: ingredientSignals(ingredientText),
    status: productStatus(product.expiry),
  };
});

const categoryOptions = Array.from(new Set(products.map((item) => item.category))).sort();
const dosageOptions = Array.from(
  new Set(products.map((item) => item.dosage_form || "未標示")),
).sort();

function shortCategory(category: string) {
  return category
    .replace(/^特定疾病配方食品[（(]/, "")
    .replace(/[）)]$/, "")
    .replace("配方食品", "配方");
}

function sourceLabel(status: string) {
  if (status.startsWith("machine_translation")) return "機器翻譯繁中（保留官方原文）";
  if (status === "official_empty") return "官方未提供";
  return "官方繁中／中英混合";
}

function Icon({ name }: { name: "search" | "filter" | "compare" | "close" | "external" | "check" | "info" }) {
  const paths: Record<string, React.ReactNode> = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></>,
    filter: <path d="M4 5h16M7 12h10M10 19h4" />,
    compare: <><path d="M8 4v16M16 4v16" /><path d="m5 7 3-3 3 3M13 17l3 3 3-3" /></>,
    close: <path d="M6 6l12 12M18 6 6 18" />,
    external: <><path d="M14 4h6v6" /><path d="m20 4-9 9" /><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7h.01" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="icon">{paths[name]}</svg>;
}

function ProductBadges({ product, limit }: { product: Product; limit?: number }) {
  const ids = typeof limit === "number" ? product.filters.slice(0, limit) : product.filters;
  if (!ids.length) return <span className="muted-small">未由品名辨識到特定標籤</span>;
  return (
    <div className="tag-list">
      {ids.map((id) => (
        <span className="product-tag" key={id}>{filterMap.get(id)?.label}</span>
      ))}
      {limit && product.filters.length > limit ? (
        <span className="product-tag quiet">＋{product.filters.length - limit}</span>
      ) : null}
    </div>
  );
}

export default function NutritionExplorer() {
  const [selectedFilters, setSelectedFilters] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [dosage, setDosage] = useState("all");
  const [status, setStatus] = useState("all");
  const [numericOnly, setNumericOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(18);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("zh-TW");
    return products.filter((product) => {
      const matchesSelected = selectedFilters.every((id) => product.filters.includes(id));
      const haystack = `${product.name_zh} ${product.name_en} ${product.company} ${product.permit_no}`.toLocaleLowerCase("zh-TW");
      const matchesQuery = !normalizedQuery || haystack.includes(normalizedQuery);
      const matchesCategory = category === "all" || product.category === category;
      const matchesDosage = dosage === "all" || (product.dosage_form || "未標示") === dosage;
      const matchesStatus = status === "all" || product.status === status;
      const matchesNumeric = !numericOnly || Boolean(product.nutrients);
      return matchesSelected && matchesQuery && matchesCategory && matchesDosage && matchesStatus && matchesNumeric;
    });
  }, [category, dosage, numericOnly, query, selectedFilters, status]);

  useEffect(() => {
    if (!detailProduct && !compareOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDetailProduct(null);
        setCompareOpen(false);
      }
    };
    document.body.classList.add("modal-open");
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove("modal-open");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [compareOpen, detailProduct]);

  const comparedProducts = compareIds
    .map((id) => products.find((product) => product.permit_no === id))
    .filter(Boolean) as Product[];

  function toggleFilter(id: string) {
    setVisibleCount(18);
    setSelectedFilters((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function toggleCompare(product: Product) {
    setNotice("");
    setCompareIds((current) => {
      if (current.includes(product.permit_no)) {
        return current.filter((id) => id !== product.permit_no);
      }
      if (current.length >= 4) {
        setNotice("一次最多比較 4 項產品");
        return current;
      }
      return [...current, product.permit_no];
    });
  }

  function resetFilters() {
    setVisibleCount(18);
    setSelectedFilters([]);
    setQuery("");
    setCategory("all");
    setDosage("all");
    setStatus("all");
    setNumericOnly(false);
  }

  const activeFilterCount = selectedFilters.length + (category !== "all" ? 1 : 0) + (dosage !== "all" ? 1 : 0) + (status !== "all" ? 1 : 0) + (numericOnly ? 1 : 0);

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="營養配方指南首頁">
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>營養配方指南</span>
        </a>
        <nav aria-label="主要導覽">
          <a href="#products">產品查詢</a>
          <a href="#method">資料說明</a>
          <button
            className="nav-compare"
            type="button"
            onClick={() => setCompareOpen(true)}
            disabled={!compareIds.length}
          >
            <Icon name="compare" /> 比較清單
            {compareIds.length ? <span>{compareIds.length}</span> : null}
          </button>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">TFDA 特定疾病配方食品資料庫</p>
          <h1>找到更符合照護需求的<br /><em>營養配方</em></h1>
          <p className="hero-lead">
            從疾病與配方特性開始篩選，查看完整成分與已核對的營養標示數值，並將多項產品並排比較。
          </p>
          <div className="hero-search">
            <Icon name="search" />
            <input
              aria-label="搜尋產品、廠商或許可證字號"
              placeholder="搜尋產品、廠商或許可證字號"
              value={query}
              onChange={(event) => { setQuery(event.target.value); setVisibleCount(18); }}
            />
            <a href="#products">搜尋</a>
          </div>
          <p className="hero-note"><Icon name="info" /> 篩選結果是資料整理工具，不取代醫師或營養師的個別建議。</p>
        </div>
        <div className="hero-panel" aria-label="資料摘要">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-stat main-stat">
            <strong>367</strong>
            <span>項核准產品</span>
          </div>
          <div className="hero-stat side-stat top">
            <strong>51</strong>
            <span>家廠商</span>
          </div>
          <div className="hero-stat side-stat bottom">
            <strong>{Object.keys(nutrientRecords).length}</strong>
            <span>項已核對營養數值</span>
          </div>
          <div className="hero-caption">資料擷取日<br /><strong>2026.07.13</strong></div>
        </div>
      </section>

      <section className="selection-guide" aria-label="使用方式">
        <div><span>1</span><p><strong>選擇條件</strong>可複選疾病與照護需求</p></div>
        <i />
        <div><span>2</span><p><strong>查看依據</strong>確認品名與配方標示</p></div>
        <i />
        <div><span>3</span><p><strong>加入比較</strong>並排閱讀每份營養數值</p></div>
      </section>

      <section className="explorer" id="products">
        <button className="mobile-filter-button" type="button" onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}>
          <Icon name="filter" /> 篩選條件 {activeFilterCount ? <span>{activeFilterCount}</span> : null}
        </button>

        <aside className={`filter-panel ${mobileFiltersOpen ? "open" : ""}`}>
          <div className="filter-heading">
            <div>
              <p className="eyebrow">條件篩選</p>
              <h2>你想找什麼？</h2>
            </div>
            {activeFilterCount ? <button type="button" onClick={resetFilters}>全部清除</button> : null}
          </div>

          {(["疾病／族群", "配方／照護需求"] as FilterGroup[]).map((group) => (
            <div className="filter-group" key={group}>
              <h3>{group}</h3>
              <div className="filter-chips">
                {filterDefinitions.filter((item) => item.group === group).map((item) => {
                  const count = products.filter((product) => product.filters.includes(item.id)).length;
                  const selected = selectedFilters.includes(item.id);
                  return (
                    <button
                      type="button"
                      className={selected ? "selected" : ""}
                      aria-pressed={selected}
                      onClick={() => toggleFilter(item.id)}
                      key={item.id}
                      title={item.description}
                    >
                      {selected ? <Icon name="check" /> : null}
                      <span>{item.label}</span><small>{count}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="filter-group select-filters">
            <label>
              配方類型
              <select value={category} onChange={(event) => { setCategory(event.target.value); setVisibleCount(18); }}>
                <option value="all">全部類型</option>
                {categoryOptions.map((item) => <option value={item} key={item}>{shortCategory(item)}</option>)}
              </select>
            </label>
            <label>
              劑型
              <select value={dosage} onChange={(event) => { setDosage(event.target.value); setVisibleCount(18); }}>
                <option value="all">全部劑型</option>
                {dosageOptions.map((item) => <option value={item} key={item}>{item}</option>)}
              </select>
            </label>
            <label>
              許可狀態
              <select value={status} onChange={(event) => { setStatus(event.target.value); setVisibleCount(18); }}>
                <option value="all">全部狀態</option>
                <option value="有效">有效</option>
                <option value="展延申請中">展延申請中</option>
              </select>
            </label>
          </div>

          <label className="numeric-toggle">
            <input
              type="checkbox"
              checked={numericOnly}
              onChange={(event) => { setNumericOnly(event.target.checked); setVisibleCount(18); }}
            />
            <span><strong>僅顯示已有營養數值</strong><small>{Object.keys(nutrientRecords).length} 項已完成標示核對</small></span>
          </label>

          <div className="filter-method-note">
            <Icon name="info" />
            <p><strong>多選採「全部符合」</strong><br />產品品名需同時明示所有已選條件；仍須由專業人員判斷是否適合個人使用。</p>
          </div>
        </aside>

        <div className="results">
          <div className="results-heading">
            <div>
              <p className="eyebrow">篩選結果</p>
              <h2><strong>{filteredProducts.length}</strong> 項候選產品</h2>
            </div>
            {selectedFilters.length ? (
              <div className="active-summary">
                {selectedFilters.map((id) => (
                  <button type="button" onClick={() => toggleFilter(id)} key={id}>
                    {filterMap.get(id)?.label} <span>×</span>
                  </button>
                ))}
              </div>
            ) : <p className="results-caption">目前顯示全部資料，可從左側加入條件</p>}
          </div>

          {filteredProducts.length ? (
            <div className="product-grid">
              {filteredProducts.slice(0, visibleCount).map((product) => {
                const isCompared = compareIds.includes(product.permit_no);
                return (
                  <article className="product-card" key={product.permit_no}>
                    <div className="card-topline">
                      <span className={`status-badge ${product.status === "展延申請中" ? "pending" : ""}`}>
                        <i />{product.status}
                      </span>
                      <button
                        type="button"
                        className={`compare-toggle ${isCompared ? "active" : ""}`}
                        onClick={() => toggleCompare(product)}
                        aria-pressed={isCompared}
                      >
                        <span>{isCompared ? "✓" : "+"}</span>{isCompared ? "已加入" : "加入比較"}
                      </button>
                    </div>
                    <div className="product-company">{product.company || "廠商未標示"}</div>
                    <h3>{product.name_zh}</h3>
                    <ProductBadges product={product} limit={3} />
                    {product.nutrients ? (
                      <div className="nutrient-preview" aria-label="每份重要營養數值">
                        <div><strong>{product.nutrients.per_serving.energy_kcal}</strong><span>kcal</span><small>每份熱量</small></div>
                        <div><strong>{product.nutrients.per_serving.protein_g}</strong><span>g</span><small>蛋白質</small></div>
                        <div><strong>{product.nutrients.per_serving.sodium_mg ?? "—"}</strong><span>{typeof product.nutrients.per_serving.sodium_mg === "number" ? "mg" : ""}</span><small>鈉</small></div>
                        <p>每份 {product.nutrients.serving.amount} {product.nutrients.serving.unit}</p>
                      </div>
                    ) : (
                      <div className="numeric-missing">營養數值待補｜不以成分推估</div>
                    )}
                    <dl className="product-facts">
                      <div><dt>劑型</dt><dd>{product.dosage_form || "未標示"}</dd></div>
                      <div><dt>配方</dt><dd>{shortCategory(product.category)}</dd></div>
                      <div><dt>有效期限</dt><dd>{product.expiry}</dd></div>
                    </dl>
                    <button className="detail-button" type="button" onClick={() => setDetailProduct(product)}>
                      查看完整資料 <span>→</span>
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-state">
              <div>0</div>
              <h3>目前沒有同時符合的產品</h3>
              <p>多重條件採全部符合。可以移除一項條件，或改用產品／廠商名稱搜尋。</p>
              <button type="button" onClick={resetFilters}>清除條件</button>
            </div>
          )}

          {visibleCount < filteredProducts.length ? (
            <button className="load-more" type="button" onClick={() => setVisibleCount((count) => count + 18)}>
              顯示更多產品 <span>{Math.min(18, filteredProducts.length - visibleCount)}</span>
            </button>
          ) : null}
        </div>
      </section>

      <section className="method-section" id="method">
        <div>
          <p className="eyebrow">資料與判讀原則</p>
          <h2>看得見依據，也看得見限制</h2>
          <p>本網站整理 TFDA「特定疾病配方食品」公開資料。疾病與需求標籤只依產品中文品名的明示文字建立；營養數值則逐項對照可追溯的產品標示，不從成分推算。</p>
        </div>
        <div className="method-cards">
          <article><span>01</span><h3>來源可追溯</h3><p>每項產品保留許可證字號與 TFDA 詳細頁；數值另列營養標示來源及頁碼。</p></article>
          <article><span>02</span><h3>翻譯有標示</h3><p>英文成分提供繁中翻譯時，會明確標示為機器翻譯並保留原文。</p></article>
          <article><span>03</span><h3>{Object.keys(nutrientRecords).length} 項完成核對</h3><p>其餘產品與來源未列的鉀、磷等欄位明確留白；空白不表示含量為零。</p></article>
        </div>
      </section>

      <footer>
        <div className="brand footer-brand"><span className="brand-mark"><span /></span><span>營養配方指南</span></div>
        <p>產品來源：TFDA｜營養數值來源：產品營養標示（詳見各產品）｜更新：2026.07.13</p>
        <p className="footer-disclaimer">本工具僅供資料查詢與初步整理，不能作為診斷、處方或個別醫療建議。</p>
      </footer>

      {compareIds.length ? (
        <div className="compare-bar" role="status">
          <div>
            <Icon name="compare" />
            <p><strong>已選 {compareIds.length} 項</strong><span>最多可比較 4 項產品</span></p>
            <div className="compare-miniatures">
              {comparedProducts.map((product) => (
                <button type="button" key={product.permit_no} onClick={() => toggleCompare(product)} title={`移除 ${product.name_zh}`}>
                  {product.name_zh.slice(0, 1)}<span>×</span>
                </button>
              ))}
            </div>
          </div>
          <div className="compare-actions">
            {notice ? <span className="compare-notice">{notice}</span> : null}
            <button type="button" className="clear-compare" onClick={() => setCompareIds([])}>清空</button>
            <button type="button" className="open-compare" onClick={() => setCompareOpen(true)} disabled={compareIds.length < 2}>
              開始比較 {compareIds.length < 2 ? "（再選 1 項）" : ""}
            </button>
          </div>
        </div>
      ) : null}

      {detailProduct ? (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDetailProduct(null);
        }}>
          <section className="detail-modal" role="dialog" aria-modal="true" aria-label={detailProduct.name_zh}>
            <button className="modal-close" type="button" onClick={() => setDetailProduct(null)} aria-label="關閉"><Icon name="close" /></button>
            <div className="detail-hero">
              <p className="eyebrow">產品完整資料</p>
              <h2>{detailProduct.name_zh}</h2>
              {detailProduct.name_en ? <p className="english-name">{detailProduct.name_en}</p> : null}
              <ProductBadges product={detailProduct} />
            </div>
            <div className="detail-layout">
              <div className="detail-main">
                <section>
                  <div className="section-title"><h3>重要營養數值</h3><span>空白表示目前來源未提供，不等於零</span></div>
                  {detailProduct.nutrients ? (
                    <>
                      <div className="nutrient-table-wrap">
                        <table className="nutrient-table">
                          <thead>
                            <tr>
                              <th>營養素</th>
                              <th>每份（{detailProduct.nutrients.serving.amount} {detailProduct.nutrients.serving.unit}）</th>
                              <th>{detailProduct.nutrients.per_100 ? `每 100 ${detailProduct.nutrients.per_100_unit}` : "每 100 單位"}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {nutrientRows.map((row) => (
                              <tr key={row.key}>
                                <th>{row.label}</th>
                                <td className={typeof detailProduct.nutrients?.per_serving[row.key] === "number" ? "" : "missing-value"}>{nutrientValue(detailProduct.nutrients?.per_serving, row.key, row.unit)}</td>
                                <td className={typeof detailProduct.nutrients?.per_100?.[row.key] === "number" ? "" : "missing-value"}>{nutrientValue(detailProduct.nutrients?.per_100, row.key, row.unit)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="nutrient-source">
                        數值來源：<a href={detailProduct.nutrients.source.url} target="_blank" rel="noreferrer">{detailProduct.nutrients.source.title}，第 {detailProduct.nutrients.source.page} 頁 <Icon name="external" /></a>
                      </p>
                    </>
                  ) : (
                    <div className="numeric-empty-detail"><Icon name="info" /><p><strong>這項產品的定量營養標示尚待補入</strong><br />目前只顯示 TFDA 成分與許可資料，不會把缺值當成零或自行估算。</p></div>
                  )}
                </section>
                <section>
                  <div className="section-title"><h3>完整成分（繁體中文）</h3><span>{sourceLabel(detailProduct.translation_status)}</span></div>
                  <p className="ingredient-copy">{detailProduct.ingredientText}</p>
                </section>
                {detailProduct.ingredients_official && detailProduct.ingredients_official !== detailProduct.ingredientText ? (
                  <details>
                    <summary>查看官方成分原文</summary>
                    <p className="ingredient-copy official">{detailProduct.ingredients_official}</p>
                  </details>
                ) : null}
                <section>
                  <div className="section-title"><h3>成分中可辨識的營養來源</h3><span>僅表示成分出現，不代表含量</span></div>
                  <div className="signal-list">
                    {detailProduct.nutrientSignals.length ? detailProduct.nutrientSignals.map((signal) => <span key={signal}>{signal}</span>) : <p>未從文字辨識到預設營養來源關鍵字。</p>}
                  </div>
                </section>
              </div>
              <aside className="detail-meta">
                <h3>許可與包裝資料</h3>
                <dl>
                  <div><dt>許可證字號</dt><dd>{detailProduct.permit_no}</dd></div>
                  <div><dt>申請廠商</dt><dd>{detailProduct.company || "未標示"}</dd></div>
                  <div><dt>核發日期</dt><dd>{detailProduct.issue_date || "未標示"}</dd></div>
                  <div><dt>有效期限</dt><dd>{detailProduct.expiry}</dd></div>
                  <div><dt>劑型</dt><dd>{detailProduct.dosage_form || "未標示"}</dd></div>
                  <div><dt>包裝規格</dt><dd>{detailProduct.package_spec || "未標示"}</dd></div>
                  <div><dt>產地</dt><dd>{detailProduct.origin || "未標示"}</dd></div>
                  <div><dt>審查文件字號</dt><dd>{detailProduct.review_document_no || "未標示"}</dd></div>
                </dl>
                <a className="official-link" href={detailProduct.detail_url} target="_blank" rel="noreferrer">前往 TFDA 官方頁面 <Icon name="external" /></a>
                <button className={`modal-compare ${compareIds.includes(detailProduct.permit_no) ? "active" : ""}`} type="button" onClick={() => toggleCompare(detailProduct)}>
                  {compareIds.includes(detailProduct.permit_no) ? "已加入比較" : "加入產品比較"}
                </button>
              </aside>
            </div>
          </section>
        </div>
      ) : null}

      {compareOpen ? (
        <div className="modal-backdrop compare-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setCompareOpen(false);
        }}>
          <section className="compare-modal" role="dialog" aria-modal="true" aria-label="產品比較">
            <button className="modal-close" type="button" onClick={() => setCompareOpen(false)} aria-label="關閉"><Icon name="close" /></button>
            <div className="compare-header">
              <p className="eyebrow">產品比較</p>
              <h2>並排比較每份營養數值與完整成分</h2>
              <p>目前比較 {comparedProducts.length} 項產品；可在表格中直接移除。</p>
            </div>
            {comparedProducts.length >= 2 ? (
              <>
                <div className="quantitative-warning"><Icon name="info" /><p><strong>請先比較每份基準</strong><br />粉劑與液劑、不同份量不能直接以單一數字判定優劣；「—」表示目前來源未提供，不等於零。</p></div>
                <div className="compare-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>比較項目</th>
                        {comparedProducts.map((product) => (
                          <th key={product.permit_no}>
                            <button type="button" className="remove-product" onClick={() => toggleCompare(product)} aria-label={`移除 ${product.name_zh}`}>×</button>
                            <span>{product.company}</span>
                            <strong>{product.name_zh}</strong>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr><th>疾病／需求標籤</th>{comparedProducts.map((product) => <td key={product.permit_no}><ProductBadges product={product} /></td>)}</tr>
                      <tr><th>配方類型</th>{comparedProducts.map((product) => <td key={product.permit_no}>{shortCategory(product.category)}</td>)}</tr>
                      <tr><th>劑型與包裝</th>{comparedProducts.map((product) => <td key={product.permit_no}><strong>{product.dosage_form || "未標示"}</strong><br />{product.package_spec || "未標示"}</td>)}</tr>
                      <tr className="nutrient-basis-row"><th>營養數值基準</th>{comparedProducts.map((product) => <td key={product.permit_no}>{product.nutrients ? <strong>每份 {product.nutrients.serving.amount} {product.nutrients.serving.unit}</strong> : <span className="missing-value">數值待補</span>}</td>)}</tr>
                      {nutrientRows.map((row) => (
                        <tr className="numeric-row" key={row.key}>
                          <th>{row.label}</th>
                          {comparedProducts.map((product) => (
                            <td className={typeof product.nutrients?.per_serving[row.key] === "number" ? "" : "missing-value"} key={product.permit_no}>
                              {nutrientValue(product.nutrients?.per_serving, row.key, row.unit)}
                            </td>
                          ))}
                        </tr>
                      ))}
                      <tr><th>營養數值來源</th>{comparedProducts.map((product) => <td key={product.permit_no}>{product.nutrients ? <a href={product.nutrients.source.url} target="_blank" rel="noreferrer">第 {product.nutrients.source.page} 頁 <Icon name="external" /></a> : <span className="missing-value">待補</span>}</td>)}</tr>
                      <tr><th>有效期限／狀態</th>{comparedProducts.map((product) => <td key={product.permit_no}><span className={`status-inline ${product.status === "展延申請中" ? "pending" : ""}`}>{product.status}</span><br />{product.expiry}</td>)}</tr>
                      <tr><th>成分中的營養來源</th>{comparedProducts.map((product) => <td key={product.permit_no}><div className="signal-list compact">{product.nutrientSignals.length ? product.nutrientSignals.map((signal) => <span key={signal}>{signal}</span>) : "未辨識"}</div></td>)}</tr>
                      <tr className="ingredient-row"><th>完整成分（繁中）</th>{comparedProducts.map((product) => <td key={product.permit_no}><details><summary>展開完整成分</summary><p>{product.ingredientText}</p></details></td>)}</tr>
                      <tr><th>產地</th>{comparedProducts.map((product) => <td key={product.permit_no}>{product.origin || "未標示"}</td>)}</tr>
                      <tr><th>許可證字號</th>{comparedProducts.map((product) => <td key={product.permit_no}><a href={product.detail_url} target="_blank" rel="noreferrer">{product.permit_no} <Icon name="external" /></a></td>)}</tr>
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="empty-state compare-empty">
                <Icon name="compare" />
                <h3>至少選擇 2 項產品</h3>
                <p>關閉視窗後，在產品卡片點選「加入比較」。</p>
                <button type="button" onClick={() => setCompareOpen(false)}>返回產品列表</button>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </main>
  );
}
