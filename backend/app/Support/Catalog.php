<?php

namespace App\Support;

/** Fixed option lists shared by validation and the frontend. */
class Catalog
{
    public const INDUSTRIES = [
        'clinic', 'salon', 'gym', 'coaching', 'real_estate',
        'restaurant', 'home_services', 'garage', 'other',
    ];

    public const TEAM_SIZES = ['just_me', '2_5', '6_20', '20_plus'];

    public const LANGUAGES = [
        'English', 'Hindi', 'Hinglish', 'Marathi', 'Tamil', 'Telugu',
        'Kannada', 'Malayalam', 'Bengali', 'Gujarati', 'Arabic',
    ];

    public const DAILY_MESSAGES = ['under_20', '20_100', '100_plus'];

    public const TRIAL_DAYS = 14;
}
