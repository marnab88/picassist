<?php

namespace Database\Seeders;

use App\Models\Plan;
use Illuminate\Database\Seeder;

class PlanSeeder extends Seeder
{
    public function run(): void
    {
        $plans = [
            [
                'slug' => 'starter', 'name' => 'Starter', 'price_monthly_paise' => 129900,
                'ai_replies' => 600, 'team_seats' => 2, 'whatsapp_numbers' => 1, 'is_popular' => false, 'sort_order' => 1,
                'features' => ['600 AI replies a month', '2 team members', 'Bookings, reminders, reviews', 'QR codes and website button'],
            ],
            [
                'slug' => 'growth', 'name' => 'Growth', 'price_monthly_paise' => 349900,
                'ai_replies' => 2500, 'team_seats' => null, 'whatsapp_numbers' => 1, 'is_popular' => true, 'sort_order' => 2,
                'features' => ['2,500 AI replies a month', 'Unlimited team members', 'Learns from your website and PDFs', 'UPI payment links and follow-ups', 'Campaigns and weekly ROI report'],
            ],
            [
                'slug' => 'pro', 'name' => 'Pro', 'price_monthly_paise' => 899900,
                'ai_replies' => 7000, 'team_seats' => null, 'whatsapp_numbers' => 3, 'is_popular' => false, 'sort_order' => 3,
                'features' => ['7,000 AI replies a month', 'Up to 3 WhatsApp numbers', 'Multi-branch and automations', 'Instagram and Facebook inbox', 'API, webhooks, priority support'],
            ],
        ];

        foreach ($plans as $plan) {
            Plan::updateOrCreate(['slug' => $plan['slug']], $plan);
        }
    }
}
