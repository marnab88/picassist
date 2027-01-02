/**
 * Channel-independent message and data types for the PicAssist WhatsApp bot.
 * The PHP engine in backend/app/Bot uses the same shapes (as arrays), so both pass the same scenario tests.
 */

export type Button = { id: string; title: string };
export type ListRow = { id: string; title: string; description?: string };

/** What the bot sends. Maps 1:1 to WhatsApp text, reply-button and list messages. */
export type OutMessage =
  | { type: 'text'; text: string }
  | { type: 'buttons'; text: string; buttons: Button[]; footer?: string }
  | { type: 'list'; text: string; button: string; rows: ListRow[]; footer?: string };

/** What the bot receives: typed text, a tapped button or list row, or a shared location. */
export type InMessage =
  | { type: 'text'; text: string }
  | { type: 'button'; id: string; title?: string }
  | { type: 'location'; lat: number; lng: number; address?: string; name?: string };

export type Outgoing = { to: string; message: OutMessage };

export type Fulfilment = 'store' | 'pickup';

export type Service = {
  code: string;
  name: string;
  unit: string;
  price: number;
  description?: string;
  synonyms?: string[];
  active?: boolean;
  /**
   * Whether this service is counted as individual garments.
   *
   * True for per-piece work ("three shirts to iron"), false for work sold by
   * weight — nobody itemises five kilos of washing, so the bot does not ask.
   * Absent means the shop never said, and the bot does not ask either.
   */
  itemised?: boolean;
  /** Garments this service is priced differently for, by garment code. */
  garmentPrices?: Record<string, number>;
};

/** A kind of clothing the shop handles: a shirt, a saree, a blanket. */
export type Garment = { code: string; name: string };

export type ShopSettings = {
  name: string;
  template: string; // template key, e.g. "laundry"
  address: string;
  mapsUrl?: string;
  hours: string; // e.g. "8 am to 9 pm, Monday to Saturday"
  upiId?: string;
  reviewUrl?: string;
  ownerPhones: string[]; // international format, digits only: 919876543210
  riderPhones: string[];
  /** The kinds of clothing this shop handles. Empty when the shop has no such list. */
  garments?: Garment[];
  pickupSlots: string[]; // "09:00-11:00"
  closedDays: number[]; // 0 = Sunday
  utcOffsetMinutes: number; // 330 for India
  pickupEnabled: boolean;
  storeEnabled: boolean;
};

export type Customer = {
  phone: string;
  name: string | null;
  address: string | null;
  lat?: number | null;
  lng?: number | null;
  state: string;
  ctx: Record<string, string>;
  lastOrderCode: string | null;
  createdAt: string;
  lastInboundAt: string | null;
};

export type OrderEvent = { status: string; at: string; by: string };

export type OrderItem = {
  code: string;
  name: string;
  unit: string;
  price: number;
  qty: number;
  /** The garment this line is for, when the service is counted in pieces. */
  garment?: string;
  garmentCode?: string;
};

export type Order = {
  code: string;
  phone: string;
  customerName: string;
  serviceCode: string;
  serviceName: string;
  unit: string;
  unitPrice: number;
  fulfilment: Fulfilment;
  address: string | null;
  slotLabel: string | null;
  status: string;
  amount: number | null;
  createdAt: string;
  updatedAt: string;
  history: OrderEvent[];
  items?: OrderItem[]; // cart orders (grocery, vegetables, laundry)
  /**
   * Dropped off at the shop, but to be delivered back.
   *
   * Bringing the clothes in and collecting them again are two separate
   * decisions, and a laundry's counter records them separately. Only
   * meaningful on a `store` order: a pickup is always delivered back.
   */
  deliver?: boolean;
};

export type FulfilmentInfo = { enabled: boolean; button: string; summary: string; label: string; ownerLine: string };

export type Template = {
  key: string;
  name: string;
  emoji: string;
  orderPrefix: string;
  itemsWord: string;
  orderWord: string; // "order" or "booking"
  intro: string;
  priceNote: string;
  bookButton: string;
  bookWords: string; // regular expression source
  cart: boolean; // several items with quantities (grocery, vegetables, laundry)
  /**
   * What to ask once a service is chosen, when the trade has garments to
   * name — "Which items are these?". Null for trades where the question
   * makes no sense: a haircut is not a kind of clothing.
   */
  garmentQuestion?: string | null;
  /** How the basket invites a first item. `{example}` is filled in from the shop's own services. */
  cartPrompt?: string;
  /** What to ask a customer dropping clothes off, about getting them back. Null where it makes no sense. */
  returnQuestion?: string | null;
  returnOptions?: Record<'deliver' | 'collect', { button: string; summary: string }>;
  /** The label on the basket's list, e.g. "See services". */
  cartButton?: string;
  fulfilment: Record<Fulfilment, FulfilmentInfo>;
  fulfilmentQuestion: string;
  slotFor: Fulfilment[]; // which ways of getting the service ask for a time slot
  slotQuestion: Record<Fulfilment, string>;
  addressPrompt: string;
  /** Asked when the address is where the clothes go back to, not where they are fetched from. */
  deliveryPrompt?: string;
  services: Service[];
  /**
   * The steps an order goes through, by route. Keyed by fulfilment, plus
   * `storeDeliver` for clothes brought in and delivered back.
   */
  pipelines: Record<string, string[]>;
  statusLabels: Record<string, string>;
  ownerActions: Record<string, string>;
  statusWords: Record<string, string>;
  billAt: string | null; // the step where the owner is asked for the final bill
  shortcut: string | null; // a later step offered as a second button (laundry: "Mark ready")
  amountOn: string[]; // customer updates that include the bill
  riderSteps: string[]; // steps the delivery boy / stylist may set
  riderNotices: Record<string, string>; // steps that send the delivery boy a task card
  staffLabel: string;
  customerUpdates: Record<string, string>;
};

/** Where the engine keeps its data. Memory/browser storage in the simulator, PostgreSQL in Laravel. */
export interface BotStore {
  getSettings(): ShopSettings;
  listServices(): Service[];
  saveService(s: Service): void;
  getCustomer(phone: string): Customer | null;
  saveCustomer(c: Customer): void;
  getOrder(code: string): Order | null;
  saveOrder(o: Order): void;
  listOrders(filter: { phone?: string; activeOnly?: boolean }): Order[]; // newest first
  nextOrderNumber(): number;
}
