/**
 * Appointment bot for clinics, coaching institutes, real estate and other slot-based businesses.
 * Guided, rule-based conversation: qualification questions, service, optional staff, day, live free times from the
 * booking engine, a short hold, then confirmation. Customers can also see, reschedule or cancel their appointments,
 * ask for timings and fees, or ask for a person. It never invents times: every offer comes from findSlots, and a
 * booking is announced only after the booking engine accepted it.
 */
import type { InMessage, OutMessage, Outgoing, ListRow, Button } from '../bot/types';
import {
  BookingError, cancelAppt, confirmHold, eligibleStaff, findSlots, fmtDay, fmtTime, fmtWhen, localParts, openDays,
  placeHold, releaseHolds, upcomingFor, addDays, hmToMin, type Appt, type BookData,
} from './booking';
import { addEvent, setStage, type Contact, type CrmData, type Lead } from './crm';
import type { Preset } from './presets';

export type ApptCtx = {
  preset: Preset; book: BookData; crm: CrmData; contact: Contact; lead: Lead; now: number;
  shopName: string; address: string; mapsUrl: string; ownerPhones: string[];
};
export type ApptResult = {
  replies: OutMessage[]; notify: Outgoing[]; handoff: string | null;
  events: { type: 'booked' | 'rescheduled' | 'cancelled'; appt: Appt }[];
};

const GREET = /^(hi+|hello+|hey+|hii+|namaste|namaskar|good (morning|afternoon|evening)|menu|start|start over|restart|main menu|home)\b/i;
const HUMAN = /\b(talk|speak|connect|chat)\b.*\b(human|person|staff|team|someone|doctor|counsellor|advisor|agent|receptionist)\b|^(staff|human|agent|team|receptionist|call me|call back please)$/i;
const INFO = /\b(timing|timings|hours|open|close|closing|fees?|price|prices|charges?|cost|rates?|address|location|where|directions?|map)\b/i;
const MY = /\b(my (appointment|booking|visit|session)s?|reschedule|change (the )?(time|date|slot)|postpone|prepone|cancel (my )?(appointment|booking|visit|session))\b/i;
const BOOK = /\b(book|booking|appointment|appoint|slot|visit|session|demo|counsel+ing|consult|schedule|site visit)\b/i;
const YES = /^(yes|y|yeah|yep|ok|okay|confirm|confirmed|haan|ha|han|sure|done|book it|correct)\b/i;
const NO = /^(no|n|nope|nahi|na|cancel|stop it)\b/i;

const cut = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const an = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`);

export class ApptBot {
  private r: ApptResult = { replies: [], notify: [], handoff: null, events: [] };
  constructor(private c: ApptCtx) {}

  private get flow() { return (this.c.contact.flow ||= { state: 'idle', data: {} }); }
  private set(state: string, data: Record<string, string> = this.flow.data) { this.c.contact.flow = { state, data }; }
  private get off() { return this.c.book.settings.utcOffsetMinutes; }
  private get today() { return localParts(this.c.now, this.off).date; }
  private get word() { return this.c.preset.word; }
  private say(m: OutMessage) { this.r.replies.push(m); }
  private text(t: string) { this.say({ type: 'text', text: t }); }
  private list(text: string, button: string, rows: ListRow[], footer?: string) {
    this.flow.data._opts = JSON.stringify(rows.map((x) => [x.id, x.title]));
    this.say({ type: 'list', text, button, rows: rows.slice(0, 10), footer });
  }
  private buttons(text: string, buttons: Button[], footer?: string) {
    this.flow.data._opts = JSON.stringify(buttons.map((x) => [x.id, x.title]));
    this.say({ type: 'buttons', text, buttons: buttons.slice(0, 3), footer });
  }
  private notifyOwners(text: string) { for (const p of this.c.ownerPhones) if (p && p !== this.c.contact.phone) this.r.notify.push({ to: p, message: { type: 'text', text } }); }
  private who() { const ct = this.c.contact; return `${ct.name || 'Customer'} (+${ct.phone})`; }

  /** Free text → one of the options last shown, by number or words. */
  private pick(text: string): string | null {
    let opts: [string, string][] = [];
    try { opts = JSON.parse(this.flow.data._opts || '[]'); } catch { /* none */ }
    const t = text.trim().toLowerCase();
    const n = Number(t.replace(/[^\d]/g, ''));
    if (/^\d{1,2}$/.test(t) && n >= 1 && n <= opts.length) return opts[n - 1][0];
    const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const hit = opts.find(([, title]) => norm(title) === norm(t)) || (t.length >= 4 ? opts.find(([, title]) => norm(title).includes(norm(t))) : undefined);
    return hit ? hit[0] : null;
  }

  handle(input: InMessage): ApptResult {
    const txt = input.type === 'text' ? input.text.trim() : input.type === 'button' ? (input.title || '') : '';
    let id = input.type === 'button' ? input.id : null;
    const st = this.flow.state;

    if (input.type === 'text' && this.c.preset.urgent && this.c.preset.urgent.words.test(txt)) {
      this.text(this.c.preset.urgent.reply);
      this.r.handoff = `Urgent message: "${cut(txt, 80)}"`;
      this.notifyOwners(`🚨 URGENT from ${this.who()}:\n"${cut(txt, 200)}"\nPlease call them now. The bot has paused this chat.`);
      return this.r;
    }
    if (input.type === 'text') {
      if (HUMAN.test(txt)) return this.handoff('Customer asked for a person');
      if (GREET.test(txt) && !['ask_name', 'q'].includes(st.split(':')[0])) { this.reset(); this.menu(); return this.r; }
      if (!id) id = this.pick(txt);
    }
    if (id === 'menu:team') return this.handoff('Customer asked for a person');
    if (id === 'menu:book') { this.startBooking(); return this.r; }
    if (id === 'menu:my') { this.myAppointments(); return this.r; }
    if (id === 'menu:info') { this.info(); return this.r; }
    if (id === 'menu:home') { this.reset(); this.menu(); return this.r; }

    switch (st.split(':')[0]) {
      case 'ask_name': return this.gotName(txt), this.r;
      case 'q': return this.gotAnswer(Number(st.split(':')[1]), id, txt), this.r;
      case 'svc': return this.gotService(id, txt), this.r;
      case 'staff': return this.gotStaff(id), this.r;
      case 'day': return this.gotDay(id, txt), this.r;
      case 'slot': return this.gotSlot(id, txt), this.r;
      case 'confirm': return this.gotConfirm(id, txt), this.r;
      case 'my': return this.gotMy(id), this.r;
      case 'act': return this.gotAction(id), this.r;
      case 'cancel': return this.gotCancel(id, txt), this.r;
    }
    // idle: understand plain requests
    if (input.type === 'location') { this.text('Thanks! 📍'); this.menu(); return this.r; }
    if (MY.test(txt)) this.myAppointments();
    else if (INFO.test(txt)) this.info();
    else if (BOOK.test(txt)) this.startBooking();
    else if (/\b(thanks?|thank you|thx|dhanyavad|shukriya|ok|okay)\b/i.test(txt)) this.text('You’re welcome! 😊 Reply *Hi* anytime.');
    else this.menu(txt.length > 0 && !GREET.test(txt));
    return this.r;
  }

  private reset() { releaseHolds(this.c.book, this.c.contact.phone); this.set('idle', {}); }

  private handoff(reason: string): ApptResult {
    this.reset();
    this.r.handoff = reason;
    this.text('👩‍💼 I’ve asked our team to reply to you here. They usually respond quickly during working hours.');
    return this.r;
  }

  private menu(didntGet = false) {
    const name = this.c.contact.name ? ` ${this.c.contact.name.split(' ')[0]}` : '';
    const mine = upcomingFor(this.c.book, this.c.contact.phone, this.c.now);
    const head = didntGet ? 'Sorry, I didn’t quite get that. Here’s what I can do:' : `👋 Hi${name}! Welcome to *${this.c.shopName}*.\nI’m the automated assistant. ${this.c.preset.intro}`;
    this.set('idle', {});
    this.list(head, 'Choose', [
      { id: 'menu:book', title: cut(`📅 Book ${an(this.word)}`, 24), description: 'See free times and book' },
      { id: 'menu:my', title: cut(`🗓️ My ${this.word}s`, 24), description: mine.length ? `${mine.length} upcoming · reschedule or cancel` : 'Reschedule or cancel' },
      { id: 'menu:info', title: '💬 Timings, fees & address', description: 'Opening hours and prices' },
      { id: 'menu:team', title: '👩‍💼 Talk to our team', description: 'A person replies here' },
    ], 'Type STOP anytime to stop reminders');
  }

  /* ---------- booking ---------- */

  private startBooking() {
    releaseHolds(this.c.book, this.c.contact.phone);
    this.set('idle', { mode: 'new' });
    if (!this.c.contact.name) { this.set('ask_name'); this.text('Sure! First, may I have your name?'); return; }
    this.nextQuestion(0);
  }

  private gotName(txt: string) {
    const name = txt.replace(/^(my name is|i am|i'm|mera naam|this is)\s+/i, '').replace(/[^\p{L}\s.'-]/gu, '').trim().slice(0, 40);
    if (name.length < 2 || BOOK.test(name)) { this.text('Please type your name, for example *Priya Das*.'); return; }
    this.c.contact.name = name.split(/\s+/).map(cap).join(' ');
    this.c.lead.name = this.c.contact.name;
    setStage(this.c.lead, 'engaged', 'bot');
    this.text(`Thanks, ${this.c.contact.name.split(' ')[0]}! 😊`);
    this.nextQuestion(0);
  }

  private nextQuestion(i: number) {
    const qs = this.c.preset.questions;
    if (i >= qs.length) { this.askService(); return; }
    const q = qs[i];
    if (this.c.lead.answers[q.key]) { this.nextQuestion(i + 1); return; }
    this.set(`q:${i}`);
    if (q.options) {
      const rows = q.options.map((o, k) => ({ id: `qa:${k}`, title: cut(o, 24) }));
      if (q.optional) rows.push({ id: 'qa:skip', title: 'Skip' });
      if (rows.length <= 3) this.buttons(q.prompt, rows.map((x) => ({ id: x.id, title: cut(x.title, 20) })));
      else this.list(q.prompt, 'Choose', rows);
    } else this.text(q.prompt);
  }

  private gotAnswer(i: number, id: string | null, txt: string) {
    const q = this.c.preset.questions[i];
    if (!q) { this.askService(); return; }
    let ans = '';
    if (id?.startsWith('qa:')) ans = id === 'qa:skip' ? '—' : q.options?.[Number(id.slice(3))] || '';
    else if (!q.options) ans = txt.slice(0, 80);
    else if (txt) ans = txt.slice(0, 80); // free text for a choice question is kept as typed
    if (!ans) { this.nextQuestion(i); return; }
    this.c.lead.answers[q.key] = ans;
    addEvent(this.c.lead, 'bot', 'answer', { note: `${q.key}: ${ans}` });
    if (!this.c.lead.interest && ans !== '—' && i === 0) this.c.lead.interest = ans;
    setStage(this.c.lead, 'engaged', 'bot');
    this.nextQuestion(i + 1);
  }

  private askService() {
    const svcs = this.c.book.services.filter((s) => s.active && eligibleStaff(this.c.book, s.code).length);
    if (!svcs.length) { this.text('Online booking isn’t set up yet.'); this.handoff('No bookable services'); return; }
    if (svcs.length === 1) { this.chooseService(svcs[0].code); return; }
    this.set('svc');
    this.list(`What would you like to book?`, 'Services', svcs.map((s) => ({
      id: `svc:${s.code}`, title: cut(s.name, 24), description: cut(`${s.priceNote || (s.price ? `₹${s.price}` : 'Free')} · ${s.duration} min${s.description ? ` · ${s.description}` : ''}`, 72),
    })));
  }

  private gotService(id: string | null, txt: string) {
    const code = id?.startsWith('svc:') ? id.slice(4) : this.c.book.services.find((s) => s.active && s.name.toLowerCase().includes(txt.toLowerCase()) && txt.length > 2)?.code;
    if (!code) { this.askService(); return; }
    this.chooseService(code);
  }

  private chooseService(code: string) {
    const svc = this.c.book.services.find((s) => s.code === code)!;
    this.flow.data.svc = code;
    this.c.lead.interest = this.c.lead.interest && this.c.preset.questions.length ? `${this.c.lead.interest} · ${svc.name}` : svc.name;
    setStage(this.c.lead, 'qualified', 'bot');
    const staff = eligibleStaff(this.c.book, code);
    if (this.c.preset.askStaff && staff.length > 1 && this.flow.data.mode !== 'reschedule') {
      this.set('staff');
      this.list(`Which ${this.c.preset.staffWord} would you prefer?`, cap(this.c.preset.staffWord), [
        { id: 'st:any', title: cut(`Any available`, 24), description: 'Earliest free time' },
        ...staff.map((s) => ({ id: `st:${s.id}`, title: cut(s.name, 24), description: cut(s.title, 72) })),
      ]);
      return;
    }
    this.flow.data.staff = this.flow.data.staff || 'any';
    this.askDay();
  }

  private gotStaff(id: string | null) {
    if (!id?.startsWith('st:')) { this.chooseService(this.flow.data.svc); return; }
    this.flow.data.staff = id.slice(3);
    this.askDay();
  }

  private staffFilter() { return this.flow.data.staff && this.flow.data.staff !== 'any' ? this.flow.data.staff : null; }

  private askDay(prefix = '') {
    const days = openDays(this.c.book, this.flow.data.svc, this.c.now, this.staffFilter(), 8);
    if (!days.length) {
      this.set('idle', {});
      this.text(`${prefix}Sorry, there are no free times in the next ${this.c.book.settings.horizonDays} days.`);
      this.handoff('No free slots');
      return;
    }
    this.set('day');
    this.list(`${prefix}Which day suits you?`, 'Pick a day', days.map((d) => {
      const n = findSlots(this.c.book, { serviceCode: this.flow.data.svc, staffId: this.staffFilter(), date: d, now: this.c.now, limit: 50, perDay: 50, ignore: { apptId: this.flow.data.appt, phone: this.c.contact.phone } }).length;
      return { id: `day:${d}`, title: fmtDay(d, this.today), description: `${n} time${n === 1 ? '' : 's'} free` };
    }));
  }

  private parseDay(txt: string): string | null {
    const t = txt.toLowerCase();
    if (/\b(today|aaj)\b/.test(t)) return this.today;
    if (/\b(day after tomorrow|parso)\b/.test(t)) return addDays(this.today, 2);
    if (/\b(tomorrow|tmrw|tomorow|kal)\b/.test(t)) return addDays(this.today, 1);
    const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const wd = days.findIndex((d) => new RegExp(`\\b${d}`).test(t));
    if (wd >= 0) { for (let i = 0; i < 7; i++) { const d = addDays(this.today, i); if (new Date(`${d}T00:00:00Z`).getUTCDay() === wd) return d; } }
    const m = t.match(/\b(\d{1,2})[/\-. ](\d{1,2})\b/) || t.match(/\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/);
    if (m) {
      const mon = isNaN(Number(m[2])) ? ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2]) + 1 : Number(m[2]);
      const y = Number(this.today.slice(0, 4));
      for (const yy of [y, y + 1]) { const d = `${yy}-${String(mon).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`; if (!isNaN(Date.parse(d)) && d >= this.today) return d; }
    }
    return null;
  }

  private gotDay(id: string | null, txt: string) {
    const date = id?.startsWith('day:') ? id.slice(4) : this.parseDay(txt);
    if (!date) { this.askDay('Please pick a day from the list. '); return; }
    this.flow.data.date = date;
    this.askSlot();
  }

  private askSlot(prefix = '') {
    const slots = findSlots(this.c.book, { serviceCode: this.flow.data.svc, staffId: this.staffFilter(), date: this.flow.data.date, now: this.c.now, limit: 9, perDay: 9, ignore: { apptId: this.flow.data.appt, phone: this.c.contact.phone } });
    if (!slots.length) { this.askDay(`${prefix}Sorry, ${fmtDay(this.flow.data.date, this.today)} is full. `); return; }
    this.set('slot');
    const showStaff = !this.staffFilter() && new Set(slots.map((s) => s.staffId)).size > 1;
    this.list(`${prefix}Free times on *${fmtDay(this.flow.data.date, this.today)}* (${this.tzNote()}):`, 'Pick a time', [
      ...slots.map((s) => ({ id: `slot:${s.start}:${s.staffId}`, title: fmtTime(s.start, this.off), description: showStaff || this.c.preset.askStaff ? s.staffName : undefined })),
      { id: 'slot:other', title: '📅 Another day' },
    ]);
  }

  private tzNote() { return this.off === 330 ? 'IST' : 'local time'; }

  private gotSlot(id: string | null, txt: string) {
    if (id === 'slot:other') { this.askDay(); return; }
    let start = 0, staffId = '';
    if (id?.startsWith('slot:')) { const [, s, st] = id.split(':'); start = Number(s); staffId = st; }
    else {
      // typed time, e.g. "10:30" or "5 pm"
      const m = txt.toLowerCase().match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
      if (m) {
        let h = Number(m[1]); const mi = Number(m[2] || 0);
        if (m[3] === 'pm' && h < 12) h += 12; if (m[3] === 'am' && h === 12) h = 0;
        const want = hmToMin(`${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`);
        const hit = findSlots(this.c.book, { serviceCode: this.flow.data.svc, staffId: this.staffFilter(), date: this.flow.data.date, now: this.c.now, limit: 200, perDay: 200, ignore: { apptId: this.flow.data.appt, phone: this.c.contact.phone } })
          .find((s) => localParts(s.start, this.off).min === want);
        if (hit) { start = hit.start; staffId = hit.staffId; }
      }
    }
    if (!start) { this.askSlot('Please pick one of these times. '); return; }
    try {
      const h = placeHold(this.c.book, this.c.contact.phone, { serviceCode: this.flow.data.svc, staffId, start }, this.c.now, this.flow.data.appt || undefined);
      this.flow.data.hold = h.id;
      setStage(this.c.lead, 'booking', 'bot');
      const svc = this.c.book.services.find((s) => s.code === this.flow.data.svc)!;
      const staff = this.c.book.staff.find((s) => s.id === staffId)!;
      this.set('confirm');
      const verb = this.flow.data.mode === 'reschedule' ? `Move *${this.flow.data.appt}* to` : 'Please confirm:';
      this.buttons(
        `${verb}\n${this.c.preset.emoji} *${svc.name}*${this.c.preset.askStaff || eligibleStaff(this.c.book, svc.code).length > 1 ? ` with *${staff.name}*` : ''}\n🗓️ *${fmtWhen(start, this.off, this.c.now)}*${svc.price ? `\n💰 ₹${svc.price}${svc.priceNote ? ` (${svc.priceNote})` : ''}` : ''}\n\nI’m holding this time for ${this.c.book.settings.holdMinutes} minutes.`,
        [{ id: 'c:yes', title: '✅ Confirm' }, { id: 'c:change', title: '🔁 Change time' }, { id: 'c:no', title: '✖️ Cancel' }],
      );
    } catch (e) {
      this.askSlot(e instanceof BookingError ? `${e.message} ` : 'That time is not available. ');
    }
  }

  private gotConfirm(id: string | null, txt: string) {
    const choice = id || (YES.test(txt) ? 'c:yes' : NO.test(txt) ? 'c:no' : /change|another|other|different/i.test(txt) ? 'c:change' : null);
    if (choice === 'c:change') { releaseHolds(this.c.book, this.c.contact.phone); this.askSlot(); return; }
    if (choice === 'c:no') { this.reset(); this.text('No problem, nothing was booked. Reply *Hi* whenever you’re ready.'); return; }
    if (choice !== 'c:yes') { this.buttons('Shall I confirm this time?', [{ id: 'c:yes', title: '✅ Confirm' }, { id: 'c:change', title: '🔁 Change time' }, { id: 'c:no', title: '✖️ Cancel' }]); return; }
    const ct = this.c.contact, rescheduling = this.flow.data.mode === 'reschedule';
    try {
      const a = confirmHold(this.c.book, this.flow.data.hold, { phone: ct.phone, name: ct.name || 'Customer', source: ct.source, leadId: this.c.lead.id, by: 'customer' }, this.c.now);
      if (!this.c.lead.apptIds.includes(a.id)) this.c.lead.apptIds.push(a.id);
      this.c.lead.value = this.c.lead.value || a.price;
      setStage(this.c.lead, 'booked', 'bot', { force: true, note: a.id });
      this.r.events.push({ type: rescheduling ? 'rescheduled' : 'booked', appt: a });
      const when = fmtWhen(Date.parse(a.start), this.off, this.c.now);
      const where = this.c.address ? `\n📍 ${this.c.address}${this.c.mapsUrl ? `\n${this.c.mapsUrl}` : ''}` : '';
      this.text(rescheduling
        ? `🔁 *Rescheduled!* ${a.id} is now on *${when}* with ${a.staffName}.\nI’ll remind you before it.`
        : `✅ *Your ${this.word} is confirmed!*\nBooking ID: *${a.id}*\n${this.c.preset.emoji} ${a.serviceName} · ${a.staffName}\n🗓️ ${when} (${this.tzNote()})${where}\n\nI’ll send you a reminder. Reply *Hi* anytime to reschedule or cancel.`);
      this.notifyOwners(`${rescheduling ? '🔁 Rescheduled' : '📅 New booking'} ${a.id}\n${this.who()}\n${a.serviceName} · ${a.staffName}\n🗓️ ${when}`);
      this.set('idle', {});
    } catch (e) {
      releaseHolds(this.c.book, ct.phone);
      this.askSlot(e instanceof BookingError ? `${e.message} ` : 'Sorry, something went wrong. ');
    }
  }

  /* ---------- my appointments ---------- */

  private myAppointments() {
    releaseHolds(this.c.book, this.c.contact.phone);
    const mine = upcomingFor(this.c.book, this.c.contact.phone, this.c.now);
    if (!mine.length) {
      this.set('idle', {});
      this.buttons(`You have no upcoming ${this.word}s.`, [{ id: 'menu:book', title: cut(`📅 Book ${an(this.word)}`, 20) }, { id: 'menu:home', title: '🏠 Main menu' }]);
      return;
    }
    if (mine.length === 1) { this.showAppt(mine[0]); return; }
    this.set('my', {});
    this.list(`Your upcoming ${this.word}s:`, 'Choose', mine.slice(0, 9).map((a) => ({ id: `ap:${a.id}`, title: cut(fmtWhen(Date.parse(a.start), this.off, this.c.now), 24), description: cut(`${a.id} · ${a.serviceName} · ${a.staffName}`, 72) })));
  }

  private gotMy(id: string | null) {
    const a = id?.startsWith('ap:') ? this.c.book.appts[id.slice(3)] : null;
    if (!a || a.phone !== this.c.contact.phone) { this.myAppointments(); return; }
    this.showAppt(a);
  }

  private showAppt(a: Appt) {
    this.set('act', { appt: a.id });
    this.buttons(`*${a.id}*\n${this.c.preset.emoji} ${a.serviceName} · ${a.staffName}\n🗓️ ${fmtWhen(Date.parse(a.start), this.off, this.c.now)}\n\nWhat would you like to do?`,
      [{ id: 'act:res', title: '🔁 Reschedule' }, { id: 'act:can', title: '✖️ Cancel it' }, { id: 'menu:home', title: '🏠 Main menu' }]);
  }

  private gotAction(id: string | null) {
    const a = this.c.book.appts[this.flow.data.appt];
    if (!a || a.state !== 'confirmed') { this.myAppointments(); return; }
    if (id === 'act:res') {
      this.set('idle', { mode: 'reschedule', appt: a.id, svc: a.serviceCode, staff: this.c.preset.askStaff ? a.staffId : 'any' });
      this.askDay(`Let’s find a new time for ${a.id}. `);
      return;
    }
    if (id === 'act:can') {
      this.set('cancel', { appt: a.id });
      this.buttons(`Cancel *${a.id}* on ${fmtWhen(Date.parse(a.start), this.off, this.c.now)}?`, [{ id: 'cc:yes', title: '✖️ Yes, cancel' }, { id: 'cc:no', title: '↩️ Keep it' }]);
      return;
    }
    this.showAppt(a);
  }

  private gotCancel(id: string | null, txt: string) {
    const choice = id || (YES.test(txt) ? 'cc:yes' : NO.test(txt) ? 'cc:no' : null);
    const a = this.c.book.appts[this.flow.data.appt];
    if (!a) { this.myAppointments(); return; }
    if (choice !== 'cc:yes') { this.set('idle', {}); this.text(`Great, ${a.id} stays booked. See you then! 👍`); return; }
    try {
      cancelAppt(this.c.book, a.id, 'customer', this.c.now, { enforceCutoff: true });
      setStage(this.c.lead, 'qualified', 'bot', { force: true, note: `${a.id} cancelled by customer` });
      this.r.events.push({ type: 'cancelled', appt: a });
      this.set('idle', {});
      this.buttons(`❌ *${a.id}* is cancelled. Would you like to book another time?`, [{ id: 'menu:book', title: '📅 Book again' }, { id: 'menu:home', title: '🏠 Main menu' }]);
      this.notifyOwners(`❌ Cancelled ${a.id}\n${this.who()}\n${a.serviceName} · ${fmtWhen(Date.parse(a.start), this.off, this.c.now)}`);
    } catch (e) {
      this.set('idle', {});
      this.text(e instanceof BookingError ? e.message : 'Sorry, I could not cancel it.');
      if (e instanceof BookingError && e.code === 'cutoff') this.handoff(`Late cancellation request for ${a.id}`);
    }
  }

  /* ---------- info ---------- */

  private info() {
    const b = this.c.book;
    const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const fmtR = (r: [string, string][]) => r.length ? r.map(([a, z]) => `${fmtTime(Date.UTC(2000, 0, 1, 0, hmToMin(a)) - this.off * 60000, this.off)}–${fmtTime(Date.UTC(2000, 0, 1, 0, hmToMin(z)) - this.off * 60000, this.off)}`).join(', ') : 'Closed';
    const groups: { days: number[]; text: string }[] = [];
    for (const i of [1, 2, 3, 4, 5, 6, 0]) {
      const t = fmtR(b.hours[String(i)] || []);
      const last = groups[groups.length - 1];
      if (last && last.text === t) last.days.push(i); else groups.push({ days: [i], text: t });
    }
    const hours = groups.map((g) => `${g.days.length > 1 ? `${DOW[g.days[0]]}–${DOW[g.days[g.days.length - 1]]}` : DOW[g.days[0]]}: ${g.text}`).join('\n');
    const fees = b.services.filter((s) => s.active).map((s) => `• ${s.name}: ${s.priceNote || (s.price ? `₹${s.price}` : 'Free')}`).join('\n');
    const where = this.c.address ? `\n\n📍 *Address*\n${this.c.address}${this.c.mapsUrl ? `\n${this.c.mapsUrl}` : ''}` : '';
    this.set('idle', {});
    this.buttons(`🕘 *Timings*\n${hours}\n\n💰 *Fees*\n${fees || 'Please ask our team.'}${where}`, [{ id: 'menu:book', title: cut(`📅 Book ${an(this.word)}`, 20) }, { id: 'menu:team', title: '👩‍💼 Talk to team' }]);
  }
}
