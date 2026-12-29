<?php

namespace App\Providers;

use App\Support\EgressAllowlist;
use GuzzleHttp\Promise\Create;
use Illuminate\Database\Connection;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\Events\TransactionBeginning;
use Illuminate\Database\Events\TransactionCommitting;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Psr\Http\Message\RequestInterface;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Ring buffer of recent statements, kept only while the transaction tripwire is armed.
     *
     * @var array<int, string>
     */
    protected static array $recentStatements = [];

    /**
     * Whether a divergence has already been reported on this worker pass.
     */
    protected static bool $divergenceReported = false;

    /**
     * Register any application services.
     *
     * @return void
     */
    public function register()
    {
        // A-03b: emissor do token curto SSO (Sanctum PAT) injetável para teste.
        $this->app->bind(
            \App\Support\Expedicao\Sso\EmissorTokenSso::class,
            \App\Support\Expedicao\Sso\EmissorTokenSsoSanctum::class
        );
        $this->app->bind(
            \App\Support\Expedicao\Tracker\PedidoTrackerContrato::class,
            \App\Support\Expedicao\Tracker\PedidoTrackerSanctum::class
        );
    }

    /**
     * Bootstrap any application services.
     *
     * @return void
     */
    public function boot()
    {
        $this->substituirGatePersonalAccessTokenNosGrupos();
        $this->substituirLogApiRequestsNosGrupos();
        $this->configurarEscopoDeCanaisSocket();
        $this->assertLegalIdentityForBoot();
        $this->configureEgressAllowlist();
        $this->configureOutboundHttpLogging();
        $this->configureTransactionTripwire();
    }

    /**
     * SEG-ZONA-01: troca o GatePersonalAccessToken upstream por
     * ExpedicaoGatePersonalAccessToken nos grupos da API pública. O wrapper só
     * dispensa o gate para PAT nexus-sso já validado pelo RestrictNexusSsoToken
     * (atributo expedicao.sso.validada); todo o resto delega ao gate original.
     * Feito no boot do app, depois de o CoreServiceProvider montar os grupos.
     */
    protected function substituirGatePersonalAccessTokenNosGrupos(): void
    {
        if (!class_exists(\Fleetbase\Http\Middleware\GatePersonalAccessToken::class)) {
            return;
        }
        $router = $this->app->make('router');
        foreach (['fleetbase.api', 'fleetbase.api-or-platform'] as $grupo) {
            $grupos = $router->getMiddlewareGroups();
            $atuais = $grupos[$grupo] ?? null;
            if (!is_array($atuais)) {
                continue;
            }
            $novo = array_map(
                static fn ($middleware) => $middleware === \Fleetbase\Http\Middleware\GatePersonalAccessToken::class
                    ? \App\Http\Middleware\ExpedicaoGatePersonalAccessToken::class
                    : $middleware,
                $atuais
            );
            if ($novo !== $atuais) {
                $router->middlewareGroup($grupo, $novo);
            }
        }
    }

    /**
     * ADV-API-11: troca o LogApiRequests upstream por ExpedicaoLogApiRequests
     * nos grupos da API pública. O wrapper evita capturar corpo de
     * BinaryFileResponse/StreamedResponse no job de log (POST /v1/orders/export
     * usa Excel::download), mantendo log normal para JSON. Feito no boot do
     * app, depois de o CoreServiceProvider montar os grupos.
     */
    protected function substituirLogApiRequestsNosGrupos(): void
    {
        if (!class_exists(\Fleetbase\Http\Middleware\LogApiRequests::class)) {
            return;
        }
        $router = $this->app->make('router');
        foreach (['fleetbase.api', 'fleetbase.api-or-platform'] as $grupo) {
            $grupos = $router->getMiddlewareGroups();
            $atuais = $grupos[$grupo] ?? null;
            if (!is_array($atuais)) {
                continue;
            }
            $novo = array_map(
                static fn ($middleware) => $middleware === \Fleetbase\Http\Middleware\LogApiRequests::class
                    ? \App\Http\Middleware\ExpedicaoLogApiRequests::class
                    : $middleware,
                $atuais
            );
            if ($novo !== $atuais) {
                $router->middlewareGroup($grupo, $novo);
            }
        }
    }

    /**
     * Z2/ADV-SOCK-P01: sobrescreve o singleton ChannelAuthorizer do upstream
     * pelo da app (sem company.* local) e registra o resolver de company que
     * exige Company real/ativa com uuid === principal.cid.
     */
    protected function configurarEscopoDeCanaisSocket(): void
    {
        if (!class_exists(\Fleetbase\Support\SocketCluster\ChannelAuthorizer::class)
            || !class_exists(\Fleetbase\Support\SocketCluster\SocketChannelRegistry::class)) {
            return;
        }
        $this->app->singleton(
            \Fleetbase\Support\SocketCluster\ChannelAuthorizer::class,
            fn ($app) => new \App\Support\Expedicao\Socket\ChannelAuthorizer(
                $app->make(\Fleetbase\Support\SocketCluster\SocketChannelRegistry::class)
            )
        );
        $registry = $this->app->make(\Fleetbase\Support\SocketCluster\SocketChannelRegistry::class);
        $registry->register('company', [\App\Support\Expedicao\Socket\ChannelAuthorizer::class, 'company']);
    }

    /**
     * L1 fail-closed: em runtime real (fora de testes) a aplicacao recusa subir
     * sem controlador/DPO/politicas reais, a menos que o staging sintetico
     * tenha sido declarado explicitamente (EXPEDICAO_SYNTHETIC_STAGING=true).
     */
    protected function assertLegalIdentityForBoot(): void
    {
        if ($this->app->runningUnitTests()) {
            return;
        }

        \App\Support\LegalIdentity::assertBootable();
    }

    /**
     * Detect the moment Laravel's transaction counter stops agreeing with the MySQL session.
     *
     * Laravel decides whether to issue a COMMIT from its own integer counter
     * (ManagesTransactions::commit(), and the inline twin inside transaction()),
     * while PDO decides whether a COMMIT is legal from the server's
     * SERVER_STATUS_IN_TRANS flag. If anything ends the server-side transaction
     * without going through the Connection - an implicit commit from DDL, or a
     * second PDO handle aliasing the same persistent MySQL session - the counter
     * keeps saying "1". Every statement issued since BEGIN is then already
     * durable, and the eventual commit throws "There is no active transaction",
     * so the caller reports failure for a write that landed.
     *
     * This logs the divergence at the statement that caused it, which is the
     * only place the culprit is still identifiable.
     */
    protected function configureTransactionTripwire(): void
    {
        if (!env('DB_TXN_TRIPWIRE_ENABLED', false)) {
            return;
        }

        // One report per transaction, not one per worker: a worker serves up to
        // --max-requests before it recycles, and a single latched flag would hide
        // every occurrence after the first.
        Event::listen(TransactionBeginning::class, function (TransactionBeginning $event) {
            if ($event->connection->transactionLevel() === 1) {
                static::$divergenceReported = false;
            }
        });

        // Subscribe through the dispatcher rather than DB::listen(): the facade resolves the default
        // connection, and the spatial MysqlConnection opens a PDO handle in its constructor, so
        // DB::listen() would connect to MySQL on every boot - including `artisan package:discover`
        // during `composer install`, where no database is reachable.
        Event::listen(QueryExecuted::class, function (QueryExecuted $query) {
            $this->recordStatement($query->sql);

            if ($query->connection->transactionLevel() < 1) {
                return;
            }

            $pdo = $query->connection->getRawPdo();

            if (!$pdo instanceof \PDO || $pdo->inTransaction()) {
                return;
            }

            $this->reportTransactionDivergence($query->connection, 'after-statement', $query->sql);
        });

        // Backstop: the divergence may be caused by something we never see as a
        // query of ours (another PDO handle on the same session). This catches it
        // immediately before the doomed COMMIT.
        Event::listen(TransactionCommitting::class, function (TransactionCommitting $event) {
            $pdo = $event->connection->getRawPdo();

            if ($pdo instanceof \PDO && !$pdo->inTransaction()) {
                $this->reportTransactionDivergence($event->connection, 'at-commit', null);
            }
        });
    }

    protected function recordStatement(string $sql): void
    {
        static::$recentStatements[] = Str::limit(preg_replace('/\s+/', ' ', $sql), 200);

        if (count(static::$recentStatements) > 25) {
            array_shift(static::$recentStatements);
        }
    }

    protected function reportTransactionDivergence(Connection $connection, string $phase, ?string $sql): void
    {
        // One report per worker pass. Re-entrancy guard as well: the CONNECTION_ID()
        // lookup below is itself a query and would otherwise trip the listener.
        if (static::$divergenceReported) {
            return;
        }

        static::$divergenceReported = true;

        $pdo = $connection->getRawPdo();

        try {
            $mysqlConnectionId = $pdo instanceof \PDO
                ? $pdo->query('SELECT CONNECTION_ID()')->fetchColumn()
                : null;
        } catch (\Throwable $e) {
            $mysqlConnectionId = 'unavailable: ' . $e->getMessage();
        }

        Log::error('[db:txn:divergence] transaction ended outside the Connection', [
            'phase'               => $phase,
            'statement'           => $sql === null ? null : Str::limit(preg_replace('/\s+/', ' ', $sql), 300),
            'connection'          => $connection->getName(),
            'transaction_level'   => $connection->transactionLevel(),
            'pdo_object_id'       => $pdo instanceof \PDO ? spl_object_id($pdo) : null,
            'connection_object_id'=> spl_object_id($connection),
            'mysql_connection_id' => $mysqlConnectionId,
            'recent_statements'   => static::$recentStatements,
            'trace'               => $this->applicationTrace(),
        ]);
    }

    protected function applicationTrace(): array
    {
        return collect(debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS, 60))
            ->map(fn ($frame) => ($frame['file'] ?? '?') . ':' . ($frame['line'] ?? '?'))
            ->values()
            ->all();
    }

    /**
     * C-09: bloqueia, antes de sair da rede, qualquer chamada HTTP de saida cujo
     * host nao esteja na allowlist (default-deny; dominios Fleetbase sempre negados).
     */
    protected function configureEgressAllowlist(): void
    {
        if (!EgressAllowlist::enabled()) {
            return;
        }

        Http::globalMiddleware(function (callable $handler) {
            return function (RequestInterface $request, array $options) use ($handler) {
                $url = (string) $request->getUri();
                if (!EgressAllowlist::urlAllowed($url)) {
                    $host = (string) ($request->getUri()->getHost() ?: $url);

                    return Create::rejectionFor(new \RuntimeException(
                        "Egress bloqueado pela allowlist (C-09): host '{$host}' não permitido."
                    ));
                }

                return $handler($request, $options);
            };
        });
    }

    protected function configureOutboundHttpLogging(): void
    {
        if (!env('HTTP_CLIENT_TRACE_ENABLED', false)) {
            return;
        }

        Http::globalMiddleware(function (callable $handler) {
            return function (RequestInterface $request, array $options) use ($handler) {
                $id      = (string) Str::uuid();
                $started = microtime(true);

                Log::info('[http:out:start]', [
                    'id'              => $id,
                    'method'          => $request->getMethod(),
                    'url'             => $this->redactOutboundHttpUrl((string) $request->getUri()),
                    'timeout'         => $options['timeout'] ?? null,
                    'connect_timeout' => $options['connect_timeout'] ?? null,
                    'trace'           => $this->outboundHttpTrace(),
                ]);

                return $handler($request, $options)->then(
                    function ($response) use ($id, $started) {
                        Log::info('[http:out:finish]', [
                            'id'         => $id,
                            'status'     => $response->getStatusCode(),
                            'elapsed_ms' => $this->elapsedMilliseconds($started),
                        ]);

                        return $response;
                    },
                    function ($reason) use ($id, $started) {
                        Log::warning('[http:out:error]', [
                            'id'         => $id,
                            'elapsed_ms' => $this->elapsedMilliseconds($started),
                            'error'      => $reason instanceof \Throwable ? $reason->getMessage() : (string) $reason,
                        ]);

                        if ($reason instanceof \Throwable) {
                            throw $reason;
                        }

                        throw new \RuntimeException((string) $reason);
                    }
                );
            };
        });
    }

    protected function redactOutboundHttpUrl(string $url): string
    {
        return preg_replace('/([?&](?:token|access_token|api_key|apikey|key|secret|signature)=)[^&#]*/i', '$1[redacted]', $url) ?? $url;
    }

    protected function outboundHttpTrace(): array
    {
        return collect(debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS, 20))
            ->filter(function ($frame) {
                $file = $frame['file'] ?? null;

                return $file && !str_contains($file, '/vendor/');
            })
            ->map(fn ($frame) => $frame['file'] . ':' . ($frame['line'] ?? '?'))
            ->values()
            ->take(8)
            ->all();
    }

    protected function elapsedMilliseconds(float $started): int
    {
        return (int) ((microtime(true) - $started) * 1000);
    }
}
