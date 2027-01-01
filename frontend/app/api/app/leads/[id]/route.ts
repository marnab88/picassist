import { NextResponse } from 'next/server';
import { actor, bizGuard } from '@/lib/live/bizauth';
import { addEvent, cleanLeadPatch, loadCrm, saveCrm, setStage } from '@/lib/live/crm';
import { withTenantLock } from '@/lib/live/lock';
import { bfail } from '@/lib/live/appapi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const c = await bizGuard(req, ['admin', 'receptionist']);
  if (c instanceof NextResponse) return c;
  const { id } = await params;
  const patch = cleanLeadPatch((await req.json().catch(() => ({}))) as Record<string, unknown>);
  const who = actor(c);
  try {
    const lead = await withTenantLock(c.tenant.id, async () => {
      const crm = await loadCrm(c.tenant.id);
      const l = crm.leads[id];
      if (!l) throw Object.assign(new Error('Lead not found'), { status: 404 });
      if (patch.stage && patch.stage !== l.stage) {
        if (patch.stage === 'lost' && !patch.lostReason && !l.lostReason) throw Object.assign(new Error('Pick a reason for marking it lost'), { status: 422 });
        setStage(l, patch.stage, who, { force: true, note: patch.lostReason });
      }
      if (patch.lostReason !== undefined) l.lostReason = patch.lostReason;
      if (patch.name !== undefined) { l.name = patch.name; const ct = crm.contacts[l.phone]; if (ct && patch.name) ct.name = patch.name; }
      if (patch.interest !== undefined) l.interest = patch.interest;
      if (patch.value !== undefined) l.value = patch.value;
      if (patch.owner !== undefined && patch.owner !== l.owner) { addEvent(l, who, 'owner', { from: l.owner || 'none', to: patch.owner || 'none' }); l.owner = patch.owner; }
      if (patch.nextAction !== undefined) { l.nextAction = patch.nextAction; addEvent(l, who, 'follow_up', { note: patch.nextAction ? `${patch.nextAction.text} · ${patch.nextAction.at}` : 'cleared' }); }
      if (patch.note) addEvent(l, who, 'note', { note: patch.note });
      if (patch.source) l.source = patch.source;
      l.updatedAt = new Date().toISOString();
      await saveCrm(c.tenant.id, crm);
      return l;
    });
    return NextResponse.json({ lead });
  } catch (e) { return bfail(e); }
}
