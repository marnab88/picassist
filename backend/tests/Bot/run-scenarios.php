<?php

/**
 * Runs tests/Bot/scenarios.json against the PHP bot engine. No Laravel or database needed:
 *   php tests/Bot/run-scenarios.php            (exit code 1 on failure)
 *   php tests/Bot/run-scenarios.php --dump out.json   (also writes every message sent, for comparing with the TypeScript twin)
 * The same file is run against frontend/lib/bot/engine.ts, so both engines behave the same.
 */

$root = dirname(__DIR__, 2);
require_once "$root/app/Bot/BotStore.php";
require_once "$root/app/Bot/ArrayStore.php";
require_once "$root/app/Bot/Templates.php";
require_once "$root/app/Bot/Engine.php";

use App\Bot\ArrayStore;
use App\Bot\Engine;
use App\Bot\Templates;

foreach (glob("$root/resources/bot/templates/*.json") as $back) {
    $front = dirname($root).'/frontend/lib/bot/templates/'.basename($back);
    if (is_file($front) && md5_file($front) !== md5_file($back)) {
        fwrite(STDERR, 'Template '.basename($back)." differs between frontend/lib/bot/templates and backend/resources/bot/templates. Copy one over the other.\n");
        exit(1);
    }
}

function run_bot_scenarios(string $file, ?array &$dump = null): array
{
    $spec = json_decode(file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
    $failures = [];
    $steps = 0;
    $dump = [];
    foreach ($spec['scenarios'] as $sc) {
        $key = $sc['template'] ?? 'laundry';
        $tpl = Templates::get($key);

        /*
         * The shop is usually the template's own, but a scenario may name
         * another — a shop that has not filled in its address yet, say,
         * which the shared fixture cannot be without breaking every other
         * scenario that reads an address off it.
         */
        $shop = $spec['shops'][$sc['shop'] ?? $key];
        $services = array_map(fn ($s) => $s + ['active' => true], $tpl['services']);
        $customers = [];
        foreach ($shop['customers'] as $c) {
            $customers[$c['phone']] = $c;
        }
        $orders = [];
        foreach ($shop['orders'] as $o) {
            $orders[$o['code']] = $o;
        }
        $store = new ArrayStore($shop['settings'], $services, $customers, $orders, $shop['seq']);
        foreach ($sc['steps'] as $i => $st) {
            $steps++;
            $engine = new Engine($store, $tpl, $st['now'] ?? $sc['now']);
            $out = isset($st['ownerUpdate'])
                ? $engine->ownerUpdate($st['ownerUpdate']['code'], $st['ownerUpdate']['status'], $st['ownerUpdate']['amount'])
                : $engine->handle($st['from'], $st['send']);
            $dump[] = $out;
            $errs = [];
            if (count($out) !== count($st['expect'])) {
                $errs[] = 'expected '.count($st['expect']).' messages, got '.count($out);
            }
            foreach ($st['expect'] as $j => $ex) {
                $o = $out[$j] ?? null;
                if (! $o) {
                    continue;
                }
                if ($o['to'] !== $ex['to']) {
                    $errs[] = "#$j to {$o['to']} != {$ex['to']}";
                }
                if ($o['message']['type'] !== $ex['type']) {
                    $errs[] = "#$j type {$o['message']['type']} != {$ex['type']}";
                }
                foreach ($ex['contains'] ?? [] as $want) {
                    if (! str_contains($o['message']['text'], $want)) {
                        $errs[] = "#$j missing \"$want\"";
                    }
                }
                /*
                 * What must not be there. Some things are only wrong by
                 * their presence — a shop with no address on file should
                 * send no pin at all, and every assertion about what a
                 * message does say would pass while it said "📍 " anyway.
                 */
                foreach ($ex['absent'] ?? [] as $unwanted) {
                    if (str_contains($o['message']['text'], $unwanted)) {
                        $errs[] = "#$j should not contain \"$unwanted\"";
                    }
                }
                if (isset($ex['ids']) && array_column($o['message']['buttons'] ?? [], 'id') !== $ex['ids']) {
                    $errs[] = "#$j ids ".json_encode(array_column($o['message']['buttons'] ?? [], 'id'));
                }
                if (isset($ex['rows']) && array_column($o['message']['rows'] ?? [], 'id') !== $ex['rows']) {
                    $errs[] = "#$j rows ".json_encode(array_column($o['message']['rows'] ?? [], 'id'));
                }
            }
            if ($errs) {
                $failures[] = "{$sc['name']} step ".($i + 1).': '.implode('; ', $errs);
            }
        }
    }

    return [$steps, $failures];
}

if (PHP_SAPI === 'cli' && realpath($argv[0] ?? '') === realpath(__FILE__)) {
    $dump = [];
    [$steps, $failures] = run_bot_scenarios(__DIR__.'/scenarios.json', $dump);
    foreach ($failures as $f) {
        echo "FAIL $f\n";
    }
    if (($argv[1] ?? '') === '--dump' && isset($argv[2])) {
        file_put_contents($argv[2], json_encode($dump, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
    }
    echo ($steps - count($failures))."/$steps steps passed\n";
    exit($failures ? 1 : 0);
}
