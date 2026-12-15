<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\WhatsAppWebhookController;
use Tests\TestCase;

class WhatsAppWebhookTest extends TestCase
{
    public function test_verification_needs_the_right_token(): void
    {
        config(['whatsapp.verify_token' => 'secret-token']);

        $this->get('/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=secret-token&hub.challenge=12345')
            ->assertOk()->assertSee('12345');
        $this->get('/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345')
            ->assertForbidden();
    }

    public function test_bad_signature_is_rejected(): void
    {
        config(['whatsapp.app_secret' => 'app-secret']);

        $this->postJson('/api/v1/whatsapp/webhook', ['entry' => []], ['X-Hub-Signature-256' => 'sha256=nope'])->assertStatus(401);
    }

    public function test_cloud_api_messages_are_converted(): void
    {
        $this->assertSame(['type' => 'text', 'text' => 'Hi'], WhatsAppWebhookController::toEngineMessage(['type' => 'text', 'text' => ['body' => 'Hi']]));
        $this->assertSame('svc:IRON', WhatsAppWebhookController::toEngineMessage([
            'type' => 'interactive', 'interactive' => ['type' => 'list_reply', 'list_reply' => ['id' => 'svc:IRON', 'title' => 'Ironing']],
        ])['id']);
        $this->assertSame('location', WhatsAppWebhookController::toEngineMessage([
            'type' => 'location', 'location' => ['latitude' => 20.46, 'longitude' => 85.88],
        ])['type']);
    }
}
