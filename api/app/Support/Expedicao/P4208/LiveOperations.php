<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — Live Operations).
// Posição só em rota: pedidos em status allowlist (dispatched/started) com
// motorista; timeline só enquanto em rota e a partir do início da rota.
// Tudo escopado por company_uuid; sem PII de cliente/destinatário.

namespace App\Support\Expedicao\P4208;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

final class LiveOperations
{
    private const ISO_RE = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/';
    private const UUID_RE = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

    /** @return array<string, mixed> */
    public function live(string $company, array $query, array $ator): array
    {
        $this->rejeitarChaves($query, ['status', 'motorista', 'desde', 'ate', 'limite', 'cursor']);
        $permitidos = array_map('strval', (array) config('expedicao_p4208.status_em_rota', ['dispatched', 'started']));
        $status = $permitidos;
        if (array_key_exists('status', $query)) {
            $bruto = $query['status'];
            if (!is_string($bruto) || trim($bruto) === '') {
                throw new RastreioErro('Filtro de status inválido.', 422, 'filtro_invalido');
            }
            $status = array_values(array_unique(array_map('trim', explode(',', $bruto))));
            foreach ($status as $s) {
                if (!in_array($s, $permitidos, true)) {
                    throw new RastreioErro('Filtro de status inválido.', 422, 'filtro_invalido');
                }
            }
        }
        $motorista = null;
        if (array_key_exists('motorista', $query) && $query['motorista'] !== '' && $query['motorista'] !== null) {
            if (!is_string($query['motorista']) || preg_match(self::UUID_RE, $query['motorista']) !== 1) {
                throw new RastreioErro('Filtro de motorista inválido.', 422, 'filtro_invalido');
            }
            $motorista = $query['motorista'];
        }

        $cfg = (array) config('expedicao_p4208.live', []);
        $janelaMax = (int) ($cfg['janela_max_s'] ?? 86400);
        $janelaDefault = (int) ($cfg['janela_default_s'] ?? 900);
        $ate = array_key_exists('ate', $query) && $query['ate'] !== null && $query['ate'] !== ''
            ? $this->dataQuery($query['ate'])
            : Carbon::now();
        $desde = array_key_exists('desde', $query) && $query['desde'] !== null && $query['desde'] !== ''
            ? $this->dataQuery($query['desde'])
            : $ate->copy()->subSeconds($janelaDefault);
        if ($desde->greaterThan($ate) || abs($ate->diffInSeconds($desde)) > $janelaMax) {
            throw new RastreioErro('Janela inválida.', 422, 'janela_invalida');
        }
        $limite = $this->inteiroQuery($query, 'limite', (int) ($cfg['limite_default'] ?? 50), 1, (int) ($cfg['limite_max'] ?? 200), 'filtro_invalido');
        $cursor = null;
        if (array_key_exists('cursor', $query) && $query['cursor'] !== '' && $query['cursor'] !== null) {
            $c = RastreioUtil::cursorDecodificar($query['cursor']);
            if (!is_array($c) || !array_key_exists('o', $c) || !is_string($c['o']) || preg_match(self::UUID_RE, $c['o']) !== 1 || !array_key_exists('t', $c) || ($c['t'] !== null && !is_string($c['t']))) {
                throw new RastreioErro('Cursor inválido.', 422, 'cursor_invalido');
            }
            $cursor = $c;
        }

        $fuso = (string) config('app.timezone', 'UTC');
        $deDb = $desde->copy()->setTimezone($fuso)->toDateTimeString();
        $ateDb = $ate->copy()->setTimezone($fuso)->toDateTimeString();

        $posSub = DB::table('positions')
            ->select('order_uuid')
            ->selectRaw('MAX(created_at) as ultima')
            ->where('company_uuid', $company)
            ->whereNotNull('order_uuid')
            ->whereNull('deleted_at')
            ->whereBetween('created_at', [$deDb, $ateDb])
            ->groupBy('order_uuid');

        $q = DB::table('orders as o')
            ->leftJoinSub($posSub, 'p', fn ($j) => $j->on('p.order_uuid', '=', 'o.uuid'))
            ->leftJoin('positions as pos', function ($j) {
                $j->on('pos.order_uuid', '=', 'p.order_uuid')->on('pos.created_at', '=', 'p.ultima');
            })
            ->leftJoin('drivers as d', 'd.uuid', '=', 'o.driver_assigned_uuid')
            ->leftJoin('users as u', 'u.uuid', '=', 'd.user_uuid')
            ->where('o.company_uuid', $company)
            ->whereNull('o.deleted_at')
            ->whereIn('o.status', $status)
            ->whereNotNull('o.driver_assigned_uuid');
        if ($motorista !== null) {
            $q->where('o.driver_assigned_uuid', $motorista);
        }
        if ($cursor !== null) {
            if ($cursor['t'] !== null) {
                $q->where(function ($w) use ($cursor) {
                    $w->where('pos.created_at', '<', $cursor['t'])
                        ->orWhere(function ($w2) use ($cursor) {
                            $w2->where('pos.created_at', '=', $cursor['t'])->where('o.uuid', '>', $cursor['o']);
                        })
                        ->orWhereNull('pos.created_at');
                });
            } else {
                $q->whereNull('pos.created_at')->where('o.uuid', '>', $cursor['o']);
            }
        }
        $q->select([
            'o.uuid as order_uuid',
            'o.internal_id',
            'o.public_id',
            'o.status',
            'o.updated_at',
            'o.driver_assigned_uuid',
            'o.created_at as order_created_at',
            'pos.uuid as pos_uuid',
            'pos.created_at as pos_capturada_em',
            'pos.heading as pos_heading',
            'pos.speed as pos_speed',
            'u.name as motorista_nome',
        ])
            ->selectRaw('CASE WHEN pos.uuid IS NULL THEN NULL ELSE ST_Latitude(pos.coordinates) END as pos_lat')
            ->selectRaw('CASE WHEN pos.uuid IS NULL THEN NULL ELSE ST_Longitude(pos.coordinates) END as pos_lng')
            ->orderByRaw('CASE WHEN pos.created_at IS NULL THEN 1 ELSE 0 END ASC')
            ->orderByDesc('pos.created_at')
            ->orderBy('o.uuid');

        $linhas = $q->limit($limite + 1)->get();
        $temMais = $linhas->count() > $limite;
        $linhas = $linhas->take($limite);
        $agora = Carbon::now();
        $desatualizadaS = (int) ($cfg['desatualizada_s'] ?? 300);
        $itens = [];
        $ultimoCursor = null;
        foreach ($linhas as $l) {
            $numero = is_string($l->internal_id) && $l->internal_id !== '' ? $l->internal_id : (is_string($l->public_id) && $l->public_id !== '' ? $l->public_id : null);
            if ($numero === null) {
                continue;
            }
            $posicao = null;
            $capturada = null;
            if ($l->pos_uuid !== null && $l->pos_lat !== null && $l->pos_lng !== null) {
                $capturada = Carbon::parse((string) $l->pos_capturada_em, $fuso);
                $idade = max(0, (int) $capturada->diffInSeconds($agora, false));
                $posicao = [
                    'latitude'      => round((float) $l->pos_lat, 5),
                    'longitude'     => round((float) $l->pos_lng, 5),
                    'direcao_graus' => is_numeric($l->pos_heading) ? (float) $l->pos_heading : null,
                    'velocidade_kmh' => is_numeric($l->pos_speed) ? (float) $l->pos_speed : null,
                    'capturada_em'  => $capturada->toIso8601String(),
                    'idade_s'       => $idade,
                    'desatualizada' => $idade > $desatualizadaS,
                ];
            }
            $itens[] = [
                'pedido' => [
                    'numero'        => $numero,
                    'status'        => (string) $l->status,
                    'atualizado_em' => RastreioUtil::iso($l->updated_at),
                ],
                'motorista' => [
                    'uuid' => (string) $l->driver_assigned_uuid,
                    'nome' => is_string($l->motorista_nome) && $l->motorista_nome !== '' ? $l->motorista_nome : 'Motorista',
                ],
                'posicao'     => $posicao,
                'sem_posicao' => $posicao === null,
            ];
            $ultimoCursor = [
                't' => $l->pos_capturada_em !== null ? (string) $l->pos_capturada_em : null,
                'o' => (string) $l->order_uuid,
            ];
        }
        $proximo = $temMais && $ultimoCursor !== null ? RastreioUtil::cursorCodificar($ultimoCursor) : null;

        RastreioAuditoria::registrar($company, 'live.consultado', 'live', null, $ator, [
            'limite' => $limite,
            'status' => $status,
            'resultados' => count($itens),
        ]);

        return [
            'data' => $itens,
            'meta' => [
                'proximo_cursor' => $proximo,
                'gerado_em'      => Carbon::now()->toIso8601String(),
                'janela_s'       => (int) abs($ate->diffInSeconds($desde)),
                'limite'         => $limite,
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function posicoes(string $company, string $pedidoId, array $query, array $ator): array
    {
        $this->rejeitarChaves($query, ['desde', 'ate', 'limite', 'cursor']);
        $pedido = PedidosRastreio::resolver($company, $pedidoId);
        if ($pedido === null || !PedidosRastreio::emRota($pedido)) {
            throw new RastreioErro('Pedido não encontrado.', 404, 'nao_encontrado');
        }
        $numero = PedidosRastreio::numero($pedido);
        if ($numero === null) {
            throw new RastreioErro('Pedido não encontrado.', 404, 'nao_encontrado');
        }

        $cfg = (array) config('expedicao_p4208.live', []);
        $fuso = (string) config('app.timezone', 'UTC');
        $agora = Carbon::now();
        $inicioRota = $pedido->dispatched_at ?? $pedido->started_at ?? $pedido->updated_at ?? $pedido->created_at ?? null;
        $desde = array_key_exists('desde', $query) && $query['desde'] !== null && $query['desde'] !== ''
            ? $this->dataQuery($query['desde'])
            : null;
        $ate = array_key_exists('ate', $query) && $query['ate'] !== null && $query['ate'] !== ''
            ? $this->dataQuery($query['ate'])
            : $agora->copy();
        if ($desde !== null && ($desde->greaterThan($ate) || abs($ate->diffInSeconds($desde)) > (int) ($cfg['janela_max_s'] ?? 86400))) {
            throw new RastreioErro('Janela inválida.', 422, 'janela_invalida');
        }
        if ($inicioRota !== null) {
            $inicio = Carbon::parse((string) $inicioRota, $fuso);
            $desde = $desde !== null && $desde->greaterThan($inicio) ? $desde : $inicio;
        }
        $limite = $this->inteiroQuery($query, 'limite', (int) ($cfg['limite_pos_default'] ?? 200), 1, (int) ($cfg['limite_pos_max'] ?? 500), 'filtro_invalido');

        $cursor = null;
        if (array_key_exists('cursor', $query) && $query['cursor'] !== '' && $query['cursor'] !== null) {
            $c = RastreioUtil::cursorDecodificar($query['cursor']);
            if (!is_array($c) || !isset($c['t'], $c['u']) || !is_string($c['t']) || !is_string($c['u']) || preg_match(self::UUID_RE, $c['u']) !== 1) {
                throw new RastreioErro('Cursor inválido.', 422, 'cursor_invalido');
            }
            $cursor = $c;
        }

        $q = DB::table('positions')
            ->where('company_uuid', $company)
            ->where('order_uuid', (string) $pedido->uuid)
            ->whereNull('deleted_at')
            ->where('created_at', '<=', $ate->copy()->setTimezone($fuso)->toDateTimeString());
        if ($desde !== null) {
            $q->where('created_at', '>=', $desde->copy()->setTimezone($fuso)->toDateTimeString());
        }
        if ($cursor !== null) {
            $q->where(function ($w) use ($cursor) {
                $w->where('created_at', '<', $cursor['t'])
                    ->orWhere(function ($w2) use ($cursor) {
                        $w2->where('created_at', '=', $cursor['t'])->where('uuid', '<', $cursor['u']);
                    });
            });
        }
        $linhas = $q->select(['uuid', 'created_at', 'heading', 'speed'])
            ->selectRaw('ST_Latitude(coordinates) as lat, ST_Longitude(coordinates) as lng')
            ->orderByDesc('created_at')
            ->orderByDesc('uuid')
            ->limit($limite + 1)
            ->get();
        $temMais = $linhas->count() > $limite;
        $linhas = $linhas->take($limite);
        $posicoes = [];
        $ultima = null;
        foreach ($linhas as $l) {
            if ($l->lat === null || $l->lng === null) {
                continue;
            }
            $posicoes[] = [
                'latitude'       => round((float) $l->lat, 5),
                'longitude'      => round((float) $l->lng, 5),
                'direcao_graus'  => is_numeric($l->heading) ? (float) $l->heading : null,
                'velocidade_kmh' => is_numeric($l->speed) ? (float) $l->speed : null,
                'capturada_em'   => RastreioUtil::iso($l->created_at),
            ];
            $ultima = ['t' => (string) $l->created_at, 'u' => (string) $l->uuid];
        }
        $this->inteiroQuery($query, 'limite', $limite, 1, (int) ($cfg['limite_pos_max'] ?? 500), 'filtro_invalido');

        RastreioAuditoria::registrar($company, 'live.consultado', 'posicoes', (string) $pedido->uuid, $ator, [
            'limite' => $limite,
            'resultados' => count($posicoes),
        ]);

        return [
            'data' => [
                'pedido' => [
                    'numero' => $numero,
                    'status' => (string) $pedido->status,
                ],
                'posicoes' => $posicoes,
            ],
            'meta' => [
                'proximo_cursor' => $temMais && $ultima !== null ? RastreioUtil::cursorCodificar($ultima) : null,
                'limite'         => $limite,
            ],
        ];
    }

    /** @param array<string, mixed> $query */
    private function rejeitarChaves(array $query, array $permitidas): void
    {
        foreach (array_keys($query) as $chave) {
            if (!in_array($chave, $permitidas, true)) {
                throw new RastreioErro('Parâmetro desconhecido.', 422, 'filtro_invalido');
            }
        }
    }

    private function dataQuery(mixed $valor): Carbon
    {
        if (!is_string($valor) || preg_match(self::ISO_RE, $valor) !== 1) {
            throw new RastreioErro('Janela inválida.', 422, 'janela_invalida');
        }
        try {
            return Carbon::parse($valor);
        } catch (\Throwable) {
            throw new RastreioErro('Janela inválida.', 422, 'janela_invalida');
        }
    }

    /** @param array<string, mixed> $query */
    private function inteiroQuery(array $query, string $nome, int $default, int $min, int $max, string $codigo): int
    {
        if (!array_key_exists($nome, $query) || $query[$nome] === null || $query[$nome] === '') {
            return $default;
        }
        $valor = $query[$nome];
        if (!is_string($valor) || !ctype_digit($valor)) {
            throw new RastreioErro('Parâmetro inválido.', 422, $codigo);
        }
        $n = (int) $valor;
        if ($n < $min || $n > $max) {
            throw new RastreioErro('Parâmetro fora do intervalo permitido.', 422, $codigo);
        }

        return $n;
    }
}
