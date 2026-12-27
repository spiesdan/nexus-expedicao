<?php

namespace Tests\Unit\Webhook;

use App\Support\EgressAllowlist;
use App\Support\WebhookEgress;
use App\Webhook\ExpedicaoCallWebhookJob;
use Fleetbase\Webhook\CallWebhookJob;
use Fleetbase\Webhook\WebhookCall;
use GuzzleHttp\Client;
use GuzzleHttp\ClientInterface;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Psr7\Response;
use Tests\TestCase;

/**
 * C-05/C-09 (ADV-WH-06): o job de webhook da zona usa cliente Guzzle proprio
 * com allow_redirects=false e allowlist de egresso no handler (host/IP/DNS
 * resolvido). Os testes negativos com o job base provam que sem a correcao o
 * redirect e seguido e o alias fora da allowlist recebe a entrega.
 */
class ExpedicaoCallWebhookJobTest extends TestCase
{
    private ?string $tlsPem = null;

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'expedicao.egress.enabled' => true,
            'expedicao.egress.allowlist' => ['localhost', '127.0.0.1', '::1', 'application', 'database', 'cache', 'socket', 'valhalla', 'vroom', 'osrm'],
            'expedicao.egress.deny_suffixes' => ['fleetbase.io', 'fleetbase.com'],
        ]);
    }

    protected function tearDown(): void
    {
        if ($this->tlsPem !== null && is_file($this->tlsPem)) {
            @unlink($this->tlsPem);
        }
        $this->tlsPem = null;
        parent::tearDown();
    }

    public function test_webhook_config_points_to_guarded_job_with_verify_ssl_true(): void
    {
        $this->assertSame(ExpedicaoCallWebhookJob::class, config('webhook-server.webhook_job'));
        $this->assertTrue((bool) config('webhook-server.verify_ssl'));

        $call = WebhookCall::create();
        $ref = new \ReflectionProperty(WebhookCall::class, 'callWebhookJob');
        $ref->setAccessible(true);
        $job = $ref->getValue($call);

        $this->assertInstanceOf(ExpedicaoCallWebhookJob::class, $job);
        $this->assertTrue($job->verifySsl);
    }

    public function test_302_is_not_followed_and_no_second_request_is_made(): void
    {
        [$stack, $requests] = $this->stackWithResponses([
            new Response(302, ['Location' => 'http://127.0.0.1:8080/redirect-target']),
            new Response(200, [], 'ok'),
        ]);

        $job = $this->guardedJob('http://127.0.0.1:8080/redirect', $stack);
        $response = $job->callCreate(['body' => json_encode(['synthetic' => true, 'caso' => 'wh06'])]);

        $this->assertSame(302, $response->getStatusCode());
        $this->assertSame(['http://127.0.0.1:8080/redirect'], $requests->getArrayCopy());
    }

    public function test_without_the_fix_the_plain_job_follows_a_302(): void
    {
        [$stack, $requests] = $this->stackWithResponses([
            new Response(302, ['Location' => 'http://127.0.0.1:8080/redirect-target']),
            new Response(200, [], 'ok'),
        ], false);

        $job = $this->plainJob('http://127.0.0.1:8080/redirect', $stack);
        $response = $job->callCreate(['body' => json_encode(['synthetic' => true, 'caso' => 'wh06'])]);

        // Mutacao negativa: o job upstream sem allow_redirects=false segue o
        // 302 e faz a segunda requisicao; o teste do job corrigido falharia.
        $this->assertSame(200, $response->getStatusCode());
        $this->assertSame(['http://127.0.0.1:8080/redirect', 'http://127.0.0.1:8080/redirect-target'], $requests->getArrayCopy());
    }

    public function test_alias_outside_allowlist_is_blocked_before_delivery(): void
    {
        $url = 'http://rebind.g2.invalid:8080/rebind';
        $this->assertFalse(EgressAllowlist::urlAllowed($url));
        $this->assertFalse(EgressAllowlist::destinationAllowed($url));

        [$stack, $requests] = $this->stackWithResponses([new Response(200, [], 'rebind')]);
        $job = $this->guardedJob($url, $stack);

        $erro = null;
        try {
            $job->callCreate(['body' => json_encode(['synthetic' => true, 'caso' => 'wh06'])]);
        } catch (\Throwable $e) {
            $erro = $e;
        }
        $this->assertNotNull($erro, 'entrega ao alias fora da allowlist deveria ter sido bloqueada');
        $this->assertStringContainsString('Egress bloqueado', $erro->getMessage());

        $this->assertSame([], $requests->getArrayCopy());
    }

    public function test_without_the_guard_the_plain_job_delivers_to_rebind(): void
    {
        $url = 'http://rebind.g2.invalid:8080/rebind';
        [$stack, $requests] = $this->stackWithResponses([new Response(200, [], 'rebind')], false);
        $job = $this->plainJob($url, $stack);

        $response = $job->callCreate(['body' => json_encode(['synthetic' => true, 'caso' => 'wh06'])]);

        // Mutacao negativa: sem o middleware de allowlist no Guzzle do job, o
        // alias interno fora da allowlist recebe a entrega (200).
        $this->assertSame(200, $response->getStatusCode());
        $this->assertSame([$url], $requests->getArrayCopy());
    }

    public function test_allowed_host_is_delivered_with_200(): void
    {
        [$stack, $requests] = $this->stackWithResponses([new Response(200, [], 'ok')]);
        $job = $this->guardedJob('http://127.0.0.1:8080/permitido', $stack);

        $response = $job->callCreate(['body' => json_encode(['synthetic' => true, 'caso' => 'wh06'])]);

        $this->assertSame(200, $response->getStatusCode());
        $this->assertSame(['http://127.0.0.1:8080/permitido'], $requests->getArrayCopy());
    }

    public function test_self_signed_https_is_rejected_with_verify_ssl_true(): void
    {
        if (!extension_loaded('openssl') || !function_exists('proc_open')) {
            $this->markTestSkipped('openssl/proc_open indisponiveis para o servidor TLS local do teste');
        }

        $pkey = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        if ($pkey === false) {
            $this->markTestSkipped('nao foi possivel gerar a chave self-signed do teste');
        }
        $csr = openssl_csr_new(['commonName' => '127.0.0.1'], $pkey, ['digest_alg' => 'sha256']);
        $cert = openssl_csr_sign($csr, null, $pkey, 1, ['digest_alg' => 'sha256']);
        $this->assertNotFalse($cert);
        openssl_x509_export($cert, $certOut);
        openssl_pkey_export($pkey, $keyOut);
        $this->tlsPem = tempnam(sys_get_temp_dir(), 'g2_tls_').'.pem';
        file_put_contents($this->tlsPem, $certOut.$keyOut);

        $script = dirname(__DIR__, 2).'/Fixtures/self-signed-tls-server.php';
        $proc = proc_open(
            [PHP_BINARY, $script, $this->tlsPem],
            [1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes
        );
        $this->assertIsResource($proc);

        try {
            $line = trim((string) fgets($pipes[1]));
            $this->assertMatchesRegularExpression('/^\d+$/', $line, 'servidor TLS local nao informou a porta');
            $url = 'https://127.0.0.1:'.$line.'/tls';
            $probe = @stream_socket_client('tcp://127.0.0.1:'.$line, $probeErrno, $probeErrstr, 2);
            $this->assertIsResource($probe, "servidor TLS local nao aceitou conexao TCP: {$probeErrno} {$probeErrstr}");
            fclose($probe);

            $job = $this->realGuardedJob($url);
            $erro = null;
            try {
                $job->callCreate(['body' => json_encode(['synthetic' => true, 'caso' => 'wh06'])]);
            } catch (\Throwable $e) {
                $erro = $e;
            }
            $this->assertNotNull($erro, 'HTTPS com certificado self-signed deveria ser rejeitado (verify_ssl=true)');
            $msg = $erro->getMessage();
            $this->assertTrue(
                str_contains($msg, 'SSL') || str_contains($msg, 'certificate') || str_contains($msg, 'cURL error 60'),
                'erro inesperado ao rejeitar TLS invalido: '.$msg
            );
        } finally {
            foreach ($pipes as $pipe) {
                if (is_resource($pipe)) {
                    fclose($pipe);
                }
            }
            proc_terminate($proc);
            proc_close($proc);
        }
    }

    /**
     * @param array<int, Response> $responses
     * @return array{0: HandlerStack, 1: \ArrayObject<int, string>}
     */
    private function stackWithResponses(array $responses, bool $guarded = true): array
    {
        $mock = new MockHandler($responses);
        $requests = new \ArrayObject();
        $handler = static function ($request, array $options) use ($mock, $requests) {
            $requests[] = (string) $request->getUri();

            return $mock($request, $options);
        };
        $stack = $guarded ? WebhookEgress::handlerStack($handler) : HandlerStack::create($handler);

        return [$stack, $requests];
    }

    private function guardedJob(string $url, HandlerStack $stack): object
    {
        $job = new class extends ExpedicaoCallWebhookJob {
            public HandlerStack $testStack;

            protected function handlerStack(): HandlerStack
            {
                return $this->testStack;
            }

            public function callCreate(array $body): Response
            {
                return $this->createRequest($body);
            }
        };
        $job->testStack = $stack;
        $this->fillJob($job, $url);

        return $job;
    }

    private function realGuardedJob(string $url): object
    {
        $job = new class extends ExpedicaoCallWebhookJob {
            public function callCreate(array $body): Response
            {
                return $this->createRequest($body);
            }
        };
        $this->fillJob($job, $url);

        return $job;
    }

    private function plainJob(string $url, HandlerStack $stack): object
    {
        $job = new class extends CallWebhookJob {
            public HandlerStack $testStack;

            protected function getClient(): ClientInterface
            {
                return new Client(['handler' => $this->testStack]);
            }

            public function callCreate(array $body): Response
            {
                return $this->createRequest($body);
            }
        };
        $job->testStack = $stack;
        $this->fillJob($job, $url);

        return $job;
    }

    private function fillJob(object $job, string $url): void
    {
        $job->webhookUrl = $url;
        $job->httpVerb = 'post';
        $job->requestTimeout = 5;
        $job->verifySsl = true;
        $job->headers = ['Content-Type' => 'application/json'];
        $job->payload = ['synthetic' => true, 'caso' => 'wh06'];
    }
}
