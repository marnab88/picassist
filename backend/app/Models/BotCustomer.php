<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BotCustomer extends Model
{
    protected $fillable = ['business_id', 'phone', 'name', 'address', 'lat', 'lng', 'state', 'ctx', 'last_order_code', 'last_inbound_at'];

    protected function casts(): array
    {
        return ['ctx' => 'array', 'lat' => 'float', 'lng' => 'float', 'last_inbound_at' => 'datetime'];
    }
}
