<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Plan extends Model
{
    protected $fillable = [
        'slug', 'name', 'price_monthly_paise', 'ai_replies', 'team_seats',
        'whatsapp_numbers', 'features', 'is_popular', 'sort_order', 'active',
    ];

    protected function casts(): array
    {
        return [
            'features' => 'array',
            'is_popular' => 'boolean',
            'active' => 'boolean',
        ];
    }
}
