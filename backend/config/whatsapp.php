<?php

return [
    // Meta webhook setup: the token you type in the App Dashboard, and the App Secret that signs each call.
    'verify_token' => env('WHATSAPP_VERIFY_TOKEN'),
    'app_secret' => env('WHATSAPP_APP_SECRET'),
    'graph_version' => env('WHATSAPP_GRAPH_VERSION', 'v21.0'),

    // Approved Utility template used for updates outside WhatsApp's 24-hour reply window.
    // Body to submit in WhatsApp Manager: "Update from {{1}}: {{2}}"
    'update_template' => env('WHATSAPP_UPDATE_TEMPLATE', 'order_update'),
    'update_template_language' => env('WHATSAPP_UPDATE_TEMPLATE_LANG', 'en'),

    // Pilot shortcut: one number for one business, without a whatsapp_accounts row.
    'phone_number_id' => env('WHATSAPP_PHONE_NUMBER_ID'),
    'access_token' => env('WHATSAPP_ACCESS_TOKEN'),
    'business_id' => env('WHATSAPP_BUSINESS_ID'),
];
