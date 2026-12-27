<?php

namespace Tests\Feature;

use App\Http\Middleware\EnforcePublicationGate;
use App\Support\GateVerifier;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * C-08 (F-Z6a): gate fail-closed nas rotas de publicação/despacho/transição.
 * Chamada direta à API base com credencial de tenant (sem o comprovante HMAC
 * do gate) é bloqueada antes do controller; deny = 422 estruturado; segredo
 * ausente = 503; corpo/timestamp/segredo adulterados = 403; approve válido passa.
 */
class GateFailClosedTest extends TestCase
{
    private const SECRET = 'staging-gate-secret-0123456789abcdef0123456789';
    private const OLD_SECRET = 'staging-gate-secret-previous-0123456789abcdef01';
    private const PUBLISH_PATH = '/v1/fleet-ops/manifests/abc/publish';

    /** @var array<string, mixed> */
    private array $originalGate;

    /** @var array<int, string> */
    private array $registeredUris = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->originalGate = (array) config('expedicao.gate', []);
        config([
            'expedicao.gate.secret' => self::SECRET,
            'expedicao.gate.secret_previous' => '',
            'expedicao.gate.max_skew_seconds' => 300,
        ]);
        $this->markFleetbaseConfiguredInTests();
        $this->registerTestRoutes();
    }

    protected function tearDown(): void
    {
        config(['expedicao.gate' => $this->originalGate]);
        parent::tearDown();
    }

    /**
     * O middleware global da core-api (EnsureFleetbaseConfigured) devolve 503 em
     * /v1/* quando não há banco; nos testes de unidade marcamos a flag estática
     * para o request chegar ao gate da zona como em uma instalação já configurada.
     */
    private function markFleetbaseConfiguredInTests(): void
    {
        $class = \Fleetbase\Http\Middleware\EnsureFleetbaseConfigured::class;
        if (!class_exists($class)) {
            return;
        }
        $property = new \ReflectionProperty($class, 'configured');
        $property->setAccessible(true);
        $property->setValue(null, true);
    }

    private function registerTestRoutes(): void
    {
        Route::post('/v1/fleet-ops/manifests/{id}/publish', fn () => response()->json(['published' => true]))->middleware([]);
        Route::post('/v1/orders/{id}/dispatch', fn () => response()->json(['dispatched' => true]));
        Route::post('/v1/orders', fn () => response()->json(['created' => true]));
        Route::get('/v1/fleet-ops/manifests/day', fn () => response()->json(['day' => true]));
    }

    private function send(string $method, string $path, string $body = '', array $headers = [])
    {
        $server = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
        foreach ($headers as $name => $value) {
            $server['HTTP_'.strtoupper(str_replace('-', '_', $name))] = $value;
        }

        return $this->call($method, $path, [], [], [], $server, $body);
    }

    private function gateHeader(string $secret, string $method, string $path, string $body, ?int $timestamp = null, string $decision = 'approve', string $ref = 'gate-ref-1', string $reason = ''): string
    {
        return GateVerifier::headerValue($secret, $method, $path, $body, $timestamp ?? time(), $decision, $ref, $reason);
    }

    public function test_direct_tenant_api_call_without_gate_is_blocked(): void
    {
        $response = $this->send('POST', self::PUBLISH_PATH, '{"status":"published"}', [
            'Authorization' => 'Bearer tenant-api-key',
            'X-Expedicao-Gate' => '',
        ]);

        $response->assertStatus(403);
        $response->assertJsonPath('error', 'gate_required');
        $response->assertJsonPath('code', 'GATE_REQUIRED');
        $response->assertJsonMissing(['published' => true]);
    }

    public function test_dispatch_route_is_also_protected(): void
    {
        $response = $this->send('POST', '/v1/orders/o1/dispatch', '{}', ['Authorization' => 'Bearer tenant-key']);

        $response->assertStatus(403);
        $response->assertJsonPath('code', 'GATE_REQUIRED');
        $response->assertJsonMissing(['dispatched' => true]);
    }

    public function test_missing_gate_secret_fails_closed_503(): void
    {
        config(['expedicao.gate.secret' => '', 'expedicao.gate.secret_previous' => '']);

        $body = '{"status":"published"}';
        $response = $this->send('POST', self::PUBLISH_PATH, $body, [
            'X-Expedicao-Gate' => $this->gateHeader(self::SECRET, 'POST', self::PUBLISH_PATH, $body),
        ]);

        $response->assertStatus(503);
        $response->assertJsonPath('code', 'GATE_NOT_CONFIGURED');
        $response->assertJsonMissing(['published' => true]);
    }

    public function test_short_secret_is_not_accepted_as_configured(): void
    {
        config(['expedicao.gate.secret' => 'curto-demais']);

        $this->assertFalse(GateVerifier::configured());
        $this->send('POST', self::PUBLISH_PATH, '{}')->assertStatus(503);
    }

    public function test_valid_approve_signature_passes_to_controller(): void
    {
        $body = '{"manifest":"abc"}';
        $response = $this->send('POST', self::PUBLISH_PATH, $body, [
            'X-Expedicao-Gate' => $this->gateHeader(self::SECRET, 'POST', self::PUBLISH_PATH, $body),
        ]);

        $response->assertOk();
        $response->assertJsonPath('published', true);
    }

    public function test_previous_secret_allows_rotation(): void
    {
        config(['expedicao.gate.secret_previous' => self::OLD_SECRET]);
        $body = '{"manifest":"abc"}';

        $response = $this->send('POST', self::PUBLISH_PATH, $body, [
            'X-Expedicao-Gate' => $this->gateHeader(self::OLD_SECRET, 'POST', self::PUBLISH_PATH, $body),
        ]);

        $response->assertOk()->assertJsonPath('published', true);
    }

    public function test_tampered_body_invalidates_signature(): void
    {
        $signedBody = '{"manifest":"abc"}';
        $tamperedBody = '{"manifest":"abc","extra":"injected"}';

        $response = $this->send('POST', self::PUBLISH_PATH, $tamperedBody, [
            'X-Expedicao-Gate' => $this->gateHeader(self::SECRET, 'POST', self::PUBLISH_PATH, $signedBody),
        ]);

        $response->assertStatus(403);
        $response->assertJsonPath('code', 'GATE_INVALID_SIGNATURE');
        $response->assertJsonMissing(['published' => true]);
    }

    public function test_wrong_secret_is_rejected(): void
    {
        $body = '{}';
        $response = $this->send('POST', self::PUBLISH_PATH, $body, [
            'X-Expedicao-Gate' => $this->gateHeader('outro-segredo-qualquer-com-32-chars-000000', 'POST', self::PUBLISH_PATH, $body),
        ]);

        $response->assertStatus(403);
        $response->assertJsonPath('code', 'GATE_INVALID_SIGNATURE');
    }

    public function test_expired_or_future_timestamp_is_rejected(): void
    {
        $body = '{}';

        foreach ([time() - 301, time() + 301] as $ts) {
            $response = $this->send('POST', self::PUBLISH_PATH, $body, [
                'X-Expedicao-Gate' => $this->gateHeader(self::SECRET, 'POST', self::PUBLISH_PATH, $body, $ts),
            ]);
            $response->assertStatus(403);
            $response->assertJsonPath('code', 'GATE_EXPIRED');
        }
    }

    public function test_malformed_header_is_rejected(): void
    {
        foreach (['t=1,v1=zzz,decision=approve,ref=x', 'v1=abc,decision=approve,ref=x', 't=abc,v1='.str_repeat('a', 64).',decision=approve,ref=x', 't=1,v1='.str_repeat('a', 64).',decision=talvez,ref=x'] as $header) {
            $response = $this->send('POST', self::PUBLISH_PATH, '{}', ['X-Expedicao-Gate' => $header]);
            $response->assertStatus(403);
            $response->assertJsonPath('error', 'gate_invalid');
        }
    }

    public function test_deny_decision_returns_structured_422_and_does_not_publish(): void
    {
        $body = '{"manifest":"abc"}';
        $response = $this->send('POST', self::PUBLISH_PATH, $body, [
            'X-Expedicao-Gate' => $this->gateHeader(
                self::SECRET,
                'POST',
                self::PUBLISH_PATH,
                $body,
                time(),
                'deny',
                'gate-ref-42',
                'google_check_pending'
            ),
        ]);

        $response->assertStatus(422);
        $response->assertJsonPath('error', 'gate_blocked');
        $response->assertJsonPath('code', 'GATE_DENIED');
        $response->assertJsonPath('decision', 'deny');
        $response->assertJsonPath('reason', 'google_check_pending');
        $response->assertJsonPath('ref', 'gate-ref-42');
        $response->assertJsonMissing(['published' => true]);
    }

    public function test_unprotected_writes_and_reads_pass_without_gate(): void
    {
        $this->send('POST', '/v1/orders', '{}')->assertOk()->assertJsonPath('created', true);
        $this->get('/v1/fleet-ops/manifests/day')->assertOk()->assertJsonPath('day', true);
    }

    public function test_default_protected_routes_cover_manifests_and_dispatch(): void
    {
        $patterns = (array) config('expedicao.gate.protected_routes');

        $this->assertContains('v1/fleet-ops/manifests/*', $patterns);
        $this->assertContains('v1/orders/*/dispatch', $patterns);
        $this->assertTrue(EnforcePublicationGate::isProtected(\Illuminate\Http\Request::create('/v1/fleet-ops/manifests/abc/publish', 'POST')));
        $this->assertTrue(EnforcePublicationGate::isProtected(\Illuminate\Http\Request::create('/v1/fleet-ops/manifests/publish', 'POST')));
        $this->assertFalse(EnforcePublicationGate::isProtected(\Illuminate\Http\Request::create('/v1/fleet-ops/manifests/abc', 'GET')));
        $this->assertFalse(EnforcePublicationGate::isProtected(\Illuminate\Http\Request::create('/v1/orders', 'POST')));
    }
}
