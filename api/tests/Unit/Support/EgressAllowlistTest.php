<?php

namespace Tests\Unit\Support;

use App\Support\EgressAllowlist;
use GuzzleHttp\Promise\Create;
use GuzzleHttp\Psr7\Request as PsrRequest;
use GuzzleHttp\Psr7\Response as PsrResponse;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

/**
 * C-09: allowlist de egress default-deny. Hosts internos do compose passam;
 * domínios externos e Fleetbase são recusados antes de qualquer chamada sair.
 */
class EgressAllowlistTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config([
            'expedicao.egress.enabled' => true,
            'expedicao.egress.allowlist' => ['localhost', '127.0.0.1', '::1', 'application', 'database', 'cache', 'socket', 'valhalla', 'vroom', 'osrm'],
            'expedicao.egress.deny_suffixes' => ['fleetbase.io', 'fleetbase.com'],
        ]);
    }

    public function test_internal_compose_hosts_are_allowed(): void
    {
        foreach (['http://valhalla:8002/route', 'http://application:8000/health', 'http://socket:8001/publish', 'http://127.0.0.1:8088/source'] as $url) {
            $this->assertTrue(EgressAllowlist::urlAllowed($url), $url);
        }
    }

    public function test_external_hosts_are_denied_by_default(): void
    {
        foreach (['https://api.fleetbase.io/v1', 'https://valhalla.routing.fleetbase.io/route', 'https://maps.googleapis.com/maps', 'https://example.com/', 'http://169.254.169.254/latest/meta-data'] as $url) {
            $this->assertFalse(EgressAllowlist::urlAllowed($url), $url);
        }
    }

    public function test_fleetbase_suffix_is_denied_even_if_someone_adds_it_to_allowlist(): void
    {
        config(['expedicao.egress.allowlist' => ['fleetbase.io', 'google.com', '*.example.com']]);

        $this->assertFalse(EgressAllowlist::hostAllowed('api.fleetbase.io'));
        $this->assertFalse(EgressAllowlist::hostAllowed('fleetbase.io'));
        $this->assertFalse(EgressAllowlist::hostAllowed('valhalla.routing.fleetbase.io'));
        $this->assertFalse(EgressAllowlist::hostAllowed('fleetbase.com'));
        $this->assertTrue(EgressAllowlist::hostAllowed('api.example.com'));
        $this->assertTrue(EgressAllowlist::hostAllowed('google.com'));
    }

    public function test_allowlist_accepts_url_and_host_with_port_forms(): void
    {
        config(['expedicao.egress.allowlist' => ['https://valhalla.interno:8002/rota', '.svc.local']]);

        $this->assertTrue(EgressAllowlist::hostAllowed('valhalla.interno'));
        $this->assertTrue(EgressAllowlist::hostAllowed('a.svc.local'));
        $this->assertFalse(EgressAllowlist::hostAllowed('svc.local.evil'));
    }

    public function test_destination_allowed_covers_ip_literal_dns_resolved_and_metadata(): void
    {
        $this->assertTrue(EgressAllowlist::destinationAllowed('http://127.0.0.1:8080/permitido'));
        $this->assertTrue(EgressAllowlist::destinationAllowed('http://localhost:8080/permitido'));
        $this->assertFalse(EgressAllowlist::destinationAllowed('http://169.254.169.254/latest/meta-data'));
        $this->assertFalse(EgressAllowlist::destinationAllowed('http://rebind.g2.invalid:8080/rebind'));
        $this->assertFalse(EgressAllowlist::destinationAllowed('https://api.fleetbase.io/v1'));
        $this->assertFalse(EgressAllowlist::destinationAllowed('http://10.0.0.1/permitido'));
    }

    public function test_ip_ranges_forbidden_and_private_or_loopback(): void
    {
        foreach (['169.254.169.254', '169.254.0.1', '0.0.0.1', '224.0.0.1', 'fe80::1', 'ff02::1', '::', '::ffff:169.254.169.254'] as $ip) {
            $this->assertTrue(EgressAllowlist::ipForbidden($ip), $ip);
        }
        foreach (['8.8.8.8', '172.18.0.5', '127.0.0.1', '::1', 'fd00::1'] as $ip) {
            $this->assertFalse(EgressAllowlist::ipForbidden($ip), $ip);
        }
        foreach (['127.0.0.1', '172.18.0.5', '10.0.0.7', '192.168.1.9', '::1', 'fd00::1'] as $ip) {
            $this->assertTrue(EgressAllowlist::ipPrivateOrLoopback($ip), $ip);
        }
        foreach (['8.8.8.8', 'not-an-ip'] as $ip) {
            $this->assertFalse(EgressAllowlist::ipPrivateOrLoopback($ip), $ip);
        }
    }

    public function test_http_global_middleware_blocks_before_the_handler_runs(): void
    {
        // Sem trace HTTP ligado, o middleware de egress é o último global registrado no boot.
        $middlewares = Http::getFacadeRoot()->getGlobalMiddleware();
        $this->assertNotEmpty($middlewares);
        $wrapper = end($middlewares);

        $calls = 0;
        $handler = function ($request, $options) use (&$calls) {
            $calls++;

            return Create::promiseFor(new PsrResponse(200));
        };
        $wrapped = $wrapper($handler);

        $blocked = $wrapped(new PsrRequest('GET', 'https://api.fleetbase.io/v1/organizations'), []);
        $this->assertInstanceOf(\GuzzleHttp\Promise\PromiseInterface::class, $blocked);
        try {
            $blocked->wait();
            $this->fail('chamada a api.fleetbase.io deveria ter sido bloqueada');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Egress bloqueado', $e->getMessage());
        }
        $this->assertSame(0, $calls);

        $allowed = $wrapped(new PsrRequest('GET', 'http://valhalla:8002/status'), []);
        $this->assertSame(200, $allowed->wait()->getStatusCode());
        $this->assertSame(1, $calls);
    }
}
