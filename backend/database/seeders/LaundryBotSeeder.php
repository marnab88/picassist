<?php

namespace Database\Seeders;

use App\Bot\EloquentStore;
use App\Models\Business;
use Illuminate\Database\Seeder;

/**
 * Sets up the laundry bot for a business (default: the first one).
 *   php artisan db:seed --class=LaundryBotSeeder
 */
class LaundryBotSeeder extends Seeder
{
    public function run(): void
    {
        $b = Business::find(env('WHATSAPP_BUSINESS_ID')) ?? Business::first();
        if (! $b) {
            $this->command?->warn('Create a business first (sign up on the website).');

            return;
        }
        $b->bot_template = 'laundry';
        $b->bot_settings = array_merge([
            'address' => 'Shop 4, Main Road, near Bus Stand',
            'hours' => '8 am to 9 pm, Monday to Saturday',
            'pickupSlots' => ['09:00-11:00', '13:00-15:00', '17:00-19:00'],
            'closedDays' => [0],
        ], $b->bot_settings ?? []);
        $b->save();
        (new EloquentStore($b))->ensureServices();
        $this->command?->info("Laundry bot ready for business #{$b->id} ({$b->name}).");
    }
}
