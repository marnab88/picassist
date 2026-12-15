<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BotService extends Model
{
    protected $fillable = ['business_id', 'code', 'name', 'unit', 'price', 'description', 'synonyms', 'active', 'sort'];

    protected function casts(): array
    {
        return ['price' => 'float', 'synonyms' => 'array', 'active' => 'boolean'];
    }
}
