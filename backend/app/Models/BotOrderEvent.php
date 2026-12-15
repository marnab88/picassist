<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BotOrderEvent extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['bot_order_id', 'status', 'by', 'created_at'];
}
