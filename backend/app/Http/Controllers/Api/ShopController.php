<?php

namespace App\Http\Controllers\Api;

use App\Bot\BotRuntime;
use App\Bot\EloquentStore;
use App\Bot\Engine;
use App\Bot\Templates;
use App\Http\Controllers\Controller;
use App\Models\BotCustomer;
use App\Models\BotOrder;
use App\Models\BotService;
use App\Models\Business;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The mobile owner page: shop settings, price list, orders and customers. */
class ShopController extends Controller
{
    private function business(Request $request): Business
    {
        $user = $request->user();
        $b = $user->businesses()->first() ?? Business::where('owner_id', $user->id)->first();
        abort_unless($b, 404, 'No business on this account yet.');

        return $b;
    }

    public function show(Request $request): JsonResponse
    {
        $b = $this->business($request);
        $store = new EloquentStore($b);

        return response()->json(['data' => [
            'settings' => $store->getSettings(),
            'services' => $store->listServices(),
            'templates' => Templates::keys(),
            'connected' => $b->whatsappAccounts()->where('status', 'connected')->exists() || (string) config('whatsapp.business_id') === (string) $b->id,
        ]]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $b = $this->business($request);
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'template' => ['sometimes', 'string', 'in:'.implode(',', Templates::keys())],
            'address' => ['sometimes', 'string', 'max:300'],
            'mapsUrl' => ['sometimes', 'nullable', 'url', 'max:500'],
            'hours' => ['sometimes', 'string', 'max:120'],
            'upiId' => ['sometimes', 'nullable', 'string', 'max:80'],
            'reviewUrl' => ['sometimes', 'nullable', 'url', 'max:500'],
            'ownerPhones' => ['sometimes', 'array', 'max:5'],
            'ownerPhones.*' => ['string', 'regex:/^\+?\d[\d\s-]{8,15}$/'],
            'riderPhones' => ['sometimes', 'array', 'max:10'],
            'riderPhones.*' => ['string', 'regex:/^\+?\d[\d\s-]{8,15}$/'],
            'pickupSlots' => ['sometimes', 'array', 'max:8'],
            'pickupSlots.*' => ['string', 'regex:/^\d{2}:\d{2}-\d{2}:\d{2}$/'],
            'closedDays' => ['sometimes', 'array'],
            'closedDays.*' => ['integer', 'between:0,6'],
            'pickupEnabled' => ['sometimes', 'boolean'],
            'storeEnabled' => ['sometimes', 'boolean'],
        ]);
        foreach (['ownerPhones', 'riderPhones'] as $k) {
            if (isset($data[$k])) {
                $data[$k] = array_values(array_unique(array_map([Engine::class, 'normalizePhone'], $data[$k])));
            }
        }
        if (isset($data['name'])) {
            $b->name = $data['name'];
        }
        if (isset($data['template'])) {
            $b->bot_template = $data['template'];
        }
        unset($data['name'], $data['template']);
        $b->bot_settings = array_merge($b->bot_settings ?? [], $data);
        $b->save();

        return $this->show($request);
    }

    public function updateServices(Request $request): JsonResponse
    {
        $b = $this->business($request);
        $data = $request->validate([
            'services' => ['required', 'array', 'min:1', 'max:30'],
            'services.*.code' => ['required', 'string', 'max:40', 'regex:/^[A-Z0-9_]+$/'],
            'services.*.name' => ['required', 'string', 'max:80'],
            'services.*.unit' => ['required', 'string', 'max:20'],
            'services.*.price' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'services.*.description' => ['nullable', 'string', 'max:120'],
            'services.*.synonyms' => ['nullable', 'array'],
            'services.*.active' => ['boolean'],
        ]);
        $codes = [];
        foreach ($data['services'] as $i => $s) {
            $codes[] = $s['code'];
            BotService::updateOrCreate(['business_id' => $b->id, 'code' => $s['code']], [
                'name' => $s['name'], 'unit' => $s['unit'], 'price' => $s['price'], 'description' => $s['description'] ?? null,
                'synonyms' => $s['synonyms'] ?? [], 'active' => $s['active'] ?? true, 'sort' => $i,
            ]);
        }
        BotService::where('business_id', $b->id)->whereNotIn('code', $codes)->update(['active' => false]);

        return $this->show($request);
    }

    public function orders(Request $request): JsonResponse
    {
        $store = new EloquentStore($this->business($request));

        return response()->json(['data' => $store->listOrders(null, $request->query('scope', 'active') === 'active')]);
    }

    public function setStatus(Request $request, string $code): JsonResponse
    {
        $b = $this->business($request);
        $data = $request->validate([
            'status' => ['required', 'string', 'in:picked_up,received,in_process,ready,packed,confirmed,on_the_way,out_for_delivery,delivered,collected,completed,cancelled'],
            'amount' => ['nullable', 'integer', 'min:0', 'max:1000000'],
        ]);
        abort_unless(BotOrder::where('business_id', $b->id)->where('code', $code)->exists(), 404);

        $runtime = BotRuntime::forBusiness($b);
        $runtime->deliver($runtime->engine()->ownerUpdate($code, $data['status'], $data['amount'] ?? null, 'owner page'));

        return response()->json(['data' => (new EloquentStore($b))->getOrder($code)]);
    }

    public function message(Request $request): JsonResponse
    {
        $b = $this->business($request);
        $data = $request->validate(['phone' => ['required', 'string', 'regex:/^\+?\d[\d\s-]{8,15}$/'], 'text' => ['required', 'string', 'max:1000']]);
        $runtime = BotRuntime::forBusiness($b);
        $runtime->deliver($runtime->engine()->ownerMessage($data['phone'], $data['text']));

        return response()->json(['data' => ['sent' => true]]);
    }

    public function customers(Request $request): JsonResponse
    {
        $b = $this->business($request);
        $counts = BotOrder::where('business_id', $b->id)->selectRaw('phone, count(*) as n')->groupBy('phone')->pluck('n', 'phone');
        $staff = array_merge((new EloquentStore($b))->getSettings()['ownerPhones'], (new EloquentStore($b))->getSettings()['riderPhones']);

        return response()->json(['data' => BotCustomer::where('business_id', $b->id)->whereNotIn('phone', $staff)
            ->orderByDesc('last_inbound_at')->limit(300)->get()
            ->map(fn ($c) => [
                'phone' => $c->phone, 'name' => $c->name, 'address' => $c->address,
                'orders' => (int) ($counts[$c->phone] ?? 0), 'lastSeen' => EloquentStore::iso($c->last_inbound_at),
            ])]);
    }
}
