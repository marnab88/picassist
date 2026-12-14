<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Models\User;
use App\Support\GoogleIdToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function login(LoginRequest $request): JsonResponse
    {
        $user = User::where('email', $request->string('email'))->first();

        if (! $user || ! Hash::check($request->string('password'), $user->password)) {
            throw ValidationException::withMessages([
                'email' => 'These details do not match our records.',
            ]);
        }

        return response()->json([
            'data' => [
                'token' => $user->createToken('dashboard')->plainTextToken,
                'user' => $user->only(['id', 'name', 'email', 'phone']),
            ],
        ]);
    }

    /** "Continue with Google" on the login page. Accounts are created through the signup wizard. */
    public function google(Request $request): JsonResponse
    {
        $request->validate(['credential' => ['required', 'string', 'max:4096']]);
        $google = GoogleIdToken::verify($request->string('credential'));

        if (! $google) {
            throw ValidationException::withMessages(['credential' => 'Google sign-in could not be verified. Please try again.']);
        }

        $user = User::where('google_id', $google['sub'])->first()
            ?? User::where('email', $google['email'])->first();

        if (! $user) {
            return response()->json([
                'message' => 'There is no PicAssist account for '.$google['email'].' yet. Start your free trial to create one.',
                'code' => 'no_account',
            ], 404);
        }

        if (! $user->google_id) {
            // Google has verified this email, so it is safe to link the account.
            $user->forceFill(['google_id' => $google['sub'], 'email_verified_at' => $user->email_verified_at ?? now()])->save();
        }

        return response()->json([
            'data' => [
                'token' => $user->createToken('dashboard')->plainTextToken,
                'user' => $user->only(['id', 'name', 'email', 'phone']),
            ],
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load('businesses.subscription.plan');

        return response()->json([
            'data' => [
                'user' => $user->only(['id', 'name', 'email', 'phone']),
                'businesses' => $user->businesses->map(fn ($b) => [
                    'id' => $b->ulid,
                    'name' => $b->name,
                    'role' => $b->pivot->role,
                    'status' => $b->status,
                    'plan' => $b->subscription?->plan?->slug,
                    'trial_ends_at' => $b->subscription?->trial_ends_at,
                ]),
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Logged out.']);
    }
}
