<?php

namespace App\Bot;

use App\Models\BotCustomer;
use App\Models\BotOrder;
use App\Models\BotService;
use App\Models\Business;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** The bot's data for one business, in PostgreSQL. */
class EloquentStore implements BotStore
{
    private const DONE = ['delivered', 'collected', 'completed', 'cancelled'];

    private ?array $settings = null;

    public function __construct(public Business $business) {}

    public static function defaults(Business $b): array
    {
        $offset = (new DateTimeZone($b->timezone ?: 'Asia/Kolkata'))->getOffset(new DateTimeImmutable('now')) / 60;
        $ownerPhone = $b->owner?->phone ? Engine::normalizePhone($b->owner->phone) : null;
        $hours = $b->opens_at && $b->closes_at
            ? self::hour($b->opens_at).' to '.self::hour($b->closes_at)
            : '9 am to 8 pm';

        return [
            'address' => $b->city ?: '',
            'mapsUrl' => '',
            'hours' => $hours,
            'upiId' => '',
            'reviewUrl' => '',
            'ownerPhones' => $ownerPhone ? [$ownerPhone] : [],
            'riderPhones' => [],
            'pickupSlots' => ['09:00-11:00', '13:00-15:00', '17:00-19:00'],
            'closedDays' => [0],
            'utcOffsetMinutes' => (int) $offset,
            'pickupEnabled' => true,
            'storeEnabled' => true,
        ];
    }

    private static function hour(string $time): string
    {
        [$h, $m] = array_map('intval', explode(':', $time));
        $p = $h >= 12 ? 'pm' : 'am';
        $hh = $h % 12 === 0 ? 12 : $h % 12;

        return $hh.($m ? ':'.str_pad((string) $m, 2, '0', STR_PAD_LEFT) : '')." {$p}";
    }

    public static function iso($dt): ?string
    {
        return $dt ? Carbon::parse($dt)->utc()->format('Y-m-d\TH:i:s.v\Z') : null;
    }

    public function getSettings(): array
    {
        return $this->settings ??= array_merge(
            self::defaults($this->business),
            $this->business->bot_settings ?? [],
            ['name' => $this->business->name, 'template' => $this->business->bot_template ?: 'laundry'],
        );
    }

    /** Creates the template's starter price list the first time a business uses the bot. */
    public function ensureServices(): void
    {
        if ($this->business->botServices()->exists()) {
            return;
        }
        foreach (Templates::get($this->business->bot_template ?: 'laundry')['services'] as $i => $s) {
            BotService::create([
                'business_id' => $this->business->id, 'code' => $s['code'], 'name' => $s['name'], 'unit' => $s['unit'],
                'price' => $s['price'], 'description' => $s['description'] ?? null, 'synonyms' => $s['synonyms'] ?? [],
                'active' => true, 'sort' => $i,
            ]);
        }
    }

    public function listServices(): array
    {
        $this->ensureServices();

        return $this->business->botServices()->get()->map(fn (BotService $s) => [
            'code' => $s->code, 'name' => $s->name, 'unit' => $s->unit, 'price' => $s->price + 0,
            'description' => $s->description, 'synonyms' => $s->synonyms ?? [], 'active' => $s->active,
        ])->all();
    }

    public function saveService(array $s): void
    {
        BotService::updateOrCreate(
            ['business_id' => $this->business->id, 'code' => $s['code']],
            [
                'name' => $s['name'], 'unit' => $s['unit'], 'price' => $s['price'], 'description' => $s['description'] ?? null,
                'synonyms' => $s['synonyms'] ?? [], 'active' => $s['active'] ?? true,
            ],
        );
    }

    public function getCustomer(string $phone): ?array
    {
        $c = BotCustomer::where('business_id', $this->business->id)->where('phone', $phone)->first();

        return $c ? [
            'phone' => $c->phone, 'name' => $c->name, 'address' => $c->address, 'lat' => $c->lat, 'lng' => $c->lng,
            'state' => $c->state, 'ctx' => $c->ctx ?? [], 'lastOrderCode' => $c->last_order_code,
            'createdAt' => self::iso($c->created_at), 'lastInboundAt' => self::iso($c->last_inbound_at),
        ] : null;
    }

    public function saveCustomer(array $c): void
    {
        BotCustomer::updateOrCreate(
            ['business_id' => $this->business->id, 'phone' => $c['phone']],
            [
                'name' => $c['name'], 'address' => $c['address'], 'lat' => $c['lat'] ?? null, 'lng' => $c['lng'] ?? null,
                'state' => $c['state'], 'ctx' => (object) ($c['ctx'] ?? []), 'last_order_code' => $c['lastOrderCode'],
                'last_inbound_at' => $c['lastInboundAt'] ? Carbon::parse($c['lastInboundAt']) : null,
            ],
        );
    }

    public static function orderToArray(BotOrder $o): array
    {
        return [
            'code' => $o->code, 'phone' => $o->phone, 'customerName' => $o->customer_name, 'serviceCode' => $o->service_code,
            'serviceName' => $o->service_name, 'unit' => $o->unit, 'unitPrice' => $o->unit_price + 0, 'fulfilment' => $o->fulfilment,
            'address' => $o->address, 'slotLabel' => $o->slot_label, 'status' => $o->status,
            'amount' => $o->amount === null ? null : (int) round($o->amount),
            'createdAt' => self::iso($o->created_at), 'updatedAt' => self::iso($o->updated_at),
            'history' => $o->events->map(fn ($e) => ['status' => $e->status, 'at' => self::iso($e->created_at), 'by' => $e->by])->all(),
        ] + ($o->items ? ['items' => $o->items] : []);
    }

    public function getOrder(string $code): ?array
    {
        $o = BotOrder::with('events')->where('business_id', $this->business->id)->where('code', $code)->first();

        return $o ? self::orderToArray($o) : null;
    }

    public function saveOrder(array $o): void
    {
        DB::transaction(function () use ($o) {
            $model = BotOrder::firstOrNew(['business_id' => $this->business->id, 'code' => $o['code']]);
            $model->timestamps = false;
            $model->fill([
                'bot_customer_id' => BotCustomer::where('business_id', $this->business->id)->where('phone', $o['phone'])->value('id'),
                'phone' => $o['phone'], 'customer_name' => $o['customerName'], 'service_code' => $o['serviceCode'],
                'service_name' => $o['serviceName'], 'unit' => $o['unit'], 'unit_price' => $o['unitPrice'], 'fulfilment' => $o['fulfilment'],
                'address' => $o['address'], 'slot_label' => $o['slotLabel'], 'status' => $o['status'], 'amount' => $o['amount'],
                'items' => $o['items'] ?? null,
                'created_at' => Carbon::parse($o['createdAt']), 'updated_at' => Carbon::parse($o['updatedAt']),
            ])->save();

            $have = $model->events()->count();
            foreach (array_slice($o['history'], $have) as $h) {
                $model->events()->create(['status' => $h['status'], 'by' => $h['by'], 'created_at' => Carbon::parse($h['at'])]);
            }
        });
    }

    public function listOrders(?string $phone = null, bool $activeOnly = false): array
    {
        return BotOrder::with('events')
            ->where('business_id', $this->business->id)
            ->when($phone, fn ($q) => $q->where('phone', $phone))
            ->when($activeOnly, fn ($q) => $q->whereNotIn('status', self::DONE))
            ->orderByDesc('created_at')->orderByDesc('code')
            ->limit(200)
            ->get()->map(fn ($o) => self::orderToArray($o))->all();
    }

    public function nextOrderNumber(): int
    {
        return DB::transaction(function () {
            $b = Business::whereKey($this->business->id)->lockForUpdate()->first();
            $b->order_seq = $b->order_seq + 1;
            $b->save();

            return $b->order_seq;
        });
    }
}
