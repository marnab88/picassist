<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WhatsApp ordering bot: services, customers, orders, status history and a message log. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('businesses', function (Blueprint $table) {
            $table->string('bot_template', 40)->default('laundry');
            $table->jsonb('bot_settings')->default('{}'); // same keys as ShopSettings in frontend/lib/bot/types.ts
            $table->unsignedInteger('order_seq')->default(1000);
        });

        Schema::create('bot_services', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->cascadeOnDelete();
            $table->string('code', 40);
            $table->string('name', 80);
            $table->string('unit', 20);
            $table->decimal('price', 10, 2);
            $table->string('description', 120)->nullable();
            $table->jsonb('synonyms')->default('[]');
            $table->boolean('active')->default(true);
            $table->unsignedSmallInteger('sort')->default(0);
            $table->timestamps();
            $table->unique(['business_id', 'code']);
        });

        Schema::create('bot_customers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->cascadeOnDelete();
            $table->string('phone', 20);
            $table->string('name', 80)->nullable();
            $table->text('address')->nullable();
            $table->decimal('lat', 10, 7)->nullable();
            $table->decimal('lng', 10, 7)->nullable();
            $table->string('state', 30)->default('new'); // conversation step
            $table->jsonb('ctx')->default('{}'); // choices made in the current conversation
            $table->string('last_order_code', 20)->nullable();
            $table->timestamp('last_inbound_at')->nullable(); // starts WhatsApp's 24-hour reply window
            $table->timestamps();
            $table->unique(['business_id', 'phone']);
        });

        Schema::create('bot_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->cascadeOnDelete();
            $table->foreignId('bot_customer_id')->nullable()->constrained()->nullOnDelete();
            $table->string('code', 20);
            $table->string('phone', 20);
            $table->string('customer_name', 80);
            $table->string('service_code', 40);
            $table->string('service_name', 80);
            $table->string('unit', 20);
            $table->decimal('unit_price', 10, 2);
            $table->string('fulfilment', 10); // store | pickup
            $table->text('address')->nullable();
            $table->string('slot_label', 60)->nullable(); // pickup, delivery or appointment time
            $table->string('status', 30)->default('placed');
            $table->decimal('amount', 10, 2)->nullable();
            $table->jsonb('items')->nullable(); // cart orders: code, name, unit, price, qty
            $table->timestamps();
            $table->unique(['business_id', 'code']);
            $table->index(['business_id', 'status']);
            $table->index(['business_id', 'phone']);
        });

        Schema::create('bot_order_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bot_order_id')->constrained()->cascadeOnDelete();
            $table->string('status', 30);
            $table->string('by', 30);
            $table->timestamp('created_at');
        });

        Schema::create('bot_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->cascadeOnDelete();
            $table->string('phone', 20);
            $table->string('direction', 3); // in | out
            $table->string('wa_message_id')->nullable()->unique(); // stops double handling when Meta retries a webhook
            $table->string('type', 20);
            $table->jsonb('payload');
            $table->string('status', 20)->nullable(); // sent, delivered, read, failed
            $table->timestamp('created_at')->useCurrent();
            $table->index(['business_id', 'phone']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bot_messages');
        Schema::dropIfExists('bot_order_events');
        Schema::dropIfExists('bot_orders');
        Schema::dropIfExists('bot_customers');
        Schema::dropIfExists('bot_services');
        Schema::table('businesses', function (Blueprint $table) {
            $table->dropColumn(['bot_template', 'bot_settings', 'order_seq']);
        });
    }
};
