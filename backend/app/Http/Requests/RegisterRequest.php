<?php

namespace App\Http\Requests;

use App\Support\Catalog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/** The five steps of the free-trial signup, sent together at the end. */
class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            // Step 1: account
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:160', 'unique:users,email'],
            'phone' => ['required', 'string', 'regex:/^[0-9]{10}$/'],
            'password' => ['required_without:google_credential', 'nullable', Password::min(8)->letters()->numbers()],
            'google_credential' => ['nullable', 'string', 'max:4096'],

            // Step 2: business
            'business_name' => ['required', 'string', 'max:160'],
            'city' => ['nullable', 'string', 'max:80'],
            'industry' => ['required', Rule::in(Catalog::INDUSTRIES)],
            'industry_other' => ['required_if:industry,other', 'nullable', 'string', 'max:120'],
            'team_size' => ['nullable', Rule::in(Catalog::TEAM_SIZES)],

            // Step 3: WhatsApp (optional: "Do this later")
            'whatsapp_number' => ['nullable', 'string', 'regex:/^[0-9]{10}$/'],
            'number_type' => ['nullable', Rule::in(['existing', 'new'])],

            // Step 4: teach Pia
            'website_url' => ['nullable', 'url', 'max:255'],
            'languages' => ['nullable', 'array', 'max:11'],
            'languages.*' => [Rule::in(Catalog::LANGUAGES)],
            'opens_at' => ['nullable', 'date_format:H:i'],
            'closes_at' => ['nullable', 'date_format:H:i'],

            // Step 5: plan + terms
            'plan' => ['required', Rule::exists('plans', 'slug')->where('active', true)],
            'terms' => ['accepted'],
        ];
    }

    public function messages(): array
    {
        return [
            'email.unique' => 'An account with this email already exists. Please log in.',
            'industry_other.required_if' => 'Tell us what kind of business it is.',
        ];
    }
}
