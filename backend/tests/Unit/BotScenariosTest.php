<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

/** The bot engine must pass the same conversation scenarios as its TypeScript twin. */
class BotScenariosTest extends TestCase
{
    public function test_bot_engine_passes_every_scenario(): void
    {
        require_once dirname(__DIR__).'/Bot/run-scenarios.php';
        [$steps, $failures] = run_bot_scenarios(dirname(__DIR__).'/Bot/scenarios.json');

        $this->assertGreaterThan(40, $steps);
        $this->assertSame([], $failures);
    }
}
