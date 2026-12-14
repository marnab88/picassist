<?php

namespace App\Support;

use Illuminate\Support\Facades\Http;

/** Verifies the ID token that Google Identity Services gives the browser ("Continue with Google"). */
class GoogleIdToken
{
    /**
     * @return array{sub: string, email: string, name: string, picture: ?string}|null
     */
    public static function verify(string $credential): ?array
    {
        $clientId = config('services.google.client_id');
        if (! $clientId) {
            return null;
        }

        // Google's tokeninfo endpoint checks the signature and expiry for us.
        $res = Http::timeout(8)->get('https://oauth2.googleapis.com/tokeninfo', ['id_token' => $credential]);
        if (! $res->ok()) {
            return null;
        }

        $t = $res->json();
        $issuerOk = in_array($t['iss'] ?? '', ['accounts.google.com', 'https://accounts.google.com'], true);
        $verified = ($t['email_verified'] ?? '') === 'true' || ($t['email_verified'] ?? false) === true;

        if (($t['aud'] ?? '') !== $clientId || ! $issuerOk || ! $verified || empty($t['sub']) || empty($t['email'])) {
            return null;
        }

        return [
            'sub' => (string) $t['sub'],
            'email' => strtolower((string) $t['email']),
            'name' => (string) ($t['name'] ?? ''),
            'picture' => $t['picture'] ?? null,
        ];
    }
}
