<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — relatórios).
// GET /v1/expedicao/relatorios/{resumo,tentativas-entrega,widgets-home}:
// agregados sob demanda, escopados à company da sessão, sem PII; o módulo
// nasce DESLIGADO por organização (flag p4_2_09_relatorios_settings=false
// responde 404 uniforme até a organização habilitar via PUT /flags/{flag}).

namespace App\Http\Controllers\Expedicao\P4209;

use App\Http\Controllers\Expedicao\G2\Concerns\EscopoDeEmpresa;
use App\Http\Controllers\Expedicao\P4209\Concerns\RequisicaoJson;
use App\Support\Expedicao\P4209\ConfiguracaoInvalida;
use App\Support\Expedicao\P4209\ConfiguracoesOrganizacao;
use App\Support\Expedicao\P4209\RelatoriosSobDemanda;
use Fleetbase\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RelatoriosController extends Controller
{
    use EscopoDeEmpresa;
    use RequisicaoJson;

    public function __construct(
        private readonly RelatoriosSobDemanda $relatorios,
        private readonly ConfiguracoesOrganizacao $configuracoes,
    ) {
    }

    public function resumo(Request $request): JsonResponse
    {
        return $this->gerar($request, fn (string $company, ?string $de, ?string $ate) => $this->relatorios->resumo($company, $de, $ate));
    }

    public function tentativasEntrega(Request $request): JsonResponse
    {
        return $this->gerar($request, fn (string $company, ?string $de, ?string $ate) => $this->relatorios->tentativasEntrega($company, $de, $ate));
    }

    public function widgetsHome(Request $request): JsonResponse
    {
        return $this->gerar($request, fn (string $company, ?string $de, ?string $ate) => $this->relatorios->widgetsHome($company, $de, $ate));
    }

    /**
     * @param callable(string, ?string, ?string): array<string, mixed> $calcular
     */
    private function gerar(Request $request, callable $calcular): JsonResponse
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        $company = $this->empresaDaSessao();
        if (!$company) {
            return $this->erroJson('Company context is required.', 403, 'sem_organizacao');
        }

        $flag = (string) config('expedicao_p4209.flag_relatorios', 'p4_2_09_relatorios_settings');
        if (!$this->configuracoes->flagHabilitada($company, $flag)) {
            return $this->erroJson('Módulo de relatórios desativado para a organização.', 404, 'modulo_desativado');
        }

        $de = $request->query('de');
        $ate = $request->query('ate');
        if (($de !== null && !is_string($de)) || ($ate !== null && !is_string($ate))) {
            return $this->erroJson('Parâmetros de período inválidos.', 422, 'periodo_invalido');
        }

        try {
            $dados = $calcular($company, $de, $ate);

            return $this->respostaJson(['data' => $dados], 200)->withHeaders(['X-Expedicao-Relatorio' => 'sob-demanda']);
        } catch (ConfiguracaoInvalida $e) {
            return $this->erroJson($e->getMessage(), 422, $e->codigo, $e->erros);
        }
    }
}
