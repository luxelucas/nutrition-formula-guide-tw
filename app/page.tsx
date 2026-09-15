import NutritionExplorer from "./NutritionExplorer";
import { productSummaries, datasetCheckedAt } from "./lib/catalog.server";
import { taipeiDate } from "./lib/nutrition-model";

export default function Home() {
  return <NutritionExplorer products={productSummaries} datasetCheckedAt={datasetCheckedAt} initialDate={taipeiDate()} />;
}
