/**
 * Appointment presets: businesses that book people into time slots with a staff member (clinic, coaching, real estate).
 * Each preset supplies sample services, staff, hours, the questions the bot asks, and its wording. Owners change all of
 * it later in the business app.
 */
import { DEFAULT_SETTINGS, type BookData, type WeekHours } from './booking';

export type Question = { key: string; prompt: string; options?: string[]; optional?: boolean };

export type Preset = {
  key: string; name: string; emoji: string; color: string;
  word: string;            // appointment | session | site visit
  staffWord: string;       // doctor | counsellor | advisor
  askStaff: boolean;
  intro: string;
  questions: Question[];   // asked before choosing the service
  urgent?: { words: RegExp; reply: string };
  book: () => BookData;
};

const week = (spec: Partial<Record<number, [string, string][]>>): WeekHours => {
  const h: WeekHours = {};
  for (let i = 0; i < 7; i++) h[String(i)] = spec[i] || [];
  return h;
};
const sixDays = (ranges: [string, string][], sat?: [string, string][]) => week({ 1: ranges, 2: ranges, 3: ranges, 4: ranges, 5: ranges, 6: sat || ranges });

export const PRESETS: Record<string, Preset> = {
  clinic: {
    key: 'clinic', name: 'Clinic', emoji: '🩺', color: '#0EA5E9', word: 'appointment', staffWord: 'doctor', askStaff: true,
    intro: 'I can book your appointment, show our timings and fees, or connect you to our staff.',
    questions: [],
    urgent: {
      words: /\b(chest pain|heart attack|can'?t breathe|breathing (problem|difficulty)|unconscious|fainted|heavy bleeding|bleeding a lot|accident|emergency|stroke|seizure|poison|suicid)/i,
      reply: '🚨 *If this is a medical emergency, call 108 now or go to the nearest hospital.*\nI have alerted our staff and someone will contact you. I can’t give medical advice here.',
    },
    book: () => ({
      services: [
        { code: 'CONSULT', name: 'General consultation', duration: 15, buffer: 5, price: 500, description: 'First visit or new problem', staffIds: [], active: true },
        { code: 'FOLLOWUP', name: 'Follow-up visit', duration: 10, buffer: 5, price: 300, description: 'Within 15 days of the last visit', staffIds: [], active: true },
        { code: 'CHILD', name: 'Child consultation', duration: 20, buffer: 5, price: 600, staffIds: ['dr-rao'], active: true },
        { code: 'DENTAL', name: 'Dental check-up', duration: 30, buffer: 10, price: 700, staffIds: ['dr-nayak'], active: true },
      ],
      staff: [
        { id: 'dr-rao', name: 'Dr. Anita Rao', phone: '', title: 'MBBS, MD (Paediatrics)', active: true, hours: sixDays([['10:00', '13:30'], ['17:00', '20:00']], [['10:00', '13:30']]), color: '#0EA5E9' },
        { id: 'dr-nayak', name: 'Dr. Suresh Nayak', phone: '', title: 'BDS, General practice', active: true, hours: sixDays([['09:30', '13:00'], ['16:00', '19:30']]), color: '#8B5CF6' },
      ],
      hours: sixDays([['09:30', '13:30'], ['16:00', '20:00']], [['09:30', '14:00']]),
      timeOff: [], holds: [], appts: {}, seq: 1040,
      settings: { ...DEFAULT_SETTINGS, slotStepMin: 15, leadTimeMin: 60, horizonDays: 14, cancelCutoffHours: 2 },
    }),
  },
  coaching: {
    key: 'coaching', name: 'Coaching institute', emoji: '🎓', color: '#F59E0B', word: 'session', staffWord: 'counsellor', askStaff: false,
    intro: 'I can book a free counselling session or demo class, share course details, or connect you to our team.',
    questions: [
      { key: 'course', prompt: 'Which course are you interested in?', options: ['Class 9–10', 'Class 11–12 Science', 'JEE / NEET', 'Spoken English', 'Other'] },
      { key: 'student', prompt: 'Who is the session for?', options: ['Myself', 'My son / daughter', 'Someone else'], optional: true },
    ],
    book: () => ({
      services: [
        { code: 'COUNSEL', name: 'Free counselling session', duration: 30, buffer: 10, price: 0, priceNote: 'Free', description: 'Course guidance and fees', staffIds: [], active: true },
        { code: 'DEMO', name: 'Demo class', duration: 60, buffer: 15, price: 0, priceNote: 'Free', description: 'Sit in a real class', staffIds: [], active: true },
        { code: 'ADMISSION', name: 'Admission meeting', duration: 30, buffer: 10, price: 0, priceNote: 'Free', description: 'Documents and enrolment', staffIds: ['c-mohanty'], active: true },
      ],
      staff: [
        { id: 'c-mohanty', name: 'Ms. Priya Mohanty', phone: '', title: 'Senior counsellor', active: true, hours: null, color: '#F59E0B' },
        { id: 'c-das', name: 'Mr. Rakesh Das', phone: '', title: 'Academic counsellor', active: true, hours: null, color: '#0E9F6E' },
      ],
      hours: week({ 1: [['10:00', '19:00']], 2: [['10:00', '19:00']], 3: [['10:00', '19:00']], 4: [['10:00', '19:00']], 5: [['10:00', '19:00']], 6: [['10:00', '19:00']], 0: [['10:00', '13:00']] }),
      timeOff: [], holds: [], appts: {}, seq: 1040,
      settings: { ...DEFAULT_SETTINGS, slotStepMin: 30, leadTimeMin: 120, horizonDays: 10, cancelCutoffHours: 2 },
    }),
  },
  realestate: {
    key: 'realestate', name: 'Real estate', emoji: '🏠', color: '#10B981', word: 'visit', staffWord: 'advisor', askStaff: false,
    intro: 'I can book a site visit or an office meeting with our property advisor, or connect you to our team.',
    questions: [
      { key: 'area', prompt: 'Which area or locality are you looking in? (type it)' },
      { key: 'type', prompt: 'What kind of property?', options: ['Flat / apartment', 'Independent house', 'Plot / land', 'Commercial'] },
      { key: 'budget', prompt: 'What is your budget range?', options: ['Under ₹30 lakh', '₹30–60 lakh', '₹60 lakh–1 crore', 'Above ₹1 crore', 'Prefer not to say'], optional: true },
      { key: 'purpose', prompt: 'Is this to buy or to rent?', options: ['Buy', 'Rent'] },
    ],
    book: () => ({
      services: [
        { code: 'SITEVISIT', name: 'Site visit', duration: 60, buffer: 30, price: 0, priceNote: 'Free', description: 'Advisor shows you matching properties', staffIds: [], active: true },
        { code: 'OFFICE', name: 'Office meeting', duration: 30, buffer: 10, price: 0, priceNote: 'Free', description: 'Discuss options and loans', staffIds: [], active: true },
        { code: 'CALLBACK', name: 'Phone call back', duration: 15, buffer: 5, price: 0, priceNote: 'Free', staffIds: [], active: true },
      ],
      staff: [
        { id: 'a-patra', name: 'Sanjay Patra', phone: '', title: 'Property advisor', active: true, hours: null, color: '#10B981' },
        { id: 'a-sahu', name: 'Neha Sahu', phone: '', title: 'Property advisor', active: true, hours: null, color: '#3B6BF5' },
      ],
      hours: week({ 0: [['10:00', '14:00']], 1: [['09:30', '19:00']], 2: [['09:30', '19:00']], 3: [['09:30', '19:00']], 4: [['09:30', '19:00']], 5: [['09:30', '19:00']], 6: [['09:30', '19:00']] }),
      timeOff: [], holds: [], appts: {}, seq: 1040,
      settings: { ...DEFAULT_SETTINGS, slotStepMin: 30, leadTimeMin: 120, horizonDays: 14, cancelCutoffHours: 3 },
    }),
  },
};

export const isAppointmentTemplate = (k: string) => Boolean(PRESETS[k]);

/** A blank booking setup for businesses that use the ordering bot but want a calendar too. */
export function emptyBook(): BookData {
  const h = sixDays([['10:00', '19:00']]);
  return { services: [], staff: [], hours: h, timeOff: [], holds: [], appts: {}, seq: 1040, settings: { ...DEFAULT_SETTINGS } };
}
