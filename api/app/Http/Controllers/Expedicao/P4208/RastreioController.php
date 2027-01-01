<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — Live Operations).
// Rotas de console /v1/expedicao/rastreio/* no grupo fleetbase.api: API key da
// organização, company_uuid sempre de session('company'), token pessoal 403.
// Flag p4_2_08_rastreio=false -> 404 modulo_desativado (default).

namespace App\Http\Controllers\Expedicao\P4208;

use App\Http\Controllers\Expedicao\G2\Concerns\EscopoDeEmpresa;
use App\Support\Expedicao\P4208\LimitesRastreio;
use App\Support\Expedicao\P4208\LinksRastreio;
use App\Support\Expedicao\P4208\LiveOperations;
use App\Support\Expedicao\P4208\RastreioAuditoria;
use App\Support\Expedicao\P4208\RastreioErro;
use App\Support\Expedicao\P4209\ConfiguracoesOrganizacao;
use Fleetbase\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RastreioController extends Controller
{
    use EscopoDeEmpresa;
    use ContratoJson;

    public function __construct(
        private readonly LiveOperations $live,
        private readonly LinksRastreio $links,
        private readonly ConfiguracoesOrganizacao $configuracoes
    ) {
    }

    public function live(Request $request): JsonResponse
    {
        return $this->executar($request, 'leitura', function (string $company, array $ator) use ($request) {
            $resultado = $this->live->live($company, $request->query(), $ator);

            return $this->respostaJson($resultado);
        });
    }

    public function posicoes(Request $request, string $pedido): JsonResponse
    {
        return $this->executar($request, 'leitura', function (string $company, array $ator) use ($request, $pedido) {
            $resultado = $this->live->posicoes($company, $pedido, $request->query(), $ator);

            return $this->respostaJson($resultado);
        });
    }

    public function criarLink(Request $request, string $pedido): JsonResponse
    {
        return $this->executar($request, 'criacao', function (string $company, array $ator) use ($request, $pedido) {
            $corpo = $this->lerObjetoJson($request, (int) config('expedicao_p4208.max_body_bytes', 16384));
            if ($corpo instanceof JsonResponse) {
                return $corpo;
            }
            $link = $this->links->criar($company, $pedido, $corpo, $ator);

            return $this->respostaJson([
                'data' => $link,
                'meta' => ['versao' => (string) config('expedicao_p4208.versao_contrato', 'p4208-v1')],
            ], 201);
        });
    }

    public function listarLinks(Request $request): JsonResponse
    {
        return $this->executar($request, 'leitura', function (string $company) use ($request) {
            return $this->respostaJson($this->links->listar($company, $request->query()));
        });
    }

    public function revogarLink(Request $request, string $id): \Symfony\Component\HttpFoundation\Response
    {
        return $this->executar($request, 'revogacao', function (string $company, array $ator) use ($id) {
            $this->links->revogar($company, $id, $ator);

            return response()->noContent(204, $this->headersBase);
        });
    }

    public function auditoria(Request $request): JsonResponse
    {
        return $this->executar($request, 'leitura', function (string $company) use ($request) {
            $query = $request->query();
            foreach (array_keys($query) as $chave) {
                if (!in_array($chave, ['limite', 'cursor'], true)) {
                    throw new RastreioErro('Parâmetro desconhecido.', 422, 'filtro_invalido');
                }
            }
            $limite = $query['limite'] ?? 50;
            if (is_string($limite) && ctype_digit($limite)) {
                $limite = (int) $limite;
            }
            if (!is_int($limite) || $limite < 1) {
                throw new RastreioErro('Parâmetro inválido.', 422, 'filtro_invalido');
            }
            $max = (int) config('expedicao_p4208.auditoria_limite_max', 200);
            $cursor = $query['cursor'] ?? null;
            if ($cursor !== null && !is_string($cursor)) {
                throw new RastreioErro('Cursor inválido.', 422, 'cursor_invalido');
            }
            $resultado = RastreioAuditoria::listar($company, min($max, $limite), $cursor === '' ? null : $cursor);

            return $this->respostaJson([
                'data' => $resultado['itens'],
                'meta' => ['total' => $resultado['total'], 'proximo_cursor' => $resultado['proximo_cursor']],
            ]);
        });
    }

    private function executar(Request $request, string $tipoLimite, callable $acao): \Symfony\Component\HttpFoundation\Response
    {
        try {
            if ($recusa = $this->recusarTokenPessoal($request)) {
                return $recusa;
            }
            $company = $this->empresaDaSessao();
            if (!$company) {
                return $this->erroJson('Company context is required.', 403, 'sem_organizacao');
            }
            if (!$this->configuracoes->flagHabilitada($company, 'p4_2_08_rastreio')) {
                return $this->erroJson('Módulo de rastreio desativado.', 404, 'modulo_desativado');
            }
            $credencial = session('api_credential');
            LimitesRastreio::console($tipoLimite, $company, is_string($credencial) ? $credencial : null);

            return $acao($company, $this->atorDaRequisicao($request));
        } catch (RastreioErro $e) {
            return $this->erroJson($e->getMessage(), $e->status, $e->codigo, $e->erros, $e->retryAfter);
        } catch (\Throwable) {
            return $this->erroJson('Rastreamento indisponível.', 503, 'indisponivel');
        }
    }
}
