<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — relatórios sob demanda).
// Agregados calculados na hora, sempre escopados a company_uuid da sessão,
// sem nomes/endereços/telefones/notas/ids de pedidos: só contagens e chaves
// de status/motivo/resultado. Janela máxima e formato de data validados.

namespace App\Support\Expedicao\P4209;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class RelatoriosSobDemanda
{
    private const STATUS_FINAIS = ['completed', 'canceled', 'cancelled', 'failed'];

    /**
     * @return array{de:string, ate:string}
     */
    public function periodo(?string $de, ?string $ate): array
    {
        $maxDias = max(1, (int) config('expedicao_p4209.relatorios.dias_max', 92));
        $padraoDias = max(1, min($maxDias, (int) config('expedicao_p4209.relatorios.dias_default', 7)));

        $ate = $ate !== null && $ate !== '' ? $ate : null;
        $de  = $de !== null && $de !== '' ? $de : null;

        if ($ate !== null) {
            $ateData = $this->dataValida($ate, 'ate');
        } else {
            $ateData = CarbonImmutable::now($this->fuso())->startOfDay();
        }

        if ($de !== null) {
            $deData = $this->dataValida($de, 'de');
        } else {
            $deData = $ateData->subDays($padraoDias - 1);
        }

        if ($deData->greaterThan($ateData)) {
            throw new ConfiguracaoInvalida('A data inicial não pode ser posterior à final.', 'periodo_invalido', ['de' => 'posterior a ate']);
        }

        $dias = (int) $deData->diffInDays($ateData) + 1;
        if ($dias > $maxDias) {
            throw new ConfiguracaoInvalida("O período máximo é de {$maxDias} dias.", 'periodo_muito_longo', ['periodo' => $dias]);
        }

        return ['de' => $deData->format('Y-m-d'), 'ate' => $ateData->format('Y-m-d')];
    }

    /** @return array<string, mixed> */
    public function resumo(string $company, ?string $de, ?string $ate): array
    {
        $periodo = $this->periodo($de, $ate);
        $pedidos = $this->pedidosPorStatus($company, $periodo);
        $tentativas = $this->tentativasAgregado($company, $periodo);

        return [
            'periodo'            => $periodo,
            'pedidos'            => [
                'total'      => array_sum($pedidos),
                'por_status' => $pedidos,
            ],
            'tentativas_entrega' => [
                'total'        => $tentativas['total'],
                'por_status'   => $tentativas['por_status'],
                'por_motivo'   => $tentativas['por_motivo'],
                'por_resultado' => $tentativas['por_resultado'],
            ],
            'gerado_em'          => CarbonImmutable::now($this->fuso())->toIso8601String(),
        ];
    }

    /** @return array<string, mixed> */
    public function tentativasEntrega(string $company, ?string $de, ?string $ate): array
    {
        $periodo = $this->periodo($de, $ate);
        $agregado = $this->tentativasAgregado($company, $periodo);

        return [
            'periodo'       => $periodo,
            'total'         => $agregado['total'],
            'por_status'    => $agregado['por_status'],
            'por_motivo'    => $agregado['por_motivo'],
            'por_resultado' => $agregado['por_resultado'],
            'gerado_em'     => CarbonImmutable::now($this->fuso())->toIso8601String(),
        ];
    }

    /** @return array<string, mixed> */
    public function widgetsHome(string $company, ?string $de, ?string $ate): array
    {
        $periodo = $this->periodo($de, $ate);
        $pedidos = $this->pedidosPorStatus($company, $periodo);
        $tentativas = $this->tentativasAgregado($company, $periodo);

        $emAberto = 0;
        foreach ($pedidos as $status => $total) {
            if (!in_array($status, self::STATUS_FINAIS, true)) {
                $emAberto += $total;
            }
        }

        return [
            'periodo' => $periodo,
            'widgets' => [
                'pedidos_no_periodo'      => array_sum($pedidos),
                'pedidos_em_aberto'       => $emAberto,
                'pedidos_por_status'      => $pedidos,
                'tentativas_no_periodo'   => $tentativas['total'],
                'tentativas_por_status'   => $tentativas['por_status'],
                'tentativas_por_resultado' => $tentativas['por_resultado'],
            ],
            'gerado_em' => CarbonImmutable::now($this->fuso())->toIso8601String(),
        ];
    }

    /**
     * @param array{de:string, ate:string} $periodo
     *
     * @return array<string, int>
     */
    private function pedidosPorStatus(string $company, array $periodo): array
    {
        if (!Schema::hasTable('orders')) {
            return [];
        }

        $linhas = DB::table('orders')
            ->where('company_uuid', $company)
            ->whereNull('deleted_at')
            ->whereBetween('created_at', [$periodo['de'].' 00:00:00', $periodo['ate'].' 23:59:59'])
            ->selectRaw('status, COUNT(*) AS total')
            ->groupBy('status')
            ->get();

        return $this->normalizarContagens($linhas, 'status', 'sem_status');
    }

    /**
     * @param array{de:string, ate:string} $periodo
     *
     * @return array{total:int, por_status:array<string,int>, por_motivo:array<string,int>, por_resultado:array<string,int>}
     */
    private function tentativasAgregado(string $company, array $periodo): array
    {
        if (!Schema::hasTable('delivery_attempts')) {
            return ['total' => 0, 'por_status' => [], 'por_motivo' => [], 'por_resultado' => []];
        }

        $base = fn () => DB::table('delivery_attempts')
            ->where('company_uuid', $company)
            ->whereNull('deleted_at')
            ->whereRaw(
                'COALESCE(occurred_at, created_at) BETWEEN ? AND ?',
                [$periodo['de'].' 00:00:00', $periodo['ate'].' 23:59:59']
            );

        $total = (int) $base()->count();
        $porStatus = $this->normalizarContagens(
            $base()->selectRaw('status, COUNT(*) AS total')->groupBy('status')->get(),
            'status',
            'sem_status'
        );
        $porMotivo = $this->normalizarContagens(
            $base()->selectRaw('reason, COUNT(*) AS total')->groupBy('reason')->get(),
            'reason',
            'sem_motivo'
        );
        $porResultado = $this->normalizarContagens(
            $base()->selectRaw('outcome, COUNT(*) AS total')->groupBy('outcome')->get(),
            'outcome',
            'sem_resultado'
        );

        return [
            'total'         => $total,
            'por_status'    => $porStatus,
            'por_motivo'    => $porMotivo,
            'por_resultado' => $porResultado,
        ];
    }

    /**
     * @param \Illuminate\Support\Collection<int, object> $linhas
     *
     * @return array<string, int>
     */
    private function normalizarContagens($linhas, string $coluna, string $vazio): array
    {
        $saida = [];
        foreach ($linhas as $linha) {
            $valor = $linha->{$coluna} ?? null;
            $chave = is_string($valor) && trim($valor) !== '' ? trim($valor) : $vazio;
            $chave = strtolower(preg_replace('/[^a-zA-Z0-9_.-]+/', '_', $chave) ?? $vazio);
            $chave = substr($chave, 0, 60) ?: $vazio;
            $saida[$chave] = ($saida[$chave] ?? 0) + (int) ($linha->total ?? 0);
        }
        ksort($saida);

        return $saida;
    }

    private function dataValida(string $valor, string $campo): CarbonImmutable
    {
        $data = CarbonImmutable::createFromFormat('!Y-m-d', $valor);
        if ($data === false || $data->format('Y-m-d') !== $valor) {
            throw new ConfiguracaoInvalida('Data inválida (use YYYY-MM-DD).', 'periodo_invalido', [$campo => 'YYYY-MM-DD']);
        }

        return $data->startOfDay();
    }

    private function fuso(): string
    {
        return (string) config('app.timezone', 'UTC');
    }
}
