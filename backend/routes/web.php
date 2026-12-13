<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json([
    'name' => 'PicAssist API',
    'docs' => url('/api/v1/plans'),
]));
