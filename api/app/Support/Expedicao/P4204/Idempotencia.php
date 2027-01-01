<?php

// C-08 + conciliação TL: único (company_uuid, key_hash) com metodo/caminho/
// hash_corpo guardados. Replay só mesma org+metodo+caminho+hash e
// estado=concluida; qualquer divergência -> 409 idempotency_conflito (inclusive
// com a linha em andamento — precedência OBS-1); idêntico em andamento ->
// 409 idempotency_em_andamento. Só 2xx grava resposta (<= 64 KiB); 4xx/5xx
// liberam a chave. Expira em 7 dias; expirada concluída trata como nova.

namespace App\Support\Expedicao\P4204;

final class Idempotencia
{
    public const KEY_RE = '/^[A-Za-z0-9._:-]{8,200}$/';

    public static function validarKey(?string $key): string
    {
        $key = $key === null ? '' : trim($key);
        if ($key === '') {
            throw new Erro(422, 'idempotency_key_invalida', null, ['idempotency_key' => 'obrigatoria']);
        }
        if (preg_match(self::KEY_RE, $key) !== 1) {
            throw new Erro(422, 'idempotency_key_invalida', null, ['idempotency_key' => 'formato_invalido']);
        }

        return $key;
    }

    /**
     * Reserva a chave ou devolve replay. Retorna ['replay'=>bool, 'id'=>?int,
     * 'status'=>?int, 'corpo'=>?string].
     *
     * @return array{replay: bool, id: ?int, status: ?int, corpo: ?string}
     */
    public static function reservar(string $company, string $metodo, string $caminho, string $corpo, string $key): array
    {
        $keyHash = hash('sha256', $key);
        $hashCorpo = hash('sha256', $corpo);
        $metodo = strtoupper($metodo);
        $agora = gmdate('Y-m-d H:i:s');
        $expira = gmdate('Y-m-d H:i:s', time() + max(60, (int) config('expedicao_p4204.idempotencia_ttl_s', 604800)));

        for ($tentativa = 0; $tentativa < 2; $tentativa++) {
            try {
                $id = \Illuminate\Support\Facades\DB::table('expedicao_p4204_idempotencia')->insertGetId([
                    'company_uuid' => $company,
                    'key_hash'     => $keyHash,
                    'metodo'       => $metodo,
                    'caminho'      => $caminho,
                    'hash_corpo'   => $hashCorpo,
                    'estado'       => 'em_andamento',
                    'criado_em'    => $agora,
                    'expira_em'    => $expira,
                ]);

                return ['replay' => false, 'id' => (int) $id, 'status' => null, 'corpo' => null];
            } catch (\Illuminate\Database\QueryException $e) {
                if (!self::ehDuplicidade($e)) {
                    throw $e;
                }
            }
            $linha = \Illuminate\Support\Facades\DB::table('expedicao_p4204_idempotencia')
                ->where('company_uuid', $company)
                ->where('key_hash', $keyHash)
                ->first();
            if ($linha === null) {
                throw new Erro(409, 'idempotency_em_andamento');
            }
            // Precedência OBS-1: divergência (mesmo em andamento) -> conflito.
            if ((string) $linha->metodo !== $metodo || (string) $linha->caminho !== $caminho || (string) $linha->hash_corpo !== $hashCorpo) {
                throw new Erro(409, 'idempotency_conflito');
            }
            if ((string) $linha->estado === 'concluida') {
                if ((string) $linha->expira_em <= $agora) {
                    // Expirada: trata como nova (remove a linha concluída e reserva).
                    \Illuminate\Support\Facades\DB::table('expedicao_p4204_idempotencia')
                        ->where('id', $linha->id)->where('company_uuid', $company)
                        ->where('estado', 'concluida')->delete();
                    continue;
                }

                return ['replay' => true, 'id' => (int) $linha->id, 'status' => (int) $linha->status_resposta, 'corpo' => (string) ($linha->corpo_resposta ?? '')];
            }

            throw new Erro(409, 'idempotency_em_andamento');
        }

        throw new Erro(409, 'idempotency_em_andamento');
    }

    public static function concluir(string $company, int $id, int $status, string $corpo): void
    {
        \Illuminate\Support\Facades\DB::table('expedicao_p4204_idempotencia')
            ->where('id', $id)->where('company_uuid', $company)->where('estado', 'em_andamento')
            ->update([
                'estado'           => 'concluida',
                'status_resposta'  => $status,
                'corpo_resposta'   => strlen($corpo) <= 65536 ? $corpo : null,
            ]);
    }

    public static function liberar(string $company, ?int $id): void
    {
        if ($id === null) {
            return;
        }
        try {
            \Illuminate\Support\Facades\DB::table('expedicao_p4204_idempotencia')
                ->where('id', $id)->where('company_uuid', $company)->where('estado', 'em_andamento')->delete();
        } catch (\Throwable) {
            // liberação best-effort: a linha expira em 7 dias
        }
    }

    public static function erroUnico(\Illuminate\Database\QueryException $e): bool
    {
        return self::ehDuplicidade($e);
    }

    private static function ehDuplicidade(\Illuminate\Database\QueryException $e): bool
    {
        $sqlstate = (string) ($e->errorInfo[0] ?? $e->getCode());

        return in_array($sqlstate, ['23000', '23505'], true)
            && (str_contains(strtolower($e->getMessage()), 'duplicate') || str_contains(strtolower($e->getMessage()), 'unique'));
    }
}
