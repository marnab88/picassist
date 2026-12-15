<?php

namespace App\Bot;

/** Business templates (laundry, and later grocery, salon, gym), kept as JSON in resources/bot/templates. */
class Templates
{
    private static array $cache = [];

    public static function get(string $key): array
    {
        $key = preg_replace('/[^a-z0-9_-]/', '', strtolower($key)) ?: 'laundry';
        if (! isset(self::$cache[$key])) {
            $file = dirname(__DIR__, 2)."/resources/bot/templates/{$key}.json";
            if (! is_file($file)) {
                $file = dirname(__DIR__, 2).'/resources/bot/templates/laundry.json';
            }
            self::$cache[$key] = json_decode(file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
        }

        return self::$cache[$key];
    }

    /** @return list<string> */
    public static function keys(): array
    {
        return array_map(fn ($f) => basename($f, '.json'), glob(dirname(__DIR__, 2).'/resources/bot/templates/*.json') ?: []);
    }
}
