'use client';

import { useState } from 'react';
import Pia from '../Pia';
import { Heading, type Ctx } from './Dashboard';
import { LANGS, servicesFor } from './data';
import { C, Card, Icon, Label, btn, input } from './ui';

export default function TeachPia({ ctx }: { ctx: Ctx }) {
  const { s, save, toast } = ctx;
  const [site, setSite] = useState(s.website || '');
  const [scan, setScan] = useState<'idle' | 'busy' | 'done'>(s.website ? 'done' : 'idle');
  const [open, setOpen] = useState(s.opensAt || '10:00');
  const [close, setClose] = useState(s.closesAt || '20:00');
  const [langs, setLangs] = useState<string[]>(s.languages?.length ? s.languages : ['English']);
  const [faqs, setFaqs] = useState(s.faqs?.length ? s.faqs : [
    { q: 'What are your timings?', a: `We're open ${s.opensAt || '10:00'} to ${s.closesAt || '20:00'}, Monday to Saturday.` },
    { q: `How much is ${servicesFor(s.industry)[0].toLowerCase()}?`, a: 'Please add your price here so Pia can share it.' },
  ]);
  const [q, setQ] = useState('');
  const [a, setA] = useState('');

  // The real crawl runs on the server with the pia-crawler package; here it is simulated.
  const learn = () => {
    if (!/^https?:\/\/\S+\.\S+/.test(site.trim())) { toast('Enter a full website address, like https://yourbusiness.com'); return; }
    setScan('busy');
    setTimeout(() => { setScan('done'); save({ website: site.trim() }, 'Pia has read your website.'); }, 2400);
  };
  const addFaq = () => {
    if (!q.trim() || !a.trim()) return;
    setFaqs([...faqs, { q: q.trim(), a: a.trim() }]);
    setQ(''); setA('');
  };
  const saveAll = () => {
    if (!langs.length) { toast('Pick at least one language.'); return; }
    save({ opensAt: open, closesAt: close, languages: langs, faqs }, 'Saved. Pia will use this from her next reply.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <Heading title="Teach Pia" sub="What Pia knows decides how well she answers. Keep your prices and timings up to date." right={<button type="button" onClick={saveAll} style={btn('primary')}><Icon name="check" />Save changes</button>} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        <Card title="Learn from your website">
          <p style={{ margin: 0, fontSize: 14, color: C.mute, lineHeight: 1.55 }}>Pia reads your pages (services, prices, address, FAQs) and answers from them. She re-reads it every week.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={site} onChange={(e) => { setSite(e.target.value); setScan('idle'); }} placeholder="https://yourbusiness.com" type="url" style={input} aria-label="Website address" />
            <button type="button" onClick={learn} disabled={scan === 'busy'} style={btn('primary')}><Icon name="globe" size={16} />{scan === 'busy' ? 'Reading…' : 'Learn'}</button>
          </div>
          {scan === 'busy' && <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}><div className="db-scan" style={{ height: '100%', width: '40%', background: C.mint, borderRadius: 99 }} /></div>}
          {scan === 'done' && <p style={{ margin: 0, fontSize: 14, color: C.mint, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="check" stroke={3} />Learned from {s.website || site}</p>}
        </Card>

        <Card title="Hours and languages">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Label text="Opens at"><input type="time" value={open} onChange={(e) => setOpen(e.target.value)} style={{ ...input, colorScheme: 'dark' }} /></Label>
            <Label text="Closes at"><input type="time" value={close} onChange={(e) => setClose(e.target.value)} style={{ ...input, colorScheme: 'dark' }} /></Label>
          </div>
          <span style={{ fontSize: 13, fontWeight: 700, color: C.soft }}>Pia replies in</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {LANGS.map((l) => {
              const on = langs.includes(l);
              return <button key={l} type="button" aria-pressed={on} onClick={() => setLangs(on ? langs.filter((x) => x !== l) : [...langs, l])} style={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 700, borderRadius: 999, padding: '7px 13px', cursor: 'pointer', border: `1.5px solid ${on ? C.saffron : C.line}`, background: on ? C.saffron : 'transparent', color: on ? '#0B1028' : C.soft }}>{l}</button>;
            })}
          </div>
        </Card>
      </div>

      <Card title={`Questions and answers (${faqs.length})`}>
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: '1 1 460px', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            {faqs.map((f, i) => (
              <div key={i} style={{ background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}`, borderRadius: 14, padding: '12px 14px', display: 'flex', gap: 12 }}>
                <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: 'block', fontSize: 14 }}>{f.q}</strong><span style={{ fontSize: 13.5, color: C.mute, lineHeight: 1.5 }}>{f.a}</span></span>
                <button type="button" onClick={() => setFaqs(faqs.filter((_, j) => j !== i))} aria-label={`Delete "${f.q}"`} style={{ background: 'none', border: 'none', color: C.dim, cursor: 'pointer', alignSelf: 'flex-start' }}><Icon name="trash" size={16} /></button>
              </div>
            ))}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: `1px dashed ${C.line}`, paddingTop: 14 }}>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="A question customers ask, e.g. Do you have parking?" style={input} aria-label="Question" />
              <textarea value={a} onChange={(e) => setA(e.target.value)} placeholder="Pia's answer" rows={2} style={{ ...input, resize: 'vertical' }} aria-label="Answer" />
              <button type="button" onClick={addFaq} disabled={!q.trim() || !a.trim()} style={{ ...btn('soft'), alignSelf: 'flex-start', opacity: q.trim() && a.trim() ? 1 : 0.5 }}><Icon name="plus" size={16} />Add question</button>
            </div>
          </div>
          <div className="db-hide-sm" style={{ flex: '0 1 240px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
            <div className="su-float"><Pia mood="thinking" size={130} /></div>
            <p style={{ margin: 0, fontSize: 13.5, color: C.mute, lineHeight: 1.5 }}>Tip: write answers the way you'd say them on WhatsApp. Pia keeps your tone and translates when needed.</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
