<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// C-05/C-09: allowlist de egresso aplicada no proprio cliente Guzzle do
// CallWebhookJob (o middleware global Http::globalMiddleware so cobre o
// cliente HTTP do Laravel e nao intercepta o Guzzle do job de webhook).

namespace App\Support;

use GuzzleHttp\HandlerStack;
use GuzzleHttp\Promise\Create;
use Psr\Http\Message\RequestInterface;
use RuntimeException;

final class WebhookEgress
{
    public static function middleware(): callable
    {
        return static function (callable $handler): callable {
            return static function (RequestInterface $request, array $options) use ($handler) {
                if (!EgressAllowlist::enabled()) {
                    return $handler($request, $options);
                }

                $url = (string) $request->getUri();
                if (!EgressAllowlist::destinationAllowed($url)) {
                    $host = (string) ($request->getUri()->getHost() ?: $url);

                    return Create::rejectionFor(new RuntimeException(
                        "Egress bloqueado pela allowlist (C-09): host '{$host}' não permitido."
                    ));
                }

                return $handler($request, $options);
            };
        };
    }

    public static function handlerStack(?callable $handler = null): HandlerStack
    {
        $stack = HandlerStack::create($handler);
        $stack->push(self::middleware(), 'expedicao-egress');

        return $stack;
    }
}
