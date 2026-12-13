<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Enquiry extends Model
{
    protected $fillable = [
        'name', 'business_name', 'whatsapp', 'email', 'business_type', 'city',
        'daily_messages', 'message', 'consent', 'status', 'source', 'ip',
    ];

    protected function casts(): array
    {
        return ['consent' => 'boolean'];
    }
}
