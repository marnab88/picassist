<?php

namespace App\Http\Controllers\Api;

use App\Bot\BotRuntime;
use App\Http\Controllers\Controller;
use App\Jobs\ProcessWhatsAppMessage;
use App\Models\BotMessage;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Meta calls this URL for every WhatsApp message and delivery status.
 * App Dashboard → WhatsApp → Configuration → Callback URL: https://<api-host>/api/v1/whatsapp/webhook
 */
class WhatsAppWebhookController extends Controller
{
    /** Meta's one-time check when you save the callback URL. */
    public function verify(Request $request): Response
    {
        $ok = $request->query('hub_mode') === 'subscribe'
            && config('whatsapp.verify_token')
            && hash_equals((string) config('whatsapp.verify_token'), (string) $request->query('hub_verify_token'));

        return $ok ? response((string) $request->query('hub_challenge'), 200) : response('Forbidden', 403);
    }

    public function receive(Request $request): Response
    {
        $secret = config('whatsapp.app_secret');
        if ($secret) {
            $expected = 'sha256='.hash_hmac('sha256', $request->getContent(), $secret);
            if (! hash_equals($expected, (string) $request->header('X-Hub-Signature-256'))) {
                return response('Bad signature', 401);
            }
        }

        foreach ($request->input('entry', []) as $entry) {
            foreach ($entry['changes'] ?? [] as $change) {
                $value = $change['value'] ?? [];
                $phoneNumberId = (string) ($value['metadata']['phone_number_id'] ?? '');
                if ($phoneNumberId === '') {
                    continue;
                }

                foreach ($value['statuses'] ?? [] as $st) {
                    BotMessage::where('wa_message_id', $st['id'] ?? '')->update(['status' => $st['status'] ?? null]);
                }

                foreach ($value['messages'] ?? [] as $m) {
                    $msg = self::toEngineMessage($m);
                    $runtime = BotRuntime::forPhoneNumberId($phoneNumberId);
                    if (! $msg || ! $runtime) {
                        continue;
                    }
                    try {
                        BotMessage::create([
                            'business_id' => $runtime->business->id, 'phone' => (string) $m['from'], 'direction' => 'in',
                            'wa_message_id' => $m['id'] ?? null, 'type' => $m['type'] ?? 'unknown', 'payload' => $m,
                        ]);
                    } catch (UniqueConstraintViolationException) {
                        continue; // Meta retried a message we already handled
                    }
                    ProcessWhatsAppMessage::dispatchAfterResponse($phoneNumberId, (string) $m['from'], $msg, $m['id'] ?? null);
                }
            }
        }

        return response('OK', 200);
    }

    /** Cloud API message → engine message (text, tapped button or list row, or location). */
    public static function toEngineMessage(array $m): ?array
    {
        return match ($m['type'] ?? '') {
            'text' => ['type' => 'text', 'text' => (string) ($m['text']['body'] ?? '')],
            'interactive' => match ($m['interactive']['type'] ?? '') {
                'button_reply' => ['type' => 'button', 'id' => $m['interactive']['button_reply']['id'], 'title' => $m['interactive']['button_reply']['title'] ?? null],
                'list_reply' => ['type' => 'button', 'id' => $m['interactive']['list_reply']['id'], 'title' => $m['interactive']['list_reply']['title'] ?? null],
                default => null,
            },
            'button' => ['type' => 'button', 'id' => (string) ($m['button']['payload'] ?? ''), 'title' => $m['button']['text'] ?? null],
            'location' => [
                'type' => 'location', 'lat' => (float) $m['location']['latitude'], 'lng' => (float) $m['location']['longitude'],
                'address' => $m['location']['address'] ?? null, 'name' => $m['location']['name'] ?? null,
            ],
            'audio', 'voice' => ['type' => 'text', 'text' => '[voice note]'],
            'image', 'video', 'document', 'sticker' => ['type' => 'text', 'text' => '['.$m['type'].']'],
            default => null,
        };
    }
}
