<?php

namespace App\Http\Requests;

use App\Support\Catalog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreEnquiryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'business_name' => ['required', 'string', 'max:160'],
            'whatsapp' => ['required', 'string', 'regex:/^[0-9+ ()-]{10,20}$/'],
            'email' => ['nullable', 'email', 'max:160'],
            'business_type' => ['required', Rule::in(Catalog::INDUSTRIES)],
            'city' => ['nullable', 'string', 'max:80'],
            'daily_messages' => ['nullable', Rule::in(Catalog::DAILY_MESSAGES)],
            'message' => ['nullable', 'string', 'max:2000'],
            'consent' => ['accepted'],
        ];
    }
}
