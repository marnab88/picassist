<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\RegisterRequest;
use App\Models\Business;
use App\Models\Plan;
use App\Models\User;
use App\Support\Catalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class RegisterController extends Controller
{
    public function __invoke(RegisterRequest $request): JsonResponse
    {
        $data = $request->validated();

        [$user, $business] = DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'phone' => $data['phone'],
                'password' => $data['password'],
            ]);

            $business = Business::create([
                'owner_id' => $user->id,
                'name' => $data['business_name'],
                'industry' => $data['industry'],
                'industry_other' => $data['industry_other'] ?? null,
                'city' => $data['city'] ?? null,
                'team_size' => $data['team_size'] ?? null,
                'website_url' => $data['website_url'] ?? null,
                'languages' => $data['languages'] ?? ['English'],
                'opens_at' => $data['opens_at'] ?? null,
                'closes_at' => $data['closes_at'] ?? null,
                'status' => 'trial',
            ]);

            $business->users()->attach($user->id, ['role' => 'owner']);

            if (! empty($data['whatsapp_number'])) {
                // The real connection happens through Meta Embedded Signup; we store the number as pending.
                $business->whatsappAccounts()->create([
                    'display_phone' => '+91'.$data['whatsapp_number'],
                    'number_type' => $data['number_type'] ?? 'existing',
                    'status' => 'pending',
                ]);
            }

            $plan = Plan::where('slug', $data['plan'])->firstOrFail();
            $business->subscription()->create([
                'plan_id' => $plan->id,
                'status' => 'trialing',
                'trial_ends_at' => now()->addDays(Catalog::TRIAL_DAYS),
            ]);

            return [$user, $business];
        });

        $token = $user->createToken('dashboard')->plainTextToken;

        return response()->json([
            'message' => 'Your 14-day free trial has started.',
            'data' => [
                'token' => $token,
                'user' => $user->only(['id', 'name', 'email', 'phone']),
                'business' => [
                    'id' => $business->ulid,
                    'name' => $business->name,
                    'industry' => $business->industry,
                    'trial_ends_at' => $business->subscription->trial_ends_at,
                    'plan' => $data['plan'],
                ],
            ],
        ], 201);
    }
}
