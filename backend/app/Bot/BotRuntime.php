<?php

namespace App\Bot;

use App\Models\BotCustomer;
use App\Models\BotMessage;
use App\Models\Business;
use App\Models\WhatsappAccount;
use App\Services\WhatsApp\CloudApi;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Runs the engine for one business and delivers its replies on WhatsApp. */
class BotRuntime
{
    public function __construct(public Business $business, private ?CloudApi $api) {}

    /** Finds the business that owns a WhatsApp phone number id. */
    public static function forPhoneNumberId(string $phoneNumberId): ?self
    {
        $acc = WhatsappAccount::with('business')->where('phone_number_id', $phoneNumberId)->where('status', 'connected')->first();
        if ($acc?->business) {
            return new self($acc->business, new CloudApi($phoneNumberId, $acc->access_token));
        }
        if (config('whatsapp.phone_number_id') === $phoneNumberId && config('whatsapp.business_id')) {
            $b = Business::find(config('whatsapp.business_id'));

            return $b ? new self($b, new CloudApi($phoneNumberId, (string) config('whatsapp.access_token'))) : null;
        }

        return null;
    }

    /** For the owner page: the business's channel if one is connected, otherwise messages are only logged. */
    public static function forBusiness(Business $b): self
    {
        $acc = $b->whatsappAccounts()->where('status', 'connected')->whereNotNull('phone_number_id')->first();
        if ($acc) {
            return new self($b, new CloudApi($acc->phone_number_id, $acc->access_token));
        }
        if ((string) config('whatsapp.business_id') === (string) $b->id && config('whatsapp.phone_number_id')) {
            return new self($b, new CloudApi((string) config('whatsapp.phone_number_id'), (string) config('whatsapp.access_token')));
        }

        return new self($b, null);
    }

    public function engine(): Engine
    {
        $store = new EloquentStore($this->business);

        return new Engine($store, Templates::get($this->business->bot_template ?: 'laundry'), now()->toImmutable());
    }

    public function handleIncoming(string $from, array $msg, ?string $waMessageId = null): void
    {
        if ($waMessageId && $this->api) {
            try {
                $this->api->markRead($waMessageId);
            } catch (Throwable) {
                // blue ticks are a nicety
            }
        }
        $this->deliver($this->engine()->handle($from, $msg));
    }

    /** Sends each reply; outside the 24-hour window it falls back to the approved update template. */
    public function deliver(array $outgoing): void
    {
        $shop = $this->business->name;
        foreach ($outgoing as $item) {
            $to = $item['to'];
            $m = $item['message'];
            $last = BotCustomer::where('business_id', $this->business->id)->where('phone', $to)->value('last_inbound_at');
            $inWindow = $last && now()->diffInHours($last, true) < 24;
            $payload = $inWindow
                ? CloudApi::payload($to, $m)
                : CloudApi::templatePayload($to, config('whatsapp.update_template'), config('whatsapp.update_template_language'), $shop, $m['text']);

            $log = BotMessage::create([
                'business_id' => $this->business->id, 'phone' => $to, 'direction' => 'out',
                'type' => $inWindow ? $m['type'] : 'template', 'payload' => $m, 'status' => $this->api ? 'sending' : 'not_connected',
            ]);
            if (! $this->api) {
                continue;
            }
            try {
                $id = $this->api->send($payload);
                $log->update(['wa_message_id' => $id ?: null, 'status' => 'sent']);
            } catch (Throwable $e) {
                $log->update(['status' => 'failed']);
                Log::warning('WhatsApp send failed', ['business' => $this->business->id, 'to' => $to, 'error' => $e->getMessage()]);
            }
        }
    }
}
