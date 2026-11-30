<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    // WhatsApp Cloud API (Meta). Keys and templates are entered in Admin > Settings > WhatsApp.
    'whatsapp' => [
        'graph_url' => env('WHATSAPP_GRAPH_URL', 'https://graph.facebook.com'),
        'graph_version' => env('WHATSAPP_GRAPH_VERSION', 'v23.0'),
    ],

    // BulkSMS Nigeria. API token, sender ID and events are entered in Admin > Settings > SMS.
    'bulksms' => [
        'url' => env('BULKSMS_URL', 'https://www.bulksmsnigeria.com/api/v2'),
        // direct-refund is the default route; corporate routes deliver to DND numbers but need approval from BulkSMS Nigeria.
        'gateway' => env('BULKSMS_GATEWAY', 'direct-refund'),
        // Route for phone verification codes, e.g. "otp". Empty uses the main gateway.
        'otp_gateway' => env('BULKSMS_OTP_GATEWAY'),
        // Warn admins when the wallet drops below this many naira.
        'low_balance' => (float) env('BULKSMS_LOW_BALANCE', 2000),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
