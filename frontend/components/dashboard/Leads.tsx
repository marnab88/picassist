'use client';

import type { ChangeEvent } from 'react';
import { Heading, type Ctx } from './Dashboard';
import type { Lead } from './data';
import { Avatar, C, Card, Icon, btn } from './ui';

const STATUS: Lead['status'][] = ['new', 'contacted', 'won', 'lost'];
const COL: Record<Lead['status'], string> = { new: C.saffron, contacted: C.blue, won: C.mint, lost: C.red };

export default function Leads({ ctx }: { ctx: Ctx }) {
  const { leads, setLeads, toast } = ctx;

  const exportCsv = () => {
    const rows = [['Name', 'Phone', 'Interested in', 'Source', 'When', 'Status'], ...leads.map((l) => [l.name, l.phone, l.interest, l.source, l.when, l.status])];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'picassist-leads.csv' });
    a.click();
    URL.revokeObjectURL(url);
    toast('Leads downloaded as CSV.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <Heading
        title="Leads"
        sub="People who asked about your services but haven't booked yet. Pia collects their details for you."
        right={<button type="button" onClick={exportCsv} style={btn('ghost')}><Icon name="download" />Export CSV</button>}
      />
      <Card>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 720, fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: C.dim, fontSize: 12.5 }}>
                {['Name', 'Interested in', 'Source', 'When', 'Status', ''].map((h) => <th key={h} style={{ padding: '0 10px 12px', fontWeight: 700, borderBottom: `1px solid ${C.line}` }}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} style={{ borderBottom: `1px solid ${C.line}` }}>
                  <td style={{ padding: '12px 10px' }}><span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Avatar name={l.name} size={32} /><span><strong style={{ display: 'block' }}>{l.name}</strong><span style={{ fontSize: 12.5, color: C.dim }}>{l.phone}</span></span></span></td>
                  <td style={{ padding: '12px 10px', color: C.soft }}>{l.interest}</td>
                  <td style={{ padding: '12px 10px', color: C.soft }}>{l.source}</td>
                  <td style={{ padding: '12px 10px', color: C.dim }}>{l.when}</td>
                  <td style={{ padding: '12px 10px' }}>
                    <select
                      value={l.status}
                      aria-label={`Status for ${l.name}`}
                      onChange={(e: ChangeEvent<HTMLSelectElement>) => setLeads(leads.map((x) => (x.id === l.id ? { ...x, status: e.target.value as Lead['status'] } : x)))}
                      style={{ background: `${COL[l.status]}1f`, color: COL[l.status], border: `1px solid ${COL[l.status]}66`, borderRadius: 999, padding: '5px 10px', fontFamily: 'inherit', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}
                    >
                      {STATUS.map((st) => <option key={st} value={st} style={{ color: '#0B1028' }}>{st[0].toUpperCase() + st.slice(1)}</option>)}
                    </select>
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                    <a href={`https://wa.me/${l.phone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" style={{ ...btn('soft'), padding: '7px 12px', fontSize: 12.5 }}><Icon name="wa" size={15} />Message</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
