<?php

namespace Tests\Feature;

use App\Http\Middleware\BlockDisabledOnboarding;
use Tests\TestCase;

/**
 * C-06 / G1-04: rotas de onboarding/join/request-code bloqueadas fail-closed
 * no app (404), mesmo chamadas direto na API interna. Sem 422/401/405 e sem
 * alcançar controller; o ingress já responde 404 para o resto.
 */
class OnboardingDisabledTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['expedicao.onboarding.enabled' => false]);
    }

    public static function blockedRoutes(): array
    {
        return [
            'int create-account POST' => ['POST', '/int/v1/onboard/create-account', 404],
            'int send-verification-email POST' => ['POST', '/int/v1/onboard/send-verification-email', 404],
            'int send-verification-sms POST' => ['POST', '/int/v1/onboard/send-verification-sms', 404],
            'int verify-email POST' => ['POST', '/int/v1/onboard/verify-email', 404],
            'int should-onboard GET' => ['GET', '/int/v1/onboard/should-onboard', 404],
            'v1 onboard driver POST' => ['POST', '/v1/onboard/driver', 404],
            'v1 onboard join GET' => ['GET', '/v1/onboard/join/TESTE', 404],
            'v1 onboard join POST' => ['POST', '/v1/onboard/join/TESTE', 404],
            'v1 onboard request-code POST' => ['POST', '/v1/onboard/request-code', 404],
            'v1 onboard driver settings GET' => ['GET', '/v1/onboard/driver-onboard-settings/abc', 404],
            'v1 customers request-code POST' => ['POST', '/v1/customers/request-code', 404],
            'int auth sign-up POST' => ['POST', '/int/v1/auth/sign-up', 404],
            'int auth join-organization POST' => ['POST', '/int/v1/auth/join-organization', 404],
            'int onboard trailing slash' => ['POST', '/int/v1/onboard/create-account/', 404],
        ];
    }

    /**
     * @dataProvider blockedRoutes
     */
    public function test_onboarding_routes_are_blocked_with_404(string $method, string $path, int $status): void
    {
        $response = $method === 'GET'
            ? $this->get($path)
            : $this->call($method, $path, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], '{}');

        $response->assertStatus($status);
        $response->assertSee('Not Found', false);
        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));
        // Nunca vaza validação (422), credencial (401) ou método (405).
        $body = (string) $response->getContent();
        $this->assertStringNotContainsString('validation', strtolower($body));
        $this->assertStringNotContainsString('credentials', strtolower($body));
        $this->assertStringNotContainsString('supported methods', strtolower($body));
    }

    public function test_path_helper_matches_only_the_disabled_onboarding_surface(): void
    {
        foreach (['int/v1/onboard', 'int/v1/onboard/create-account', 'v1/onboard/join/ABC', 'v1/onboard/driver', 'v1/onboard/request-code', 'v1/customers/request-code', 'int/v1/auth/sign-up', 'int/v1/auth/join-organization'] as $path) {
            $this->assertTrue(BlockDisabledOnboarding::pathBlocked($path), $path);
        }

        foreach (['health', 'source', 'source.json', 'legal/privacy', 'v1/organizations', 'int/v1/orders', 'int/v1/auth/login'] as $path) {
            $this->assertFalse(BlockDisabledOnboarding::pathBlocked($path), $path);
        }
    }

    public function test_non_onboarding_health_route_still_answers(): void
    {
        $this->get('/health')->assertOk()->assertJsonPath('status', 'ok');
    }
}
