<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BotMessage extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['business_id', 'phone', 'direction', 'wa_message_id', 'type', 'payload', 'status'];

    protected function casts(): array
    {
        return ['payload' => 'array'];
    }
}
