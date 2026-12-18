<?php

namespace App\Bot;

/** In-memory store, used by the scenario tests. */
class ArrayStore implements BotStore
{
    private const DONE = ['delivered', 'collected', 'completed', 'cancelled'];

    public function __construct(
        public array $settings,
        public array $services,
        public array $customers = [],
        public array $orders = [],
        public int $seq = 1000,
    ) {}

    public function getSettings(): array { return $this->settings; }

    public function listServices(): array { return array_values($this->services); }

    public function saveService(array $service): void
    {
        foreach ($this->services as $i => $s) {
            if ($s['code'] === $service['code']) { $this->services[$i] = $service; return; }
        }
        $this->services[] = $service;
    }

    public function getCustomer(string $phone): ?array { return $this->customers[$phone] ?? null; }

    public function saveCustomer(array $customer): void { $this->customers[$customer['phone']] = $customer; }

    public function getOrder(string $code): ?array { return $this->orders[$code] ?? null; }

    public function saveOrder(array $order): void { $this->orders[$order['code']] = $order; }

    public function listOrders(?string $phone = null, bool $activeOnly = false): array
    {
        $list = array_values(array_filter($this->orders, fn ($o) => (! $phone || $o['phone'] === $phone)
            && (! $activeOnly || ! in_array($o['status'], self::DONE, true))));
        usort($list, fn ($a, $b) => strcmp($b['createdAt'], $a['createdAt']) ?: strcmp($b['code'], $a['code']));

        return $list;
    }

    public function nextOrderNumber(): int { return ++$this->seq; }
}
