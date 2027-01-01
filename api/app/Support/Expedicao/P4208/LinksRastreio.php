<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — links públicos).
// Emissão/revogação/listagem de links de rastreio público. Token 256 bits e
// PIN de 6 dígitos só em hash; URL emitida https/?token=; token só aparece na
// criação; auditoria append-only sem segredos.

namespace App\Support\Expedicao\P4208;

use App\Models\Expedicao\P4208\LinkRastreio;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

final class LinksRastreio
{
    private const UUID_RE = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

    /**
     * @param array<mixed>                 $entrada
     * @param array{tipo:string, uuid:?string} $ator
     *
     * @return array<string, mixed>
     */
    public function criar(string $company, string $pedidoId, array $entrada, array $ator): array
    {
        if ($entrada === [] || array_is_list($entrada)) {
            throw new RastreioErro('Envie um objeto JSON com os campos do link.', 422, 'payload_invalido');
        }
        $permitidas = ['validade_minutos', 'exigir_pin', 'pin', 'expor_provas'];
        $erros = [];
        foreach (array_keys($entrada) as $chave) {
            if (!in_array($chave, $permitidas, true)) {
                $erros[(string) $chave] = 'Chave desconhecida.';
            }
        }
        if ($erros !== []) {
            throw new RastreioErro('Payload inválido.', 422, 'payload_invalido', $erros);
        }
        foreach ($entrada as $chave => $valor) {
            if ($chave === 'validade_minutos' && !is_int($valor)) {
                $erros[$chave] = 'Deve ser inteiro (minutos).';
            }
            if (in_array($chave, ['exigir_pin', 'expor_provas'], true) && !is_bool($valor)) {
                $erros[$chave] = 'Deve ser booleano (true/false).';
            }
            if ($chave === 'pin' && !is_string($valor)) {
                $erros[$chave] = 'Deve ser texto de 6 dígitos.';
            }
        }
        $exigirPin = $entrada['exigir_pin'] ?? false;
        $exporProvas = $entrada['expor_provas'] ?? false;
        if ($exigirPin === true) {
            $pin = $entrada['pin'] ?? null;
            if (!is_string($pin) || preg_match('/^\d{6}$/', $pin) !== 1) {
                $erros['pin'] = 'PIN obrigatório com exatamente 6 dígitos.';
            }
        } elseif (array_key_exists('pin', $entrada)) {
            $erros['pin'] = 'PIN só é aceito quando exigir_pin=true.';
        }
        $min = (int) config('expedicao_p4208.link.validade_min_min', 15);
        $max = (int) config('expedicao_p4208.link.validade_max_min', 10080);
        $validade = $entrada['validade_minutos'] ?? (int) config('expedicao_p4208.link.validade_default_min', 1440);
        if (is_int($validade) && ($validade < $min || $validade > $max)) {
            $erros['validade_minutos'] = "Fora do intervalo permitido ({$min}..{$max} minutos).";
        }
        if ($erros !== []) {
            throw new RastreioErro('Payload inválido.', 422, 'payload_invalido', $erros);
        }
        if ($exporProvas === true && !(bool) config('expedicao_p4208.provas_publicas', false)) {
            throw new RastreioErro('Exposição de provas não está habilitada.', 422, 'provas_desabilitadas', ['expor_provas' => 'Exposição de provas desabilitada (L4/L6).']);
        }
        // C-05 (regra proposta): provas exigem PIN obrigatório.
        if ($exporProvas === true && $exigirPin !== true) {
            $erros['pin'] = 'PIN obrigatório quando expor_provas=true.';

            throw new RastreioErro('Payload inválido.', 422, 'payload_invalido', $erros);
        }
        $origem = rtrim(trim((string) config('expedicao_p4208.origem_publica', '')), '/');
        if (!RastreioUtil::origemPublicaValida($origem)) {
            throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
        }

        $pedido = PedidosRastreio::resolver($company, $pedidoId);
        if ($pedido === null) {
            throw new RastreioErro('Pedido não encontrado.', 404, 'nao_encontrado');
        }
        if (!PedidosRastreio::emRota($pedido)) {
            throw new RastreioErro('Pedido fora de rota.', 409, 'pedido_fora_de_rota');
        }
        $numero = PedidosRastreio::numero($pedido);
        if ($numero === null) {
            throw new RastreioErro('Pedido não encontrado.', 404, 'nao_encontrado');
        }

        $token = RastreioUtil::tokenForte();
        $tokenHash = RastreioUtil::hashToken($token);
        $pinHash = $exigirPin === true ? RastreioUtil::codificarPin((string) $entrada['pin']) : null;
        $agora = Carbon::now();
        $expira = $agora->copy()->addMinutes((int) $validade);
        $maxPedido = (int) config('expedicao_p4208.link.max_ativos_por_pedido', 3);
        $maxOrg = (int) config('expedicao_p4208.link.max_ativos_por_org', 500);

        $link = DB::transaction(function () use ($company, $pedido, $numero, $tokenHash, $pinHash, $exigirPin, $exporProvas, $agora, $expira, $ator, $maxPedido, $maxOrg) {
            $ativosPedido = LinkRastreio::query()
                ->where('company_uuid', $company)
                ->where('order_uuid', (string) $pedido->uuid)
                ->whereNull('revogado_em')
                ->where('expira_em', '>', $agora)
                ->lockForUpdate()
                ->count();
            if ($ativosPedido >= $maxPedido) {
                throw new RastreioErro('Limite de links ativos por pedido atingido.', 409, 'limite_de_links');
            }
            $ativosOrg = LinkRastreio::query()
                ->where('company_uuid', $company)
                ->whereNull('revogado_em')
                ->where('expira_em', '>', $agora)
                ->count();
            if ($ativosOrg >= $maxOrg) {
                throw new RastreioErro('Limite de links ativos por organização atingido.', 409, 'limite_de_links');
            }

            $registro = LinkRastreio::query()->create([
                'company_uuid'    => $company,
                'order_uuid'      => (string) $pedido->uuid,
                'numero'          => $numero,
                'token_hash'      => $tokenHash,
                'pin_hash'        => $pinHash,
                'exigir_pin'      => $exigirPin === true,
                'expor_provas'    => $exporProvas === true,
                'expira_em'       => $expira,
                'criado_por_tipo' => (string) ($ator['tipo'] ?? 'api_key'),
                'criado_por_uuid' => $ator['uuid'] ?? null,
            ]);

            RastreioAuditoria::registrar($company, 'link.criado', 'link', (string) $registro->uuid, $ator, [
                'numero'       => $numero,
                'expira_em'    => $expira->toIso8601String(),
                'exigir_pin'   => $exigirPin === true,
                'expor_provas' => $exporProvas === true,
            ]);

            return $registro;
        });

        return [
            'id'           => $link->uuid,
            'numero'       => $link->numero,
            'url'          => $origem.'/public/tracking/'.rawurlencode($link->numero).'?token='.$token,
            'token'        => $token,
            'expira_em'    => $link->expira_em->toIso8601String(),
            'exigir_pin'   => (bool) $link->exigir_pin,
            'expor_provas' => (bool) $link->expor_provas,
        ];
    }

    /** @param array{tipo:string, uuid:?string} $ator */
    public function revogar(string $company, string $id, array $ator): void
    {
        if (preg_match(self::UUID_RE, $id) !== 1) {
            throw new RastreioErro('Link não encontrado.', 404, 'nao_encontrado');
        }
        $link = LinkRastreio::query()->where('company_uuid', $company)->where('uuid', $id)->first();
        if (!$link instanceof LinkRastreio) {
            throw new RastreioErro('Link não encontrado.', 404, 'nao_encontrado');
        }
        if ($link->revogado_em !== null) {
            return;
        }
        DB::transaction(function () use ($link, $company, $ator) {
            $agora = Carbon::now();
            $link->revogado_em = $agora;
            $link->save();
            RastreioAuditoria::registrar($company, 'link.revogado', 'link', (string) $link->uuid, $ator, [
                'numero' => $link->numero,
            ]);
        });
    }

    /**
     * @param array<string, mixed> $query
     *
     * @return array<string, mixed>
     */
    public function listar(string $company, array $query): array
    {
        $permitidas = ['pedido', 'status', 'limite', 'cursor'];
        foreach (array_keys($query) as $chave) {
            if (!in_array($chave, $permitidas, true)) {
                throw new RastreioErro('Parâmetro desconhecido.', 422, 'filtro_invalido');
            }
        }
        $q = LinkRastreio::query()->where('company_uuid', $company);
        if (array_key_exists('pedido', $query) && $query['pedido'] !== '' && $query['pedido'] !== null) {
            if (!is_string($query['pedido']) || strlen($query['pedido']) > 191) {
                throw new RastreioErro('Filtro inválido.', 422, 'filtro_invalido');
            }
            $pedido = PedidosRastreio::resolver($company, $query['pedido']);
            if ($pedido === null) {
                return [
                    'data' => [],
                    'meta' => ['proximo_cursor' => null, 'gerado_em' => Carbon::now()->toIso8601String()],
                ];
            }
            $q->where('order_uuid', (string) $pedido->uuid);
        }
        $status = $query['status'] ?? null;
        if ($status !== null && $status !== '') {
            if (!is_string($status) || !in_array($status, ['ativo', 'expirado', 'revogado'], true)) {
                throw new RastreioErro('Filtro inválido.', 422, 'filtro_invalido');
            }
            $agora = Carbon::now();
            if ($status === 'ativo') {
                $q->whereNull('revogado_em')->where('expira_em', '>', $agora);
            } elseif ($status === 'expirado') {
                $q->whereNull('revogado_em')->where('expira_em', '<=', $agora);
            } else {
                $q->whereNotNull('revogado_em');
            }
        }
        $limite = $query['limite'] ?? 50;
        if (is_string($limite) && ctype_digit($limite)) {
            $limite = (int) $limite;
        }
        if (!is_int($limite) || $limite < 1 || $limite > 200) {
            throw new RastreioErro('Parâmetro inválido.', 422, 'filtro_invalido');
        }
        if (array_key_exists('cursor', $query) && $query['cursor'] !== '' && $query['cursor'] !== null) {
            $c = RastreioUtil::cursorDecodificar($query['cursor']);
            if (!is_array($c) || !isset($c['c'], $c['i']) || !is_string($c['c']) || !is_numeric($c['i'])) {
                throw new RastreioErro('Cursor inválido.', 422, 'cursor_invalido');
            }
            $q->where(function ($w) use ($c) {
                $w->where('created_at', '<', $c['c'])
                    ->orWhere(function ($w2) use ($c) {
                        $w2->where('created_at', '=', $c['c'])->where('id', '<', (int) $c['i']);
                    });
            });
        }
        $modelos = $q->orderByDesc('created_at')->orderByDesc('id')->limit($limite + 1)->get();
        $temMais = $modelos->count() > $limite;
        $modelos = $modelos->take($limite);
        $agora = Carbon::now();
        $itens = $modelos->map(function (LinkRastreio $l) use ($agora) {
            $status = $l->revogado_em !== null ? 'revogado' : ($l->expira_em->greaterThan($agora) ? 'ativo' : 'expirado');

            return [
                'id'                 => $l->uuid,
                'numero'             => $l->numero,
                'status'             => $status,
                'exigir_pin'         => (bool) $l->exigir_pin,
                'expor_provas'       => (bool) $l->expor_provas,
                'expira_em'          => $l->expira_em?->toIso8601String(),
                'criado_em'          => RastreioUtil::iso($l->created_at),
                'revogado_em'        => $l->revogado_em?->toIso8601String(),
                'consultas'          => (int) $l->consultas,
                'ultima_consulta_em' => $l->ultima_consulta_em?->toIso8601String(),
            ];
        })->all();
        $ultimo = $modelos->last();
        $proximo = $temMais && $ultimo instanceof LinkRastreio
            ? RastreioUtil::cursorCodificar(['c' => (string) $ultimo->getRawOriginal('created_at'), 'i' => (int) $ultimo->id])
            : null;

        return [
            'data' => $itens,
            'meta' => ['proximo_cursor' => $proximo, 'gerado_em' => $agora->toIso8601String()],
        ];
    }
}
