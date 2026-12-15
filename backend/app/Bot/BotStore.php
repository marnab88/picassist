<?php

namespace App\Bot;

/**
 * Where the bot engine keeps its data. Arrays use the same keys as the TypeScript twin
 * (frontend/lib/bot/types.ts), so both engines run the same scenario tests.
 *
 * Customer: phone, name, address, lat, lng, state, ctx (array), lastOrderCode, createdAt, lastInboundAt
 * Order: code, phone, customerName, serviceCode, serviceName, unit, unitPrice, fulfilment (store|pickup),
 *        address, slotLabel, status, amount, createdAt, updatedAt, history (list of status/at/by)
 */
interface BotStore
{
    /** @return array{name:string,template:string,address:string,mapsUrl?:string,hours:string,upiId?:string,reviewUrl?:string,ownerPhones:string[],riderPhones:string[],pickupSlots:string[],closedDays:int[],utcOffsetMinutes:int,pickupEnabled:bool,storeEnabled:bool} */
    public function getSettings(): array;

    /** @return list<array{code:string,name:string,unit:string,price:int|float,description?:string,synonyms?:string[],active?:bool}> */
    public function listServices(): array;

    public function saveService(array $service): void;

    public function getCustomer(string $phone): ?array;

    public function saveCustomer(array $customer): void;

    public function getOrder(string $code): ?array;

    public function saveOrder(array $order): void;

    /** Newest first. */
    public function listOrders(?string $phone = null, bool $activeOnly = false): array;

    public function nextOrderNumber(): int;
}
