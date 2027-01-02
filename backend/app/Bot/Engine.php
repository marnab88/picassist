<?php

namespace App\Bot;

use DateTimeImmutable;

/**
 * PicAssist WhatsApp bot engine (PHP twin of frontend/lib/bot/engine.ts).
 *
 * Pure logic: given who sent what, it reads and writes the store and returns the messages to send,
 * as ['to' => phone, 'message' => [...]]. It knows nothing about WhatsApp's API.
 * Business rules (laundry, grocery, vegetables, salon, gym) come from the template JSON.
 * Keep it in step with engine.ts: both must pass tests/Bot/scenarios.json.
 */
class Engine
{
    private const FINAL = ['delivered', 'collected', 'completed', 'cancelled'];

    private const CANCELLABLE = ['placed', 'confirmed'];

    private const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    private const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    public const GREETING = '/^(hi+|hii+|hello+|hey+|helo|hlo|namaste|namaskar|start|menu|main menu|0|hai|hy)[.!\s]*$/iu';

    private const YES = '/^(yes|y|ok|okay|confirm|haan|ha|han|ji|haa|sure|done|book|correct)\b/iu';

    private const NO = '/^(no|n|nahi|nhi|cancel|stop|nope|mat)\b/iu';

    private const CHECKOUT = "/^(checkout|check out|done|bas|that'?s all|thats it|place order|order now|confirm|yes|ok|haan)\\b/iu";

    private array $s;

    private array $out = [];

    private int $nowTs;

    public function __construct(private BotStore $store, private array $tpl, DateTimeImmutable|string $now)
    {
        $this->s = $store->getSettings();
        $this->nowTs = (is_string($now) ? new DateTimeImmutable($now) : $now)->getTimestamp();
    }

    // ---------- small helpers ----------
    public static function normalizePhone(string $raw): string
    {
        $d = preg_replace('/\D/', '', $raw);

        return strlen($d) === 10 ? "91{$d}" : $d;
    }

    public static function displayPhone(string $p): string
    {
        return strlen($p) === 12 && str_starts_with($p, '91') ? '+91 '.substr($p, 2, 5).' '.substr($p, 7) : "+{$p}";
    }

    public static function isFinal(string $status): bool
    {
        return in_array($status, self::FINAL, true);
    }

    private static function cut(string $s, int $n): string
    {
        return mb_strlen($s) > $n ? mb_substr($s, 0, $n - 1).'…' : $s;
    }

    private static function btn(string $id, string $title): array
    {
        return ['id' => $id, 'title' => self::cut($title, 20)];
    }

    private static function row(string $id, string $title, ?string $description = null): array
    {
        return $description
            ? ['id' => $id, 'title' => self::cut($title, 24), 'description' => self::cut($description, 72)]
            : ['id' => $id, 'title' => self::cut($title, 24)];
    }

    /** ₹ with Indian digit grouping (1,23,456), rounded to whole rupees. */
    public static function rupees(int|float $n): string
    {
        $n = (int) round($n);
        $neg = $n < 0;
        $int = (string) abs($n);
        if (strlen($int) > 3) {
            $last = substr($int, -3);
            $rest = preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', substr($int, 0, -3));
            $int = "{$rest},{$last}";
        }

        return ($neg ? '-' : '').'₹'.$int;
    }

    public static function priceText(int|float $price, string $unit): string
    {
        if ((float) $price === 0.0) {
            return 'Free';
        }

        return $unit !== '' ? self::rupees($price)." per {$unit}" : self::rupees($price);
    }

    private static function firstName(?string $n): string
    {
        return $n ? explode(' ', $n)[0] : 'there';
    }

    private static function num(int|float $n): string
    {
        return (string) ($n == (int) $n ? (int) $n : $n);
    }

    private static function cap(string $w): string
    {
        return mb_strtoupper(mb_substr($w, 0, 1)).mb_substr($w, 1);
    }

    private function iso(?int $ts = null): string
    {
        return gmdate('Y-m-d\TH:i:s', $ts ?? $this->nowTs).'.000Z';
    }

    /** Statuses the owner can move an order to next (also used by the owner API). */
    public static function nextStatuses(array $tpl, array $o): array
    {
        $pipe = $tpl['pipelines'][$o['fulfilment']];
        $i = array_search($o['status'], $pipe, true);
        if ($i === false || $i === count($pipe) - 1) {
            return [];
        }
        $ahead = array_slice($pipe, $i + 1);
        $steps = [$ahead[0]];
        $sc = $tpl['shortcut'] ?? null;
        if ($sc && $ahead[0] !== $sc && in_array($sc, $ahead, true)) {
            $steps[] = $sc;
        }

        return $steps;
    }

    // ---------- time ----------
    private function localTs(int $ts): int
    {
        return $ts + (int) $this->s['utcOffsetMinutes'] * 60; // read with gmdate only
    }

    private function fmtTime(int $h, int $m, bool $withPeriod = true): string
    {
        $p = $h >= 12 ? 'pm' : 'am';
        $hh = $h % 12 === 0 ? 12 : $h % 12;

        return $hh.($m ? ':'.str_pad((string) $m, 2, '0', STR_PAD_LEFT) : '').($withPeriod ? " {$p}" : '');
    }

    private function fmtStamp(string $iso): string
    {
        $l = $this->localTs((new DateTimeImmutable($iso))->getTimestamp());

        return (int) gmdate('j', $l).' '.self::MONTHS[(int) gmdate('n', $l) - 1].', '.$this->fmtTime((int) gmdate('G', $l), (int) gmdate('i', $l));
    }

    private function fmtRange(string $a, string $b): string
    {
        [$ah, $am] = array_map('intval', explode(':', $a));
        [$bh, $bm] = array_map('intval', explode(':', $b));
        $samePeriod = ($ah >= 12) === ($bh >= 12);

        return $samePeriod
            ? $this->fmtTime($ah, $am, false).'–'.$this->fmtTime($bh, $bm)
            : $this->fmtTime($ah, $am).'–'.$this->fmtTime($bh, $bm);
    }

    /** Next time slots over the coming 4 days that start at least an hour from now. */
    public function slots(): array
    {
        $res = [];
        $nowLocal = $this->localTs($this->nowTs);
        $today = gmmktime(0, 0, 0, (int) gmdate('n', $nowLocal), (int) gmdate('j', $nowLocal), (int) gmdate('Y', $nowLocal));
        for ($d = 0; $d < 4 && count($res) < 6; $d++) {
            $day = $today + $d * 86400;
            $dow = (int) gmdate('w', $day);
            if (in_array($dow, $this->s['closedDays'] ?? [], true)) {
                continue;
            }
            foreach ($this->s['pickupSlots'] ?? [] as $slot) {
                [$a, $b] = explode('-', $slot);
                [$h, $m] = array_map('intval', explode(':', $a));
                $start = $day + ($h * 60 + $m) * 60;
                if ($start < $nowLocal + 3600) {
                    continue;
                }
                $ymd = gmdate('Y-m-d', $day);
                $dayWord = $d === 0 ? 'Today' : ($d === 1 ? 'Tomorrow' : self::DAYS[$dow].' '.(int) gmdate('j', $day).' '.self::MONTHS[(int) gmdate('n', $day) - 1]);
                $res[] = ['id' => "slot:{$ymd}:{$slot}", 'label' => "{$dayWord}, ".$this->fmtRange($a, $b)];
                if (count($res) >= 6) {
                    break;
                }
            }
        }

        return $res;
    }

    // ---------- store helpers ----------
    private function send(string $to, array $message): void
    {
        $this->out[] = ['to' => $to, 'message' => $message];
    }

    private function services(): array
    {
        return array_values(array_filter($this->store->listServices(), fn ($x) => ($x['active'] ?? true) !== false));
    }

    private function service(?string $code): ?array
    {
        foreach ($this->services() as $sv) {
            if ($sv['code'] === $code) {
                return $sv;
            }
        }

        return null;
    }

    private static function clean(string $s): string
    {
        return trim(preg_replace('/\s+/u', ' ', preg_replace('/[^a-z0-9&\x{0900}-\x{097F} ]/u', ' ', mb_strtolower($s))));
    }

    /**
     * Words as they are compared, not as they were typed.
     *
     * "&" becomes "and" on both sides, because a shop writes "Wash & Fold"
     * on its price list and a customer types "wash and fold" — the same
     * thing, and matching them as different ones lost the whole line.
     */
    private static function words(string $text): string
    {
        $t = preg_replace('/[^a-z0-9\x{0900}-\x{097F} ]/u', ' ', str_replace('&', ' and ', mb_strtolower($text)));

        return ' '.trim(preg_replace('/\s+/u', ' ', $t)).' ';
    }

    private function matchService(string $text): ?array
    {
        $t = self::words($text);
        $best = null;
        $bestLen = 0;
        foreach ($this->services() as $sv) {
            $words = array_merge([$sv['name'], str_replace('_', ' ', $sv['code'])], $sv['synonyms'] ?? []);
            foreach ($words as $w) {
                $word = trim(self::words($w));
                if ($word !== '' && mb_strlen($word) > $bestLen && str_contains($t, " {$word} ")) {
                    $best = $sv;
                    $bestLen = mb_strlen($word);
                }
            }
        }

        return $best;
    }

    private function role(string $phone): string
    {
        if (in_array($phone, $this->s['ownerPhones'] ?? [], true)) {
            return 'owner';
        }
        if (in_array($phone, $this->s['riderPhones'] ?? [], true)) {
            return 'rider';
        }

        return 'customer';
    }

    private function customer(string $phone): array
    {
        return $this->store->getCustomer($phone) ?? [
            'phone' => $phone, 'name' => null, 'address' => null, 'lat' => null, 'lng' => null, 'state' => 'new', 'ctx' => [],
            'lastOrderCode' => null, 'createdAt' => $this->iso(), 'lastInboundAt' => null,
        ];
    }

    /**
     * Which way this order goes: collected at the counter, delivered back,
     * or picked up and delivered. A store order that is to be delivered
     * shares its first half with a drop-off and its second with a pickup,
     * so it is neither — it is its own route.
     */
    private function route(array $o): string
    {
        return ($o['fulfilment'] ?? '') === 'store' && ! empty($o['deliver']) && ! empty($this->tpl['pipelines']['storeDeliver'])
            ? 'storeDeliver'
            : $o['fulfilment'];
    }

    private function pipeline(array $o): array
    {
        return $this->tpl['pipelines'][$this->route($o)] ?? $this->tpl['pipelines'][$o['fulfilment']];
    }

    private function label(string $status): string
    {
        return $this->tpl['statusLabels'][$status] ?? $status;
    }

    private function fill(string $text, array $vars): string
    {
        $filled = preg_replace_callback('/\{(\w+)\}/', fn ($m) => $vars[$m[1]] ?? '', $text);

        /*
         * A line with nothing readable left on it is not sent.
         *
         * A shop that has not filled in its address yet leaves "📍 " behind
         * when the placeholder comes back empty, and a pin pointing at
         * nothing reads as a broken message rather than a missing detail.
         */
        $lines = array_filter(
            explode("\n", $filled),
            fn ($line) => $line === '' || preg_match('/[\p{L}\p{N}]/u', $line) === 1,
        );

        return implode("\n", $lines);
    }

    /** The shop's address as a line, or nothing at all if it has not given one. */
    private function placeLine(): string
    {
        return ($this->s['address'] ?? '') !== '' ? "📍 {$this->s['address']}" : '';
    }

    private function modes(): array
    {
        return array_values(array_filter(['store', 'pickup'], fn ($f) => $this->tpl['fulfilment'][$f]['enabled']
            && ($f === 'store' ? ($this->s['storeEnabled'] ?? true) : ($this->s['pickupEnabled'] ?? true))));
    }

    private function needsSlot(string $f): bool
    {
        return in_array($f, $this->tpl['slotFor'] ?? [], true) && ! empty($this->s['pickupSlots']);
    }

    private function hasSelection(array $c): bool
    {
        return ! empty($c['ctx']['service']) || ! empty($c['ctx']['cart']);
    }

    /** Forget the line being built, garment and all. */
    private function clearPending(array &$c): void
    {
        unset($c['ctx']['pending'], $c['ctx']['garment']);
    }

    // ---------- cart (grocery, vegetables, laundry) ----------
    /** @return list<array{sv: array, qty: int, gm: ?array}> */
    private function cartOf(array $c): array
    {
        if (empty($c['ctx']['cart'])) {
            return [];
        }
        $res = [];
        foreach (explode(',', $c['ctx']['cart']) as $part) {
            [$code, $q, $gcode] = array_pad(explode('*', $part), 3, null);
            $sv = $this->service((string) $code);
            if ($sv && (int) $q > 0) {
                $res[] = ['sv' => $sv, 'qty' => (int) $q, 'gm' => $this->garment($gcode)];
            }
        }

        return $res;
    }

    private function setCart(array &$c, array $items): void
    {
        $c['ctx']['cart'] = implode(',', array_map(
            fn ($i) => $i['sv']['code'].'*'.$i['qty'].(! empty($i['gm']) ? '*'.$i['gm']['code'] : ''),
            $items,
        ));
    }

    private function addToCart(array &$c, array $sv, int $qty, ?array $gm = null): void
    {
        $items = $this->cartOf($c);
        $found = false;
        foreach ($items as &$i) {
            /*
             * Three shirts to iron and two trousers to iron are two lines,
             * not one: the garment is part of what identifies a line,
             * because it is part of what the shop will charge for and what
             * the counter has to count.
             */
            if ($i['sv']['code'] === $sv['code'] && ($i['gm']['code'] ?? null) === ($gm['code'] ?? null)) {
                $i['qty'] = min($i['qty'] + $qty, 99);
                $found = true;
            }
        }
        unset($i);
        if (! $found) {
            $items[] = ['sv' => $sv, 'qty' => $qty, 'gm' => $gm];
        }
        $this->setCart($c, $items);
    }

    private function qtyText(int|float $qty, string $unit): string
    {
        return $unit !== '' ? self::num($qty)." {$unit}" : self::num($qty);
    }

    // ---------- garments (laundry) ----------
    /** @return list<array{code: string, name: string}> */
    private function garments(): array
    {
        return array_values(array_filter(
            $this->s['garments'] ?? [],
            fn ($g) => ! empty($g['code']) && ! empty($g['name']),
        ));
    }

    private function garment(?string $code): ?array
    {
        if ($code === null || $code === '') {
            return null;
        }
        foreach ($this->garments() as $g) {
            if ($g['code'] === $code) {
                return $g;
            }
        }

        return null;
    }

    /** Loose matching on what the customer typed: "shirts", "2 saree". */
    private function matchGarment(string $text): ?array
    {
        $t = trim(preg_replace('/\s+/u', ' ', preg_replace('/[^\p{L}\s]/u', ' ', mb_strtolower($text))));
        if ($t === '') {
            return null;
        }
        $list = $this->garments();
        foreach ($list as $g) {
            if (mb_strtolower($g['name']) === $t) {
                return $g;
            }
        }
        foreach ($list as $g) {
            if (str_contains($t, mb_strtolower($g['name']))) {
                return $g;
            }
        }
        foreach ($list as $g) {
            foreach (explode(' ', $t) as $w) {
                if (mb_strlen($w) > 2 && str_contains(mb_strtolower($g['name']), $w)) {
                    return $g;
                }
            }
        }

        return null;
    }

    /**
     * Whether to ask which garments these are.
     *
     * Three things have to be true: the trade has the question at all, the
     * shop sent a list of garments to choose from, and the service is
     * counted in pieces rather than weighed. A shop with no garment list —
     * a PicAssist laundry running on its own catalogue — is never asked.
     */
    private function asksGarment(array $sv): bool
    {
        return ! empty($this->tpl['garmentQuestion'])
            && ($sv['itemised'] ?? null) === true
            && $this->garments() !== [];
    }

    /** What one piece costs: the shop's garment price where it set one. */
    private function priceOf(array $sv, ?array $gm = null): float
    {
        $own = $gm !== null ? ($sv['garmentPrices'][$gm['code']] ?? null) : null;

        return is_numeric($own) && (float) $own > 0 ? (float) $own : (float) $sv['price'];
    }

    private function lineName(array $i): string
    {
        return ! empty($i['gm']) ? "{$i['gm']['name']} — {$i['sv']['name']}" : $i['sv']['name'];
    }

    /** "× 5" for named garments, "× 2 kg" otherwise — the garment is the unit. */
    private function lineQty(array $i): string
    {
        return ! empty($i['gm']) ? self::num($i['qty']) : $this->qtyText($i['qty'], $i['sv']['unit']);
    }

    /**
     * How many, in words.
     *
     * With a garment the garment is the unit — "5 shirts" reads as a person
     * speaks, where "5 piece shirt" reads as a database row. Without one the
     * service's own unit does the work: "2 kg", "1 pair".
     */
    private function pieces(int|float $qty, array $sv, ?array $gm = null): string
    {
        if ($gm === null) {
            return $this->qtyText($qty, $sv['unit']);
        }

        return self::num($qty).' '.($qty == 1 ? mb_strtolower($gm['name']) : $this->plural($gm['name']));
    }

    /** "shirt" → "shirts", but "trousers" and "shoes" stay as they are. */
    private function plural(string $name): string
    {
        $n = mb_strtolower($name);

        return preg_match('/s$/', $n) ? $n : $n.'s';
    }

    private function cartTotal(array $items): float
    {
        return array_reduce($items, fn ($t, $i) => $t + $this->priceOf($i['sv'], $i['gm'] ?? null) * $i['qty'], 0);
    }

    private function cartLines(array $items): string
    {
        $lines = array_map(
            fn ($i) => '• '.$this->lineName($i).' × '.$this->lineQty($i)
                .': '.self::rupees($this->priceOf($i['sv'], $i['gm'] ?? null) * $i['qty']),
            $items,
        );
        $lines[] = '*Total: '.self::rupees($this->cartTotal($items)).'*';

        return implode("\n", $lines);
    }

    /** "2 kg tomato, 1 kg onion" → cart lines. */
    private function parseList(string $text): array
    {
        $found = $this->parseParts($text, '/,|\n|;|\+|\band\b|\baur\b/u');
        if ($found !== []) {
            return $found;
        }

        /*
         * "3 kg wash and iron" is one service, not two.
         *
         * "and" is how a customer joins two items, but it is also inside the
         * names of half a laundry's services, and splitting there threw the
         * quantity away — the customer said three kilos and the bot asked
         * how many. So when splitting on it leaves nothing recognisable,
         * the line is read again whole.
         */
        return $this->parseParts($text, '/,|\n|;|\+/u');
    }

    private function parseParts(string $text, string $sep): array
    {
        $parts = preg_split($sep, mb_strtolower($text));
        $res = [];
        $digits = false;
        foreach ($parts as $p) {
            $sv = $this->matchService($p);
            if (! $sv) {
                continue;
            }
            $has = preg_match('/(\d+)/', $p, $m);
            if ($has) {
                $digits = true;
            }
            $qty = $has ? (int) $m[1] : 1;
            if ($qty < 1 || $qty > 99) {
                continue;
            }
            /*
             * "3 shirts ironing" names both. The garment is only taken when
             * the service wants one, so "2 kg wash and iron" does not pick
             * up a garment from a word that happens to look like one.
             */
            $res[] = ['sv' => $sv, 'qty' => $qty, 'gm' => $this->asksGarment($sv) ? $this->matchGarment($p) : null];
        }

        return $digits || count($res) >= 2 ? $res : [];
    }

    // ---------- entry points ----------
    public function handle(string $fromRaw, array $msg): array
    {
        $this->out = [];
        $from = self::normalizePhone($fromRaw);
        $role = $this->role($from);
        $role === 'customer' ? $this->handleCustomer($from, $msg) : $this->handleStaff($from, $msg, $role);

        return $this->out;
    }

    public function ownerUpdate(string $code, string $status, ?int $amount, string $by = 'owner page'): array
    {
        $this->out = [];
        $o = $this->store->getOrder($code);
        if ($o) {
            $this->applyStatus($o, $status, $amount, $by, null);
        }

        return $this->out;
    }

    public function ownerMessage(string $toRaw, string $text): array
    {
        $this->out = [];
        $this->send(self::normalizePhone($toRaw), ['type' => 'text', 'text' => "{$text}\n\n— {$this->s['name']}"]);

        return $this->out;
    }

    // ---------- customer ----------
    private function handleCustomer(string $phone, array $msg): void
    {
        $c = $this->customer($phone);
        $c['lastInboundAt'] = $this->iso();
        $text = $msg['type'] === 'text' ? trim($msg['text']) : '';

        if ($msg['type'] === 'button') {
            $this->onButton($c, $msg['id']);
        } elseif ($msg['type'] === 'location') {
            $this->onLocation($c, $msg);
        } elseif (preg_match(self::GREETING, $text) || $c['state'] === 'new') {
            $this->greet($c);
        } else {
            $this->onText($c, $text);
        }

        $this->store->saveCustomer($c);
    }

    private function greet(array &$c): void
    {
        $c['ctx'] = [];
        if (! $c['name']) {
            $c['state'] = 'ask_name';
            $this->send($c['phone'], [
                'type' => 'text',
                'text' => "Namaste! 🙏 Welcome to *{$this->s['name']}*.\n\nI'm Pia, the shop's WhatsApp assistant. {$this->tpl['intro']}\n\nMay I know your name?",
            ]);

            return;
        }
        $this->menu($c, 'Hi '.self::firstName($c['name'])."! 👋 Welcome back to *{$this->s['name']}*.");
    }

    private function menu(array &$c, string $lead): void
    {
        $c['state'] = 'idle';
        $c['ctx'] = [];
        $third = $c['lastOrderCode'] ? self::btn('menu:repeat', 'Repeat last order') : self::btn('menu:prices', 'Price list');
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => "{$lead}\n\nWhat would you like to do?",
            'buttons' => [self::btn('menu:book', $this->tpl['bookButton']), self::btn('menu:status', 'Track my order'), $third],
            'footer' => 'Type menu anytime to start again',
        ]);
    }

    private function onText(array &$c, string $text): void
    {
        if (! empty($this->tpl['cart']) && in_array($c['state'], ['idle', 'choose_service', 'cart', 'choose_qty', 'choose_garment'], true)) {
            $items = $this->parseList($text);
            if ($items) {
                foreach ($items as $i) {
                    $this->addToCart($c, $i['sv'], $i['qty'], $i['gm'] ?? null);
                }
                $n = count($items);
                $this->showCart($c, "Added {$n} ".($n === 1 ? 'item' : 'items').' to your cart ✅');

                return;
            }
        }
        switch ($c['state']) {
            case 'ask_name':
                $intent = $this->intent($text);
                if ($intent && $intent !== 'thanks') {
                    $c['state'] = 'idle';
                    $this->runIntent($c, $intent, $text);

                    return;
                }
                $clean = trim(preg_replace("/[^\p{L} .'-]/u", '', preg_replace("/^(my name is|i am|i'm|mera naam|naam)\s+/iu", '', $text)));
                if (mb_strlen($clean) < 2 || mb_strlen($clean) > 40 || count(preg_split('/\s+/u', $clean)) > 4) {
                    $this->send($c['phone'], ['type' => 'text', 'text' => 'Please type just your name, for example: Ramesh Kumar']);

                    return;
                }
                $c['name'] = mb_convert_case(mb_strtolower($clean), MB_CASE_TITLE);
                $this->menu($c, 'Nice to meet you, '.self::firstName($c['name']).'! 😊');

                return;
            case 'choose_service':
                if ($sv = $this->matchService($text)) {
                    $this->chooseService($c, $sv);

                    return;
                }
                break;
            case 'choose_garment':
                $sv = $this->service($c['ctx']['pending'] ?? null);
                $gm = $this->matchGarment($text);
                if ($sv && $gm) {
                    $this->askQty($c, $sv, null, $gm);

                    return;
                }
                if ($other = $this->matchService($text)) {
                    $this->chooseService($c, $other);

                    return;
                }
                if ($sv) {
                    $this->askGarment($c, $sv, 'I did not recognise that one. Pick from the list, or type it again 👇');

                    return;
                }
                break;
            case 'choose_qty':
                $n = (int) preg_replace('/[^\d]/', '', $text);
                $sv = $this->service($c['ctx']['pending'] ?? null);
                $gm = $this->garment($c['ctx']['garment'] ?? null);
                if ($sv && preg_match('/\d/', $text) && $n >= 1 && $n <= 99) {
                    $this->addToCart($c, $sv, $n, $gm);
                    $this->clearPending($c);
                    $this->showCart($c, 'Added '.$this->pieces($n, $sv, $gm).' '.($gm ? "— {$sv['name']}" : $sv['name']).' ✅');

                    return;
                }
                if ($other = $this->matchService($text)) {
                    $this->chooseService($c, $other);

                    return;
                }
                if ($sv) {
                    $this->askQty($c, $sv, 'Please pick a quantity or type a number, for example *2*.', $gm);

                    return;
                }
                break;
            case 'cart':
                if (preg_match(self::CHECKOUT, $text)) {
                    $this->checkout($c);

                    return;
                }
                if ($sv = $this->matchService($text)) {
                    $this->chooseService($c, $sv);

                    return;
                }
                if (preg_match(self::NO, $text)) {
                    $this->menu($c, 'No problem, I have not ordered anything. 👍');

                    return;
                }
                $this->showCart($c, 'Add more items, or tap *Checkout* when you are done.');

                return;
            case 'choose_fulfilment':
                $t = mb_strtolower($text);
                if ($this->tpl['fulfilment']['pickup']['enabled'] && preg_match('/pick|ghar|home|door|deliver|le jao|aake|bhej/u', $t)) {
                    $this->chooseFulfilment($c, 'pickup');

                    return;
                }
                if (preg_match('/visit|store|shop|salon|gym|drop|myself|aaunga|aaungi|khud|collect|come/u', $t)) {
                    $this->chooseFulfilment($c, 'store');

                    return;
                }
                $this->askFulfilment($c, 'Please tap one of the options below 👇');

                return;
            case 'choose_return':
                $t = mb_strtolower($text);
                if (preg_match('/deliver|bhej|ghar|home|door|drop it|send/u', $t)) {
                    $this->chooseReturn($c, true);

                    return;
                }
                if (preg_match('/collect|myself|khud|aaunga|aaungi|pick it|come/u', $t)) {
                    $this->chooseReturn($c, false);

                    return;
                }
                $this->askReturn($c, 'Please tap one of the options below 👇');

                return;
            case 'choose_address':
                if (preg_match(self::YES, $text) || preg_match('/same|saved/iu', $text)) {
                    $this->useAddress($c, $c['address'] ?? '');

                    return;
                }
                if (mb_strlen($text) >= 8) {
                    $this->useAddress($c, $text);

                    return;
                }
                break;
            case 'ask_address':
                if (mb_strlen($text) >= 8 && ! preg_match(self::GREETING, $text)) {
                    $this->useAddress($c, $text);

                    return;
                }
                $this->send($c['phone'], ['type' => 'text', 'text' => $this->tpl['addressPrompt']]);

                return;
            case 'choose_slot':
                $this->askSlot($c, 'Please choose a time from the list 👇');

                return;
            case 'confirm':
                if (preg_match(self::YES, $text)) {
                    $this->confirm($c);

                    return;
                }
                if (preg_match(self::NO, $text)) {
                    $this->menu($c, 'No problem, I have not booked anything. 👍');

                    return;
                }
                $this->showSummary($c);

                return;
        }
        $intent = $this->intent($text);
        $intent ? $this->runIntent($c, $intent, $text) : $this->handoff($c, $text);
    }

    private function intent(string $text): ?string
    {
        $t = mb_strtolower($text);
        if (preg_match('/thank|thx|dhanyavad|dhanyawad|shukriya/u', $t)) {
            return 'thanks';
        }
        if (preg_match('/\b(call|talk|human|person|owner|manager|baat)\b/u', $t)) {
            return 'human';
        }
        if (preg_match('/^cancel\b|cancel my|cancel order|cancel booking|cancel appointment/u', $t)) {
            return 'status';
        }
        if (preg_match('/status|track|\bready\b|\bkab\b|where is my|mera order|my order|order kaha/u', $t)) {
            return 'status';
        }
        if (preg_match('/price|rate|cost|charge|kitna|kitne|how much|list|paisa|fees|fee\b/u', $t)) {
            return 'prices';
        }
        if (preg_match('/timing|time|open|close|khula|band|hours/u', $t)) {
            return 'hours';
        }
        if (preg_match('/address|location|where|kahan|kaha|direction|map/u', $t)) {
            return 'address';
        }
        if (preg_match('/'.str_replace('/', '\/', $this->tpl['bookWords']).'/u', $t) || $this->matchService($text)) {
            return 'book';
        }

        return null;
    }

    private function runIntent(array &$c, string $intent, string $text): void
    {
        switch ($intent) {
            case 'thanks':
                $this->menu($c, "You're welcome, ".self::firstName($c['name']).'! 🙏');

                return;
            case 'human':
                $this->handoff($c, $text, true);

                return;
            case 'status':
                $this->showStatus($c);

                return;
            case 'prices':
                $this->priceList($c);

                return;
            case 'hours':
            case 'address':
                $c['state'] = 'idle';
                $maps = ! empty($this->s['mapsUrl']) ? "\n🗺 {$this->s['mapsUrl']}" : '';
                $this->send($c['phone'], [
                    'type' => 'buttons',
                    'text' => implode("\n", array_filter(["🕘 We're open {$this->s['hours']}.", $this->placeLine(), ltrim($maps, "\n")])),
                    'buttons' => [self::btn('menu:book', $this->tpl['bookButton']), self::btn('menu:prices', 'Price list')],
                ]);

                return;
            case 'book':
                $sv = $this->matchService($text);
                $sv ? $this->chooseService($c, $sv) : $this->startBooking($c);

                return;
        }
    }

    private function handoff(array &$c, string $text, bool $asked = false): void
    {
        $c['state'] = 'idle';
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => $asked
                ? "Sure! I've asked the team at {$this->s['name']} to reply to you here. 🙏\nYou can also call us during {$this->s['hours']}."
                : "Sorry, I didn't understand that. 🙏 I've sent your message to the team at {$this->s['name']}; someone will reply here soon.",
            'buttons' => [self::btn('menu:book', $this->tpl['bookButton']), self::btn('menu:status', 'Track my order'), self::btn('menu:prices', 'Price list')],
        ]);
        foreach ($this->s['ownerPhones'] ?? [] as $o) {
            $who = $c['name'] ?: 'A customer';
            $what = $asked ? 'wants to talk to you' : 'asked something Pia could not answer';
            $this->send($o, [
                'type' => 'text',
                'text' => "💬 {$who} (".self::displayPhone($c['phone']).") {$what}:\n\"".self::cut($text, 300)."\"\n\nReply with: reply {$c['phone']} your message",
            ]);
        }
    }

    private function onButton(array &$c, string $id): void
    {
        $pos = strpos($id, ':');
        $kind = $pos === false ? $id : substr($id, 0, $pos);
        $arg = $pos === false ? '' : substr($id, $pos + 1);

        if ($kind === 'menu') {
            match ($arg) {
                'book' => $this->startBooking($c),
                'status' => $this->showStatus($c),
                'prices' => $this->priceList($c),
                'repeat' => $this->repeat($c),
                'shop' => $this->handoff($c, 'Wants to talk to the shop', true),
                default => $c['name'] ? $this->menu($c, 'Sure, '.self::firstName($c['name']).'.') : $this->greet($c),
            };

            return;
        }
        if ($kind === 'svc') {
            $sv = $this->service($arg);
            $sv ? $this->chooseService($c, $sv) : $this->startBooking($c);

            return;
        }
        if ($kind === 'gm' && ! empty($c['ctx']['pending'])) {
            $sv = $this->service($c['ctx']['pending']);
            if ($sv && $arg === 'other') {
                $c['state'] = 'choose_garment';
                $this->send($c['phone'], ['type' => 'text', 'text' => 'What is it? Type the kind of clothing, for example *saree* or *blanket*.']);

                return;
            }
            $gm = $this->garment($arg);
            if ($sv && $gm) {
                $this->askQty($c, $sv, null, $gm);

                return;
            }
        }
        if ($kind === 'qty' && ! empty($c['ctx']['pending'])) {
            $sv = $this->service($c['ctx']['pending']);
            $gm = $this->garment($c['ctx']['garment'] ?? null);
            $n = (int) $arg;
            if ($sv && $n >= 1) {
                $this->addToCart($c, $sv, $n, $gm);
                $this->clearPending($c);
                $this->showCart($c, 'Added '.$this->pieces($n, $sv, $gm).' '.($gm ? "— {$sv['name']}" : $sv['name']).' ✅');

                return;
            }
        }
        if ($kind === 'cart') {
            if ($arg === 'more') {
                $this->startBooking($c);

                return;
            }
            if ($arg === 'checkout') {
                $this->checkout($c);

                return;
            }
            if ($arg === 'clear') {
                $c['ctx'] = [];
                $this->startBooking($c, 'Your cart is empty now. 🧹');

                return;
            }
        }
        if ($kind === 'ful' && $this->hasSelection($c)) {
            $this->chooseFulfilment($c, $arg);

            return;
        }
        if ($kind === 'ret' && $this->hasSelection($c)) {
            $this->chooseReturn($c, $arg === 'deliver');

            return;
        }
        if ($kind === 'addr' && $this->hasSelection($c)) {
            if ($arg === 'saved' && $c['address']) {
                $this->useAddress($c, $c['address']);

                return;
            }
            $c['state'] = 'ask_address';
            $this->send($c['phone'], ['type' => 'text', 'text' => $this->addressPrompt($c)]);

            return;
        }
        if ($kind === 'slot' && $this->hasSelection($c)) {
            $sl = null;
            foreach ($this->slots() as $x) {
                if ($x['id'] === $id) {
                    $sl = $x;
                }
            }
            if (! $sl) {
                $this->askSlot($c, 'That time is no longer available. Please choose another 👇');

                return;
            }
            $c['ctx']['slot'] = $sl['label'];
            $this->showSummary($c);

            return;
        }
        if ($kind === 'confirm' && $c['state'] === 'confirm') {
            $arg === 'yes' ? $this->confirm($c) : $this->menu($c, 'No problem, I have not booked anything. 👍');

            return;
        }
        if ($kind === 'status') {
            $o = $this->store->getOrder($arg);
            if ($o && $o['phone'] === $c['phone']) {
                $this->statusCard($c, $o);

                return;
            }
        }
        if ($kind === 'cancel') {
            $this->customerCancel($c, $arg);

            return;
        }
        $c['name'] ? $this->menu($c, 'Let’s start again.') : $this->greet($c);
    }

    private function onLocation(array &$c, array $msg): void
    {
        if ($c['state'] !== 'ask_address' && $c['state'] !== 'choose_address') {
            $this->menu($c, 'Thanks for sharing your location! 📍');

            return;
        }
        $c['lat'] = $msg['lat'];
        $c['lng'] = $msg['lng'];
        $where = implode(', ', array_filter([$msg['name'] ?? null, $msg['address'] ?? null]));
        $this->useAddress($c, $where ?: "Shared location: https://maps.google.com/?q={$msg['lat']},{$msg['lng']}");
    }

    // ---------- booking ----------
    private function startBooking(array &$c, ?string $lead = null): void
    {
        $c['state'] = 'choose_service';
        $cart = ! empty($this->tpl['cart']) ? ($c['ctx']['cart'] ?? null) : null;
        $c['ctx'] = $cart ? ['cart' => $cart] : [];
        $list = $this->services();
        $pre = $lead ? "{$lead}\n\n" : '';
        if (! empty($this->tpl['cart'])) {
            $first = array_slice($list, 0, 2);
            /*
             * A worked example, built from this shop's own first two
             * services so it is never a promise of something they do not
             * sell. For per-piece work it is led by a garment, because that
             * is the phrasing the parser is best at and the one a customer
             * reaches for: "5 shirts ironing" rather than "2 piece ironing".
             */
            $ex = implode(', ', array_map(
                function ($sv, $i) {
                    $n = $i ? 1 : 5;
                    $what = mb_strtolower(preg_replace('/ \(.*\)$/', '', $sv['name']));
                    $gm = $this->asksGarment($sv) ? ($this->garments()[0] ?? null) : null;

                    return $gm
                        ? $this->pieces($n, $sv, $gm)." {$what}"
                        : $n.' '.($sv['unit'] !== '' ? $sv['unit'].' ' : '').$what;
                },
                $first, array_keys($first),
            ));
            $inCart = count($this->cartOf($c));
            $note = $inCart ? "\n\n🛒 {$inCart} ".($inCart === 1 ? 'item' : 'items').' in your cart' : '';
            $prompt = str_replace('{example}', $ex, $this->tpl['cartPrompt'] ?? 'What would you like to order? Pick an item, or type your whole list, for example: *{example}*');
            $text = "{$pre}{$prompt}{$note}\n\n{$this->tpl['priceNote']}";
        } else {
            $text = "{$pre}Which service do you need?\n\n{$this->tpl['priceNote']}";
        }
        $this->send($c['phone'], [
            'type' => 'list',
            'text' => $text,
            'button' => ! empty($this->tpl['cart']) ? ($this->tpl['cartButton'] ?? 'See items') : 'See services',
            'rows' => array_map(
                fn ($sv) => self::row("svc:{$sv['code']}", $sv['name'], self::priceText($sv['price'], $sv['unit']).(! empty($sv['description']) ? " · {$sv['description']}" : '')),
                array_slice($list, 0, 10),
            ),
        ]);
    }

    private function chooseService(array &$c, array $sv): void
    {
        if (! empty($this->tpl['cart'])) {
            $this->asksGarment($sv) ? $this->askGarment($c, $sv) : $this->askQty($c, $sv);

            return;
        }
        $c['ctx'] = ['service' => $sv['code']];
        $desc = ! empty($sv['description']) ? " ({$sv['description']})" : '';
        $lead = "*{$sv['name']}*: ".self::priceText($sv['price'], $sv['unit'])."{$desc}.";
        $modes = $this->modes();
        if (count($modes) === 1) {
            $this->chooseFulfilment($c, $modes[0], $lead);

            return;
        }
        $this->askFulfilment($c, $lead);
    }

    private function askGarment(array &$c, array $sv, ?string $lead = null): void
    {
        $c['state'] = 'choose_garment';
        $c['ctx']['pending'] = $sv['code'];
        unset($c['ctx']['garment']);
        /*
         * Nine, not ten. WhatsApp allows ten rows and a shop may handle
         * twenty-five kinds of clothing, so the last row has to be the way
         * out of the list — otherwise anyone whose garment fell off the end
         * is stuck choosing something that is not theirs.
         */
        $rows = array_map(
            fn ($g) => self::row("gm:{$g['code']}", $g['name'], self::rupees($this->priceOf($sv, $g))),
            array_slice($this->garments(), 0, 9),
        );
        $rows[] = self::row('gm:other', 'Something else', 'Type what it is');
        $this->send($c['phone'], [
            'type' => 'list',
            'text' => ($lead ? "{$lead}\n\n" : '')."*{$sv['name']}*. ".$this->tpl['garmentQuestion'],
            'button' => 'See items',
            'rows' => $rows,
        ]);
    }

    private function askQty(array &$c, array $sv, ?string $lead = null, ?array $gm = null): void
    {
        $c['state'] = 'choose_qty';
        $c['ctx']['pending'] = $sv['code'];
        if ($gm !== null) {
            $c['ctx']['garment'] = $gm['code'];
        } else {
            unset($c['ctx']['garment']);
        }
        $price = $this->priceOf($sv, $gm);
        $what = $gm !== null ? "{$gm['name']} — {$sv['name']}" : $sv['name'];
        $desc = ! empty($sv['description']) ? " ({$sv['description']})" : '';
        $many = $gm !== null ? ' '.$this->plural($gm['name']) : ($sv['unit'] !== '' ? " ({$sv['unit']})" : '');
        $this->send($c['phone'], [
            'type' => 'list',
            'text' => ($lead ? "{$lead}\n\n" : '')."*{$what}*: ".self::priceText($price, $sv['unit'])."{$desc}.\n\nHow many{$many}? Pick one or type a number.",
            'button' => 'Choose quantity',
            'rows' => array_map(fn ($n) => self::row("qty:{$n}", $this->pieces($n, $sv, $gm), self::rupees($n * $price)), [1, 2, 3, 4, 5, 10]),
        ]);
    }

    private function showCart(array &$c, string $lead): void
    {
        $items = $this->cartOf($c);
        if (! $items) {
            $this->startBooking($c);

            return;
        }
        $c['state'] = 'cart';
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => "{$lead}\n\n🛒 *Your cart*\n".$this->cartLines($items)."\n\nAdd more items, or check out when you're done.",
            'buttons' => [self::btn('cart:more', 'Add more items'), self::btn('cart:checkout', 'Checkout'), self::btn('cart:clear', 'Clear cart')],
        ]);
    }

    private function checkout(array &$c): void
    {
        $items = $this->cartOf($c);
        if (! $items) {
            $this->startBooking($c);

            return;
        }
        $n = count($items);
        $lead = "🛒 Your order: {$n} ".($n === 1 ? 'item' : 'items').', '.self::rupees($this->cartTotal($items)).'.';
        $modes = $this->modes();
        if (count($modes) === 1) {
            $this->chooseFulfilment($c, $modes[0], $lead);

            return;
        }
        $this->askFulfilment($c, $lead);
    }

    private function askFulfilment(array &$c, string $lead): void
    {
        $c['state'] = 'choose_fulfilment';
        $buttons = array_map(fn ($f) => self::btn("ful:{$f}", $this->tpl['fulfilment'][$f]['button']), $this->modes());
        $buttons[] = self::btn('menu:main', 'Main menu');
        $this->send($c['phone'], ['type' => 'buttons', 'text' => "{$lead}\n\n{$this->tpl['fulfilmentQuestion']}", 'buttons' => $buttons]);
    }

    private function chooseFulfilment(array &$c, string $f, string $lead = 'Great!'): void
    {
        $c['ctx']['fulfilment'] = $f === 'pickup' ? 'pickup' : 'store';
        unset($c['ctx']['deliver']);
        if ($c['ctx']['fulfilment'] === 'store') {
            if ($this->asksReturn()) {
                $this->askReturn($c, $lead);

                return;
            }
            $this->needsSlot('store') ? $this->askSlot($c, $lead) : $this->showSummary($c);

            return;
        }
        $this->askWhere($c);
    }

    /**
     * Whether to ask a customer dropping clothes off how they want them back.
     *
     * Only where the shop delivers at all — a counter-only laundry would be
     * offering something it cannot do. Pickup customers are never asked: if
     * we come to you, we bring them back to you.
     */
    private function asksReturn(): bool
    {
        return ! empty($this->tpl['returnQuestion'])
            && ! empty($this->tpl['returnOptions'])
            && in_array('pickup', $this->modes(), true);
    }

    private function askReturn(array &$c, string $lead = 'Great!'): void
    {
        $c['state'] = 'choose_return';
        $opt = $this->tpl['returnOptions'];
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => "{$lead}\n\n{$this->tpl['returnQuestion']}",
            'buttons' => [self::btn('ret:collect', $opt['collect']['button']), self::btn('ret:deliver', $opt['deliver']['button'])],
        ]);
    }

    private function chooseReturn(array &$c, bool $deliver): void
    {
        if (! $deliver) {
            unset($c['ctx']['deliver']);
            $this->needsSlot('store') ? $this->askSlot($c, 'Great!') : $this->showSummary($c);

            return;
        }
        $c['ctx']['deliver'] = '1';
        $this->askWhere($c);
    }

    /** Where to come, whether that is to fetch the clothes or to bring them back. */
    private function askWhere(array &$c): void
    {
        if ($c['address']) {
            $c['state'] = 'choose_address';
            $this->send($c['phone'], [
                'type' => 'buttons',
                'text' => "Shall we use your saved address?\n📍 {$c['address']}",
                'buttons' => [self::btn('addr:saved', 'Yes, same address'), self::btn('addr:new', 'New address')],
            ]);

            return;
        }
        $c['state'] = 'ask_address';
        $this->send($c['phone'], ['type' => 'text', 'text' => $this->addressPrompt($c)]);
    }

    /** A delivery address is not a pickup address, and asking for the wrong one invites the wrong answer. */
    private function addressPrompt(array $c): string
    {
        return ! empty($c['ctx']['deliver']) && ! empty($this->tpl['deliveryPrompt'])
            ? $this->tpl['deliveryPrompt']
            : $this->tpl['addressPrompt'];
    }

    private function useAddress(array &$c, string $address): void
    {
        $c['address'] = $address;
        $c['ctx']['address'] = $address;
        /*
         * A delivery needs no window. The shop cannot say when the clothes
         * will be ready until it has seen them, so asking the customer to
         * pick a delivery time now would be asking them to pick a time
         * nobody can keep.
         */
        if (! empty($c['ctx']['deliver'])) {
            $this->showSummary($c);

            return;
        }
        if (! $this->needsSlot('pickup')) {
            $c['ctx']['slot'] = 'As soon as possible';
            $this->showSummary($c);

            return;
        }
        $this->askSlot($c, 'Got it! 📍');
    }

    private function askSlot(array &$c, string $lead): void
    {
        $list = $this->slots();
        if (! $list) {
            $c['ctx']['slot'] = 'Next available time';
            $this->showSummary($c);

            return;
        }
        $c['state'] = 'choose_slot';
        $q = $this->tpl['slotQuestion'][($c['ctx']['fulfilment'] ?? '') === 'pickup' ? 'pickup' : 'store'];
        $this->send($c['phone'], [
            'type' => 'list',
            'text' => "{$lead}\n\n{$q}",
            'button' => 'Choose time',
            'rows' => array_map(fn ($x) => self::row($x['id'], $x['label']), $list),
        ]);
    }

    private function summaryLines(array $c): string
    {
        $lines = [];
        if (! empty($this->tpl['cart'])) {
            $lines[] = "🛒 *Your order*\n".$this->cartLines($this->cartOf($c));
        } else {
            $sv = $this->service($c['ctx']['service'] ?? null);
            $lines[] = $this->tpl['emoji'].' *'.($sv['name'] ?? '').'* ('.self::priceText($sv['price'] ?? 0, $sv['unit'] ?? '').')';
        }
        if (($c['ctx']['fulfilment'] ?? '') === 'pickup') {
            $lines[] = "🛵 {$this->tpl['fulfilment']['pickup']['label']}: ".($c['ctx']['slot'] ?? '');
            $lines[] = '📍 '.($c['ctx']['address'] ?? '');
        } else {
            $lines[] = "🏪 {$this->tpl['fulfilment']['store']['summary']}";
            if (! empty($c['ctx']['slot'])) {
                $lines[] = "🗓 {$this->tpl['fulfilment']['store']['label']}: {$c['ctx']['slot']}";
            }
            if (! empty($c['ctx']['deliver']) && ! empty($this->tpl['returnOptions'])) {
                $lines[] = "🛵 {$this->tpl['returnOptions']['deliver']['summary']}";
                $lines[] = '📍 '.($c['ctx']['address'] ?? '');
            } else {
                if (! empty($this->tpl['returnOptions'])) {
                    $lines[] = "🏪 {$this->tpl['returnOptions']['collect']['summary']}";
                }
                if ($place = $this->placeLine()) {
                    $lines[] = $place;
                }
                $lines[] = "🕘 {$this->s['hours']}";
            }
        }

        return implode("\n", $lines);
    }

    private function showSummary(array &$c): void
    {
        $c['state'] = 'confirm';
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => "Please confirm your {$this->tpl['orderWord']}:\n\n".$this->summaryLines($c)."\n\n{$this->tpl['priceNote']}",
            'buttons' => [self::btn('confirm:yes', "Confirm {$this->tpl['orderWord']}"), self::btn('confirm:no', 'Cancel')],
        ]);
    }

    private function confirm(array &$c): void
    {
        $at = $this->iso();
        $pickup = ($c['ctx']['fulfilment'] ?? '') === 'pickup';
        $items = null;
        $amount = null;
        if (! empty($this->tpl['cart'])) {
            $cart = $this->cartOf($c);
            if (! $cart) {
                $this->startBooking($c);

                return;
            }
            $items = array_map(fn ($i) => [
                'code' => $i['sv']['code'],
                'name' => $i['sv']['name'],
                'unit' => $i['sv']['unit'],
                'price' => $this->priceOf($i['sv'], $i['gm'] ?? null),
                'qty' => $i['qty'],
                ...(! empty($i['gm']) ? ['garment' => $i['gm']['name'], 'garmentCode' => $i['gm']['code']] : []),
            ], $cart);
            $serviceCode = 'CART';
            $serviceName = self::cut(implode(', ', array_map(fn ($i) => $this->lineName($i).' × '.$this->lineQty($i), $cart)), 120);
            $unit = '';
            $unitPrice = $this->cartTotal($cart);
            $amount = (int) round($unitPrice);
        } else {
            $sv = $this->service($c['ctx']['service'] ?? null);
            if (! $sv) {
                $this->startBooking($c);

                return;
            }
            [$serviceCode, $serviceName, $unit, $unitPrice] = [$sv['code'], $sv['name'], $sv['unit'], $sv['price']];
        }
        $code = $this->tpl['orderPrefix'].$this->store->nextOrderNumber();
        $o = [
            'code' => $code, 'phone' => $c['phone'], 'customerName' => $c['name'] ?: 'Customer', 'serviceCode' => $serviceCode,
            'serviceName' => $serviceName, 'unit' => $unit, 'unitPrice' => $unitPrice, 'fulfilment' => $pickup ? 'pickup' : 'store',
            'address' => $pickup || ! empty($c['ctx']['deliver']) ? ($c['ctx']['address'] ?? $c['address']) : null,
            'slotLabel' => $c['ctx']['slot'] ?? null,
            'deliver' => ! $pickup && ! empty($c['ctx']['deliver']),
            'status' => 'placed', 'amount' => $amount, 'createdAt' => $at, 'updatedAt' => $at,
            'history' => [['status' => 'placed', 'at' => $at, 'by' => 'customer']],
        ];
        if ($items) {
            $o['items'] = $items;
        }
        $summary = $this->summaryLines($c);
        $this->store->saveOrder($o);
        $c['lastOrderCode'] = $code;
        $c['state'] = 'idle';
        $c['ctx'] = [];
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => '✅ '.self::cap($this->tpl['orderWord'])." *#{$code}* is confirmed!\n\n{$summary}\n\nI'll message you here at every step. Type *status* anytime to check.",
            'buttons' => [self::btn("status:{$code}", 'Track this order'), self::btn('menu:book', 'Book another')],
        ]);
        foreach ($this->s['ownerPhones'] ?? [] as $p) {
            $this->send($p, $this->ownerCard($o, "🆕 New {$this->tpl['orderWord']}"));
        }
        if ($pickup && ! empty($this->tpl['riderNotices']['placed'])) {
            foreach ($this->s['riderPhones'] ?? [] as $p) {
                $this->send($p, $this->riderCard($o, $this->tpl['riderNotices']['placed']));
            }
        }
    }

    private function repeat(array &$c): void
    {
        $last = $c['lastOrderCode'] ? $this->store->getOrder($c['lastOrderCode']) : null;
        if (! $last) {
            $this->startBooking($c);

            return;
        }
        if (! empty($this->tpl['cart'])) {
            $lines = [];
            foreach ($last['items'] ?? [] as $i) {
                if ($sv = $this->service($i['code'])) {
                    $lines[] = ['sv' => $sv, 'qty' => (int) $i['qty'], 'gm' => $this->garment($i['garmentCode'] ?? null)];
                }
            }
            /*
             * An order from before this shop had baskets has no lines, only
             * the one service it was booked for. Repeating it has to still
             * work: every order a live shop already took is of that kind,
             * and "book the same again" must not quietly turn into "start
             * from the beginning".
             */
            if (! $lines && $sv = $this->service($last['serviceCode'] ?? null)) {
                $lines[] = ['sv' => $sv, 'qty' => 1, 'gm' => null];
            }
            if (! $lines) {
                $this->startBooking($c);

                return;
            }
            $c['ctx'] = ['fulfilment' => $last['fulfilment']];
            $this->setCart($c, $lines);
            $n = count($lines);
            /*
             * One line is named, not counted. "Repeating your last order:
             * 1 item" tells the customer nothing they can check; "Wash &
             * iron × 2 kg" tells them whether it is the right order before
             * they confirm it.
             */
            $what = $n === 1
                ? $this->lineName($lines[0]).' × '.$this->pieces($lines[0]['qty'], $lines[0]['sv'], $lines[0]['gm']).', '.self::rupees($this->cartTotal($lines))
                : "{$n} items, ".self::rupees($this->cartTotal($lines));
        } else {
            $sv = $this->service($last['serviceCode']);
            if (! $sv) {
                $this->startBooking($c);

                return;
            }
            $c['ctx'] = ['service' => $sv['code'], 'fulfilment' => $last['fulfilment']];
            $what = $sv['name'];
        }
        $lead = "Repeating your last order: *{$what}*";
        if ($last['fulfilment'] === 'pickup') {
            $addr = $last['address'] ?: $c['address'];
            if (! $addr) {
                $this->chooseFulfilment($c, 'pickup');

                return;
            }
            $c['ctx']['address'] = $addr;
            if (! $this->needsSlot('pickup')) {
                $c['ctx']['slot'] = 'As soon as possible';
                $this->showSummary($c);

                return;
            }
            $this->askSlot($c, "{$lead} · 📍 {$addr}");

            return;
        }
        $this->needsSlot('store') ? $this->askSlot($c, $lead) : $this->showSummary($c);
    }

    // ---------- status ----------
    private function showStatus(array &$c): void
    {
        $c['state'] = 'idle';
        $list = $this->store->listOrders($c['phone'], true);
        if (! $list) {
            $last = $this->store->listOrders($c['phone'])[0] ?? null;
            $this->send($c['phone'], [
                'type' => 'buttons',
                'text' => $last
                    ? "You have no open orders right now. Your last order *#{$last['code']}* is ".mb_strtolower($this->label($last['status'])).'.'
                    : 'You have no orders with us yet.',
                'buttons' => [self::btn('menu:book', $this->tpl['bookButton']), self::btn('menu:prices', 'Price list')],
            ]);

            return;
        }
        if (count($list) === 1) {
            $this->statusCard($c, $list[0]);

            return;
        }
        $this->send($c['phone'], [
            'type' => 'list',
            'text' => 'You have '.count($list).' open orders. Which one would you like to check?',
            'button' => 'My orders',
            'rows' => array_map(fn ($o) => self::row("status:{$o['code']}", '#'.$this->shortCode($o['code'])." · {$o['serviceName']}", $this->label($o['status'])), array_slice($list, 0, 10)),
        ]);
    }

    /**
     * Enough of an order number to tell one of your own orders from another.
     *
     * A WhatsApp list row holds 24 characters. PicAssist numbers its own
     * orders "L1002" and there is room to spare, but a LaundryMate order is
     * "LM-20270102-00002" — seventeen of them — which left
     * "#LM-20270102-00002 · Ir…" and no way to see which order was which.
     * The date is the same for every order placed that day, so the tail is
     * the part that distinguishes them. The full number is still shown
     * everywhere it is quoted.
     */
    private function shortCode(string $code): string
    {
        if (mb_strlen($code) <= 10) {
            return $code;
        }
        $parts = explode('-', $code);
        $tail = end($parts) ?: $code;

        return mb_strlen($tail) >= 3 ? $tail : mb_substr($code, -6);
    }

    private function timeline(array $o): string
    {
        if ($o['status'] === 'cancelled') {
            return '❌ Cancelled on '.$this->fmtStamp($o['updatedAt']);
        }
        $reached = [];
        foreach ($o['history'] as $h) {
            $reached[$h['status']] = $h['at'];
        }
        $pipe = $this->pipeline($o);
        $idx = array_search($o['status'], $pipe, true);
        $lines = [];
        foreach ($pipe as $i => $st) {
            $at = $reached[$st] ?? null;
            $lines[] = $i <= $idx ? '✅ '.$this->label($st).($at ? ' · '.$this->fmtStamp($at) : '') : '⚪ '.$this->label($st);
        }

        return implode("\n", $lines);
    }

    private function statusCard(array &$c, array $o): void
    {
        $c['state'] = 'idle';
        $lines = ["Order *#{$o['code']}* · {$o['serviceName']}", 'Status: *'.$this->label($o['status']).'*', '', $this->timeline($o)];
        if ($o['amount'] !== null) {
            $lines[] = '';
            $lines[] = '💰 Amount: '.self::rupees($o['amount']).(! empty($this->s['upiId']) ? " · UPI: {$this->s['upiId']}" : '');
        }
        $cancellable = in_array($o['status'], self::CANCELLABLE, true);
        if ($o['slotLabel'] && $cancellable) {
            $lines[] = '';
            $lines[] = $o['fulfilment'] === 'pickup'
                ? "🛵 {$this->tpl['fulfilment']['pickup']['label']}: {$o['slotLabel']}"
                : "🗓 {$this->tpl['fulfilment']['store']['label']}: {$o['slotLabel']}";
        }
        $buttons = $cancellable
            ? [self::btn("cancel:{$o['code']}", 'Cancel order'), self::btn('menu:main', 'Main menu')]
            : [self::btn('menu:main', 'Main menu'), self::btn('menu:book', $this->tpl['bookButton'])];
        $this->send($c['phone'], ['type' => 'buttons', 'text' => implode("\n", $lines), 'buttons' => $buttons]);
    }

    private function customerCancel(array &$c, string $code): void
    {
        $o = $this->store->getOrder($code);
        if (! $o || $o['phone'] !== $c['phone']) {
            $this->menu($c, 'I could not find that order.');

            return;
        }
        if (! in_array($o['status'], self::CANCELLABLE, true)) {
            $this->menu($c, "Order *#{$o['code']}* can't be cancelled here because it is already ".mb_strtolower($this->label($o['status'])).'. Please call the shop.');

            return;
        }
        $o['status'] = 'cancelled';
        $o['updatedAt'] = $this->iso();
        $o['history'][] = ['status' => 'cancelled', 'at' => $o['updatedAt'], 'by' => 'customer'];
        $this->store->saveOrder($o);
        $this->menu($c, "Order *#{$o['code']}* is cancelled. 👍");
        foreach ($this->s['ownerPhones'] ?? [] as $p) {
            $this->send($p, ['type' => 'text', 'text' => "❌ {$o['customerName']} cancelled order #{$o['code']} ({$o['serviceName']})."]);
        }
        if ($o['fulfilment'] === 'pickup' && ! empty($this->tpl['riderSteps'])) {
            foreach ($this->s['riderPhones'] ?? [] as $p) {
                $this->send($p, ['type' => 'text', 'text' => "❌ #{$o['code']} is cancelled. No need to go."]);
            }
        }
    }

    private function priceList(array &$c): void
    {
        $c['state'] = 'idle';
        $lines = array_map(fn ($sv) => "• {$sv['name']}: ".self::priceText($sv['price'], $sv['unit']), $this->services());
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => "*{$this->s['name']} price list*\n\n".implode("\n", $lines)."\n\n{$this->tpl['priceNote']}",
            'buttons' => [self::btn('menu:book', $this->tpl['bookButton']), self::btn('menu:main', 'Main menu')],
        ]);
    }

    // ---------- owner and delivery staff ----------
    private function nextSteps(array $o, string $role): array
    {
        if ($role === 'owner') {
            return self::nextStatuses($this->tpl, $o);
        }
        $pipe = $this->pipeline($o);
        $i = array_search($o['status'], $pipe, true);
        if ($i === false || $i === count($pipe) - 1) {
            return [];
        }

        return in_array($pipe[$i + 1], $this->tpl['riderSteps'] ?? [], true) ? [$pipe[$i + 1]] : [];
    }

    private function ownerButtons(array $o, string $role): array
    {
        $b = array_map(fn ($st) => self::btn("o:{$o['code']}:{$st}", $this->tpl['ownerActions'][$st] ?? $this->label($st)), $this->nextSteps($o, $role));
        if ($role === 'owner' && in_array($o['status'], self::CANCELLABLE, true)) {
            $b[] = self::btn("o:{$o['code']}:cancelled", 'Cancel order');
        }

        return array_slice($b, 0, 3);
    }

    private function orderDetails(array $o): string
    {
        if (! empty($o['items'])) {
            $n = count($o['items']);
            $head = "*#{$o['code']}* · {$n} ".($n === 1 ? 'item' : 'items').' · '.self::rupees($o['unitPrice'])."\n"
                .implode("\n", array_map(
                    fn ($i) => '• '.(! empty($i['garment']) ? "{$i['garment']} — {$i['name']}" : $i['name'])
                        .' × '.(! empty($i['garment']) ? self::num($i['qty']) : $this->qtyText($i['qty'], $i['unit'])),
                    $o['items'],
                ));
        } else {
            $head = "*#{$o['code']}* · {$o['serviceName']} (".self::priceText($o['unitPrice'], $o['unit']).')';
        }
        $where = $o['fulfilment'] === 'pickup'
            ? "🛵 {$this->tpl['fulfilment']['pickup']['label']}: ".($o['slotLabel'] ?: 'not set')."\n📍 {$o['address']}"
            /*
             * The counter has to know whether the clothes go back out
             * again. A drop-off that is to be delivered looks exactly like
             * one that will be collected until somebody reads this line, and
             * by then the customer is waiting at home for a van nobody sent.
             */
            : "🏪 {$this->tpl['fulfilment']['store']['ownerLine']}".($o['slotLabel'] ? "\n🗓 {$o['slotLabel']}" : '')
                .(! empty($o['deliver']) && ! empty($this->tpl['returnOptions'])
                    ? "\n🛵 {$this->tpl['returnOptions']['deliver']['summary']}\n📍 {$o['address']}"
                    : '');

        return implode("\n", [
            $head,
            "👤 {$o['customerName']} · ".self::displayPhone($o['phone']),
            $where,
            'Status: *'.$this->label($o['status']).'*'.($o['amount'] !== null ? ' · '.self::rupees($o['amount']) : ''),
        ]);
    }

    private function ownerCard(array $o, string $lead): array
    {
        $buttons = $this->ownerButtons($o, 'owner');
        $text = "{$lead}\n\n".$this->orderDetails($o);

        return $buttons ? ['type' => 'buttons', 'text' => $text, 'buttons' => $buttons] : ['type' => 'text', 'text' => $text];
    }

    private function riderCard(array $o, string $lead): array
    {
        $maps = $o['address'] ? "\n🗺 https://maps.google.com/?q=".rawurlencode($o['address']) : '';
        $buttons = $this->ownerButtons($o, 'rider');
        $text = "{$lead}\n\n".$this->orderDetails($o).$maps;

        return $buttons ? ['type' => 'buttons', 'text' => $text, 'buttons' => $buttons] : ['type' => 'text', 'text' => $text];
    }

    private function statusWordFor(string $st): string
    {
        foreach ($this->tpl['statusWords'] as $w => $v) {
            if ($v === $st) {
                return $w;
            }
        }

        return $st;
    }

    private function wordList(): string
    {
        return implode(', ', array_slice(array_values(array_filter(array_keys($this->tpl['statusWords']), fn ($w) => ! str_contains($w, '_'))), 0, 10));
    }

    private function staffHelp(string $phone, string $role): void
    {
        $ex = $this->tpl['orderPrefix'].'1001';
        if ($role === 'rider') {
            $words = array_map(fn ($st) => "• *{$ex} ".$this->statusWordFor($st).'*: mark '.mb_strtolower($this->label($st)), $this->tpl['riderSteps'] ?? []);
            $this->send($phone, [
                'type' => 'buttons',
                'text' => "🛵 {$this->tpl['staffLabel']} mode for *{$this->s['name']}*\n\n• *orders*: your tasks\n".implode("\n", $words),
                'buttons' => [self::btn('o:orders', 'My tasks')],
            ]);

            return;
        }
        $bill = ! empty($this->tpl['billAt']) ? "\n• *{$ex} ".$this->statusWordFor($this->tpl['billAt']).' 180*: update status and bill' : '';
        $svc = $this->services()[0] ?? null;
        $priceWord = mb_strtolower($svc['synonyms'][0] ?? ($svc['name'] ?? 'item'));
        $this->send($phone, [
            'type' => 'buttons',
            'text' => "👋 Owner mode for *{$this->s['name']}*\n\n• *orders*: open orders\n• *{$ex}*: open one order{$bill}\n• *prices*: see prices\n• *price {$priceWord} 12*: change a price\n• *reply 9876543210 message*: message a customer\n\nStatus words: ".$this->wordList(),
            'buttons' => [self::btn('o:orders', 'Open orders')],
        ]);
    }

    private function openOrders(string $role): array
    {
        $all = $this->store->listOrders(null, true);

        return $role === 'rider'
            ? array_values(array_filter($all, fn ($o) => $o['fulfilment'] === 'pickup' && $this->nextSteps($o, 'rider')))
            : $all;
    }

    private function handleStaff(string $phone, array $msg, string $role): void
    {
        $me = $this->customer($phone);
        $me['lastInboundAt'] = $this->iso();
        if (! $me['name']) {
            $me['name'] = $role === 'owner' ? 'Owner' : $this->tpl['staffLabel'];
        }
        $text = $msg['type'] === 'text' ? trim($msg['text']) : '';
        $billAt = $this->tpl['billAt'] ?? null;

        if ($msg['type'] === 'button') {
            $parts = explode(':', $msg['id']);
            if ($parts[0] === 'o' && ($parts[1] ?? '') === 'orders') {
                $this->listOpen($phone, $role);
            } elseif ($parts[0] === 'o' && count($parts) === 3) {
                $o = $this->store->getOrder($parts[1]);
                if (! $o) {
                    $this->send($phone, ['type' => 'text', 'text' => 'Order not found.']);
                } elseif ($parts[2] === 'view') {
                    $this->send($phone, $role === 'owner' ? $this->ownerCard($o, '📋 Order') : $this->riderCard($o, '📋 Task'));
                } elseif ($parts[2] === 'skip' && $billAt) {
                    $this->applyStatus($o, $billAt, null, $role, $phone);
                } else {
                    $this->staffSet($me, $o, $parts[2], null, $role);
                }
            } else {
                $this->staffHelp($phone, $role);
            }
            $this->store->saveCustomer($me);

            return;
        }

        if ($me['state'] === 'await_amount' && ! empty($me['ctx']['code']) && $billAt) {
            $n = preg_replace('/[₹,\s]|rs\.?/iu', '', $text);
            $o = $this->store->getOrder($me['ctx']['code']);
            $me['state'] = 'idle';
            $me['ctx'] = [];
            if ($o && is_numeric($n) && (float) $n > 0) {
                $this->applyStatus($o, $billAt, (int) round((float) $n), $role, $phone);
                $this->store->saveCustomer($me);

                return;
            }
            if ($o && preg_match('/^skip$/i', $text)) {
                $this->applyStatus($o, $billAt, null, $role, $phone);
                $this->store->saveCustomer($me);

                return;
            }
        }

        if ($text === '' || preg_match(self::GREETING, $text) || preg_match('/^help$/i', $text)) {
            $this->staffHelp($phone, $role);
        } elseif (preg_match('/^(orders|open|today|tasks|list)$/i', $text)) {
            $this->listOpen($phone, $role);
        } elseif ($role === 'owner' && preg_match('/^prices?$/i', $text)) {
            $this->send($phone, ['type' => 'text', 'text' => implode("\n", array_map(
                fn ($sv) => "• {$sv['name']} ({$sv['code']}): ".self::priceText($sv['price'], $sv['unit']),
                $this->services(),
            ))]);
        } elseif ($role === 'owner' && preg_match('/^price\s+(.+?)\s+(\d+)$/iu', $text, $m)) {
            $sv = $this->matchService($m[1]);
            if (! $sv) {
                foreach ($this->services() as $x) {
                    if (strtolower($x['code']) === strtolower($m[1])) {
                        $sv = $x;
                    }
                }
            }
            if (! $sv) {
                $this->send($phone, ['type' => 'text', 'text' => "I couldn't find a service called \"{$m[1]}\". Type *prices* to see the list."]);
            } else {
                $sv['price'] = (int) $m[2];
                $this->store->saveService($sv);
                $this->send($phone, ['type' => 'text', 'text' => "✅ {$sv['name']} is now ".self::priceText($sv['price'], $sv['unit']).'.']);
            }
        } elseif ($role === 'owner' && preg_match('/^reply\s+(\+?\d[\d\s-]{8,15}\d)\s+(.+)$/isu', $text, $m)) {
            $to = self::normalizePhone($m[1]);
            $this->send($to, ['type' => 'text', 'text' => trim($m[2])."\n\n— {$this->s['name']}"]);
            $this->send($phone, ['type' => 'text', 'text' => '✅ Sent to '.self::displayPhone($to).'.']);
        } elseif (preg_match('/^#?([a-z]\d{3,})\b\s*([a-z_]+)?\s*(?:rs\.?|₹)?\s*(\d+)?/iu', $text, $m)) {
            $code = strtoupper($m[1]);
            $o = $this->store->getOrder($code);
            if (! $o) {
                $this->send($phone, ['type' => 'text', 'text' => "Order {$code} not found."]);
            } elseif (empty($m[2])) {
                $this->send($phone, $role === 'owner' ? $this->ownerCard($o, '📋 Order') : $this->riderCard($o, '📋 Task'));
            } else {
                $word = $this->tpl['statusWords'][strtolower($m[2])] ?? null;
                if (! $word) {
                    $this->send($phone, ['type' => 'text', 'text' => "I don't know the status \"{$m[2]}\". Use: ".$this->wordList().'.']);
                } else {
                    $this->staffSet($me, $o, $word, ! empty($m[3]) ? (int) $m[3] : null, $role, true);
                }
            }
        } else {
            $this->staffHelp($phone, $role);
        }
        $this->store->saveCustomer($me);
    }

    private function listOpen(string $phone, string $role): void
    {
        $list = $this->openOrders($role);
        if (! $list) {
            $this->send($phone, ['type' => 'text', 'text' => $role === 'owner' ? 'No open orders right now. 🎉' : 'No tasks for you right now.']);

            return;
        }
        $n = count($list);
        $pick = mb_strtolower($this->tpl['fulfilment']['pickup']['label']);
        $this->send($phone, [
            'type' => 'list',
            'text' => "{$n} open ".($n === 1 ? 'order' : 'orders').'. Tap one to update it.',
            'button' => 'Open orders',
            'rows' => array_map(fn ($o) => self::row(
                "o:{$o['code']}:view",
                "#{$o['code']} · {$o['customerName']}",
                "{$o['serviceName']} · ".$this->label($o['status']).($o['fulfilment'] === 'pickup' ? " · {$pick}" : ''),
            ), array_slice($list, 0, 10)),
        ]);
    }

    /** A staff member asked for a status. "done" means the last step of that order's pipeline. */
    private function staffSet(array &$me, array $o, string $wanted, ?int $amount, string $role, bool $typed = false): void
    {
        $pipe = $this->pipeline($o);
        $status = $wanted;
        if ($status === 'done' || (! in_array($status, $pipe, true) && $status !== 'cancelled' && in_array($status, self::FINAL, true))) {
            $status = end($pipe);
        }
        if ($role === 'rider' && ! in_array($status, $this->tpl['riderSteps'] ?? [], true)) {
            $labels = implode(', ', array_map(fn ($st) => mb_strtolower($this->label($st)), $this->tpl['riderSteps'] ?? []));
            $this->send($me['phone'], ['type' => 'text', 'text' => 'You can mark orders as '.($labels ?: 'nothing yet').'.']);

            return;
        }
        if ($status === ($this->tpl['billAt'] ?? null) && $amount === null && $o['amount'] === null && ! $typed && $role === 'owner') {
            $me['state'] = 'await_amount';
            $me['ctx'] = ['code' => $o['code']];
            $this->send($me['phone'], [
                'type' => 'buttons',
                'text' => "What's the final bill for *#{$o['code']}*? Type the amount, for example *180*.\nPia will send it to {$o['customerName']} with the ".mb_strtolower($this->label($status)).' message.',
                'buttons' => [self::btn("o:{$o['code']}:skip", 'Skip amount')],
            ]);

            return;
        }
        $this->applyStatus($o, $status, $amount, $role, $me['phone']);
    }

    /** Moves an order to a new status and tells the customer, the other staff and the person who changed it. */
    private function applyStatus(array $o, string $status, ?int $amount, string $by, ?string $actor): void
    {
        $pipe = $this->pipeline($o);
        $from = array_search($o['status'], $pipe, true);
        $to = array_search($status, $pipe, true);
        $ok = $status === 'cancelled'
            ? ! in_array($o['status'], self::FINAL, true)
            : ($from !== false && $to !== false && $to > $from);
        if (! $ok) {
            if ($actor) {
                $this->send($actor, ['type' => 'text', 'text' => "#{$o['code']} is already *".$this->label($o['status'])."*, so it can't be marked ".mb_strtolower($this->label($status)).'.']);
            }

            return;
        }
        $o['status'] = $status;
        if ($amount !== null) {
            $o['amount'] = $amount;
        }
        $o['updatedAt'] = $this->iso();
        $o['history'][] = ['status' => $status, 'at' => $o['updatedAt'], 'by' => $by];
        $this->store->saveOrder($o);

        $c = $this->store->getCustomer($o['phone']);
        $amountLine = $o['amount'] !== null && in_array($status, $this->tpl['amountOn'] ?? [], true)
            ? "\n💰 Amount: ".self::rupees($o['amount']).(! empty($this->s['upiId']) ? "\nPay by UPI to *{$this->s['upiId']}* or in cash." : '')
            : '';
        $tpl = $this->tpl['customerUpdates']["{$status}_{$this->route($o)}"]
            ?? $this->tpl['customerUpdates']["{$status}_{$o['fulfilment']}"]
            ?? $this->tpl['customerUpdates'][$status]
            ?? null;
        if ($tpl) {
            $this->send($o['phone'], ['type' => 'text', 'text' => $this->fill($tpl, [
                'code' => $o['code'], 'name' => self::firstName($c['name'] ?? $o['customerName']), 'shop' => $this->s['name'],
                'address' => $this->s['address'], 'hours' => $this->s['hours'], 'slot' => $o['slotLabel'] ?? '', 'amount' => $amountLine,
                'review' => ! empty($this->s['reviewUrl']) ? "\n\n⭐ Happy with our service? Please leave us a review: {$this->s['reviewUrl']}" : '',
            ])]);
        }
        if ($actor) {
            $this->send($actor, in_array($actor, $this->s['ownerPhones'] ?? [], true)
                ? $this->ownerCard($o, "✅ Updated #{$o['code']}")
                : $this->riderCard($o, "✅ Updated #{$o['code']}"));
        }
        foreach ($this->s['ownerPhones'] ?? [] as $p) {
            if ($p !== $actor) {
                $this->send($p, ['type' => 'text', 'text' => "ℹ️ #{$o['code']} is now *".$this->label($status)."* (by {$by})."]);
            }
        }
        if ($o['fulfilment'] === 'pickup' && ! empty($this->tpl['riderSteps'])) {
            foreach ($this->s['riderPhones'] ?? [] as $p) {
                if ($p === $actor) {
                    continue;
                }
                if (! empty($this->tpl['riderNotices'][$status])) {
                    $this->send($p, $this->riderCard($o, $this->tpl['riderNotices'][$status]));
                }
                if ($status === 'cancelled') {
                    $this->send($p, ['type' => 'text', 'text' => "❌ #{$o['code']} is cancelled."]);
                }
            }
        }
    }
}
