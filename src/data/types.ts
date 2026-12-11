/** Typed models mirroring public/data/SCHEMA.md (schemaVersion 5). Long-tail files use Row. */
export const SUPPORTED_SCHEMA = 5;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

export interface Manifest {
  schemaVersion: number; generatedAt: string; asOf: string; kpisThrough: string; dataLabel: string;
  disclaimer: string; source: string; security: string;
  refresh: { schedule: string; lastRefresh: string; nextRefresh: string; note: string };
  checks: Row; labels: Row; files: { name: string; rows: number; bytes: number }[];
  forecast: Row | null; insights?: Row;
}
export interface Plant { plantId: string; name: string; type: string; region: string }
export interface MaterialGroup { code: string; name: string; uom: string; proposedCategory: string }
export interface Dims {
  plants: Plant[]; allPlantsId: string; allPlantsName: string; materialGroups: MaterialGroup[];
  materialTypes: { code: string }[]; criticality: { code: string; name: string; servicePct: number }[];
  movementClasses: string[]; idleDayBands: Record<string, string>; inventoryStatuses: string[];
  warehouses: { warehouseId: string; plantId: string; code: string }[];
  prTypes: { prType?: string; code?: string; description?: string }[] | string[];
  fiscalYear: Row;
}
export interface KpiCatalogItem { code: string; label: string; uom: string; direction: 'lower_is_better' | 'higher_is_better' | 'neutral'; definition: string; mixedUom: boolean }
export interface KpiRow { month: string; plantId: string; kpiCode: string; value: number | null; scenario: string }
export interface Kpis { catalog: KpiCatalogItem[]; rows: KpiRow[]; note: string }
export interface Material {
  materialId: string; plantId: string | null; description: string; uom: string; materialGroup: string; materialType: string;
  criticality: string; abcClass: string; xyzClass: string; movementClass: string; inventoryStatus: string;
  availableQty: number | null; valueInr: number | null; daysOnHand: number | null; daysSinceLastConsumption: number | null;
  safetyStockQty: number | null; reorderPointQty: number | null; maxStockQty: number | null; trailing12mDemandQty: number | null;
  excessQty: number | null; excessValueInr: number | null; leadTimeDays: number | null; insuranceSpare: string; obsoleteSince: string | null;
  stockLine: boolean; reason: string | null;
}
export interface Dataset<T = Row> { rows: T[]; asOf?: string; note?: string; reason?: string; [k: string]: unknown }
export type ConsumptionFile = { from: string; to: string; fields: string[]; rows: [string, string, string, string, number][]; note: string };
export type Direction = KpiCatalogItem['direction'];
export type Tone = 'good' | 'bad' | 'neutral';
