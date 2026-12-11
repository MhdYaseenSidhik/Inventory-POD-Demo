import { useMemo, useState } from 'react';
import { Bell, Mail, Smartphone } from 'lucide-react';
import { Page, Section, FilterNote } from '../components/Page';
import { Gate, Notice } from '../components/Loaded';
import { DataTable } from '../components/DataTable';
import { Sev, Basis } from '../components/Cells';
import { Segmented } from '../components/UomSelect';
import { useScoped, MAT_KEYS } from '../state/useScoped';
import { groupBy } from '../data/selectors';
import type { Row } from '../data/types';

type Ch = 'in-app' | 'email' | 'push';

export default function NotificationsPage() {
  const sc = useScoped('alerts', MAT_KEYS);
  const [role, setRole] = useState('');
  const [ch, setCh] = useState<Ch>('in-app');
  const [sel, setSel] = useState<Row | null>(null);
  const byOwner = useMemo(() => [...groupBy(sc.rows, (r) => r.owner).entries()].map(([owner, rs]) => ({ owner, n: rs.length, critical: rs.filter((r) => r.severity === 'Critical').length })).sort((a, b) => b.n - a.n), [sc.rows]);
  const rows = role ? sc.rows.filter((r) => r.owner === role) : sc.rows;
  const open = sel ?? rows[0] ?? null;
  return (
    <Page title="Notifications" blurb="The alert centre with role recipients, and a preview of the email and push message each alert would send. Email and push are a working demo: Simulated - not connected; nothing is sent.">
      <FilterNote supports={MAT_KEYS} />
      <Notice tone="warning">Simulated - not connected. Email and push below are previews only. Role titles are assumed*; HZL to confirm recipients.</Notice>
      <Gate loading={sc.loading} error={sc.error}>
        <Section title="Recipients by role" sub="Click a role to see only its notifications.">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Role">
            <button type="button" className={`btn ${role === '' ? 'btn-primary' : ''}`} aria-pressed={role === ''} onClick={() => setRole('')}>All roles ({sc.rows.length})</button>
            {byOwner.map((o) => <button key={o.owner} type="button" aria-pressed={role === o.owner} className={`btn ${role === o.owner ? 'btn-primary' : ''}`} onClick={() => setRole(o.owner)}>{o.owner} ({o.n}{o.critical ? `, ${o.critical} critical` : ''})</button>)}
          </div>
        </Section>
        <Section title="Notification centre" sub="Click a row to preview it.">
          <DataTable name="notifications" rows={rows} maxHeight="24rem" onRowClick={setSel} cols={[
            { key: 's', label: 'Severity', value: (r) => r.severity, render: (r) => <Sev v={r.severity} /> }, { key: 't', label: 'Alert', value: (r) => r.alertType }, { key: 'b', label: 'Basis', value: (r) => r.basis, render: (r) => <Basis v={r.basis} /> },
            { key: 'o', label: 'Recipient role*', value: (r) => r.owner }, { key: 'm', label: 'Material', value: (r) => r.materialId }, { key: 'p', label: 'Plant', value: (r) => r.plantId }, { key: 'a', label: 'Action', value: (r) => r.action, clamp: true },
          ]} />
        </Section>
        {open && (
          <Section title="Preview" sub={`${open.alertType} · ${open.materialId} · ${open.plantId}`}>
            <Segmented label="Channel" value={ch} onChange={setCh} options={[{ v: 'in-app', t: 'In-app' }, { v: 'email', t: 'Email' }, { v: 'push', t: 'Push' }]} />
            <div className="card flex max-w-xl flex-col gap-2 p-4">
              <p className="flex items-center gap-2 text-muted">{ch === 'in-app' ? <Bell size={16} aria-hidden /> : ch === 'email' ? <Mail size={16} aria-hidden /> : <Smartphone size={16} aria-hidden />}<span className="badge badge-warning">Simulated - not connected</span></p>
              {ch === 'email' && <p className="text-xs text-faint">To: {open.owner} · Subject:</p>}
              <p className="font-semibold">[{open.severity}] {open.alertType}: {open.materialId} at {open.plantId}</p>
              <p>{ch === 'push' ? String(open.action) : String(open.reason)}</p>
              {ch !== 'push' && <p className="text-muted">Action: {open.action}</p>}
              <p className="text-xs text-faint">{open.basis} · {String(open.channel)} · Simulated data</p>
            </div>
          </Section>
        )}
      </Gate>
    </Page>
  );
}
