<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Business extends Model
{
    use HasUlids, SoftDeletes;

    protected $fillable = [
        'owner_id', 'name', 'industry', 'industry_other', 'city', 'team_size',
        'website_url', 'languages', 'opens_at', 'closes_at', 'timezone', 'status',
        'bot_template', 'bot_settings', 'order_seq',
    ];

    protected function casts(): array
    {
        return ['languages' => 'array', 'bot_settings' => 'array'];
    }

    /** Only the public ulid column is a ULID; the primary key stays numeric. */
    public function uniqueIds(): array
    {
        return ['ulid'];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class)->withPivot('role')->withTimestamps();
    }

    public function whatsappAccounts(): HasMany
    {
        return $this->hasMany(WhatsappAccount::class);
    }

    public function botServices(): HasMany
    {
        return $this->hasMany(BotService::class)->orderBy('sort');
    }

    public function botOrders(): HasMany
    {
        return $this->hasMany(BotOrder::class);
    }

    public function botCustomers(): HasMany
    {
        return $this->hasMany(BotCustomer::class);
    }

    public function subscription(): HasOne
    {
        return $this->hasOne(Subscription::class)->latestOfMany();
    }
}
