<?php

namespace Tests\Feature;

use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PlanSeeder::class);
    }

    public function test_plans_are_listed_in_order(): void
    {
        $this->getJson('/api/v1/plans')
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'starter')
            ->assertJsonPath('data.1.is_popular', true)
            ->assertJsonPath('data.2.price_monthly', 8999);
    }

    public function test_contact_enquiry_is_saved(): void
    {
        $this->postJson('/api/v1/enquiries', [
            'name' => 'Priya Sharma',
            'business_name' => 'Smile Line Dental',
            'whatsapp' => '+91 98765 43210',
            'business_type' => 'clinic',
            'daily_messages' => '20_100',
            'consent' => true,
        ])->assertCreated();

        $this->assertDatabaseHas('enquiries', ['business_name' => 'Smile Line Dental']);
    }

    public function test_enquiry_needs_consent(): void
    {
        $this->postJson('/api/v1/enquiries', [
            'name' => 'A', 'business_name' => 'B', 'whatsapp' => '9876543210', 'business_type' => 'salon',
        ])->assertUnprocessable()->assertJsonValidationErrors('consent');
    }

    public function test_signup_creates_account_business_and_trial(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Priya Sharma',
            'email' => 'priya@example.com',
            'phone' => '9876543210',
            'password' => 'secret123',
            'business_name' => 'Glow Studio',
            'industry' => 'other',
            'industry_other' => 'Pet grooming',
            'team_size' => '2_5',
            'whatsapp_number' => '9876543210',
            'number_type' => 'existing',
            'languages' => ['English', 'Hinglish'],
            'opens_at' => '10:00',
            'closes_at' => '20:00',
            'plan' => 'growth',
            'terms' => true,
        ]);

        $response->assertCreated()->assertJsonStructure(['data' => ['token', 'user', 'business']]);
        $this->assertDatabaseHas('businesses', ['name' => 'Glow Studio', 'industry_other' => 'Pet grooming']);
        $this->assertDatabaseHas('subscriptions', ['status' => 'trialing']);
        $this->assertDatabaseHas('whatsapp_accounts', ['display_phone' => '+919876543210']);

        $token = $response->json('data.token');
        $this->withToken($token)->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.businesses.0.plan', 'growth');
    }
}
