<?php

use App\Http\Controllers\Api\Auth\AuthController;
use App\Http\Controllers\Api\Auth\PasswordResetController;
use App\Http\Controllers\Api\Auth\RegisterController;
use App\Http\Controllers\Api\EnquiryController;
use App\Http\Controllers\Api\PlanController;
use App\Http\Controllers\Api\ShopController;
use App\Http\Controllers\Api\WhatsAppWebhookController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Public website
    Route::get('plans', [PlanController::class, 'index']);
    Route::post('enquiries', [EnquiryController::class, 'store'])->middleware('throttle:10,1');

    // Free-trial signup and login
    Route::post('auth/register', RegisterController::class)->middleware('throttle:10,1');
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
    Route::post('auth/google', [AuthController::class, 'google'])->middleware('throttle:10,1');
    Route::post('auth/forgot-password', [PasswordResetController::class, 'forgot'])->middleware('throttle:5,1');
    Route::post('auth/reset-password', [PasswordResetController::class, 'reset'])->middleware('throttle:10,1');

    // WhatsApp Cloud API webhook (Meta calls these)
    Route::get('whatsapp/webhook', [WhatsAppWebhookController::class, 'verify']);
    Route::post('whatsapp/webhook', [WhatsAppWebhookController::class, 'receive']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::post('auth/logout', [AuthController::class, 'logout']);

        // Mobile owner page for the WhatsApp ordering bot
        Route::get('shop', [ShopController::class, 'show']);
        Route::put('shop/settings', [ShopController::class, 'updateSettings']);
        Route::put('shop/services', [ShopController::class, 'updateServices']);
        Route::get('shop/orders', [ShopController::class, 'orders']);
        Route::post('shop/orders/{code}/status', [ShopController::class, 'setStatus']);
        Route::post('shop/messages', [ShopController::class, 'message']);
        Route::get('shop/customers', [ShopController::class, 'customers']);
    });
});
