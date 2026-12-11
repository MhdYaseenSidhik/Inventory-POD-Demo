import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface RouteDef { path: string; label: string; group: string; item?: string; page: LazyExoticComponent<ComponentType> }

const p = (f: () => Promise<{ default: ComponentType }>) => lazy(f);

export const ROUTES: RouteDef[] = [
  { path: '/overview', label: 'Overview', group: 'Monitor', page: p(() => import('./pages/OverviewPage')) },
  { path: '/visibility', label: 'Visibility', group: 'Monitor', page: p(() => import('./pages/VisibilityPage')) },
  { path: '/mtd-ytd', label: 'MTD / YTD by plant', group: 'Monitor', page: p(() => import('./pages/MtdYtdPage')) },
  { path: '/consumption', label: 'Daily consumption', group: 'Monitor', page: p(() => import('./pages/ConsumptionPage')) },
  { path: '/forecast', label: 'Demand forecast', group: 'Forecast', page: p(() => import('./pages/ForecastPage')) },
  { path: '/requirements', label: 'Requirement forecast', group: 'Forecast', page: p(() => import('./pages/RequirementsPage')) },
  { path: '/inventory-forecast', label: 'Inventory forecast', group: 'Forecast', item: '1', page: p(() => import('./pages/InventoryForecastPage')) },
  { path: '/stock-health', label: 'Stock health flags', group: 'Insights', item: '2', page: p(() => import('./pages/StockHealthPage')) },
  { path: '/idle-value', label: 'SM / NM / obsolete', group: 'Insights', item: '3', page: p(() => import('./pages/IdleValuePage')) },
  { path: '/future-idle', label: 'Future slow-moving', group: 'Insights', item: '4', page: p(() => import('./pages/FutureIdlePage')) },
  { path: '/replenishment', label: 'Replenishment & PR flow', group: 'Insights', item: '5', page: p(() => import('./pages/ReplenishmentPage')) },
  { path: '/criticality', label: 'Criticality score', group: 'Insights', item: '6', page: p(() => import('./pages/CriticalityPage')) },
  { path: '/alerts', label: 'Alerts', group: 'Insights', item: '7', page: p(() => import('./pages/AlertsPage')) },
  { path: '/mrp', label: 'MRP eligibility', group: 'Insights', item: '8', page: p(() => import('./pages/MrpPage')) },
  { path: '/rop', label: 'ROP review', group: 'Insights', item: '9', page: p(() => import('./pages/RopPage')) },
  { path: '/duplicates', label: 'Duplicate materials', group: 'Insights', item: '10', page: p(() => import('./pages/DuplicatesPage')) },
  { path: '/savings', label: 'Savings', group: 'Insights', item: '11', page: p(() => import('./pages/SavingsPage')) },
  { path: '/opportunity', label: 'Opportunity', group: 'Insights', item: '12', page: p(() => import('./pages/OpportunityPage')) },
  { path: '/budget', label: 'Budget vs actual', group: 'Finance', item: '13', page: p(() => import('./pages/BudgetPage')) },
  { path: '/plan-vs-actual', label: 'Plan vs PO vs GR', group: 'Finance', page: p(() => import('./pages/PlanVsActualPage')) },
  { path: '/scorecard', label: 'KPI scorecard', group: 'Performance', item: '14, 15', page: p(() => import('./pages/ScorecardPage')) },
  { path: '/pay', label: 'Variable pay', group: 'Performance', item: '16', page: p(() => import('./pages/PayPage')) },
  { path: '/poc', label: 'POC result', group: 'Performance', item: '17', page: p(() => import('./pages/PocPage')) },
  { path: '/milestones', label: 'Milestones', group: 'Performance', page: p(() => import('./pages/MilestonesPage')) },
  { path: '/notifications', label: 'Notifications', group: 'Operate', page: p(() => import('./pages/NotificationsPage')) },
  { path: '/reports', label: 'Reports', group: 'Operate', page: p(() => import('./pages/ReportsPage')) },
];

export const GROUPS = ['Monitor', 'Forecast', 'Insights', 'Finance', 'Performance', 'Operate'];
