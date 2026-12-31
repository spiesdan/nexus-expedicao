<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — settings/flags).
// Endpoints /v1/expedicao/settings e /v1/expedicao/flags (grupo fleetbase.api,
// API key da organização). company_uuid sempre vem da sessão autenticada
// (nunca do corpo/query); token pessoal responde 403 (API key only).

namespace App\Http\Controllers\Expedicao\P4209;

use App\Http\Controllers\Expedicao\G2\Concerns\EscopoDeEmpresa;
use App\Http\Controllers\Expedicao\P4209\Concerns\RequisicaoJson;
use App\Support\Expedicao\P4209\ConfiguracaoInvalida;
use App\Support\Expedicao\P4209\ConfiguracoesOrganizacao;
use App\Support\Expedicao\P4209\RecursoNaoEncontrado;
use Fleetbase\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ConfiguracoesController extends Controller
{
    use EscopoDeEmpresa;
    use RequisicaoJson;

    public function __construct(private readonly ConfiguracoesOrganizacao $configuracoes)
    {
    }

    public function index(Request $request): JsonResponse
    {
        [$company, $erro] = $this->empresaAutorizada($request);
        if ($erro) {
            return $erro;
        }

        return $this->respostaJson([
            'data' => $this->configuracoes->listar($company),
            'meta' => ['gerado_em' => now()->toIso8601String()],
        ]);
    }

    public function mostrar(Request $request, string $categoria): JsonResponse
    {
        [$company, $erro] = $this->empresaAutorizada($request);
        if ($erro) {
            return $erro;
        }

        try {
            return $this->respostaJson(['data' => $this->configuracoes->categoria($company, $categoria)]);
        } catch (RecursoNaoEncontrado $e) {
            return $this->erroJson($e->getMessage(), 404, $e->codigo);
        }
    }

    public function atualizar(Request $request, string $categoria): JsonResponse
    {
        [$company, $erro] = $this->empresaAutorizada($request);
        if ($erro) {
            return $erro;
        }

        $corpo = $this->lerObjetoJson($request);
        if ($corpo instanceof JsonResponse) {
            return $corpo;
        }

        try {
            $resultado = $this->configuracoes->atualizarCategoria(
                $company,
                $categoria,
                $corpo,
                $this->atorDaRequisicao($request)
            );
            $alteracoes = $resultado['alteracoes'] ?? [];
            unset($resultado['alteracoes']);

            return $this->respostaJson([
                'data' => $resultado,
                'meta' => ['alteracoes' => $alteracoes, 'alterado' => $alteracoes !== []],
            ]);
        } catch (RecursoNaoEncontrado $e) {
            return $this->erroJson($e->getMessage(), 404, $e->codigo);
        } catch (ConfiguracaoInvalida $e) {
            return $this->erroJson($e->getMessage(), 422, $e->codigo, $e->erros);
        }
    }

    public function auditoria(Request $request): JsonResponse
    {
        [$company, $erro] = $this->empresaAutorizada($request);
        if ($erro) {
            return $erro;
        }

        $resultado = $this->configuracoes->auditoria($company, $this->limiteAuditoria($request));

        return $this->respostaJson([
            'data' => $resultado['itens'],
            'meta' => ['total' => $resultado['total']],
        ]);
    }

    public function flags(Request $request): JsonResponse
    {
        [$company, $erro] = $this->empresaAutorizada($request);
        if ($erro) {
            return $erro;
        }

        return $this->respostaJson([
            'data' => $this->configuracoes->flags($company),
            'meta' => ['versao' => (string) config('expedicao_p4209.versao_contrato', 'p4209-v1')],
        ]);
    }

    public function atualizarFlag(Request $request, string $flag): JsonResponse
    {
        [$company, $erro] = $this->empresaAutorizada($request);
        if ($erro) {
            return $erro;
        }

        $corpo = $this->lerObjetoJson($request);
        if ($corpo instanceof JsonResponse) {
            return $corpo;
        }

        if (array_keys($corpo) !== ['habilitada'] || !is_bool($corpo['habilitada'])) {
            return $this->erroJson('Envie apenas {"habilitada": true|false}.', 422, 'payload_invalido');
        }

        try {
            $item = $this->configuracoes->atualizarFlag(
                $company,
                $flag,
                $corpo['habilitada'],
                $this->atorDaRequisicao($request)
            );

            return $this->respostaJson(['data' => $item]);
        } catch (RecursoNaoEncontrado $e) {
            return $this->erroJson($e->getMessage(), 404, $e->codigo);
        }
    }

    /**
     * @return array{0: ?string, 1: ?JsonResponse}
     */
    private function empresaAutorizada(Request $request): array
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return [null, $recusa];
        }
        $company = $this->empresaDaSessao();
        if (!$company) {
            return [null, $this->erroJson('Company context is required.', 403, 'sem_organizacao')];
        }

        return [$company, null];
    }
}
