<?php

namespace App\Http\Controllers\Expedicao\G2\Concerns;

use Fleetbase\FleetOps\Models\Contact;
use Fleetbase\FleetOps\Models\Driver;
use Fleetbase\FleetOps\Models\Order;
use Fleetbase\FleetOps\Support\DriverToken;
use Fleetbase\Models\User;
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
     * Escopo de leitura para PAT de motorista/cliente em GET /v1/orders/{id}
     * (Z1 · v0.1.11): devolve o vínculo do token na company da sessão ou null
     * quando não é PAT pessoal elegível. Outros PAT (membro/console comum)
     * continuam recebendo 403 em recusarTokenPessoal.
     *
     * @return array{tipo:'driver', driver:Driver}|array{tipo:'customer', contact_uuid:string}|null
     */
    protected function escopoLeituraPessoal(Request $request): ?array
    {
        if ($request->attributes->get('expedicao.sso.validada') === true) {
            return null;
        }
        $pat = Auth::personalAccessToken($request);
        if (!$pat instanceof PersonalAccessToken) {
            return null;
        }
        $tokenable = $pat->tokenable;
        $company = $this->empresaDaSessao();
        if (!$tokenable instanceof User || !$company) {
            return null;
        }
        if ((string) $tokenable->status !== 'active' || $tokenable->deleted_at !== null) {
            return null;
        }
        if ((string) $tokenable->company_uuid !== $company) {
            return null;
        }
        $tipo = (string) $tokenable->getType();
        if ($tipo === 'driver') {
            $driver = $this->driverDoToken($tokenable);

            return $driver ? ['tipo' => 'driver', 'driver' => $driver] : null;
        }
        if ($tipo === 'customer') {
            $contact = $this->contatoDoToken($tokenable, $pat);

            return $contact ? ['tipo' => 'customer', 'contact_uuid' => (string) $contact->uuid] : null;
        }

        return null;
    }

    protected function driverDoToken(User $user): ?Driver
    {
        return Driver::query()
            ->where('user_uuid', $user->uuid)
            ->where('company_uuid', $this->empresaDaSessao())
            ->first();
    }

    protected function contatoDoToken(User $user, PersonalAccessToken $pat): ?Contact
    {
        $nome = $pat->name;
        $query = Contact::query()
            ->where('company_uuid', $this->empresaDaSessao())
            ->where('user_uuid', $user->uuid)
            ->where('type', 'customer');
        if (is_string($nome) && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $nome)) {
            $query->where('uuid', $nome);
        }

        return $query->first();
    }

    /**
     * O pedido já foi resolvido dentro da company da sessão; aqui aplica o
     * vínculo do PAT (motorista dono/oferta aberta ou cliente do pedido).
     *
     * @param array{tipo:'driver', driver:Driver}|array{tipo:'customer', contact_uuid:string} $escopo
     */
    protected function pedidoVisivelAoEscopoPessoal(array $escopo, Order $order): bool
    {
        if ($escopo['tipo'] === 'driver') {
            return DriverToken::ownsOrder($escopo['driver'], $order)
                || DriverToken::isOpenOffer($order);
        }

        return is_string($order->customer_uuid)
            && $order->customer_uuid !== ''
            && $order->customer_uuid === $escopo['contact_uuid'];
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
