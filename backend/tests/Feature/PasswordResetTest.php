<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_returns_a_token(): void
    {
        User::factory()->create(['email' => 'priya@example.com', 'password' => 'secret123']);

        $this->postJson('/api/v1/auth/login', ['email' => 'priya@example.com', 'password' => 'secret123'])
            ->assertOk()->assertJsonStructure(['data' => ['token', 'user']]);

        $this->postJson('/api/v1/auth/login', ['email' => 'priya@example.com', 'password' => 'wrong'])
            ->assertUnprocessable();
    }

    public function test_forgot_password_sends_a_link_to_the_website(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'priya@example.com']);

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'priya@example.com'])->assertOk();

        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $n) use ($user) {
            $url = call_user_func(ResetPassword::$createUrlCallback, $user, $n->token);

            return str_contains($url, '/reset-password?token=');
        });
    }

    public function test_unknown_email_gets_the_same_answer(): void
    {
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@example.com'])->assertOk();
    }

    public function test_password_can_be_reset_with_a_valid_token(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'priya@example.com']);
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'priya@example.com']);

        $token = null;
        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $n) use (&$token) {
            $token = $n->token;

            return true;
        });

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $token, 'email' => 'priya@example.com',
            'password' => 'newpass123', 'password_confirmation' => 'newpass123',
        ])->assertOk();

        $this->assertTrue(Hash::check('newpass123', $user->fresh()->password));
    }

    public function test_bad_token_is_rejected(): void
    {
        User::factory()->create(['email' => 'priya@example.com']);

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => 'nope', 'email' => 'priya@example.com',
            'password' => 'newpass123', 'password_confirmation' => 'newpass123',
        ])->assertUnprocessable();
    }
}
