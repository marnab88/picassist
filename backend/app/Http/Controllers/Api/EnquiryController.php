<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreEnquiryRequest;
use App\Models\Enquiry;
use Illuminate\Http\JsonResponse;

class EnquiryController extends Controller
{
    public function store(StoreEnquiryRequest $request): JsonResponse
    {
        $enquiry = Enquiry::create([
            ...$request->validated(),
            'consent' => true,
            'ip' => $request->ip(),
        ]);

        // TODO: notify the sales team (WhatsApp template / email) once messaging is wired up.

        return response()->json([
            'message' => 'Thank you! Our team will message you on WhatsApp within one working day.',
            'data' => ['id' => $enquiry->id],
        ], 201);
    }
}
