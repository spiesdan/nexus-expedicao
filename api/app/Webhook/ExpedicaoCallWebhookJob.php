<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// C-05/C-09 (WH-06): job de webhook da zona usa cliente Guzzle proprio com
// allow_redirects=false e allowlist de egresso no handler (host/IP/DNS
// resolvido). O job upstream (fleetbase/core-api, submodulo) nao e editado:
// api/config/webhook-server.php aponta webhook_job para esta subclasse.

namespace App\Webhook;

use App\Support\WebhookEgress;
use Fleetbase\Webhook\CallWebhookJob;
use GuzzleHttp\Client;
use GuzzleHttp\ClientInterface;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Psr7\Response;
use GuzzleHttp\TransferStats;

class ExpedicaoCallWebhookJob extends CallWebhookJob
{
    protected function handlerStack(): HandlerStack
    {
        return WebhookEgress::handlerStack();
    }

    protected function getClient(): ClientInterface
    {
        return new Client([
            'handler'         => $this->handlerStack(),
            'allow_redirects' => false,
        ]);
    }

    protected function createRequest(array $body): Response
    {
        $client = $this->getClient();

        return $client->request($this->httpVerb, $this->webhookUrl, array_merge([
            'timeout'         => $this->requestTimeout,
            'verify'          => $this->verifySsl,
            'allow_redirects' => false,
            'headers'         => $this->headers,
            'on_stats'        => function (TransferStats $stats) {
                $this->transferStats = $stats;
            },
        ], $body, is_null($this->proxy) ? [] : ['proxy' => $this->proxy]));
    }
}
