<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('name');
            $table->unsignedInteger('price_monthly_paise');
            $table->unsignedInteger('ai_replies');
            $table->unsignedInteger('team_seats')->nullable(); // null = unlimited
            $table->unsignedSmallInteger('whatsapp_numbers')->default(1);
            $table->jsonb('features')->default('[]');
            $table->boolean('is_popular')->default(false);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('businesses', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->string('name');
            $table->string('industry', 40);
            $table->string('industry_other')->nullable();
            $table->string('city')->nullable();
            $table->string('team_size', 20)->nullable();
            $table->string('website_url')->nullable();
            $table->jsonb('languages')->default('[]');
            $table->time('opens_at')->nullable();
            $table->time('closes_at')->nullable();
            $table->string('timezone', 40)->default('Asia/Kolkata');
            $table->string('status', 20)->default('trial'); // trial, active, past_due, suspended
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('business_user', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('role', 20)->default('agent'); // owner, admin, agent, viewer
            $table->timestamps();
            $table->unique(['business_id', 'user_id']);
        });

        Schema::create('whatsapp_accounts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->cascadeOnDelete();
            $table->string('display_phone', 20)->nullable();
            $table->string('number_type', 20)->default('existing'); // existing (coexistence) or new
            $table->string('waba_id')->nullable();
            $table->string('phone_number_id')->nullable()->index();
            $table->text('access_token')->nullable(); // encrypted cast
            $table->string('quality_rating', 20)->nullable();
            $table->string('status', 20)->default('pending'); // pending, connected, disconnected
            $table->timestamps();
        });

        Schema::create('subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->cascadeOnDelete();
            $table->foreignId('plan_id')->constrained();
            $table->string('status', 20)->default('trialing'); // trialing, active, past_due, cancelled
            $table->timestamp('trial_ends_at')->nullable();
            $table->timestamp('current_period_end')->nullable();
            $table->string('gateway_subscription_id')->nullable();
            $table->timestamps();
        });

        Schema::create('enquiries', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('business_name');
            $table->string('whatsapp', 20);
            $table->string('email')->nullable();
            $table->string('business_type', 40);
            $table->string('city')->nullable();
            $table->string('daily_messages', 20)->nullable();
            $table->text('message')->nullable();
            $table->boolean('consent')->default(false);
            $table->string('status', 20)->default('new'); // new, contacted, demo_booked, won, lost
            $table->string('source', 40)->default('website_contact_form');
            $table->ipAddress('ip')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('enquiries');
        Schema::dropIfExists('subscriptions');
        Schema::dropIfExists('whatsapp_accounts');
        Schema::dropIfExists('business_user');
        Schema::dropIfExists('businesses');
        Schema::dropIfExists('plans');
    }
};
