<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use Illuminate\Http\JsonResponse;

class PlanController extends Controller
{
    public function index(): JsonResponse
    {
        $plans = Plan::query()
            ->where('active', true)
            ->orderBy('sort_order')
            ->get()
            ->map(fn (Plan $plan) => [
                'slug' => $plan->slug,
                'name' => $plan->name,
                'price_monthly' => intdiv($plan->price_monthly_paise, 100),
                'ai_replies' => $plan->ai_replies,
                'team_seats' => $plan->team_seats,
                'whatsapp_numbers' => $plan->whatsapp_numbers,
                'features' => $plan->features,
                'is_popular' => $plan->is_popular,
            ]);

        return response()->json(['data' => $plans]);
    }
}
