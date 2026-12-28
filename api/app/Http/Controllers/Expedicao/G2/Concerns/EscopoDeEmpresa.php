<?php

namespace App\Http\Controllers\Expedicao\G2\Concerns;

use App\Support\Expedicao\Sso\EscopoTokenSso;
use Fleetbase\Support\Auth;
use Fleetbase\Support\SchemaColumns;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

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
     * Exceção positiva e estreita (`$permitirLeituraSso`): somente leitura de
     * pedido por PAT `nexus-sso` de membro do console (viewer/agent/manager)
     * com escopo `expedicao:read`, já validado pelo RestrictNexusSsoToken e
     * preso à mesma company da sessão (SEG-ZONA-07).
     */
    protected function recusarTokenPessoal(Request $request, bool $permitirLeituraSso = false): ?JsonResponse
    {
        if (!Auth::isPersonalAccessTokenRequest($request)) {
            return null;
        }
        if ($permitirLeituraSso && $this->tokenSsoComLeituraValido($request)) {
            return null;
        }

        return response()->apiError('This endpoint needs the organization\'s API key.', 403);
    }

    /**
     * PAT `nexus-sso` de leitura para GET /v1/orders/{id}: exige o atributo
     * posto por RestrictNexusSsoToken (identidade/company/membership ativos),
     * claims de papel/escopo íntegros, escopo `expedicao:read`, rota permitida
     * na allowlist e company do token igual à company da sessão. Qualquer
     * outro PAT (motorista, cliente, membro sem read) continua recusado.
     */
    protected function tokenSsoComLeituraValido(Request $request): bool
    {
        if ($request->attributes->get('expedicao.sso.validada') !== true) {
            return false;
        }
        $token = Auth::personalAccessToken($request);
        if (!$token instanceof PersonalAccessToken) {
            return false;
        }
        $abilities = is_array($token->abilities) ? $token->abilities : [];
        $analise = EscopoTokenSso::analisar($abilities);
        if ($analise === null) {
            return false;
        }
        if (!in_array('expedicao:read', $analise['scopes'], true)) {
            return false;
        }
        if (!EscopoTokenSso::permitir($analise, $request->getMethod(), $request->path())) {
            return false;
        }
        $company = $this->empresaDaSessao();

        return is_string($company) && $company !== '' && hash_equals($analise['company'], $company);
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
