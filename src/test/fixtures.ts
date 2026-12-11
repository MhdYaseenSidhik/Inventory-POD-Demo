import { buildAttrIndex } from '../data/filters';
import { KpiIndex } from '../data/selectors';
import type { Core } from '../state/DataContext';
import type { Dims, Material, Manifest, Row } from '../data/types';

export const dims = {
  plants: [{ plantId: 'P1', name: 'P1', type: 'x', region: 'r' }, { plantId: 'P2', name: 'P2', type: 'x', region: 'r' }], allPlantsId: 'ALL_PLANTS', allPlantsName: 'All plants',
  materialGroups: [{ code: 'G1', name: 'Group one', uom: 'EA', proposedCategory: 'Mechanical' }], materialTypes: [{ code: 'ZSPR' }, { code: 'ZSPN' }],
  criticality: [{ code: 'VITAL', name: 'Vital', servicePct: 99 }], movementClasses: ['ACTIVE', 'SLOW_MOVING', 'NON_MOVING', 'OBSOLETE'], idleDayBands: {}, inventoryStatuses: [],
  warehouses: [{ warehouseId: 'W1', plantId: 'P1', code: 'MAIN' }], prTypes: ['ZSPR'], fiscalYear: {},
} as unknown as Dims;

export const materials = [{ materialId: 'M1', plantId: 'P1', description: 'Bearing', uom: 'EA', materialGroup: 'G1', materialType: 'ZSPR', criticality: 'VITAL', abcClass: 'A', xyzClass: 'X', movementClass: 'ACTIVE',
  inventoryStatus: 'NORMAL', availableQty: 100, valueInr: 1.25e7, daysOnHand: 90, daysSinceLastConsumption: 5, safetyStockQty: 10, reorderPointQty: 20, maxStockQty: 200, trailing12mDemandQty: 300, excessQty: 0, excessValueInr: 0,
  leadTimeDays: 30, insuranceSpare: 'N', obsoleteSince: null, stockLine: true, reason: null }] as unknown as Material[];

const months = ['2024-12', '2025-11', '2025-12'];
const catalog = [{ code: 'GROSS_INVENTORY_VALUE_INR', label: 'Gross Inventory Value', uom: 'INR', direction: 'lower_is_better', definition: 'Gross value', mixedUom: false },
  { code: 'DAYS_ON_HAND', label: 'Days on hand', uom: 'DAYS', direction: 'lower_is_better', definition: 'DOH', mixedUom: false }];
const kpiRows = ['ALL_PLANTS', 'P1', 'P2'].flatMap((p, i) => months.flatMap((m, j) => catalog.map((c) => ({ month: m, plantId: p, kpiCode: c.code, value: (c.uom === 'INR' ? 1e8 : 100) + i * 5 + j, scenario: 's' }))));

export const manifest = { schemaVersion: 5, generatedAt: '2026-12-11T16:01:00Z', asOf: '2025-12-31', kpisThrough: '2025-12', dataLabel: 'simulated', disclaimer: 'Simulated data - not connected to any live system.',
  source: 'x', security: 'x', refresh: { schedule: 'Daily 06:00 IST*', lastRefresh: '2026-12-11T16:01:00Z', nextRefresh: '2026-12-12T00:30:00Z', note: 'assumed' }, checks: {}, labels: {}, files: [], forecast: null } as Manifest;

export const core: Core = {
  manifest, dims, kpis: { catalog, rows: kpiRows, note: '' } as unknown as Core['kpis'], kpiIndex: new KpiIndex(kpiRows as never), materials, warehouse: [{ materialId: 'M1', plantId: 'P1', warehouseId: 'W1' }] as Row[],
  attrs: buildAttrIndex(materials, [{ materialId: 'M1', plantId: 'P1', warehouseId: 'W1' }], dims),
};

const alert = { alertType: 'Critical shortage', severity: 'Critical', basis: 'Rule', materialId: 'M1', plantId: 'P1', owner: 'Stores Manager*', action: 'Raise PR', reason: 'Below safety stock', channel: 'in-app' };
const budgetRow = { month: '2025-01', plantId: 'P1', materialGroup: 'G1', materialType: 'ZSPR', consumptionBudgetInr: 100, actualConsumptionInr: 80, prBudgetInr: 50, actualPrInr: 60 };
const pvaRow = { month: '2025-01', plantId: 'P1', materialGroup: 'G1', materialType: 'ZSPR', planValueInr: 100, actualPoValueInr: 90, actualGrValueInr: 70, shutdownDriven: false };
const pr = { materialId: 'M1', plantId: 'P1', recommendedPrDate: 'Raise now', daysOverdue: 3, recommendedQty: 50, uom: 'EA', estimatedValueInr: 1e6, criticality: 'VITAL', availableQty: 5, pipelineQty: 0, reorderPointQty: 20, minOrderQty: 1, orderMultiple: 1, prType: 'ZSPR', shutdownFlag: false, coveredByPipeline: false, basis: 'Rule', reason: 'At ROP' };

const per = { period: '2026-03-31', forecastQty: 1, plannedMaintenanceQty: 0, projectQty: 0, grossQty: 1, safetyStockQty: 1, stockQty: 1, openPoDueQty: 0, netQty: 1, netValueInr: 100, grossValueInr: 100, receiptsQty: 0, closingQty: 5, closingValueInr: 100, floored: false };
export const files: Record<string, unknown> = {
  alerts: { rows: [alert] }, stock_flags: { rows: [{ materialId: 'M1', plantId: 'P1', description: 'Bearing', tags: ['UNDERSTOCK'], criticality: 'VITAL', availableQty: 5, safetyStockQty: 10, maxStockQty: 100, daysOnHand: 10, excessQty: 0, valueInr: 100, uom: 'EA', reason: 'r' }] },
  criticality_score: { weights: { a: 1 }, bands: { High: '>=70', Medium: '40-70', Low: '<40' }, rows: [{ materialId: 'M1', plantId: 'P1', level: 'High', score: 80, materialCriticality: 'VITAL', equipmentCriticality: 'A', stockoutRisk: 0.5, coverDays: 5, leadTimeDays: 30, coverToLeadTimeRatio: 0.2, shutdownLinked: true, reason: 'r' }] },
  mrp_eligibility: { rows: [{ materialId: 'M1', plantId: 'P1', mrpClass: 'MRP Eligible', monthsUsedOf12: 10, movementClass: 'ACTIVE', trend: 'Rising', months: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], reason: 'r' }] },
  rop_review: { rows: [{ materialId: 'M1', plantId: 'P1', currentRopQty: 20, suggestedRopQty: 30, diffPct: 50, flag: true, currentSafetyStockQty: 10, suggestedSafetyStockQty: 12, leadTimeMeanDays: 30, lastChangeDate: '2025-06-01', changes: 2, uom: 'EA' }] },
  duplicates: { rows: [{ materialIdA: 'M1', descriptionA: 'a', materialIdB: 'M2', descriptionB: 'b', materialGroup: 'G1', score: 1, status: 'Needs review', reason: 'r' }] },
  savings: { rows: [{ materialId: 'M1', plantId: 'P1', uom: 'EA', currentQty: 10, advisedQty: 5, differenceQty: 5, currentValueInr: 100, advisedValueInr: 50, holdingSavingPerYearInr: 4, holdingCostIncreasePerYearInr: 0, currentPrCount2025: 5, advisedPrCount: 3, prCountDifference: 2 }] },
  future_slow_moving: { rows: [{ materialId: 'M1', plantId: 'P1', risk: 'High', currentClass: 'ACTIVE', horizons: [{ horizon: '3 months', goingSlowOrNon: true, predictedClass: 'SLOW_MOVING', predictedIdleDays: 100 }], flaggedHorizons: ['3 months'], availableQty: 1, valueInr: 1, uom: 'EA', reason: 'r' }], backtest: [{ horizon: '3 months', days: 90, originDate: '2024-12-31', outcomeDate: '2025-03-31', truePositive: 1, falsePositive: 0, falseNegative: 0, trueNegative: 5, precision: 1, recall: 1 }] },
  opportunity: { rows: [{ materialId: 'M1', plantId: 'P1', class: 'ACTIVE', excessValueInr: 5, idleValueInr: 0, opportunityValueInr: 5, reason: 'r' }], summary: { targetPct: 10, grossInventoryValueInr: 100, opportunityPct: 5, horizonNote: 'n', horizons: [{ period: '3m', projectedInventoryValueInr: 95, workingCapitalReleasedInr: 5 }] } },
  idle_value: { rows: [{ plantId: 'P1', class: 'ACTIVE', items: 1, valueInr: 100 }], obsoleteConversionByFY: [{ fy: 'FY25', newlyObsoleteItems: 1, newlyObsoleteValueInr: 1, materials: ['M1'] }], notAvailable: [] },
  inventory_forecast: { rows: [{ materialId: 'M1', plantId: 'P1', uom: 'EA', openingQty: 10, periods: [per, per, per] }], valueByMonthEndInr: [], backtest: [{ uom: 'EA', monthEnd: 'Dec 2025', series: 1, wape: 0.5, actualClosingQty: 1, absErrorQty: 1 }], note: 'n' },
  requirement_forecast: { rows: [{ materialId: 'M1', plantId: 'P1', uom: 'EA', movementClass: 'ACTIVE', periods: [per, per, per], leadTimeMeanDays: 30, leadTimeStdDays: 5, suggestedSafetyStockQty: 1, recommendedPrDate: '2026-02-01', prStatus: 'Planned', inModel: true, reason: '' }] },
  pr_recommendations: { rows: [pr] },
  budgets: { rows: [budgetRow] }, plan_vs_actual: { rows: [pvaRow] }, initiatives: { rows: [{ plantId: 'P1', effectiveDate: '2025-10-01', effect: 'INCREASE', inventoryValueImpactInr: 10 }] },
  shutdowns: { rows: [{ plantId: 'P1', startDate: '2025-03-01', endDate: '2025-03-05' }] },
  goods_receipts: { rows: [{ materialId: 'M1', plantId: 'P1', uom: 'EA', postingDate: '2025-12-02', receivedQty: 3 }] },
  consumption_daily: { from: '2025-12-01', to: '2025-12-03', fields: [], note: '', rows: [['P1', 'M1', 'EA', '2025-12-01', 5], ['P1', 'M1', 'EA', '2025-12-02', 7], ['P1', 'M1', 'EA', '2025-12-03', 0]] },
};
