<?php

namespace App\Http\Controllers\Expedicao\G2\Concerns;

use Fleetbase\Support\Auth;
use Fleetbase\Support\SchemaColumns;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Escopo por company e guarda de credencial das rotas G2 da zona.
 *
 * O middleware fleetbase.api autentica a API key e grava session('company'),
 * mas não aplica escopo global de company nas consultas. Estas rotas resolvem
 * todo recurso por id (uuid/public_id/internal_id) sempre dentro da company
 * da sessão; ausência ou recurso de outra company devolve o mesmo 404.
 */
trait EscopoDeEmpresa
{
    protected function empresaDaSessao(): ?string
    {
        $company = session('company');

        return is_string($company) && $company !== '' ? $company : null;
    }

    protected function recusarSemEmpresa(): JsonResponse
    {
        return response()->apiError('Company context is required.', 403);
    }

    /**
     * Rotas de integração/gestão da organização são de API key. Token pessoal
     * (motorista, cliente ou membro do console) não passa aqui: fecha em 403
     * antes de qualquer consulta, sem ampliar o alcance do token.
     *
     * Exceção única para o PAT `nexus-sso` já validado pelo middleware global
     * RestrictNexusSsoToken (SEG-ZONA-07): ele só marca o atributo server-side
     * `expedicao.sso.validada === true` depois de conferir ability nexus-sso,
     * claims/papel/escopo íntegros, allowlist de método+rota, usuário/company/
     * membership ativos. Os controllers não repetem a regra de escopo; quem
     * limita escrita/manage/dispatch ao papel é a allowlist do middleware.
     * Qualquer outro PAT (motorista, cliente, comum) segue 403.
     */
    protected function recusarTokenPessoal(Request $request): ?JsonResponse
    {
        if (Auth::isPersonalAccessTokenRequest($request)
            && $request->attributes->get('expedicao.sso.validada') !== true) {
            return response()->apiError('This endpoint needs the organization\'s API key.', 403);
        }

        return null;
    }

    /**
     * Busca um registro da company da sessão aceitando os identificadores
     * públicos/internos informados. Sem company ou sem coluna de company =>
     * falha fechado (retorna null).
     *
     * @param class-string<Model> $modelClass
     * @param array<int, string>  $colunas
     */
    protected function buscarNaEmpresa(string $modelClass, string $id, array $colunas = ['uuid', 'public_id', 'internal_id']): ?Model
    {
        $company = $this->empresaDaSessao();
        if (!$company || $id === '') {
            return null;
        }

        /** @var Model $instance */
        $instance  = new $modelClass();
        $connection = $instance->getConnectionName();
        $table     = $instance->getTable();

        if (!SchemaColumns::has($connection, $table, 'company_uuid')) {
            return null;
        }

        $disponiveis = [];
        foreach ($colunas as $coluna) {
            if (SchemaColumns::has($connection, $table, $coluna)) {
                $disponiveis[] = $coluna;
            }
        }
        if ($disponiveis === []) {
            return null;
        }

        /** @var \Illuminate\Database\Eloquent\Builder $query */
        $query = $modelClass::query();
        $query->where($instance->qualifyColumn('company_uuid'), $company);
        $query->where(function ($q) use ($instance, $id, $disponiveis) {
            foreach ($disponiveis as $indice => $coluna) {
                $expr = $instance->qualifyColumn($coluna);
                if ($indice === 0) {
                    $q->where($expr, $id);
                } else {
                    $q->orWhere($expr, $id);
                }
            }
        });

        return $query->first();
    }

    protected function resposta404(string $recurso): JsonResponse
    {
        return response()->apiError($recurso . ' resource not found.', 404);
    }
}
