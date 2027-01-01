<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — tracking público).
// Rotas internas BFF->zona /int/v1/expedicao/rastreio/publico/* (C-01: CORS
// removido de config/cors.php — int/v1 fora de paths; deny externo no
// edge/proxy) autenticadas por HMAC-SHA256 fail-closed (InternoAuth:
// X-Expedicao-P4208: t=,n=,v1=; sem secret = 503; assinatura inválida = 401 uniforme).
// Sem auth de sessão: token forte + prazo + PIN/comprovante; negação sempre
// 404 uniforme; rate limit em cache compartilhado fail-closed.

namespace App\Http\Controllers\Expedicao\P4208;

use App\Support\Expedicao\P4208\InternoAuth;
use App\Support\Expedicao\P4208\RastreioErro;
use App\Support\Expedicao\P4208\RastreioPublico;
use Fleetbase\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicoController extends Controller
{
    use ContratoJson;

    public function consultar(Request $request): JsonResponse
    {
        return $this->executar($request, fn (RastreioPublico $servico, array $corpo) => $servico->consultar($corpo));
    }

    public function verificarPin(Request $request): JsonResponse
    {
        return $this->executar($request, fn (RastreioPublico $servico, array $corpo) => $servico->verificarPin($corpo));
    }

    private function executar(Request $request, callable $acao): JsonResponse
    {
        try {
            $auth = InternoAuth::verify($request);
            if (!$auth['ok']) {
                return $this->respostaJson($auth['body'], $auth['status']);
            }
            $corpo = $this->lerObjetoJson($request, (int) config('expedicao_p4208.public_max_body_bytes', 4096));
            if ($corpo instanceof JsonResponse) {
                return $corpo;
            }
            $servico = RastreioPublico::criar();
            $dados = $acao($servico, $corpo);

            return $this->respostaJson(['data' => $dados]);
        } catch (RastreioErro $e) {
            return $this->erroJson($e->getMessage(), $e->status, $e->codigo, $e->erros, $e->retryAfter);
        } catch (\Throwable) {
            return $this->erroJson('Rastreamento indisponível.', 503, 'indisponivel');
        }
    }
}
