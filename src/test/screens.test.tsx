import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { Suspense, type ReactNode } from 'react';
import { DataProvider } from '../state/DataContext';
import { RouterProvider } from '../state/FilterContext';
import { ThemeProvider } from '../state/ThemeContext';
import { ROUTES } from '../routes';
import { clearDatasetCache } from '../data/loader';
import { core, files } from './fixtures';

beforeEach(() => {
  clearDatasetCache();
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const name = String(url).split('/').pop()!.replace('.json', '');
    const body = files[name];
    return body ? new Response(JSON.stringify(body), { status: 200 }) : new Response('{}', { status: 404 });
  }));
});

const wrap = (n: ReactNode) => (<ThemeProvider><RouterProvider><DataProvider preload={core}><Suspense fallback={<p>loading</p>}>{n}</Suspense></DataProvider></RouterProvider></ThemeProvider>);

const EXPECT: Record<string, RegExp> = {
  '/overview': /Monthly KPIs/, '/visibility': /Drill-down/, '/mtd-ytd': /Net consumption/, '/consumption': /Daily net consumption/, '/requirements': /Requirement forecast/, '/inventory-forecast': /Closing stock/,
  '/stock-health': /Stock health flags/, '/idle-value': /Value by class and plant/, '/future-idle': /Backtest by horizon/, '/replenishment': /PR flow/, '/criticality': /Criticality score/, '/alerts': /Alerts/,
  '/mrp': /MRP Eligible/, '/rop': /ROP review/, '/duplicates': /Needs review/, '/savings': /Holding saving/, '/opportunity': /Reduction target/, '/budget': /Top variances explained/,
  '/plan-vs-actual': /Variance = Plan/, '/pay': /Illustrative/, '/milestones': /Milestones/, '/notifications': /Simulated - not connected/, '/reports': /Summary report/,
};

describe('every screen renders with fixture data, as-of date and disclaimer', () => {
  for (const r of ROUTES.filter((x) => EXPECT[x.path])) {
    it(`${r.label}`, async () => {
      window.location.hash = `#${r.path}`;
      const Page = r.page;
      render(wrap(<Page />));
      await waitFor(() => expect(screen.getAllByText(EXPECT[r.path]).length).toBeGreaterThan(0), { timeout: 4000 });
      expect(screen.getAllByText(/Data as of/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Simulated data - not connected/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Last refresh/).length).toBeGreaterThan(0);
    });
  }
});

describe('screen behaviour', () => {
  it('Replenishment: Raise now row shows days overdue and PR flow moves Suggested > Under review > Approved with history', async () => {
    window.location.hash = '#/replenishment';
    const Page = ROUTES.find((r) => r.path === '/replenishment')!.page;
    render(wrap(<Page />));
    await waitFor(() => expect(screen.getAllByText(/Raise now · 3 d overdue/).length).toBeGreaterThan(0));
    const flow = screen.getByText('PR flow').closest('section')!;
    fireEvent.click(within(flow).getByText('M1'));
    fireEvent.click(await within(flow).findByRole('button', { name: /Move to Under review/ }));
    fireEvent.click(await within(flow).findByRole('button', { name: /Move to Approved/ }));
    expect(within(flow).getAllByText('Approved').length).toBeGreaterThan(0);
    expect(within(flow).getByText(/Under review/, { selector: 'strong' })).toBeInTheDocument();
  });
  it('a filter that matches nothing shows the empty state with a next step', async () => {
    window.location.hash = '#/alerts?type=ZSPN';
    const Page = ROUTES.find((r) => r.path === '/alerts')!.page;
    render(wrap(<Page />));
    await waitFor(() => expect(screen.getAllByText(/No rows for these filters/).length).toBeGreaterThan(0));
  });
  it('Budget uses the Plan - PO convention and says warehouse is not available', async () => {
    window.location.hash = '#/budget';
    const Page = ROUTES.find((r) => r.path === '/budget')!.page;
    render(wrap(<Page />));
    await waitFor(() => expect(screen.getAllByText(/under plan/).length).toBeGreaterThan(0));
    expect(screen.getAllByText(/Warehouse and material: Not available/).length).toBeGreaterThan(0);
  });
  it('Overview: KPI tiles for All plants read the portfolio row, with unit and definition', async () => {
    window.location.hash = '#/overview';
    const Page = ROUTES.find((r) => r.path === '/overview')!.page;
    render(wrap(<Page />));
    await waitFor(() => expect(screen.getAllByText('Gross Inventory Value').length).toBeGreaterThan(0));
    expect(screen.getAllByText(/10.00 Cr|₹10\.00 Cr/).length).toBeGreaterThan(0);
  });
  it('forecast-based screens label the backtest', async () => {
    window.location.hash = '#/future-idle';
    const Page = ROUTES.find((r) => r.path === '/future-idle')!.page;
    render(wrap(<Page />));
    await waitFor(() => expect(screen.getAllByText(/not a forecast/i).length).toBeGreaterThan(0));
  });
});
