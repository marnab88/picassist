<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WhatsappAccount extends Model
{
    protected $fillable = [
        'business_id', 'display_phone', 'number_type', 'waba_id',
        'phone_number_id', 'access_token', 'quality_rating', 'status',
    ];

    protected $hidden = ['access_token'];

    protected function casts(): array
    {
        return ['access_token' => 'encrypted'];
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class);
    }
}
