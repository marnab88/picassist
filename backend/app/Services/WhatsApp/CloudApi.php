<?php

namespace App\Services\WhatsApp;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Sends the bot engine's messages through Meta's WhatsApp Cloud API.
 * https://developers.facebook.com/docs/whatsapp/cloud-api/messages
 */
class CloudApi
{
    public function __construct(private string $phoneNumberId, private string $token) {}

    private function url(string $path): string
    {
        return 'https://graph.facebook.com/'.config('whatsapp.graph_version').'/'.$path;
    }

    private static function cut(string $s, int $n): string
    {
        return mb_strlen($s) > $n ? mb_substr($s, 0, $n - 1).'…' : $s;
    }

    /** Converts an engine message (text, buttons or list) into a Cloud API payload. */
    public static function payload(string $to, array $m): array
    {
        $base = ['messaging_product' => 'whatsapp', 'recipient_type' => 'individual', 'to' => $to];

        return match ($m['type']) {
            'buttons' => $base + ['type' => 'interactive', 'interactive' => array_filter([
                'type' => 'button',
                'body' => ['text' => self::cut($m['text'], 1024)],
                'footer' => ! empty($m['footer']) ? ['text' => self::cut($m['footer'], 60)] : null,
                'action' => ['buttons' => array_map(fn ($b) => ['type' => 'reply', 'reply' => ['id' => $b['id'], 'title' => self::cut($b['title'], 20)]], array_slice($m['buttons'], 0, 3))],
            ])],
            'list' => $base + ['type' => 'interactive', 'interactive' => array_filter([
                'type' => 'list',
                'body' => ['text' => self::cut($m['text'], 1024)],
                'footer' => ! empty($m['footer']) ? ['text' => self::cut($m['footer'], 60)] : null,
                'action' => [
                    'button' => self::cut($m['button'], 20),
                    'sections' => [['title' => 'Choose one', 'rows' => array_map(fn ($r) => array_filter([
                        'id' => $r['id'], 'title' => self::cut($r['title'], 24),
                        'description' => isset($r['description']) ? self::cut($r['description'], 72) : null,
                    ]), array_slice($m['rows'], 0, 10))]],
                ],
            ])],
            default => $base + ['type' => 'text', 'text' => ['body' => self::cut($m['text'], 4096), 'preview_url' => true]],
        };
    }

    /**
     * For messages outside WhatsApp's 24-hour window: an approved Utility template with two text variables,
     * e.g. "Update from {{1}}: {{2}}". Template variables may not contain new lines, so they are flattened.
     */
    public static function templatePayload(string $to, string $template, string $language, string $shop, string $text): array
    {
        $flat = trim(preg_replace('/ {4,}/', '   ', preg_replace('/[\r\n\t]+/', ' · ', str_replace('*', '', $text))));

        return [
            'messaging_product' => 'whatsapp', 'to' => $to, 'type' => 'template',
            'template' => [
                'name' => $template,
                'language' => ['code' => $language],
                'components' => [['type' => 'body', 'parameters' => [
                    ['type' => 'text', 'text' => self::cut($shop, 60)],
                    ['type' => 'text', 'text' => self::cut($flat, 900)],
                ]]],
            ],
        ];
    }

    /** @return string WhatsApp message id */
    public function send(array $payload): string
    {
        $res = Http::withToken($this->token)->timeout(15)->retry(2, 500, throw: false)
            ->post($this->url("{$this->phoneNumberId}/messages"), $payload);
        if (! $res->successful()) {
            throw new RuntimeException('WhatsApp send failed: '.$res->status().' '.$res->body());
        }

        return (string) $res->json('messages.0.id');
    }

    /** Shows blue ticks on the customer's message. */
    public function markRead(string $messageId): void
    {
        Http::withToken($this->token)->timeout(10)
            ->post($this->url("{$this->phoneNumberId}/messages"), ['messaging_product' => 'whatsapp', 'status' => 'read', 'message_id' => $messageId]);
    }
}
