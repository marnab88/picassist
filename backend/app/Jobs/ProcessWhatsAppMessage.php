<?php

namespace App\Jobs;

use App\Bot\BotRuntime;
use Illuminate\Foundation\Bus\Dispatchable;

/** Handles one incoming WhatsApp message after the webhook has already answered Meta with 200. */
class ProcessWhatsAppMessage
{
    use Dispatchable;

    public function __construct(public string $phoneNumberId, public string $from, public array $msg, public ?string $waMessageId) {}

    public function handle(): void
    {
        BotRuntime::forPhoneNumberId($this->phoneNumberId)?->handleIncoming($this->from, $this->msg, $this->waMessageId);
    }
}
