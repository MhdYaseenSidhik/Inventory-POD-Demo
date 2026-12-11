# Dashboard plan: every SoW item, screen and status

Data label: **SIMULATED**. As of 31 Dec 2025. PR, mail, push and the HZL environment are a working demo, **Simulated - not connected**. `*` = assumed, HZL to confirm. No ERP is named anywhere.

**Source of the item list.** The statement of work itself is not in the repository. This plan lists every item in the programme brief (tickets T1 to T4 and the 17 insight outputs), and carries the brief's remarks in the Reason column. If the signed SoW has remarks the brief does not, add them here.

**Status key.** *Met* = the criterion is satisfied on the demo data. *Simulated* = built and running on demo data, or the outcome cannot be real until HZL data is connected. *Not met* = built, but the measured result misses the target. *N/A* = not applicable, or the data cannot support it (reason given).

Every screen shows: data as of, last and next refresh, the simulated label, the disclaimer, and "Variance = Plan - PO (+ = under plan*)". Shutdown periods are shaded on time charts. Every backtest is labelled "backtest, not a forecast". Every table has a CSV button and every screen has Print.

## 1. Screens and global filters

Global filters live in the URL: plant, warehouse, category*, material group, material, material type, criticality, movement class, shutdown, PR type. Drill order: plant > warehouse > category > group > material (Visibility). Tiles follow the filters; each screen states plainly which filters it cannot apply (for example, `kpis.json` is per plant only, so monthly KPI tiles keep plant values).

| Screen | Route | Source files | Purpose |
|---|---|---|---|
| Overview | `#/overview` | kpis, materials, alerts | Value, idle stock, DOH, turnover, top alerts |
| Visibility | `#/visibility` | materials, warehouse_stock, dims | Drill-down and slices by type, class, status, criticality, ABC |
| MTD / YTD by plant | `#/mtd-ytd` | consumption_daily, goods_receipts | Quantity per UoM, month and fiscal year to date |
| Daily consumption | `#/consumption` | consumption_daily, shutdowns | Daily net, 7/30-day averages, shutdowns shaded |
| Demand forecast | `#/forecast` | forecast, forecast_adjustment, forecast_holdout | 3/6/12-month forecast, band, backtest, correction |
| Requirement forecast | `#/requirements` | requirement_forecast | Gross and net requirement to 31 Mar / 30 Jun / 31 Dec 2026 |
| Inventory forecast (1) | `#/inventory-forecast` | inventory_forecast | Closing stock at three month-ends, backtest |
| Stock health (2) | `#/stock-health` | stock_flags | Understock, critical shortage, overstock, DOH > 180 |
| SM / NM / obsolete (3) | `#/idle-value` | idle_value, materials | Idle value, obsolete conversion by FY* |
| Future slow-moving (4) | `#/future-idle` | future_slow_moving | 3/6/12-month risk and per-horizon backtest |
| Replenishment & PR flow (5) | `#/replenishment` | pr_recommendations | PR date, quantity, Raise now, flow with comments and history |
| Criticality (6) | `#/criticality` | criticality_score | High / Medium / Low with score |
| Alerts (7) | `#/alerts` | alerts | Severity, owner, action, Rule or Prediction |
| MRP eligibility (8) | `#/mrp` | mrp_eligibility | Eligible or Manual, months, trend |
| ROP review (9) | `#/rop` | rop_review | Suggested versus current ROP and SS, flag above 10% |
| Duplicates (10) | `#/duplicates` | duplicates | Pairs by description, Needs review |
| Savings (11) | `#/savings` | savings | Current versus advised quantity, PR count, holding cost |
| Opportunity (12) | `#/opportunity` | opportunity | Excess + SM/NM/obsolete, editable target, working capital |
| Budget vs actual (13) | `#/budget` | budgets, plan_vs_actual | CY2024 and CY2025 by month, quarter, FYTD |
| Plan vs PO vs GR | `#/plan-vs-actual` | plan_vs_actual | Plan, PO, GR and variance |
| KPI scorecard (14, 15) | `#/scorecard` | kpis, many | Catalog scorecard, KPIs 1-13, history, by dimension |
| Variable pay (16) | `#/pay` | kpis, initiatives | Quarter statement, illustrative |
| POC result (17) | `#/poc` | forecast files, label-free | POC status per item |
| Milestones | `#/milestones` | forecast_holdout | POC, Integration, Q1-Q4, Year 1; cumulative predicted vs actual (backtest) |
| Notifications | `#/notifications` | alerts | Centre, role recipients, email and push preview |
| Reports | `#/reports` | all | CSV and print per process, summary report |

## 2. Programme items (T1 to T4)

| Item | Requirement | Screen | Status | Reason |
|---|---|---|---|---|
| T1 | Neon `neondb.public` via Context Flow is the only source, fresh sync, data_dictionary | Operations doc | Met | Built in T1 (PR #2). |
| T1 | Stop if integration, fact_project_requirement, fact_rop_change_history, budget_consumption_pr, fact_hzl_initiative, test_case_labels, dim_material obs/insurance columns or any class rows are missing | Operations doc | Met | Checks recorded in `manifest.json` checks. |
| T1 | Idle days: Active 0-90, SM 91-180, NM 181-365, Obsolete > 365; rules beat flags; mismatches reported | Overview, SM/NM/obsolete | Met | Applied in the data layer; mismatches in the data profile. |
| T1 | Overstock > 1.5 × max; excess = above max, overstock items only | Stock health, Overview | Met | Excess tile says "overstock items only". |
| T1 | All Plants = plant sum, ratios from totals; check each refresh, stop if off | Overview, KPI scorecard | Met | KPI tiles use the published ALL_PLANTS rows; other files are summed per UoM. |
| T1 | FY Apr-Mar, halves Apr-Sep / Oct-Mar | Scorecard, Budget, MTD/YTD | Simulated | FY definition is assumed*. |
| T1 | Published files: dims, kpis, inventory_summary, materials, reorder, plan_vs_actual, consumption_daily (net 261-262, 0 if none), SCHEMA.md v5, manifest, uom on quantity rows | All | Met | 40 JSON files in `public/data/` plus SCHEMA.md; the dashboard checks `schemaVersion` and shows a mismatch error. |
| T1 | Stock by warehouse, lead times, PRs, POs, GRs, pipeline and open POs, shutdowns 2022-26, categories (proposed), seasonality, maintenance, projects, ROP history, budgets, initiatives, insurance, obsolete-since | Visibility, MTD/YTD, Replenishment, Budget | Met | Categories are proposed*. |
| T1 | Refresh 06:00 IST daily*, last and next in manifest, else say so | Every screen header | Simulated | Shown on every screen; no scheduler is attached in the demo. |
| T1 | Validate, keep 3 versions, serve last good on failure, log | Operations doc | Met | `data_versions/`, `logs/refresh.log`. |
| T1 | No credentials, personal data or SQL; server auth on pages and data, else not public and say so | Operations doc | Met | `server/serve.py` refuses to start without credentials. |
| T1 | Open PR | n/a | Met | PR #2. |
| T2 | Series `material\|plant`, daily net consumption, moving items; covariates material_type, shutdown_day, planned_maintenance_qty, season_index; trained on past shutdowns; 2026 passed in | Demand forecast | Met | The model was given the planned 2026 shutdown days (stated on screen). |
| T2 | time_series, predictionLength 365, fast preset, RMSE, onprem; forecast 2026 | Demand forecast | Met | Experiment `6b1c1ffcd15d95afbf8a78a7`, WeightedEnsemble, RMSE 514.27. |
| T2 | Project requirements on due dates, separate; lead-time mean and spread set timing, SS, PR dates | Requirement forecast | Met | Project quantity is its own column. |
| T2 | Obsolete / NM / no-movement items get 0 plus planned requirements, with reason, still listed | Requirement forecast | Met | Badge "Planned reqs only". |
| T2 | Backtest: MAE, WAPE, bias daily; WAPE 90/180/365-day totals; by material, group, XYZ; versus naive and seasonal naive | Demand forecast (Backtest) | Met (built); accuracy mixed | Labelled backtest. Daily WAPE: model 42.9%, naive 57.7%, seasonal naive 65.6%, SBA 62.9% (model best). On the 90 / 180 / 365-day totals the model is **worse** than seasonal naive and SBA: 90-day WAPE model 27.8% vs seasonal naive 7.2% vs SBA 5.0%; 365-day 37.5% vs 13.6% vs 14.0%. Stated on the Demand forecast screen. |
| T2 | P10-P90 coverage, recalibrate if outside 75-85%, before and after | Demand forecast (Backtest) | Met | 96.1% before, 77.1% after out of sample. Y class stays below target and is stated. |
| T2 | Per XYZ, if the model loses use the best baseline (Z: intermittent), say which | Demand forecast (Backtest) | Met | Method per class shown: the model is kept for X, Y and Z because it beats every baseline on daily WAPE per class (Z: 92.1% vs SBA 145.4%). The per-class rule is applied to daily error; the total-level gap above is reported separately. |
| T2 | Shutdown-day comparison | Demand forecast (Backtest) | Met | Shutdown versus other days WAPE shown. |
| T2 | Oct-Dec 2025, prior data only; > 20% deviation corrects the next month; original, actual, deviation, adjusted, gain; repeatable | Demand forecast (Correction) | Met | Published for 2025 and 2026; adjusted feeds requirements, inventory forecast, PRs. |
| T2 | Requirements to 31 Mar / 30 Jun / 31 Dec 2026: gross = forecast + project; net = gross + SS - stock - open PO due, min 0; INR | Requirement forecast | Met | Period selector. |
| T2 | Publish forecast, forecast_holdout, forecast_adjustment, requirement_forecast; open PR | n/a | Met | PR #3. |

## 3. T3 insight outputs (items 1 to 17)

| Item | Requirement | Screen | Status | Reason |
|---|---|---|---|---|
| 1 | Inventory forecast at three month-ends: opening + receipts - forecast, min 0; backtest | Inventory forecast | Not met | Built. Backtest Dec 2025 accuracy is below the 90%* target (EA -31.7%, SET 12.0%, L -264.8%): opening stock is reconstructed, and WAPE above 100% means the error exceeds the stock. |
| 2 | Understock, critical shortage, overstock, DOH > 180 | Stock health | Met | Rules applied; rule beats flag; mismatches in the data profile. |
| 3 | SM / NM / obsolete value; obsolete conversion by FY* | SM / NM / obsolete | Met | FY value is at as-of stock because value history is not stored. One material has no obsolete-since date and is listed as Not available with its reason. |
| 4 | Active items going SM / NM in 3, 6 and 12 months with risk; backtest each horizon to 31 Dec 2025 | Future slow-moving | Not met | 3 and 6 months: precision and recall 100% on 2 items. 12 months: recall 11.1% (2 of 18). Reported as it is. |
| 5 | PR date where stock + pipeline hits ROP; quantity to max with MOQ and multiple; at or below ROP "Raise now" with days overdue; shutdown flag and PR type | Replenishment & PR flow | Met | PR type is proposed*. Pipeline-covered below-ROP items are flagged. |
| 6 | High / Medium / Low with score from material and equipment criticality, stock-out risk, cover versus lead time, shutdown | Criticality | Simulated | Weights and bands are assumed*. |
| 7 | Alerts with severity, owner, action, Rule or Prediction | Alerts, Notifications | Simulated | Owner role titles are assumed*. |
| 8 | MRP Eligible if used in at least 9 of 12 months and Active, else Manual; months and trend | MRP eligibility | Met | Rule applied as written. |
| 9 | ROP history; suggested ROP and SS versus current; flag above 10% | ROP review | Met | 96 of 100 items differ by more than 10%. |
| 10 | Duplicates in a group by description (case, order, typos), score, Needs review | Duplicates | Simulated | 8 pairs. Against the test labels (scored offline, not served): 5 of 5 found, 0 missed, 3 false alarms. |
| 11 | Savings: current versus advised quantity, PR count, 8% a year holding | Savings | Simulated | 8% and MOQ of 1 are assumed*. |
| 12 | Opportunity: excess + SM/NM/obsolete counted once; INR, % versus 10%; 3/6/12-month inventory and working capital; editable target | Opportunity | Simulated | 46.2% of gross inventory identified; identified, not realised. |
| 13 | Budget versus actual: consumption and PR from budgets; PO and GR from plan_vs_actual; CY2024 and CY2025; month, quarter, FYTD; plant > category > group > type; explain top variances | Budget vs actual | Met | Warehouse and material: Not available (the source holds budgets by plant, group and type). Explanations state what the data shows; the source has no cause codes. |
| 14 | KPI table: baseline, target, actual, status, period; history FY24-26 by month and quarter | KPI scorecard | Met | Baselines 1-3 are the lowest prior-FY month-end; 5-11 are N/A. Small bases show the INR value beside the percentage. KPIs 1-4 by warehouse, type, group and criticality are at as-of stock; their history is Not available (kpis.json is per plant). |
| 15 | Now versus baseline: inventory, stock-outs, % PRs per advice, accuracy, working capital, SM/NM/obsolete | KPI scorecard, Overview, Savings | Simulated | Tiles show the latest month beside the prior-FY baseline. "% of PRs raised per advice" is Not available: no record of PRs raised after advice exists. |
| 16 | Variable pay (illustrative), net of listed initiatives, NOM slabs, SMI bands, only if NOM and SMI both fall | Variable pay | Simulated | Illustrative, assumptions* (see section 5). |
| 17 | POC items 1, 2, 4, 5, 8, 10 and understock: Oct-Dec 2025 predicted versus actual against 90%; reduction against 10%; else list HZL inputs | POC result | See section 6 | Per item below. |

## 4. KPIs 1 to 13 (targets and status at 31 Dec 2025)

| # | KPI | Baseline | Target | Actual | Status |
|---|---|---|---|---|---|
| 1 | Gross inventory value -10% Q/Y* | ₹1,146.34 Cr | ≤ ₹1,031.71 Cr | ₹1,686.24 Cr (net of initiatives) | Not met |
| 2 | Non-moving inventory -10% M | ₹2.30 Cr | ≤ ₹2.07 Cr | ₹118.21 Cr | Not met |
| 3 | Slow-moving inventory -20% M | ₹2.27 Cr | ≤ ₹1.81 Cr | ₹133.97 Cr | Not met |
| 4 | Obsolete conversion -5% vs past FY* | ₹202.21 Cr (FY24) | ≤ ₹192.10 Cr | ₹45.14 Cr (FY2025-26 to date) | Met (part-year) |
| 5 | Demand 1 - WAPE 100% | N/A | 100% | 57.1% daily, 62.5% 365-day total | Not met |
| 6 | Inventory 1 - WAPE > 90%* | N/A | > 90% | Dec 2025: EA -31.7%, SET 12.0%, L -264.8% | Not met |
| 7 | SM/NM recall + precision 100%* | N/A | 100% / 100% | 3m 100/100; 12m recall 11.1%, precision 100% | Not met |
| 8 | Vital + insurance stock at or above SS > 95%* | N/A | > 95% | 91.7% (11 of 12 lines) | Not met |
| 9 | ROP reviewed 100%* | N/A | 100% | 100% (100 of 100) | Met |
| 10 | Duplicates found 100% (H/Y) | N/A | 100% | 8 pairs, Needs review | Simulated |
| 11 | PR date coverage 100%* | N/A | 100% | 100% (62 of 62) | Met |
| 12 | PRs -10% vs same FY half | 332 PRs | ≤ 298 PRs | 318 PRs (-4.2%) | Not met |
| 13 | NOM (= DOH*) cut vs prior-FY average ≥ 1 day | 84.8 days | ≥ 1.0 day cut | quarter average 104.0 d, a rise of 19.2 days | Not met |

The scorecard screen computes these live from the published files; the table above is the as-of snapshot. Obsolete conversion for FY2025-26 is part-year (to Dec) at as-of stock value, so "Met" is provisional.

## 5. Variable pay (item 16, illustrative)

Only if NOM and SMI both fall in the quarter; net of the listed HZL initiatives (increases removed, decreases added back by effective month). All rates and averages are assumed* and the result is not an entitlement.

- **NOM.** Days cut = prior-FY average monthly DOH minus the quarter's DOH (net of initiatives; days scale with value*). Pay = days × (average value ÷ average DOH) × 8%* × slab. Slabs: ≤ 1 day 0%; > 1-2 10%; > 2-3 15%; > 3-4 20%; > 4-7 25%; > 7 35% (4.4 days = 25%).
- **SMI.** Percentage change in slow-moving value versus the prior quarter end*. Incentive / penalty rate: 0-5 → 0 / 1; > 5-10 → 0 / 2; > 10-20 → 0 / 5; > 20-25 → 5 / 5; > 25-30 → 8 / 5; > 30 undefined. Incentive on a fall, penalty on a rise; amount = change in crore × 8% × rate, with the rate read as a percentage*.
- **Latest quarter (Oct-Dec 2025).** NOM days cut -19.2 (DOH rose), SMI +62.8% (undefined band). Not payable: neither falls. Total ₹0.
- **Quarter with a payout.** Jan-Mar 2025 shows ₹3.95 Cr (NOM 8.8 days at slab 35%), but its SMI change of -97.1% falls in the undefined band, so the SMI part is not computed. Shown on the screen with the reason.
- Percentages on small bases are shown with the INR value beside them.

## 6. POC result (item 17)

Oct-Dec 2025 predicted versus actual, against 90%; reduction versus 10%. No result is a forecast: each is a backtest on data prior to the month.

| Item | Result | Status | Reason and HZL inputs |
|---|---|---|---|
| 1 Inventory forecast | Dec 2025 month-end 1 - WAPE: EA -31.7%, SET 12.0%, L -264.8% | Not met | Opening stock is reconstructed. Needs real month-end stock balances for 2025. |
| 2 Understock | Not available | N/A | No stock snapshots for Oct-Dec 2025, so a prediction made before the quarter cannot be compared with what happened. Needs daily or month-end balances by material and plant. |
| 4 Future slow-moving | 3m and 6m: recall 100%, precision 100% (2 items); 12m: recall 11.1% | Not met | The 12-month target is missed. Needs more history of items that turned slow. |
| 5 Demand forecast | Oct-Dec 2025 accuracy after monthly correction versus original shown per unit | Not met | Correction helps in part; intermittent demand and shutdown days keep the error high. Needs item-level shutdown plans. |
| 8 MRP eligibility | Not available | N/A | The data holds no record of which items HZL runs through automated planning. Needs that list. |
| 10 Duplicates | 8 pairs found; labels: 5 of 5 found, 0 missed, 3 false alarms | Simulated | Recall met on the test labels; false alarms stay as Needs review. |
| Inventory reduction vs 10% | 46.2% of gross inventory identified | Simulated | Identified potential, not an executed reduction: the as-of data has no period after the recommendations. Needs actual stock after HZL acts. |

## 7. T4 screens and behaviours

| Requirement | Where | Status | Reason |
|---|---|---|---|
| All T3 outputs have a screen | Section 1 | Met | One screen per output. |
| Overview with turnover | Overview | Met | Published monthly KPI plus a derived tile (derived*). |
| Visibility | Visibility | Met | Drill-down and slices. |
| MTD / YTD by plant, quantity per UoM | MTD / YTD by plant | Met | Rows per plant × UoM; All plants sums within a UoM only. |
| Notifications: centre, push and email preview, role recipients | Notifications | Simulated | Preview only; nothing is sent. |
| Milestones: POC 3 months, Integration 1 month, Q1-Q4, Year 1; cumulative predicted versus actual | Milestones | Simulated | Calendar dates are Not available (no kick-off date). Cumulative chart is the 2025 backtest. |
| Reports: CSV and print per process and summary | Reports | Met | |
| Drill and filters: plant > warehouse > category > group > material, plus type, criticality, class, shutdown, PR type; tiles follow filters and say what they do not follow | Filter bar, every screen | Met | |
| PR flow Suggested > Under review > Approved / Rejected, comments, history, export | Replenishment & PR flow | Simulated | Kept in the browser (local storage); history CSV export. Simulated - not connected. |
| CSV on all tables, print views | Every screen | Met | |
| Data as of, last and next refresh on every screen | Header strip | Met | |
| "Variance = Plan - PO" (+ = under plan*) | Budget, Plan vs PO vs GR, footer | Met | |
| Flag pipeline-covered below-ROP | Replenishment & PR flow | Met | Badge "Covered by pipeline". |
| Shade shutdowns; label backtests | Charts and badges | Met | |
| docs/OPERATIONS.md | docs | Met | |
| docs/DASHBOARD_PLAN.md | this file | Met | |

## 8. RACI

R = does the work, A = accountable, C = consulted, I = informed. Roles are assumed*; HZL to confirm names.

| Activity | AI COE data team | AI COE forecast team | AI COE dashboard team | HZL stores | HZL finance | HZL IT |
|---|---|---|---|---|---|---|
| Data layer and refresh (T1) | R, A | I | I | C | I | C |
| Forecast and requirements (T2) | C | R, A | I | C | I | I |
| Insight outputs (T3) | C | C | R, A | C | C | I |
| Dashboard build and tests (T4) | I | I | R, A | C | I | C |
| KPI baselines and targets | C | C | R | A | C | I |
| Variable-pay rules | I | I | R | C | A | I |
| Integration with HZL systems | R | I | C | C | I | A |
| Security and sign-in | C | I | R | I | I | A |
| PR approval flow in use | I | I | C | A, R | I | C |
| Confirm `*` assumptions | R | R | R | A | A | I |

## 9. Assumptions (`*`)

Fiscal year Apr-Mar and halves Apr-Sep / Oct-Mar; refresh time 06:00 IST; category as proposed from material group; PR types; criticality weights and bands; owner role titles; 8% a year holding cost and the reading of SMI rates as percentages; MOQ of 1 in the advised PR count; a demand drop below 50% of the prior 12 months counts as slowing; KPI targets for items 1, 4, 6, 7, 8, 9, 11; NOM = days on hand; days scale with value when netting initiatives; obsolete conversion value at as-of stock; project requirements as listed; RACI roles.

## 10. Not applicable or not available

| Item | Status | Reason |
|---|---|---|
| HSE | N/A | Not part of an inventory dashboard; nothing in the data. |
| Site visits | N/A | Not performed: the demo runs on a data extract with no site access. |
| Live PR, mail and push | Simulated | Simulated - not connected. |
| HZL environment deployment | Simulated | Not connected; steps in OPERATIONS.md. |
| History by warehouse, type, group or criticality for KPIs 1-4 | Not available | kpis.json is per plant only. |
| Budget by warehouse or material | Not available | Source holds budgets by plant, group and type only. |
| Understock and MRP POC test | N/A | No stock snapshots and no MRP list (see section 6). |
| "% of PRs raised per advice" | Not available | No record of PRs raised after advice. |
