/**
 * Runs backend/tests/Bot/scenarios.json against the TypeScript bot engine.
 *
 * The PHP twin has had its own runner from the start; this one exists because
 * the TypeScript engine is the one that actually answers customers on Vercel,
 * and nothing was checking it. Both engines must pass the same file:
 *
 *   npm run scenarios
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BotEngine } from '../lib/bot/engine';
import { MemoryStore, TEMPLATES, type BotData } from '../lib/bot/store';
import type { Customer, InMessage, Order, Outgoing } from '../lib/bot/types';

type Expect = { to: string; type: string; contains?: string[]; absent?: string[]; ids?: string[]; rows?: string[] };
type Step = {
  from?: string;
  send?: InMessage;
  ownerUpdate?: { code: string; status: string; amount: number | null };
  now?: string;
  expect: Expect[];
};
type Scenario = { name: string; template?: string; shop?: string; now: string; steps: Step[] };

// Run from the frontend directory, where npm scripts start.
const file = join(process.cwd(), '../backend/tests/Bot/scenarios.json');
const spec = JSON.parse(readFileSync(file, 'utf8')) as {
  scenarios: Scenario[];
  shops: Record<string, { settings: BotData['settings']; customers: Customer[]; orders: Order[]; seq: number }>;
};

const failures: string[] = [];
let steps = 0;

for (const sc of spec.scenarios) {
  const key = sc.template || 'laundry';
  const tpl = TEMPLATES[key];

  /*
   * The shop is usually the template's own, but a scenario may name another
   * — a shop that has not filled in its address yet, say, which the shared
   * fixture cannot be without breaking every other scenario that reads an
   * address off it.
   */
  const shop = spec.shops[sc.shop || key];
  const data: BotData = {
    settings: shop.settings,
    services: tpl.services.map((s) => ({ ...s, active: true })),
    customers: Object.fromEntries(shop.customers.map((c) => [c.phone, c])),
    orders: Object.fromEntries(shop.orders.map((o) => [o.code, o])),
    seq: shop.seq,
    threads: {},
  };
  const store = new MemoryStore(JSON.parse(JSON.stringify(data)) as BotData);

  sc.steps.forEach((st, i) => {
    steps++;
    const engine = new BotEngine(store, tpl, new Date(st.now || sc.now));
    const out: Outgoing[] = st.ownerUpdate
      ? engine.ownerUpdate(st.ownerUpdate.code, st.ownerUpdate.status, st.ownerUpdate.amount)
      : engine.handle(st.from as string, st.send as InMessage);

    const errs: string[] = [];
    if (out.length !== st.expect.length) errs.push(`expected ${st.expect.length} messages, got ${out.length}`);
    st.expect.forEach((ex, j) => {
      const got = out[j];
      if (!got) return;
      if (got.to !== ex.to) errs.push(`#${j} to ${got.to} != ${ex.to}`);
      if (got.message.type !== ex.type) errs.push(`#${j} type ${got.message.type} != ${ex.type}`);
      for (const c of ex.contains || []) {
        if (!got.message.text.includes(c)) errs.push(`#${j} missing ${JSON.stringify(c)}`);
      }
      /*
       * What must not be there. Some things are only wrong by their presence
       * — a shop with no address on file should send no pin at all, and
       * every assertion about what a message does say would pass while it
       * said "📍 " anyway.
       */
      for (const c of ex.absent || []) {
        if (got.message.text.includes(c)) errs.push(`#${j} should not contain ${JSON.stringify(c)}`);
      }
      const want = ex.ids || ex.rows;
      if (want) {
        const m = got.message as { buttons?: { id: string }[]; rows?: { id: string }[] };
        const have = (m.buttons || m.rows || []).map((b) => b.id);
        if (have.join('|') !== want.join('|')) errs.push(`#${j} ids ${JSON.stringify(have)}`);
      }
    });
    if (errs.length) failures.push(`FAIL ${sc.name} step ${i + 1}: ${errs.join('; ')}`);
  });
}

for (const f of failures) console.error(f);
console.log(`${steps - failures.length}/${steps} steps passed`);
process.exit(failures.length ? 1 : 0);
