# Data contract — schemaVersion 5

All data in `public/data/` is **SIMULATED** (Neon `neondb.public`, read through Context Flow). Items marked `*` are assumed — HZL to confirm.
Scope: plants `HZL_DEMO_01`, `HZL_DEMO_02` and `ALL_PLANTS`; material types `ZSPR`, `ZSPN`.
Conventions: numbers are JSON numbers; dates `YYYY-MM-DD`; months `YYYY-MM`; unknown = `null` or the text `"Not available"` with a `reason`.
Quantity comes first, INR second. Every quantity row carries `uom` (base unit of the material group: EA, SET, L). **Never sum quantities across UoM.**
Fiscal year runs Apr–Mar (`FY2024-25`); halves are H1 = Apr–Sep and H2 = Oct–Mar.
Real plants only in every file except `kpis.json`, which also carries `ALL_PLANTS`. `ALL_PLANTS` = plant sum; ratios are recomputed from totals; the check runs on every build and the build stops if it is off.
Idle-day bands: ACTIVE 0–90, SLOW_MOVING 91–180, NON_MOVING 181–365, OBSOLETE >365 days since last consumption. OVERSTOCK = available > 1.5 × max stock; `excessQty` = available − max, for overstock items only. Where the source flag and the rule differ, the rule wins and the mismatch is listed in `manifest.checks.rules_vs_flags_mismatches`.

## manifest.json
`{schemaVersion: 5, generatedAt, asOf, kpisThrough, dataLabel: "SIMULATED", disclaimer, source, backcastIncluded, materialScope, plants, refresh: {schedule, lastRefresh, nextRefresh, note}, versionsKept: 3, checks, labels, security, files: [{name, rows, bytes, generatedAt, source: {integrationId, syncId, assetId}}], forecast: null}`.
`asOf` is a data date (inventory classification date), never the run date. `forecast` is null until a forecast has run; after T2 it is the experiment block (experimentId, bestModel, metric, backtestError, methodByXyz, intervalCoverage, checks, asset ids).

## Core files
- **dims.json** `{plants:[{plantId,name,type,region}], allPlantsId, materialGroups:[{code,name,uom,proposedCategory}], materialTypes, criticality:[{code,name,servicePct}], movementClasses, idleDayBands, inventoryStatuses, warehouses:[{warehouseId,plantId,code}], prTypes, fiscalYear}`
- **kpis.json** `{catalog:[{code,label,uom,direction,definition,mixedUom}], rows:[{month,plantId,kpiCode,value,scenario}], note}` (includes `ALL_PLANTS`).
- **inventory_summary.json** `{asOf, rows:[{plantId,uom,materialGroup,materialType,criticality,movementClass,inventoryStatus,abcClass,materials,availableQty,valueInr,excessQty,excessValueInr}]}`
- **materials.json** `{asOf, rows:[{materialId,plantId,description,uom,materialGroup,materialType,criticality,abcClass,xyzClass,movementClass,inventoryStatus,availableQty,valueInr,daysOnHand,daysSinceLastConsumption,safetyStockQty,reorderPointQty,maxStockQty,trailing12mDemandQty,excessQty,excessValueInr,leadTimeDays,insuranceSpare,obsoleteSince}]}` — one row per material × plant (storage locations summed). Master materials with no stock row in any plant are also listed, once each, with `stockLine:false`, `plantId:null`, `inventoryStatus`/`movementClass` `"No stock"`, null stock figures and a `reason`; they are excluded from stock lines, `inventory_summary.json` and every total. Stock rows carry `stockLine:true`.
- **reorder.json** `{asOf, rows:[{recommendationId,materialId,plantId,uom,materialGroup,materialType,criticality,priority,recommendedPrDate,recommendedQty,estimatedValueInr,availableQty,openPrQty,openPoQty,safetyStockQty,reorderPointQty,maxStockQty,minOrderQty,orderMultiple,reason,shutdownId}]}`
- **plan_vs_actual.json** `{note, rows:[{month,fiscalYear,half,plantId,materialGroup,materialType,shutdownDriven,planValueInr,actualPoValueInr,actualGrValueInr,varianceInr,variancePct}]}` — variance = plan − PO; positive = under plan*.
- **consumption_daily.json** `{from,to,fields:["plantId","materialId","uom","date","netConsumption"],note,rows:[[plantId,materialId,uom,date,netConsumption]]}` — net = issues 261 − reversals 262, daily, 0 where none, dense calendar per series. Rows are positional arrays to keep the file small.

## Additional files
- **warehouse_stock.json** stock per warehouse (storage location): `{warehouseId,plantId,materialId,uom,materialGroup,materialType,availableQty,valueInr,daysOnHand}`
- **lead_times.json** `rows:[{materialId,plantId,supplierId,orders,meanDays,stdDays,minDays,maxDays,meanPromisedDays,plannedDeliveryDays}]` (actual = PO date to first GR) and `suppliers`.
- **purchase_requisitions.json** `{prNumber,prItem,prType,materialId,plantId,uom,materialType,requestDate,approvalDate,requiredDate,requestedQty,approvedQty,priority,status,shutdownId,shutdownFlag,stockPlusOnOrderQty,reorderPointAtRequest}`
- **purchase_orders.json** `{poNumber,poItem,prNumber,supplierId,materialId,plantId,uom,materialType,prType,poDate,promisedDate,status,expedited,orderedQty,receivedQty,openQty,unitPriceInr,orderValueInr}`
- **goods_receipts.json** `{grNumber,poNumber,poItem,materialId,plantId,uom,postingDate,receivedQty,rejectedQty,status}`
- **pipeline_open_po.json** open and delayed POs with `promisedDate`, `openQty`, `openValueInr`, `overdue`, `daysOverdue`.
- **shutdowns.json** shutdown events 2022–26 `{shutdownId,plantId,startDate,endDate,days,status}` plus `prTypes` (shutdown flag per PR type; descriptions proposed*).
- **categories.json** proposed* business category per material group.
- **seasonality.json** `{plantId,materialGroup,month,seasonFactor,trendFactor,expectedLevelFactor,isForecastPeriod}`
- **maintenance.json** `{orders, lines, equipment}`: maintenance orders, requirement lines per material, equipment with criticality.
- **projects.json** project requirements (kept separate from consumption forecasts).
- **rop_history.json** reorder-point change history.
- **budgets.json** budget vs actual for consumption and PR (INR, by plant × group × type; warehouse and material: Not available — source has no such grain).
- **initiatives.json** HZL-led initiatives and their inventory effect.
- **insurance_spares.json** insurance spares with stock vs safety stock per plant.
- **obsolete_since.json** `{asOf, note, rows:[{materialId,description,uom,obsoleteSince,reason,lastConsumptionDate,sourceClass,basis}]}` — only obsolete materials (idle-day rule >365 days, or the source obsolete flag) and materials that carry an obsolete-since date; `"Not available"` + reason where the source has no date. Active, slow-moving and non-moving materials without a date are not listed.
- **Test-case labels are not a served file.** They are written to `scoring/test_case_labels.json` at the repository root (outside `public/`, never served, not in `manifest.json`); **scoring only**, never a model input or dashboard filter. `manifest.labels` carries only the row count and location.

## Forecast files (T2, written by `scripts/forecast_publish.py`; carried through data refreshes by `build_data.py`)
Daily net consumption per series `series_id = materialId|plantId` (moving items), Context Flow `time_series`, fast preset, RMSE, onprem, 365-day horizon (2026-01-01..2026-12-31). Covariates: `material_type`; known in advance and passed for 2026: `shutdown_day`, `planned_maintenance_qty`, `season_index`. Quantities carry `uom`; never summed across UoM.
- **forecast.json** `{available, reason, kind:"forecast", granularity:"day", dataLabel, experimentId, assetId, predictionLength, forecastFrom, forecastTo, horizons, note, plannedShutdownDays:[{plantId,date,shutdownId}], totals:[{seriesId,materialId,plantId,uom,materialGroup,materialType,days,predicted,modelPredicted,adjusted}], byPlantDay:[{plantId,uom,date,dayAhead,predicted,adjusted}], byPlantMonth:[{plantId,uom,month,predicted,adjusted,days}], rows:[{seriesId,materialId,plantId,uom,materialGroup,materialType,xyzClass,method,date,dayAhead,predicted,adjusted,modelPredicted,lower,upper}]}`. `predicted` = method chosen for the XYZ class (model unless a baseline won the backtest); `adjusted` = predicted x monthly correction; `lower/upper` = recalibrated P10-P90. Project requirements are not included.
- **forecast_holdout.json** `kind:"backtest"` on held-out 2025 days (not a forecast). `error{mae,wape,bias,biasPct,totals[90,180,365],shutdownDays}`, `baselines{naive,snaive,sba}`, `byXyz/byGroup/byType/byUom/byMaterial` (WAPE per method), `methodByXyz`, `coverage{before,afterOutOfSample,...}`, `leaderboard`, `byPlantDay`, `byPlantMonth`, `series[...]`.
- **forecast_adjustment.json** Oct-Dec 2025 monthly correction (prior data only) with `rule`, `summaryByMonthUom`, `totalsByUom`, per series-month `rows` (original, actual, prevMonthDeviation, corrected, factor, adjusted, gain) and the 2026 `corrections2026`.
- **requirement_forecast.json** per material x plant to 31 Mar / 30 Jun / 31 Dec 2026: `forecastQty`, `plannedMaintenanceQty`, `projectQty`, `grossQty`, `safetyStockQty`, `stockQty`, `openPoDueQty`, `netQty`, `netValueInr`; lead-time mean/spread, suggested safety stock and `recommendedPrDate`; items outside the model carry `inModel:false` and a `reason`.

## Refresh and safety
Refresh is planned daily 06:00 IST*; `manifest.refresh` carries last and next. `scripts/build_data.py` builds into a staging folder, validates, keeps the last 3 versions in `data_versions/`, then swaps. On any failure the last good version stays in place and the failure is logged to `logs/refresh.log`. `raw/` (Context Flow sync CSVs) is **not in git**: `scripts/fetch_raw.py` downloads it again from the Context Flow assets on every refresh and stops the refresh if it cannot.
Files contain no credentials, personal data or SQL. They are served only behind server authentication (`server/serve.py`); otherwise they are **not public**.

## Insights slice B (S-4 items 4, 6, 7, 10, 11)
All carry `dataLabel: SIMULATED`, `reason` and per-row `reason`. Scoring labels are never served: `scoring/test_case_labels.json` and `scoring/label_scores.json` live outside `public/`.
- **future_slow_moving.json** (item 4) `rows:[{materialId,plantId,uom,materialGroup,materialType,criticality,xyzClass,currentClass,availableQty,valueInr,risk,priorRatePerDay,horizons:[{horizon,days,forecastRatePerDay,predictedIdleDays,predictedClass,goingSlowOrNon,basis}],flaggedHorizons,reason,basisType}]`, `backtest:[{horizon,days,originDate,outcomeDate,truePositive,falsePositive,falseNegative,trueNegative,precision,recall}]` (origin 2024-12-31, prior data only, outcome to 31 Dec 2025), `backtestDetail`.
- **criticality_score.json** (item 6) `rows:[{materialId,plantId,uom,materialCriticality,equipmentCriticality,stockoutRisk,coverDays,leadTimeDays,coverToLeadTimeRatio,shutdownLinked,score,level:High|Medium|Low,scoreParts,basis,reason}]`, `weights`, `bands`.
- **alerts.json** (item 7) `rows:[{alertType,basis:Rule|Prediction,severity,owner*,action,materialId,plantId,reason,channel}]`.
- **duplicates.json** (item 10) `rows:[{materialIdA,descriptionA,materialIdB,descriptionB,materialGroup,uom,score,status:"Needs review",reason}]`.
- **savings.json** (item 11) `rows:[{materialId,plantId,uom,currentQty,advisedQty,differenceQty,currentValueInr,advisedValueInr,holdingSavingPerYearInr,holdingCostIncreasePerYearInr,currentPrCount2025,advisedPrCount,prCountDifference,reason}]`, `summary`.
