<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BotOrder extends Model
{
    protected $fillable = [
        'business_id', 'bot_customer_id', 'code', 'phone', 'customer_name', 'service_code', 'service_name', 'unit',
        'unit_price', 'fulfilment', 'address', 'slot_label', 'status', 'amount', 'items', 'created_at', 'updated_at',
    ];

    protected function casts(): array
    {
        return ['unit_price' => 'float', 'amount' => 'float', 'items' => 'array'];
    }

    public function events(): HasMany
    {
        return $this->hasMany(BotOrderEvent::class)->orderBy('id');
    }
}
