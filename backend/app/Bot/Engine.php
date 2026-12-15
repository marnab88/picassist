<?php

namespace App\Bot;

use DateTimeImmutable;

/**
 * PicAssist WhatsApp bot engine (PHP twin of frontend/lib/bot/engine.ts).
 *
 * Pure logic: given who sent what, it reads and writes the store and returns the messages to send,
 * as ['to' => phone, 'message' => [...]]. It knows nothing about WhatsApp's API.
 * Keep it in step with engine.ts: both must pass tests/Bot/scenarios.json.
 */
class Engine
{
    private const DONE = ['delivered', 'collected', 'cancelled'];

    private const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    private const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    public const GREETING = '/^(hi+|hii+|hello+|hey+|helo|hlo|namaste|namaskar|start|menu|main menu|0|hai|hy)[.!\s]*$/iu';

    private const YES = '/^(yes|y|ok|okay|confirm|haan|ha|han|ji|haa|sure|done|book|correct)\b/iu';

    private const NO = '/^(no|n|nahi|nhi|cancel|stop|nope|mat)\b/iu';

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

    /** ₹ with Indian digit grouping (1,23,456). */
    private static function rupees(int|float $n): string
    {
        $neg = $n < 0;
        $n = abs($n);
        $int = (string) floor($n);
        $dec = fmod($n, 1) ? '.'.substr(number_format(fmod($n, 1), 2), 2) : '';
        if (strlen($int) > 3) {
            $last = substr($int, -3);
            $rest = substr($int, 0, -3);
            $rest = preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', $rest);
            $int = "{$rest},{$last}";
        }

        return ($neg ? '-' : '').'₹'.$int.$dec;
    }

    private static function firstName(?string $n): string
    {
        return $n ? explode(' ', $n)[0] : 'there';
    }

    private function iso(?int $ts = null): string
    {
        return gmdate('Y-m-d\TH:i:s', $ts ?? $this->nowTs).'.000Z';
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

    /** Next pickup slots over the coming 4 days that start at least an hour from now. */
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

    private function matchService(string $text): ?array
    {
        $t = ' '.preg_replace('/\s+/u', ' ', preg_replace('/[^a-z0-9&\x{0900}-\x{097F} ]/u', ' ', mb_strtolower($text))).' ';
        $best = null;
        $bestLen = 0;
        foreach ($this->services() as $sv) {
            $words = array_merge([mb_strtolower($sv['name']), str_replace('_', ' ', strtolower($sv['code']))], $sv['synonyms'] ?? []);
            foreach ($words as $w) {
                $w = mb_strtolower($w);
                if (mb_strlen($w) > $bestLen && str_contains($t, " {$w} ")) {
                    $best = $sv;
                    $bestLen = mb_strlen($w);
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

    private function pipeline(array $o): array
    {
        return $this->tpl['pipelines'][$o['fulfilment']];
    }

    private function label(string $status): string
    {
        return $this->tpl['statusLabels'][$status] ?? $status;
    }

    private function fill(string $text, array $vars): string
    {
        return preg_replace_callback('/\{(\w+)\}/', fn ($m) => $vars[$m[1]] ?? '', $text);
    }

    // ---------- entry points ----------
    /** A WhatsApp message arrived. $msg: ['type'=>'text','text'=>…] | ['type'=>'button','id'=>…] | ['type'=>'location','lat'=>…,'lng'=>…,'address'?,'name'?] */
    public function handle(string $fromRaw, array $msg): array
    {
        $this->out = [];
        $from = self::normalizePhone($fromRaw);
        $role = $this->role($from);
        $role === 'customer' ? $this->handleCustomer($from, $msg) : $this->handleStaff($from, $msg, $role);

        return $this->out;
    }

    /** The owner changed an order from the owner page. */
    public function ownerUpdate(string $code, string $status, ?int $amount, string $by = 'owner page'): array
    {
        $this->out = [];
        $o = $this->store->getOrder($code);
        if ($o) {
            $this->applyStatus($o, $status, $amount, $by, null);
        }

        return $this->out;
    }

    /** The owner wrote to a customer from the owner page. */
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
            'buttons' => [self::btn('menu:book', 'Book a service'), self::btn('menu:status', 'Track my order'), $third],
            'footer' => 'Type menu anytime to start again',
        ]);
    }

    private function onText(array &$c, string $text): void
    {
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
            case 'choose_fulfilment':
                $t = mb_strtolower($text);
                if (preg_match('/pick|ghar|home|door|collect from|le jao|aake/u', $t)) {
                    $this->chooseFulfilment($c, 'pickup');

                    return;
                }
                if (preg_match('/visit|store|shop|drop|myself|aaunga|aaungi|khud/u', $t)) {
                    $this->chooseFulfilment($c, 'store');

                    return;
                }
                $this->askFulfilment($c, 'Please tap one of the options below 👇');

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
                $this->send($c['phone'], ['type' => 'text', 'text' => 'Please send your full pickup address: house number, street and a landmark. Or share your location 📍']);

                return;
            case 'choose_slot':
                $this->askSlot($c, 'Please choose a pickup time from the list 👇');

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
        if (preg_match('/status|track|\bready\b|\bkab\b|where is my|mera order|my order|order kaha/u', $t)) {
            return 'status';
        }
        if (preg_match('/price|rate|cost|charge|kitna|kitne|how much|list|paisa/u', $t)) {
            return 'prices';
        }
        if (preg_match('/timing|time|open|close|khula|band|hours/u', $t)) {
            return 'hours';
        }
        if (preg_match('/address|location|where|kahan|kaha|direction|map/u', $t)) {
            return 'address';
        }
        if (preg_match('/book|pick ?up|order|iron|wash|press|clean|kapd|dhul|dhona|laundry/u', $t) || $this->matchService($text)) {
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
                    'text' => "🕘 We're open {$this->s['hours']}.\n📍 {$this->s['address']}{$maps}",
                    'buttons' => [self::btn('menu:book', 'Book a service'), self::btn('menu:prices', 'Price list')],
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
            'buttons' => [self::btn('menu:book', 'Book a service'), self::btn('menu:status', 'Track my order'), self::btn('menu:prices', 'Price list')],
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
        if ($kind === 'ful' && ! empty($c['ctx']['service'])) {
            $this->chooseFulfilment($c, $arg);

            return;
        }
        if ($kind === 'addr' && ! empty($c['ctx']['service'])) {
            if ($arg === 'saved' && $c['address']) {
                $this->useAddress($c, $c['address']);

                return;
            }
            $c['state'] = 'ask_address';
            $this->send($c['phone'], ['type' => 'text', 'text' => 'Please send your pickup address: house number, street and a landmark. Or share your location 📍']);

            return;
        }
        if ($kind === 'slot' && ! empty($c['ctx']['service'])) {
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
    private function startBooking(array &$c): void
    {
        $c['state'] = 'choose_service';
        $c['ctx'] = [];
        $rows = array_map(
            fn ($sv) => self::row("svc:{$sv['code']}", $sv['name'], self::rupees($sv['price'])." per {$sv['unit']}".(! empty($sv['description']) ? " · {$sv['description']}" : '')),
            array_slice($this->services(), 0, 10),
        );
        $this->send($c['phone'], [
            'type' => 'list',
            'text' => "Which service do you need?\n\n{$this->tpl['priceNote']}",
            'button' => 'See services',
            'rows' => $rows,
        ]);
    }

    private function chooseService(array &$c, array $sv): void
    {
        $c['ctx'] = ['service' => $sv['code']];
        $modes = array_values(array_filter(['store', 'pickup'], fn ($f) => $this->tpl['fulfilment'][$f]['enabled']
            && ($f === 'store' ? ($this->s['storeEnabled'] ?? true) : ($this->s['pickupEnabled'] ?? true))));
        if (count($modes) === 1) {
            $this->chooseFulfilment($c, $modes[0]);

            return;
        }
        $desc = ! empty($sv['description']) ? " ({$sv['description']})" : '';
        $this->askFulfilment($c, "*{$sv['name']}*: ".self::rupees($sv['price'])." per {$sv['unit']}{$desc}.");
    }

    private function askFulfilment(array &$c, string $lead): void
    {
        $c['state'] = 'choose_fulfilment';
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => "{$lead}\n\n{$this->tpl['fulfilmentQuestion']}",
            'buttons' => [
                self::btn('ful:store', $this->tpl['fulfilment']['store']['button']),
                self::btn('ful:pickup', $this->tpl['fulfilment']['pickup']['button']),
                self::btn('menu:main', 'Main menu'),
            ],
        ]);
    }

    private function chooseFulfilment(array &$c, string $f): void
    {
        $c['ctx']['fulfilment'] = $f === 'pickup' ? 'pickup' : 'store';
        if ($c['ctx']['fulfilment'] === 'store') {
            $this->showSummary($c);

            return;
        }
        if ($c['address']) {
            $c['state'] = 'choose_address';
            $this->send($c['phone'], [
                'type' => 'buttons',
                'text' => "Shall we pick up from your saved address?\n📍 {$c['address']}",
                'buttons' => [self::btn('addr:saved', 'Yes, same address'), self::btn('addr:new', 'New address')],
            ]);

            return;
        }
        $c['state'] = 'ask_address';
        $this->send($c['phone'], ['type' => 'text', 'text' => 'Please send your pickup address: house number, street and a landmark. Or share your location 📍']);
    }

    private function useAddress(array &$c, string $address): void
    {
        $c['address'] = $address;
        $c['ctx']['address'] = $address;
        if (empty($this->s['pickupSlots'])) {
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
        $this->send($c['phone'], [
            'type' => 'list',
            'text' => "{$lead}\n\nWhen should our delivery person come to pick up your {$this->tpl['itemsWord']}?",
            'button' => 'Choose time',
            'rows' => array_map(fn ($x) => self::row($x['id'], $x['label']), $list),
        ]);
    }

    private function summaryLines(array $c): string
    {
        $sv = $this->service($c['ctx']['service'] ?? null);
        $lines = ['🧺 *'.($sv['name'] ?? '').'* ('.self::rupees($sv['price'] ?? 0).' per '.($sv['unit'] ?? '').')'];
        if (($c['ctx']['fulfilment'] ?? '') === 'pickup') {
            $lines[] = '🛵 Pickup: '.($c['ctx']['slot'] ?? '');
            $lines[] = '📍 '.($c['ctx']['address'] ?? '');
        } else {
            $lines[] = '🏪 '.$this->tpl['fulfilment']['store']['summary'];
            $lines[] = "📍 {$this->s['address']}";
            $lines[] = "🕘 {$this->s['hours']}";
        }

        return implode("\n", $lines);
    }

    private function showSummary(array &$c): void
    {
        $c['state'] = 'confirm';
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => "Please confirm your order:\n\n".$this->summaryLines($c)."\n\n{$this->tpl['priceNote']}",
            'buttons' => [self::btn('confirm:yes', 'Confirm order'), self::btn('confirm:no', 'Cancel')],
        ]);
    }

    private function confirm(array &$c): void
    {
        $sv = $this->service($c['ctx']['service'] ?? null);
        if (! $sv) {
            $this->startBooking($c);

            return;
        }
        $at = $this->iso();
        $code = $this->tpl['orderPrefix'].$this->store->nextOrderNumber();
        $pickup = ($c['ctx']['fulfilment'] ?? '') === 'pickup';
        $o = [
            'code' => $code, 'phone' => $c['phone'], 'customerName' => $c['name'] ?: 'Customer', 'serviceCode' => $sv['code'],
            'serviceName' => $sv['name'], 'unit' => $sv['unit'], 'unitPrice' => $sv['price'], 'fulfilment' => $pickup ? 'pickup' : 'store',
            'address' => $pickup ? ($c['ctx']['address'] ?? $c['address']) : null, 'slotLabel' => $pickup ? ($c['ctx']['slot'] ?? null) : null,
            'status' => 'placed', 'amount' => null, 'createdAt' => $at, 'updatedAt' => $at,
            'history' => [['status' => 'placed', 'at' => $at, 'by' => 'customer']],
        ];
        $summary = $this->summaryLines($c);
        $this->store->saveOrder($o);
        $c['lastOrderCode'] = $code;
        $c['state'] = 'idle';
        $c['ctx'] = [];
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => "✅ Order *#{$code}* is confirmed!\n\n{$summary}\n\nI'll message you here at every step. Type *status* anytime to check your order.",
            'buttons' => [self::btn("status:{$code}", 'Track this order'), self::btn('menu:book', 'Book another')],
        ]);
        foreach ($this->s['ownerPhones'] ?? [] as $p) {
            $this->send($p, $this->ownerCard($o, '🆕 New order'));
        }
        if ($pickup) {
            foreach ($this->s['riderPhones'] ?? [] as $p) {
                $this->send($p, $this->riderCard($o, '🛵 New pickup'));
            }
        }
    }

    private function repeat(array &$c): void
    {
        $last = $c['lastOrderCode'] ? $this->store->getOrder($c['lastOrderCode']) : null;
        $sv = $last ? $this->service($last['serviceCode']) : null;
        if (! $last || ! $sv) {
            $this->startBooking($c);

            return;
        }
        $c['ctx'] = ['service' => $sv['code'], 'fulfilment' => $last['fulfilment']];
        if ($last['fulfilment'] === 'pickup') {
            $addr = $last['address'] ?: $c['address'];
            if ($addr) {
                $c['ctx']['address'] = $addr;
                $this->askSlot($c, "Repeating your last order: *{$sv['name']}*, pickup from 📍 {$addr}");

                return;
            }
            $this->chooseFulfilment($c, 'pickup');

            return;
        }
        $this->showSummary($c);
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
                'buttons' => [self::btn('menu:book', 'Book a service'), self::btn('menu:prices', 'Price list')],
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
            'rows' => array_map(fn ($o) => self::row("status:{$o['code']}", "#{$o['code']} · {$o['serviceName']}", $this->label($o['status'])), array_slice($list, 0, 10)),
        ]);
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
        if ($o['fulfilment'] === 'pickup' && $o['slotLabel'] && $o['status'] === 'placed') {
            $lines[] = '';
            $lines[] = "🛵 Pickup: {$o['slotLabel']}";
        }
        $buttons = $o['status'] === 'placed'
            ? [self::btn("cancel:{$o['code']}", 'Cancel order'), self::btn('menu:main', 'Main menu')]
            : [self::btn('menu:main', 'Main menu'), self::btn('menu:book', 'Book a service')];
        $this->send($c['phone'], ['type' => 'buttons', 'text' => implode("\n", $lines), 'buttons' => $buttons]);
    }

    private function customerCancel(array &$c, string $code): void
    {
        $o = $this->store->getOrder($code);
        if (! $o || $o['phone'] !== $c['phone']) {
            $this->menu($c, 'I could not find that order.');

            return;
        }
        if ($o['status'] !== 'placed') {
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
        if ($o['fulfilment'] === 'pickup') {
            foreach ($this->s['riderPhones'] ?? [] as $p) {
                $this->send($p, ['type' => 'text', 'text' => "❌ Pickup for #{$o['code']} is cancelled. No need to go."]);
            }
        }
    }

    private function priceList(array &$c): void
    {
        $c['state'] = 'idle';
        $lines = array_map(fn ($sv) => "• {$sv['name']}: ".self::rupees($sv['price'])." per {$sv['unit']}", $this->services());
        $this->send($c['phone'], [
            'type' => 'buttons',
            'text' => "*{$this->s['name']} price list*\n\n".implode("\n", $lines)."\n\n{$this->tpl['priceNote']}",
            'buttons' => [self::btn('menu:book', 'Book a service'), self::btn('menu:main', 'Main menu')],
        ]);
    }

    // ---------- owner and delivery staff ----------
    private function nextSteps(array $o, string $role): array
    {
        $pipe = $this->pipeline($o);
        $i = array_search($o['status'], $pipe, true);
        if ($i === false || $i === count($pipe) - 1) {
            return [];
        }
        $ahead = array_slice($pipe, $i + 1);
        if ($role === 'rider') {
            return array_slice(array_values(array_filter($ahead, fn ($st) => in_array($st, ['picked_up', 'out_for_delivery', 'delivered'], true))), 0, 1);
        }
        $steps = [$ahead[0]];
        if ($ahead[0] !== 'ready' && in_array('ready', $ahead, true)) {
            $steps[] = 'ready';
        }

        return $steps;
    }

    private function ownerButtons(array $o, string $role): array
    {
        $b = array_map(fn ($st) => self::btn("o:{$o['code']}:{$st}", $this->tpl['ownerActions'][$st] ?? $this->label($st)), $this->nextSteps($o, $role));
        if ($role === 'owner' && $o['status'] === 'placed') {
            $b[] = self::btn("o:{$o['code']}:cancelled", 'Cancel order');
        }

        return array_slice($b, 0, 3);
    }

    private function orderDetails(array $o): string
    {
        return implode("\n", [
            "*#{$o['code']}* · {$o['serviceName']} (".self::rupees($o['unitPrice'])." per {$o['unit']})",
            "👤 {$o['customerName']} · ".self::displayPhone($o['phone']),
            $o['fulfilment'] === 'pickup' ? '🛵 Pickup: '.($o['slotLabel'] ?: 'not set')."\n📍 {$o['address']}" : '🏪 Customer will drop off at the store',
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

    private function staffHelp(string $phone, string $role): void
    {
        if ($role === 'rider') {
            $this->send($phone, [
                'type' => 'buttons',
                'text' => "🛵 Delivery mode for *{$this->s['name']}*\n\n• *orders*: your pickups and deliveries\n• *L1001 picked*: mark picked up\n• *L1001 delivered*: mark delivered",
                'buttons' => [self::btn('o:orders', 'My tasks')],
            ]);

            return;
        }
        $this->send($phone, [
            'type' => 'buttons',
            'text' => "👋 Owner mode for *{$this->s['name']}*\n\n• *orders*: open orders\n• *L1001*: open one order\n• *L1001 ready 180*: update status and bill\n• *prices*: see prices\n• *price iron 12*: change a price\n• *reply 9876543210 message*: message a customer\n\nStatus words: picked, received, process, ready, out, delivered, collected, cancel",
            'buttons' => [self::btn('o:orders', 'Open orders')],
        ]);
    }

    private function openOrders(string $role): array
    {
        $all = $this->store->listOrders(null, true);

        return $role === 'rider'
            ? array_values(array_filter($all, fn ($o) => $o['fulfilment'] === 'pickup' && in_array($o['status'], ['placed', 'ready', 'out_for_delivery'], true)))
            : $all;
    }

    private function handleStaff(string $phone, array $msg, string $role): void
    {
        $me = $this->customer($phone);
        $me['lastInboundAt'] = $this->iso();
        if (! $me['name']) {
            $me['name'] = $role === 'owner' ? 'Owner' : 'Delivery';
        }
        $text = $msg['type'] === 'text' ? trim($msg['text']) : '';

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
                } elseif ($parts[2] === 'ready_skip') {
                    $this->applyStatus($o, 'ready', null, $role, $phone);
                } else {
                    $this->staffSet($me, $o, $parts[2], null, $role);
                }
            } else {
                $this->staffHelp($phone, $role);
            }
            $this->store->saveCustomer($me);

            return;
        }

        if ($me['state'] === 'await_amount' && ! empty($me['ctx']['code'])) {
            $n = preg_replace('/[₹,\s]|rs\.?/iu', '', $text);
            $o = $this->store->getOrder($me['ctx']['code']);
            $me['state'] = 'idle';
            $me['ctx'] = [];
            if ($o && is_numeric($n) && (float) $n > 0) {
                $this->applyStatus($o, 'ready', (int) round((float) $n), $role, $phone);
                $this->store->saveCustomer($me);

                return;
            }
            if ($o && preg_match('/^skip$/i', $text)) {
                $this->applyStatus($o, 'ready', null, $role, $phone);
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
                fn ($sv) => "• {$sv['name']} ({$sv['code']}): ".self::rupees($sv['price'])." per {$sv['unit']}",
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
                $this->send($phone, ['type' => 'text', 'text' => "✅ {$sv['name']} is now ".self::rupees($sv['price'])." per {$sv['unit']}."]);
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
                    $this->send($phone, ['type' => 'text', 'text' => "I don't know the status \"{$m[2]}\". Use: picked, received, process, ready, out, delivered, collected or cancel."]);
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
            $this->send($phone, ['type' => 'text', 'text' => $role === 'owner' ? 'No open orders right now. 🎉' : 'No pickups or deliveries right now.']);

            return;
        }
        $n = count($list);
        $this->send($phone, [
            'type' => 'list',
            'text' => "{$n} open ".($n === 1 ? 'order' : 'orders').'. Tap one to update it.',
            'button' => 'Open orders',
            'rows' => array_map(fn ($o) => self::row(
                "o:{$o['code']}:view",
                "#{$o['code']} · {$o['customerName']}",
                "{$o['serviceName']} · ".$this->label($o['status']).($o['fulfilment'] === 'pickup' ? ' · pickup' : ''),
            ), array_slice($list, 0, 10)),
        ]);
    }

    /** A staff member asked for a status. "done" means the last step of that order's pipeline. */
    private function staffSet(array &$me, array $o, string $wanted, ?int $amount, string $role, bool $typed = false): void
    {
        $status = $wanted;
        if ($status === 'done') {
            $pipe = $this->pipeline($o);
            $status = end($pipe);
        }
        if ($status === 'delivered' && $o['fulfilment'] === 'store') {
            $status = 'collected';
        }
        if ($status === 'collected' && $o['fulfilment'] === 'pickup') {
            $status = 'delivered';
        }
        if ($role === 'rider' && ! in_array($status, ['picked_up', 'out_for_delivery', 'delivered'], true)) {
            $this->send($me['phone'], ['type' => 'text', 'text' => 'Delivery staff can mark orders as picked up, out for delivery or delivered.']);

            return;
        }
        if ($status === 'ready' && $amount === null && ! $typed && $role === 'owner') {
            $me['state'] = 'await_amount';
            $me['ctx'] = ['code' => $o['code']];
            $this->send($me['phone'], [
                'type' => 'buttons',
                'text' => "What's the final bill for *#{$o['code']}*? Type the amount, for example *180*.\nPia will send it to {$o['customerName']} with the ready message.",
                'buttons' => [self::btn("o:{$o['code']}:ready_skip", 'Skip amount')],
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
            ? ! in_array($o['status'], self::DONE, true)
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
        $amountLine = $o['amount'] !== null && in_array($status, ['ready', 'out_for_delivery'], true)
            ? "\n💰 Amount: ".self::rupees($o['amount']).(! empty($this->s['upiId']) ? "\nPay by UPI to *{$this->s['upiId']}* or in cash." : '')
            : '';
        $key = $status === 'ready' ? "ready_{$o['fulfilment']}" : $status;
        $tpl = $this->tpl['customerUpdates'][$key] ?? null;
        if ($tpl) {
            $this->send($o['phone'], ['type' => 'text', 'text' => $this->fill($tpl, [
                'code' => $o['code'], 'name' => self::firstName($c['name'] ?? $o['customerName']), 'shop' => $this->s['name'],
                'address' => $this->s['address'], 'hours' => $this->s['hours'], 'amount' => $amountLine,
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
        if ($o['fulfilment'] === 'pickup') {
            foreach ($this->s['riderPhones'] ?? [] as $p) {
                if ($p === $actor) {
                    continue;
                }
                if ($status === 'ready') {
                    $this->send($p, $this->riderCard($o, '📦 Ready to deliver'));
                }
                if ($status === 'cancelled') {
                    $this->send($p, ['type' => 'text', 'text' => "❌ #{$o['code']} is cancelled."]);
                }
            }
        }
    }
}
