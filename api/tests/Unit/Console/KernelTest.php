<?php

namespace Tests\Unit\Console;

use App\Console\Kernel;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Contracts\Console\Kernel as KernelContract;
use ReflectionMethod;
use Tests\TestCase;

/**
 * commands() runs during bootstrap, but schedule() is only ever called by the
 * scheduler. A Expedição agendou o expurgo diário de uploads (C-04/L5); este
 * teste garante que o evento está no schedule e que o agendador da imagem
 * (`docker/scripts/run-scheduler.sh`, rodando `schedule:run` a cada minuto) o dispara.
 */
class KernelTest extends TestCase
{
    public function test_the_application_schedules_the_upload_purge_command(): void
    {
        $kernel = $this->app->make(KernelContract::class);
        $this->assertInstanceOf(Kernel::class, $kernel);

        $schedule = new Schedule();

        $method = new ReflectionMethod($kernel, 'schedule');
        $method->setAccessible(true);
        $method->invoke($kernel, $schedule);

        $events = $schedule->events();
        $this->assertCount(1, $events);
        $event = $events[0];
        $this->assertStringContainsString('expedicao:purge-uploads', (string) $event->command);
        $this->assertSame('17 3 * * *', $event->expression);
        $this->assertTrue($event->withoutOverlapping);
    }
}
