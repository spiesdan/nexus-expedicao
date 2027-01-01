<?php

// Domínio do módulo Turnos/Horas (P4.2-04 / p4204-v1). Todas as leituras e
// escritas filtram `company_uuid = ?` explicitamente (C-09, RLS MySQL por
// app-layer) e resolvem motorista/turno/ausência sempre dentro da org da
// sessão (driver de outra org/inexistente -> 404 uniforme). Sem regra
// trabalhista inventada: GET /horas é sempre situacao="sem_regra"/regras=null.

namespace App\Support\Expedicao\P4204;

use App\Models\Expedicao\P4204\Ausencia;
use App\Models\Expedicao\P4204\Disponibilidade;
use App\Models\Expedicao\P4204\Intervalo;
use App\Models\Expedicao\P4204\Jornada;
use App\Models\Expedicao\P4204\Turno;
use Illuminate\Support\Facades\DB;

final class Motor
{
    private const TZ_RE = '/^[A-Za-z0-9_+\-]+(?:\/[A-Za-z0-9_+\-]+)*$/';

    private function __construct(private readonly string $company, private readonly array $ator)
    {
    }

    public static function para(string $company, array $ator): self
    {
        return new self($company, $ator);
    }

    // ---------------------------------------------------------------- tempo

    public function fuso(): \DateTimeZone
    {
        $padrao = (string) config('expedicao_p4204.fuso_horario_default', 'America/Sao_Paulo');
        if (!in_array($padrao, timezone_identifiers_list(), true)) {
            $padrao = 'America/Sao_Paulo';
        }
        try {
            $linha = DB::table('expedicao_p4209_configuracoes')
                ->where('company_uuid', $this->company)
                ->where('categoria', 'expedicao')
                ->where('chave', 'fuso_horario')
                ->first();
            if ($linha !== null) {
                $valor = json_decode((string) $linha->valor, true);
                if (is_string($valor) && strlen($valor) <= 64 && in_array($valor, timezone_identifiers_list(), true)) {
                    return new \DateTimeZone($valor);
                }
            }
        } catch (\Throwable) {
            // fallback conservador
        }

        return new \DateTimeZone($padrao);
    }

    private function agoraDb(): string
    {
        return gmdate('Y-m-d H:i:s');
    }

    private function iso(?string $db): ?string
    {
        if ($db === null || $db === '') {
            return null;
        }

        return gmdate('Y-m-d\TH:i:s\Z', strtotime($db.' UTC'));
    }

    /** ISO-8601 com fuso (Z ou offset) -> 'Y-m-d H:i:s' UTC; inválido -> 422. */
    private function parseIso(mixed $v, string $campo): string
    {
        if (!is_string($v) || preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/', $v) !== 1) {
            throw new Erro(422, 'payload_invalido', null, [$campo => 'ISO-8601 com fuso obrigatório']);
        }
        try {
            $d = new \DateTimeImmutable($v);
        } catch (\Throwable) {
            throw new Erro(422, 'payload_invalido', null, [$campo => 'Data/hora inválida']);
        }

        return $d->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    }

    private function seg(string $a, string $b): int
    {
        return max(0, strtotime($b.' UTC') - strtotime($a.' UTC'));
    }

    // ------------------------------------------------------------ validações

    private function motoristaDaOrg(string $motorista): void
    {
        if (!Entrada::uuidValido($motorista)) {
            throw new Erro(422, 'payload_invalido', null, ['motorista_id' => 'UUID inválido']);
        }
        $existe = DB::table('drivers')->where('uuid', strtolower($motorista))->where('company_uuid', $this->company)->exists();
        if (!$existe) {
            throw Erro::naoEncontrado();
        }
    }

    private function motoristaQuery(array $q): ?string
    {
        if (!array_key_exists('motorista', $q)) {
            return null;
        }
        $m = Entrada::uuidMinusculo($q['motorista']);
        if ($m === null) {
            throw new Erro(422, 'filtro_invalido');
        }

        return $m;
    }

    private function turnoDaOrg(string $id): object
    {
        $id = strtolower($id);
        $linha = DB::table('expedicao_p4204_turnos')->where('company_uuid', $this->company)->where('uuid', $id)->first();
        if ($linha === null) {
            throw Erro::naoEncontrado();
        }

        return $linha;
    }

    private function intervaloDaOrg(string $id): object
    {
        $linha = DB::table('expedicao_p4204_intervalos')->where('company_uuid', $this->company)->where('uuid', strtolower($id))->first();
        if ($linha === null) {
            throw Erro::naoEncontrado();
        }

        return $linha;
    }

    private function jornadaDaOrg(string $id): object
    {
        $linha = DB::table('expedicao_p4204_jornadas')->where('company_uuid', $this->company)->where('uuid', strtolower($id))->first();
        if ($linha === null) {
            throw Erro::naoEncontrado();
        }

        return $linha;
    }

    private function ausenciaDaOrg(string $id): object
    {
        $linha = DB::table('expedicao_p4204_ausencias')->where('company_uuid', $this->company)->where('uuid', strtolower($id))->first();
        if ($linha === null) {
            throw Erro::naoEncontrado();
        }

        return $linha;
    }

    private function stringTexto(mixed $v, string $campo, int $max, bool $obrigatorio = false): ?string
    {
        if ($v === null) {
            if ($obrigatorio) {
                throw new Erro(422, 'payload_invalido', null, [$campo => 'Obrigatório']);
            }

            return null;
        }
        if (!is_string($v)) {
            throw new Erro(422, 'payload_invalido', null, [$campo => 'Texto inválido']);
        }
        $t = trim($v);
        if ($t === '' || mb_strlen($t) > $max || preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f]/', $t) === 1) {
            throw new Erro(422, 'payload_invalido', null, [$campo => $obrigatorio ? 'Obrigatório' : 'Texto inválido']);
        }

        return $t;
    }

    // -------------------------------------------------------------- saídas

    private function turnoOut(object $r): array
    {
        $map = ['agendado' => 'upcoming', 'em_andamento' => 'on_shift', 'concluido' => 'done', 'cancelado' => 'cancelled'];
        $alt = $r->alteracao_pendente !== null ? json_decode((string) $r->alteracao_pendente, true) : null;

        return [
            'id'                 => $r->uuid,
            'motorista_id'       => $r->motorista_uuid,
            'inicio_em'          => $this->iso($r->inicio_em),
            'fim_em'             => $this->iso($r->fim_em),
            'status'             => $r->status,
            'state'              => $map[$r->status] ?? 'upcoming',
            'publicado_em'       => $this->iso($r->publicado_em),
            'iniciado_em'        => $this->iso($r->iniciado_em),
            'concluido_em'       => $this->iso($r->concluido_em),
            'cancelado_em'       => $this->iso($r->cancelado_em),
            'cancelado_motivo'   => $r->cancelado_motivo,
            'titulo'             => $r->titulo,
            'notas'              => $r->notas,
            'alteracao_pendente' => is_array($alt) ? $alt : null,
            'versao'             => (int) $r->versao,
            'criado_em'          => $this->iso($r->created_at),
            'atualizado_em'      => $this->iso($r->updated_at),
        ];
    }

    private function jornadaOut(object $r): array
    {
        return [
            'id'           => $r->uuid,
            'motorista_id' => $r->motorista_uuid,
            'turno_id'     => $r->turno_uuid,
            'inicio_em'    => $this->iso($r->inicio_em),
            'fim_em'       => $this->iso($r->fim_em),
            'situacao'     => $r->fim_em === null ? 'aberta' : 'encerrada',
            'origem'       => $r->origem,
            'criado_em'    => $this->iso($r->created_at),
            'atualizado_em' => $this->iso($r->updated_at),
        ];
    }

    private function intervaloOut(object $r): array
    {
        return [
            'id'                   => $r->uuid,
            'motorista_id'         => $r->motorista_uuid,
            'turno_id'             => $r->turno_uuid,
            'inicio_em'            => $this->iso($r->inicio_em),
            'fim_em'               => $this->iso($r->fim_em),
            'duracao_prevista_min' => $r->duracao_prevista_min === null ? null : (int) $r->duracao_prevista_min,
            'situacao'             => $r->fim_em === null ? 'aberto' : 'encerrado',
            'origem'               => $r->origem,
            'criado_em'            => $this->iso($r->created_at),
            'atualizado_em'        => $this->iso($r->updated_at),
        ];
    }

    private function disponibilidadeOut(object $r): array
    {
        $semanal = json_decode((string) $r->semanal, true);
        $pedido = $r->pedido !== null ? json_decode((string) $r->pedido, true) : null;

        return [
            'motorista_id' => $r->motorista_uuid,
            'timezone'     => $r->timezone ?? $this->fuso()->getName(),
            'semanal'      => is_array($semanal) ? $semanal : [],
            'pedido'       => is_array($pedido) ? $pedido : null,
            'atualizado_em' => $this->iso($r->updated_at),
        ];
    }

    private function ausenciaOut(object $r): array
    {
        return [
            'id'               => $r->uuid,
            'motorista_id'     => $r->motorista_uuid,
            'de'               => $r->de,
            'ate'              => $r->ate,
            'status'           => $r->status,
            'motivo'           => $r->motivo,
            'motivo_recusa'    => $r->motivo_recusa,
            'criado_por_tipo'  => $r->criado_por_tipo,
            'criado_em'        => $this->iso($r->created_at),
            'revisado_em'      => $this->iso($r->revisado_em),
        ];
    }

    // ------------------------------------------------------------- turnos

    public function listarTurnos(array $q): array
    {
        $tz = $this->fuso();
        $janela = Entrada::janela($q, $tz);
        $motorista = $this->motoristaQuery($q);
        $limite = Entrada::limite($q);
        $cursor = Entrada::cursor($q);
        $status = array_key_exists('status', $q) ? Entrada::csv($q['status'], ['agendado', 'em_andamento', 'concluido', 'cancelado']) : null;

        $query = DB::table('expedicao_p4204_turnos')->where('company_uuid', $this->company)
            ->where('inicio_em', '>=', $janela['inicio_utc'])->where('inicio_em', '<', $janela['fim_utc']);
        if ($motorista !== null) {
            $query->where('motorista_uuid', $motorista);
        }
        if ($status !== null) {
            $query->whereIn('status', $status);
        }
        if ($cursor !== null) {
            $c = Cursor::decode($cursor);
            if (!isset($c['inicio_em'], $c['id']) || !is_string($c['inicio_em']) || !is_int($c['id'])) {
                throw new Erro(422, 'cursor_invalido');
            }
            $query->where(function ($w) use ($c) {
                $w->where('inicio_em', '>', $c['inicio_em'])->orWhere(function ($o) use ($c) {
                    $o->where('inicio_em', '=', $c['inicio_em'])->where('id', '>', $c['id']);
                });
            });
        }
        $linhas = $query->orderBy('inicio_em')->orderBy('id')->limit($limite + 1)->get();
        $temMais = $linhas->count() > $limite;
        $linhas = $linhas->take($limite);
        $ultima = $linhas->last();
        $prox = $temMais && $ultima !== null ? Cursor::encode(['inicio_em' => $ultima->inicio_em, 'id' => (int) $ultima->id]) : null;

        return ['data' => $linhas->map(fn ($r) => $this->turnoOut($r))->all(), 'meta' => ['limite' => $limite, 'cursor' => $prox, 'tem_mais' => $temMais, 'timezone' => $this->fuso()->getName()]];
    }

    private function sobrepoeTurno(string $motorista, string $inicio, string $fim, ?int $excluirId = null): bool
    {
        $q = DB::table('expedicao_p4204_turnos')->where('company_uuid', $this->company)
            ->where('motorista_uuid', $motorista)->whereIn('status', ['agendado', 'em_andamento'])
            ->where('inicio_em', '<', $fim)->where('fim_em', '>', $inicio);
        if ($excluirId !== null) {
            $q->where('id', '!=', $excluirId);
        }

        return $q->exists();
    }

    private function validarJanelaTurno(string $inicio, string $fim): void
    {
        $dur = $this->seg($inicio, $fim);
        if ($dur <= 0) {
            throw new Erro(422, 'payload_invalido', null, ['fim_em' => 'fim_em deve ser maior que inicio_em']);
        }
        if ($dur > 24 * 3600) {
            throw new Erro(422, 'payload_invalido', null, ['fim_em' => 'Duração máxima de 24 h']);
        }
    }

    public function obterTurno(string $id): array
    {
        return ['data' => $this->turnoOut($this->turnoDaOrg($id))];
    }

    public function criarTurno(array $b): array
    {
        $erros = [];
        $motorista = Entrada::uuidMinusculo($b['motorista_id'] ?? null);
        if ($motorista === null) {
            $erros['motorista_id'] = 'UUID inválido';
        }
        if (!array_key_exists('inicio_em', $b) || !array_key_exists('fim_em', $b)) {
            throw new Erro(422, 'payload_invalido', null, $erros + ['inicio_em' => 'Obrigatório', 'fim_em' => 'Obrigatório']);
        }
        $inicio = $this->parseIso($b['inicio_em'], 'inicio_em');
        $fim = $this->parseIso($b['fim_em'], 'fim_em');
        $titulo = array_key_exists('titulo', $b) ? $this->stringTexto($b['titulo'], 'titulo', (int) config('expedicao_p4204.titulo_max', 120)) : null;
        $notas = array_key_exists('notas', $b) ? $this->stringTexto($b['notas'], 'notas', (int) config('expedicao_p4204.notas_max', 500)) : null;
        $publicar = $b['publicar'] ?? false;
        if (!is_bool($publicar)) {
            $erros['publicar'] = 'Booleano obrigatório';
        }
        if ($erros !== []) {
            throw new Erro(422, 'payload_invalido', null, $erros);
        }
        $this->validarJanelaTurno($inicio, $fim);
        $this->motoristaDaOrg($motorista);
        if ($this->sobrepoeTurno($motorista, $inicio, $fim)) {
            throw new Erro(409, 'turno_sobreposto');
        }
        $agora = $this->agoraDb();
        $uuid = (string) \Illuminate\Support\Str::uuid();
        try {
            $id = DB::table('expedicao_p4204_turnos')->insertGetId([
                'uuid' => $uuid, 'company_uuid' => $this->company, 'motorista_uuid' => $motorista,
                'inicio_em' => $inicio, 'fim_em' => $fim, 'status' => 'agendado',
                'publicado_em' => $publicar ? $agora : null, 'titulo' => $titulo, 'notas' => $notas,
                'versao' => 1, 'criado_por_tipo' => 'console', 'criado_por_uuid' => $this->ator['uuid'] ?? null,
                'created_at' => $agora, 'updated_at' => $agora,
            ]);
        } catch (\Illuminate\Database\QueryException $e) {
            if (Idempotencia::erroUnico($e)) {
                throw new Erro(409, 'turno_sobreposto');
            }
            throw $e;
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, 'turno.criado', 'turno', $uuid, null, ['inicio_em' => $this->iso($inicio), 'fim_em' => $this->iso($fim), 'status' => 'agendado', 'publicado_em' => $publicar ? $this->iso($agora) : null]);
        if ($publicar) {
            AuditoriaRegistro::emitir($this->company, $this->ator, 'turno.publicado', 'turno', $uuid, null, ['publicado_em' => $this->iso($agora), 'versao' => 1]);
        }
        $linha = DB::table('expedicao_p4204_turnos')->where('company_uuid', $this->company)->where('id', $id)->first();

        return ['status' => 201, 'data' => $this->turnoOut($linha)];
    }

    public function editarTurno(string $id, array $b): array
    {
        $row = $this->turnoDaOrg($id);
        $erros = [];
        if (!array_key_exists('versao', $b) || !is_int($b['versao']) || $b['versao'] < 1) {
            throw new Erro(422, 'payload_invalido', null, ['versao' => 'Inteiro >= 1 obrigatório']);
        }
        $temMudanca = false;
        $novaInicio = $row->inicio_em;
        $novoFim = $row->fim_em;
        $novoStatus = $row->status;
        if (array_key_exists('inicio_em', $b)) {
            $novaInicio = $this->parseIso($b['inicio_em'], 'inicio_em');
            $temMudanca = $temMudanca || $novaInicio !== $row->inicio_em;
        }
        if (array_key_exists('fim_em', $b)) {
            $novoFim = $this->parseIso($b['fim_em'], 'fim_em');
            $temMudanca = $temMudanca || $novoFim !== $row->fim_em;
        }
        $titulo = $row->titulo;
        if (array_key_exists('titulo', $b)) {
            $titulo = $this->stringTexto($b['titulo'], 'titulo', (int) config('expedicao_p4204.titulo_max', 120));
            $temMudanca = $temMudanca || $titulo !== $row->titulo;
        }
        $notas = $row->notas;
        if (array_key_exists('notas', $b)) {
            $notas = $this->stringTexto($b['notas'], 'notas', (int) config('expedicao_p4204.notas_max', 500));
            $temMudanca = $temMudanca || $notas !== $row->notas;
        }
        $mudaStatus = false;
        if (array_key_exists('status', $b)) {
            if (!is_string($b['status']) || !in_array($b['status'], ['agendado', 'em_andamento', 'concluido', 'cancelado'], true)) {
                $erros['status'] = 'Status inválido';
            } elseif ($b['status'] !== $row->status) {
                $novoStatus = $b['status'];
                $mudaStatus = true;
                $temMudanca = true;
            }
        }
        if ($erros !== []) {
            throw new Erro(422, 'payload_invalido', null, $erros);
        }
        if (!$temMudanca) {
            throw new Erro(422, 'payload_invalido', null, ['payload' => 'Informe ao menos um campo de mudança além de versao']);
        }
        if ((int) $row->versao !== $b['versao']) {
            throw new Erro(409, 'conflito_de_versao');
        }
        if (in_array($row->status, ['concluido', 'cancelado'], true)) {
            throw new Erro(409, 'transicao_invalida');
        }
        $this->validarJanelaTurno($novaInicio, $novoFim);
        if ($this->sobrepoeTurno($row->motorista_uuid, $novaInicio, $novoFim, (int) $row->id)) {
            throw new Erro(409, 'turno_sobreposto');
        }
        $iniciadoEm = $row->iniciado_em;
        $concluidoEm = $row->concluido_em;
        $agora = $this->agoraDb();
        if ($mudaStatus) {
            if ($row->status === 'agendado' && $novoStatus === 'em_andamento') {
                $iniciadoEm = $agora;
            } elseif ($row->status === 'em_andamento' && $novoStatus === 'concluido') {
                $concluidoEm = $agora;
            } else {
                throw new Erro(409, 'transicao_invalida');
            }
        }
        $alteracao = $row->alteracao_pendente;
        if ($row->publicado_em !== null && ($novaInicio !== $row->inicio_em || $novoFim !== $row->fim_em || $mudaStatus)) {
            $existente = $alteracao !== null ? json_decode((string) $alteracao, true) : null;
            $alteracao = json_encode([
                'em'            => $this->iso($agora),
                'de_inicio_em'  => is_array($existente) && isset($existente['de_inicio_em']) ? $existente['de_inicio_em'] : $this->iso($row->inicio_em),
                'de_fim_em'     => is_array($existente) && isset($existente['de_fim_em']) ? $existente['de_fim_em'] : $this->iso($row->fim_em),
                'de_status'     => is_array($existente) && isset($existente['de_status']) ? $existente['de_status'] : $row->status,
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }
        $versao = (int) $row->versao + 1;
        $afetadas = DB::table('expedicao_p4204_turnos')->where('id', $row->id)->where('company_uuid', $this->company)->where('versao', (int) $row->versao)
            ->update([
                'inicio_em' => $novaInicio, 'fim_em' => $novoFim, 'status' => $novoStatus, 'titulo' => $titulo, 'notas' => $notas,
                'iniciado_em' => $iniciadoEm, 'concluido_em' => $concluidoEm, 'alteracao_pendente' => $alteracao, 'versao' => $versao, 'updated_at' => $agora,
            ]);
        if ($afetadas !== 1) {
            throw new Erro(409, 'conflito_de_versao');
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, 'turno.atualizado', 'turno', $row->uuid,
            ['inicio_em' => $this->iso($row->inicio_em), 'fim_em' => $this->iso($row->fim_em), 'status' => $row->status, 'versao' => (int) $row->versao],
            ['inicio_em' => $this->iso($novaInicio), 'fim_em' => $this->iso($novoFim), 'status' => $novoStatus, 'versao' => $versao]);
        $linha = DB::table('expedicao_p4204_turnos')->where('id', $row->id)->where('company_uuid', $this->company)->first();

        return ['data' => $this->turnoOut($linha)];
    }

    public function publicarTurno(string $id): array
    {
        $row = $this->turnoDaOrg($id);
        if ($row->status !== 'agendado') {
            throw new Erro(409, 'transicao_invalida');
        }
        if ($row->publicado_em !== null) {
            return ['data' => $this->turnoOut($row)];
        }
        $agora = $this->agoraDb();
        $versao = (int) $row->versao + 1;
        $afetadas = DB::table('expedicao_p4204_turnos')->where('id', $row->id)->where('company_uuid', $this->company)->where('versao', (int) $row->versao)
            ->update(['publicado_em' => $agora, 'versao' => $versao, 'updated_at' => $agora]);
        if ($afetadas !== 1) {
            throw new Erro(409, 'conflito_de_versao');
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, 'turno.publicado', 'turno', $row->uuid, ['publicado_em' => null, 'versao' => (int) $row->versao], ['publicado_em' => $this->iso($agora), 'versao' => $versao]);
        $linha = DB::table('expedicao_p4204_turnos')->where('id', $row->id)->where('company_uuid', $this->company)->first();

        return ['data' => $this->turnoOut($linha)];
    }

    public function cancelarTurno(string $id, array $b): array
    {
        $row = $this->turnoDaOrg($id);
        $motivo = array_key_exists('motivo', $b) ? $this->stringTexto($b['motivo'], 'motivo', (int) config('expedicao_p4204.motivo_max', 200)) : null;
        if (in_array($row->status, ['concluido', 'cancelado'], true)) {
            throw new Erro(409, 'transicao_invalida');
        }
        $agora = $this->agoraDb();
        $versao = (int) $row->versao + 1;
        $afetadas = DB::table('expedicao_p4204_turnos')->where('id', $row->id)->where('company_uuid', $this->company)->where('versao', (int) $row->versao)
            ->update(['status' => 'cancelado', 'cancelado_em' => $agora, 'cancelado_motivo' => $motivo, 'versao' => $versao, 'updated_at' => $agora]);
        if ($afetadas !== 1) {
            throw new Erro(409, 'conflito_de_versao');
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, 'turno.cancelado', 'turno', $row->uuid, ['status' => $row->status, 'versao' => (int) $row->versao], ['status' => 'cancelado', 'versao' => $versao]);
        $linha = DB::table('expedicao_p4204_turnos')->where('id', $row->id)->where('company_uuid', $this->company)->first();

        return ['data' => $this->turnoOut($linha)];
    }

    // ---------------------------------------------------- intervalos/jornadas

    private function validarTurnoRef(mixed $turnoId, string $motorista): ?string
    {
        if ($turnoId === null) {
            return null;
        }
        $t = Entrada::uuidMinusculo($turnoId);
        if ($t === null) {
            throw new Erro(422, 'payload_invalido', null, ['turno_id' => 'UUID inválido']);
        }
        $ok = DB::table('expedicao_p4204_turnos')->where('company_uuid', $this->company)->where('uuid', $t)->where('motorista_uuid', $motorista)->exists();
        if (!$ok) {
            throw new Erro(422, 'payload_invalido', null, ['turno_id' => 'Turno inválido para o motorista']);
        }

        return $t;
    }

    /** @param 'intervalo'|'jornada' $tipo */
    private function criarRegistro(string $tipo, array $b): array
    {
        $tabela = $tipo === 'intervalo' ? 'expedicao_p4204_intervalos' : 'expedicao_p4204_jornadas';
        $motorista = Entrada::uuidMinusculo($b['motorista_id'] ?? null);
        if ($motorista === null) {
            throw new Erro(422, 'payload_invalido', null, ['motorista_id' => 'UUID inválido']);
        }
        $inicio = array_key_exists('inicio_em', $b) && $b['inicio_em'] !== null ? $this->parseIso($b['inicio_em'], 'inicio_em') : $this->agoraDb();
        $fim = array_key_exists('fim_em', $b) && $b['fim_em'] !== null ? $this->parseIso($b['fim_em'], 'fim_em') : null;
        $planejado = null;
        if ($tipo === 'intervalo' && array_key_exists('duracao_prevista_min', $b) && $b['duracao_prevista_min'] !== null) {
            $maxMin = (int) config('expedicao_p4204.intervalo_planejado_max_min', 240);
            if (!is_int($b['duracao_prevista_min']) || $b['duracao_prevista_min'] < 1 || $b['duracao_prevista_min'] > $maxMin) {
                throw new Erro(422, 'payload_invalido', null, ['duracao_prevista_min' => 'Inteiro 1..'.$maxMin]);
            }
            $planejado = $b['duracao_prevista_min'];
        }
        if ($fim !== null) {
            $this->validarJanelaTurno($inicio, $fim);
        }
        $this->motoristaDaOrg($motorista);
        $turnoUuid = $this->validarTurnoRef($b['turno_id'] ?? null, $motorista);
        $aberto = DB::table($tabela)->where('company_uuid', $this->company)->where('motorista_uuid', $motorista)->whereNull('fim_em')->exists();
        if ($aberto) {
            throw new Erro(409, $tipo === 'intervalo' ? 'intervalo_aberto' : 'jornada_aberta');
        }
        if ($fim === null) {
            $sobrepoe = DB::table($tabela)->where('company_uuid', $this->company)->where('motorista_uuid', $motorista)
                ->where('inicio_em', '<', '9999-12-31 23:59:59')->where(function ($w) use ($inicio) {
                    $w->whereNull('fim_em')->orWhere('fim_em', '>', $inicio);
                })->exists();
        } else {
            $sobrepoe = DB::table($tabela)->where('company_uuid', $this->company)->where('motorista_uuid', $motorista)
                ->where('inicio_em', '<', $fim)->where(function ($w) use ($inicio) {
                    $w->whereNull('fim_em')->orWhere('fim_em', '>', $inicio);
                })->exists();
        }
        if ($sobrepoe) {
            throw new Erro(409, $tipo === 'intervalo' ? 'intervalo_sobreposto' : 'jornada_sobreposta');
        }
        $agora = $this->agoraDb();
        $uuid = (string) \Illuminate\Support\Str::uuid();
        $dados = [
            'uuid' => $uuid, 'company_uuid' => $this->company, 'motorista_uuid' => $motorista, 'turno_uuid' => $turnoUuid,
            'inicio_em' => $inicio, 'fim_em' => $fim, 'origem' => 'console', 'criado_por_tipo' => 'console', 'criado_por_uuid' => $this->ator['uuid'] ?? null,
            'created_at' => $agora, 'updated_at' => $agora,
        ];
        if ($tipo === 'intervalo') {
            $dados['duracao_prevista_min'] = $planejado;
        }
        try {
            $id = DB::table($tabela)->insertGetId($dados);
        } catch (\Illuminate\Database\QueryException $e) {
            if (Idempotencia::erroUnico($e)) {
                throw new Erro(409, $tipo === 'intervalo' ? 'intervalo_aberto' : 'jornada_aberta');
            }
            throw $e;
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, $tipo === 'intervalo' ? 'intervalo.iniciado' : 'jornada.iniciada', $tipo, $uuid, null, ['motorista_id' => $motorista, 'inicio_em' => $this->iso($inicio), 'fim_em' => $this->iso($fim)]);
        $linha = DB::table($tabela)->where('company_uuid', $this->company)->where('id', $id)->first();

        return ['status' => 201, 'data' => $tipo === 'intervalo' ? $this->intervaloOut($linha) : $this->jornadaOut($linha)];
    }

    public function criarIntervalo(array $b): array
    {
        return $this->criarRegistro('intervalo', $b);
    }

    public function criarJornada(array $b): array
    {
        return $this->criarRegistro('jornada', $b);
    }

    /** @param 'intervalo'|'jornada' $tipo */
    private function encerrarRegistro(string $tipo, string $id, array $b): array
    {
        $tabela = $tipo === 'intervalo' ? 'expedicao_p4204_intervalos' : 'expedicao_p4204_jornadas';
        $row = $tipo === 'intervalo' ? $this->intervaloDaOrg($id) : $this->jornadaDaOrg($id);
        if (!array_key_exists('fim_em', $b)) {
            throw new Erro(422, 'payload_invalido', null, ['fim_em' => 'Obrigatório']);
        }
        $fim = $this->parseIso($b['fim_em'], 'fim_em');
        $terminal = $tipo === 'intervalo' ? 'intervalo_encerrado' : 'jornada_encerrada';
        if ($row->fim_em !== null) {
            if ($row->fim_em === $fim) {
                return ['data' => $tipo === 'intervalo' ? $this->intervaloOut($row) : $this->jornadaOut($row)];
            }
            throw new Erro(409, $terminal);
        }
        $this->validarJanelaTurno($row->inicio_em, $fim);
        $sobrepoe = DB::table($tabela)->where('company_uuid', $this->company)->where('motorista_uuid', $row->motorista_uuid)->where('id', '!=', $row->id)
            ->where('inicio_em', '<', $fim)->where(function ($w) use ($row) {
                $w->whereNull('fim_em')->orWhere('fim_em', '>', $row->inicio_em);
            })->exists();
        if ($sobrepoe) {
            throw new Erro(409, $tipo === 'intervalo' ? 'intervalo_sobreposto' : 'jornada_sobreposta');
        }
        $agora = $this->agoraDb();
        $afetadas = DB::table($tabela)->where('id', $row->id)->where('company_uuid', $this->company)->whereNull('fim_em')
            ->update(['fim_em' => $fim, 'updated_at' => $agora]);
        if ($afetadas !== 1) {
            throw new Erro(409, $terminal);
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, $tipo === 'intervalo' ? 'intervalo.encerrado' : 'jornada.encerrada', $tipo, $row->uuid, ['fim_em' => null], ['fim_em' => $this->iso($fim)]);
        $linha = DB::table($tabela)->where('id', $row->id)->where('company_uuid', $this->company)->first();

        return ['data' => $tipo === 'intervalo' ? $this->intervaloOut($linha) : $this->jornadaOut($linha)];
    }

    public function editarIntervalo(string $id, array $b): array
    {
        return $this->encerrarRegistro('intervalo', $id, $b);
    }

    public function editarJornada(string $id, array $b): array
    {
        return $this->encerrarRegistro('jornada', $id, $b);
    }

    public function cancelarIntervalo(string $id): void
    {
        $row = $this->intervaloDaOrg($id);
        if ($row->fim_em !== null) {
            throw new Erro(409, 'intervalo_encerrado');
        }
        $agora = $this->agoraDb();
        $afetadas = DB::table('expedicao_p4204_intervalos')->where('id', $row->id)->where('company_uuid', $this->company)->whereNull('fim_em')
            ->update(['fim_em' => $agora, 'cancelado_em' => $agora, 'updated_at' => $agora]);
        if ($afetadas !== 1) {
            throw new Erro(409, 'intervalo_encerrado');
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, 'intervalo.cancelado', 'intervalo', $row->uuid, ['situacao' => 'aberto'], ['situacao' => 'encerrado']);
    }

    /** @param 'intervalo'|'jornada' $tipo */
    private function listarRegistro(string $tipo, array $q): array
    {
        $tabela = $tipo === 'intervalo' ? 'expedicao_p4204_intervalos' : 'expedicao_p4204_jornadas';
        $tz = $this->fuso();
        $janela = Entrada::janela($q, $tz);
        $motorista = $this->motoristaQuery($q);
        $limite = Entrada::limite($q);
        $cursor = Entrada::cursor($q);
        $situacoes = $tipo === 'intervalo' ? ['aberto', 'encerrado'] : ['aberta', 'encerrada'];
        $situacao = array_key_exists('situacao', $q) ? (function () use ($q, $situacoes) {
            $v = $q['situacao'];
            if (!is_string($v) || !in_array($v, $situacoes, true)) {
                throw new Erro(422, 'filtro_invalido');
            }

            return $v;
        })() : null;
        $query = DB::table($tabela)->where('company_uuid', $this->company)
            ->where('inicio_em', '>=', $janela['inicio_utc'])->where('inicio_em', '<', $janela['fim_utc']);
        if ($motorista !== null) {
            $query->where('motorista_uuid', $motorista);
        }
        $aberta = in_array($situacao, ['aberto', 'aberta'], true);
        $encerrada = in_array($situacao, ['encerrado', 'encerrada'], true);
        if ($aberta) {
            $query->whereNull('fim_em');
        } elseif ($encerrada) {
            $query->whereNotNull('fim_em');
        }
        if ($cursor !== null) {
            $c = Cursor::decode($cursor);
            if (!isset($c['inicio_em'], $c['id']) || !is_string($c['inicio_em']) || !is_int($c['id'])) {
                throw new Erro(422, 'cursor_invalido');
            }
            $query->where(function ($w) use ($c) {
                $w->where('inicio_em', '>', $c['inicio_em'])->orWhere(function ($o) use ($c) {
                    $o->where('inicio_em', '=', $c['inicio_em'])->where('id', '>', $c['id']);
                });
            });
        }
        $linhas = $query->orderBy('inicio_em')->orderBy('id')->limit($limite + 1)->get();
        $temMais = $linhas->count() > $limite;
        $linhas = $linhas->take($limite);
        $ultima = $linhas->last();
        $prox = $temMais && $ultima !== null ? Cursor::encode(['inicio_em' => $ultima->inicio_em, 'id' => (int) $ultima->id]) : null;
        $map = fn ($r) => $tipo === 'intervalo' ? $this->intervaloOut($r) : $this->jornadaOut($r);

        return ['data' => $linhas->map($map)->all(), 'meta' => ['limite' => $limite, 'cursor' => $prox, 'tem_mais' => $temMais, 'timezone' => $this->fuso()->getName()]];
    }

    public function listarIntervalos(array $q): array
    {
        return $this->listarRegistro('intervalo', $q);
    }

    public function listarJornadas(array $q): array
    {
        return $this->listarRegistro('jornada', $q);
    }

    // ------------------------------------------------------- disponibilidade

    public function listarDisponibilidade(array $q): array
    {
        $motorista = $this->motoristaQuery($q);
        $limite = Entrada::limite($q);
        $cursor = Entrada::cursor($q);
        $query = DB::table('expedicao_p4204_disponibilidade')->where('company_uuid', $this->company);
        if ($motorista !== null) {
            $query->where('motorista_uuid', $motorista);
        }
        if ($cursor !== null) {
            $c = Cursor::decode($cursor);
            if (!isset($c['motorista']) || !is_string($c['motorista']) || !Entrada::uuidValido($c['motorista'])) {
                throw new Erro(422, 'cursor_invalido');
            }
            $query->where('motorista_uuid', '>', $c['motorista']);
        }
        $linhas = $query->orderBy('motorista_uuid')->limit($limite + 1)->get();
        $temMais = $linhas->count() > $limite;
        $linhas = $linhas->take($limite);
        $ultima = $linhas->last();
        $prox = $temMais && $ultima !== null ? Cursor::encode(['motorista' => $ultima->motorista_uuid]) : null;

        return ['data' => $linhas->map(fn ($r) => $this->disponibilidadeOut($r))->all(), 'meta' => ['limite' => $limite, 'cursor' => $prox, 'tem_mais' => $temMais, 'timezone' => $this->fuso()->getName()]];
    }

    /** @return array<int, array{day:int, available:?bool, from:?string, to:?string}> */
    private function validarSemanal(mixed $semanal): array
    {
        if (!is_array($semanal) || count($semanal) !== 7 || !array_is_list($semanal)) {
            throw new Erro(422, 'payload_invalido', null, ['semanal' => 'Lista de 7 dias obrigatória']);
        }
        $vistos = [];
        $out = [];
        foreach ($semanal as $item) {
            if (!is_array($item)) {
                throw new Erro(422, 'payload_invalido', null, ['semanal' => 'Dia inválido']);
            }
            foreach (array_keys($item) as $k) {
                if (!in_array((string) $k, ['day', 'available', 'from', 'to'], true)) {
                    throw new Erro(422, 'payload_invalido', null, ['semanal' => 'Chave desconhecida']);
                }
            }
            $day = $item['day'] ?? null;
            $available = array_key_exists('available', $item) ? $item['available'] : '__faltando__';
            if (!is_int($day) || $day < 1 || $day > 7 || isset($vistos[$day]) || $available === '__faltando__' || ($available !== null && !is_bool($available))) {
                throw new Erro(422, 'payload_invalido', null, ['semanal' => 'Dia inválido']);
            }
            $vistos[$day] = true;
            $from = $item['from'] ?? null;
            $to = $item['to'] ?? null;
            if ($available === true) {
                if (!is_string($from) || !is_string($to) || preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $from) !== 1 || preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $to) !== 1 || $from >= $to) {
                    throw new Erro(422, 'payload_invalido', null, ['semanal' => 'Horário inválido']);
                }
                $out[] = ['day' => $day, 'available' => true, 'from' => $from, 'to' => $to];
            } else {
                if (($from !== null && $from !== '') || ($to !== null && $to !== '')) {
                    throw new Erro(422, 'payload_invalido', null, ['semanal' => 'from/to devem ser nulos']);
                }
                $out[] = ['day' => $day, 'available' => $available, 'from' => null, 'to' => null];
            }
        }
        usort($out, static fn ($a, $b) => $a['day'] <=> $b['day']);

        return $out;
    }

    private function projecaoPedido(?array $pedido): array
    {
        if ($pedido === null) {
            return ['pedido_status' => null, 'pedido_enviado_em' => null, 'pedido_revisado_em' => null, 'pedido_motivo_recusa' => null];
        }

        return [
            'pedido_status'        => $pedido['status'] ?? null,
            'pedido_enviado_em'    => isset($pedido['enviado_em']) ? $this->parseIso($pedido['enviado_em'], 'enviado_em') : null,
            'pedido_revisado_em'   => isset($pedido['revisado_em']) && $pedido['revisado_em'] !== null ? $this->parseIso($pedido['revisado_em'], 'revisado_em') : null,
            'pedido_motivo_recusa' => $pedido['motivo_recusa'] ?? null,
        ];
    }

    public function putDisponibilidade(string $motorista, array $b): array
    {
        $motorista = strtolower($motorista);
        $this->motoristaDaOrg($motorista);
        if (!array_key_exists('semanal', $b)) {
            throw new Erro(422, 'payload_invalido', null, ['semanal' => 'Obrigatório']);
        }
        $semanal = $this->validarSemanal($b['semanal']);
        $agora = $this->agoraDb();
        $row = DB::table('expedicao_p4204_disponibilidade')->where('company_uuid', $this->company)->where('motorista_uuid', $motorista)->first();
        $antes = $row !== null ? ['semanal' => json_decode((string) $row->semanal, true)] : null;
        if ($row === null) {
            DB::table('expedicao_p4204_disponibilidade')->insert([
                'company_uuid' => $this->company, 'motorista_uuid' => $motorista, 'timezone' => $this->fuso()->getName(),
                'semanal' => json_encode($semanal, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 'pedido' => null,
                'pedido_status' => null, 'pedido_enviado_em' => null, 'pedido_revisado_em' => null, 'pedido_motivo_recusa' => null,
                'pedido_revisado_por_uuid' => null, 'atualizado_por_uuid' => $this->ator['uuid'] ?? null,
                'created_at' => $agora, 'updated_at' => $agora,
            ]);
        } else {
            DB::table('expedicao_p4204_disponibilidade')->where('id', $row->id)->where('company_uuid', $this->company)->update([
                'semanal' => json_encode($semanal, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'pedido' => null, 'pedido_status' => null, 'pedido_enviado_em' => null, 'pedido_revisado_em' => null, 'pedido_motivo_recusa' => null,
                'pedido_revisado_por_uuid' => null, 'atualizado_por_uuid' => $this->ator['uuid'] ?? null, 'updated_at' => $agora,
            ]);
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, 'escala.horarios_atualizados', 'disponibilidade', $motorista, $antes, ['semanal' => $semanal]);
        $linha = DB::table('expedicao_p4204_disponibilidade')->where('company_uuid', $this->company)->where('motorista_uuid', $motorista)->first();

        return ['data' => $this->disponibilidadeOut($linha)];
    }

    public function aprovarDisponibilidade(string $motorista): array
    {
        $motorista = strtolower($motorista);
        $row = DB::table('expedicao_p4204_disponibilidade')->where('company_uuid', $this->company)->where('motorista_uuid', $motorista)->first();
        if ($row === null || $row->pedido === null) {
            throw new Erro(409, 'sem_pedido_pendente');
        }
        $pedido = json_decode((string) $row->pedido, true);
        if (!is_array($pedido) || ($pedido['status'] ?? null) !== 'pendente' || !is_array($pedido['dias'] ?? null)) {
            throw new Erro(409, 'sem_pedido_pendente');
        }
        $semanal = $this->validarSemanal($pedido['dias']);
        $agora = $this->agoraDb();
        DB::table('expedicao_p4204_disponibilidade')->where('id', $row->id)->where('company_uuid', $this->company)->update([
            'semanal' => json_encode($semanal, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'pedido' => null, 'pedido_status' => null, 'pedido_enviado_em' => null, 'pedido_revisado_em' => null, 'pedido_motivo_recusa' => null,
            'pedido_revisado_por_uuid' => $this->ator['uuid'] ?? null, 'atualizado_por_uuid' => $this->ator['uuid'] ?? null, 'updated_at' => $agora,
        ]);
        AuditoriaRegistro::emitir($this->company, $this->ator, 'escala.horarios_aprovados', 'disponibilidade', $motorista, ['semanal' => json_decode((string) $row->semanal, true)], ['semanal' => $semanal]);
        $linha = DB::table('expedicao_p4204_disponibilidade')->where('id', $row->id)->where('company_uuid', $this->company)->first();

        return ['data' => $this->disponibilidadeOut($linha)];
    }

    public function recusarDisponibilidade(string $motorista, array $b): array
    {
        $motorista = strtolower($motorista);
        $motivo = array_key_exists('motivo', $b) ? $this->stringTexto($b['motivo'], 'motivo', (int) config('expedicao_p4204.motivo_max', 200)) : null;
        $row = DB::table('expedicao_p4204_disponibilidade')->where('company_uuid', $this->company)->where('motorista_uuid', $motorista)->first();
        if ($row === null || $row->pedido === null) {
            throw new Erro(409, 'sem_pedido_pendente');
        }
        $pedido = json_decode((string) $row->pedido, true);
        if (!is_array($pedido) || ($pedido['status'] ?? null) !== 'pendente') {
            throw new Erro(409, 'sem_pedido_pendente');
        }
        $agoraIso = $this->iso($this->agoraDb());
        $novo = ['status' => 'recusado', 'dias' => $pedido['dias'] ?? [], 'enviado_em' => $pedido['enviado_em'] ?? $agoraIso, 'revisado_em' => $agoraIso, 'motivo_recusa' => $motivo];
        DB::table('expedicao_p4204_disponibilidade')->where('id', $row->id)->where('company_uuid', $this->company)->update([
            'pedido' => json_encode($novo, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'pedido_status' => 'recusado', 'pedido_enviado_em' => $this->projecaoPedido($novo)['pedido_enviado_em'],
            'pedido_revisado_em' => $this->agoraDb(), 'pedido_motivo_recusa' => $motivo,
            'pedido_revisado_por_uuid' => $this->ator['uuid'] ?? null, 'atualizado_por_uuid' => $this->ator['uuid'] ?? null, 'updated_at' => $this->agoraDb(),
        ]);
        AuditoriaRegistro::emitir($this->company, $this->ator, 'escala.horarios_recusados', 'disponibilidade', $motorista, null, ['status' => 'recusado']);
        $linha = DB::table('expedicao_p4204_disponibilidade')->where('id', $row->id)->where('company_uuid', $this->company)->first();

        return ['data' => $this->disponibilidadeOut($linha)];
    }

    // ----------------------------------------------------------- afastamentos

    public function listarAusencias(array $q): array
    {
        $motorista = $this->motoristaQuery($q);
        $limite = Entrada::limite($q);
        $cursor = Entrada::cursor($q);
        $status = array_key_exists('status', $q) ? Entrada::csv($q['status'], ['pendente', 'aprovado', 'recusado', 'cancelado']) : null;
        $query = DB::table('expedicao_p4204_ausencias')->where('company_uuid', $this->company);
        if ($motorista !== null) {
            $query->where('motorista_uuid', $motorista);
        }
        if ($status !== null) {
            $query->whereIn('status', $status);
        }
        if ($cursor !== null) {
            $c = Cursor::decode($cursor);
            if (!isset($c['criado_em'], $c['id']) || !is_string($c['criado_em']) || !is_int($c['id'])) {
                throw new Erro(422, 'cursor_invalido');
            }
            $query->where(function ($w) use ($c) {
                $w->where('created_at', '<', $c['criado_em'])->orWhere(function ($o) use ($c) {
                    $o->where('created_at', '=', $c['criado_em'])->where('id', '<', $c['id']);
                });
            });
        }
        $linhas = $query->orderByDesc('created_at')->orderByDesc('id')->limit($limite + 1)->get();
        $temMais = $linhas->count() > $limite;
        $linhas = $linhas->take($limite);
        $ultima = $linhas->last();
        $prox = $temMais && $ultima !== null ? Cursor::encode(['criado_em' => $ultima->created_at, 'id' => (int) $ultima->id]) : null;

        return ['data' => $linhas->map(fn ($r) => $this->ausenciaOut($r))->all(), 'meta' => ['limite' => $limite, 'cursor' => $prox, 'tem_mais' => $temMais, 'timezone' => $this->fuso()->getName()]];
    }

    private function dataYmd(mixed $v, string $campo): string
    {
        $d = is_string($v) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $v, new \DateTimeZone('UTC')) : false;
        if ($d === false || $d->format('Y-m-d') !== $v) {
            throw new Erro(422, 'payload_invalido', null, [$campo => 'Use YYYY-MM-DD']);
        }

        return $v;
    }

    public function criarAusencia(array $b): array
    {
        $motorista = Entrada::uuidMinusculo($b['motorista_id'] ?? null);
        if ($motorista === null) {
            throw new Erro(422, 'payload_invalido', null, ['motorista_id' => 'UUID inválido']);
        }
        if (!array_key_exists('de', $b) || !array_key_exists('ate', $b)) {
            throw new Erro(422, 'payload_invalido', null, ['de' => 'Obrigatório', 'ate' => 'Obrigatório']);
        }
        $de = $this->dataYmd($b['de'], 'de');
        $ate = $this->dataYmd($b['ate'], 'ate');
        $motivo = array_key_exists('motivo', $b) ? $this->stringTexto($b['motivo'], 'motivo', (int) config('expedicao_p4204.motivo_max', 200)) : null;
        $dDe = new \DateTimeImmutable($de.' 00:00:00', new \DateTimeZone('UTC'));
        $dAte = new \DateTimeImmutable($ate.' 00:00:00', new \DateTimeZone('UTC'));
        if ($dDe > $dAte) {
            throw new Erro(422, 'payload_invalido', null, ['ate' => 'ate deve ser >= de']);
        }
        if ((int) $dDe->diff($dAte)->days + 1 > (int) config('expedicao_p4204.ausencia_max_dias', 60)) {
            throw new Erro(422, 'payload_invalido', null, ['ate' => 'Máximo de 60 dias']);
        }
        $this->motoristaDaOrg($motorista);
        $sobrepoe = DB::table('expedicao_p4204_ausencias')->where('company_uuid', $this->company)->where('motorista_uuid', $motorista)
            ->whereIn('status', ['pendente', 'aprovado'])->where('de', '<=', $ate)->where('ate', '>=', $de)->exists();
        if ($sobrepoe) {
            throw new Erro(409, 'ausencia_sobreposta');
        }
        $agora = $this->agoraDb();
        $uuid = (string) \Illuminate\Support\Str::uuid();
        $id = DB::table('expedicao_p4204_ausencias')->insertGetId([
            'uuid' => $uuid, 'company_uuid' => $this->company, 'motorista_uuid' => $motorista, 'de' => $de, 'ate' => $ate,
            'status' => 'pendente', 'motivo' => $motivo, 'motivo_recusa' => null, 'criado_por_tipo' => 'console',
            'criado_por_uuid' => $this->ator['uuid'] ?? null, 'created_at' => $agora, 'updated_at' => $agora,
        ]);
        AuditoriaRegistro::emitir($this->company, $this->ator, 'escala.afastamento_solicitado', 'ausencia', $uuid, null, ['motorista_id' => $motorista, 'de' => $de, 'ate' => $ate, 'status' => 'pendente']);
        $linha = DB::table('expedicao_p4204_ausencias')->where('company_uuid', $this->company)->where('id', $id)->first();

        return ['status' => 201, 'data' => $this->ausenciaOut($linha)];
    }

    public function aprovarAusencia(string $id): array
    {
        $row = $this->ausenciaDaOrg($id);
        if ($row->status !== 'pendente') {
            throw new Erro(409, 'ausencia_ja_revisada');
        }
        $agora = $this->agoraDb();
        $afetadas = DB::table('expedicao_p4204_ausencias')->where('id', $row->id)->where('company_uuid', $this->company)->where('status', 'pendente')
            ->update(['status' => 'aprovado', 'revisado_em' => $agora, 'revisado_por_uuid' => $this->ator['uuid'] ?? null, 'updated_at' => $agora]);
        if ($afetadas !== 1) {
            throw new Erro(409, 'ausencia_ja_revisada');
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, 'escala.afastamento_aprovado', 'ausencia', $row->uuid, ['status' => 'pendente'], ['status' => 'aprovado']);
        $linha = DB::table('expedicao_p4204_ausencias')->where('id', $row->id)->where('company_uuid', $this->company)->first();

        return ['data' => $this->ausenciaOut($linha)];
    }

    public function recusarAusencia(string $id, array $b): array
    {
        $row = $this->ausenciaDaOrg($id);
        $motivo = array_key_exists('motivo', $b) ? $this->stringTexto($b['motivo'], 'motivo', (int) config('expedicao_p4204.motivo_max', 200)) : null;
        if ($row->status !== 'pendente') {
            throw new Erro(409, 'ausencia_ja_revisada');
        }
        $agora = $this->agoraDb();
        $afetadas = DB::table('expedicao_p4204_ausencias')->where('id', $row->id)->where('company_uuid', $this->company)->where('status', 'pendente')
            ->update(['status' => 'recusado', 'motivo_recusa' => $motivo, 'revisado_em' => $agora, 'revisado_por_uuid' => $this->ator['uuid'] ?? null, 'updated_at' => $agora]);
        if ($afetadas !== 1) {
            throw new Erro(409, 'ausencia_ja_revisada');
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, 'escala.afastamento_recusado', 'ausencia', $row->uuid, ['status' => 'pendente'], ['status' => 'recusado']);
        $linha = DB::table('expedicao_p4204_ausencias')->where('id', $row->id)->where('company_uuid', $this->company)->first();

        return ['data' => $this->ausenciaOut($linha)];
    }

    public function cancelarAusencia(string $id): void
    {
        $row = $this->ausenciaDaOrg($id);
        if ($row->status !== 'pendente') {
            throw new Erro(409, 'ausencia_ja_revisada');
        }
        $agora = $this->agoraDb();
        $afetadas = DB::table('expedicao_p4204_ausencias')->where('id', $row->id)->where('company_uuid', $this->company)->where('status', 'pendente')
            ->update(['status' => 'cancelado', 'revisado_em' => $agora, 'revisado_por_uuid' => $this->ator['uuid'] ?? null, 'updated_at' => $agora]);
        if ($afetadas !== 1) {
            throw new Erro(409, 'ausencia_ja_revisada');
        }
        AuditoriaRegistro::emitir($this->company, $this->ator, 'escala.afastamento_cancelado', 'ausencia', $row->uuid, ['status' => 'pendente'], ['status' => 'cancelado']);
    }

    // ------------------------------------------------------------------ horas

    public function horas(array $q): array
    {
        $tz = $this->fuso();
        $janela = Entrada::janela($q, $tz);
        $motorista = $this->motoristaQuery($q);
        $limite = Entrada::limite($q);
        $cursor = Entrada::cursor($q);
        $asOf = $this->agoraDb();
        $ini = $janela['inicio_utc'];
        $fim = $janela['fim_utc'];

        $qTurnos = DB::table('expedicao_p4204_turnos')->where('company_uuid', $this->company)->where('inicio_em', '>=', $ini)->where('inicio_em', '<', $fim);
        $qJornadas = DB::table('expedicao_p4204_jornadas')->where('company_uuid', $this->company)->where('inicio_em', '<', $fim)->where(function ($w) use ($ini) {
            $w->whereNull('fim_em')->orWhere('fim_em', '>', $ini);
        });
        $qIntervalos = DB::table('expedicao_p4204_intervalos')->where('company_uuid', $this->company)->where('inicio_em', '<', $fim)->where(function ($w) use ($ini) {
            $w->whereNull('fim_em')->orWhere('fim_em', '>', $ini);
        });
        if ($motorista !== null) {
            $qTurnos->where('motorista_uuid', $motorista);
            $qJornadas->where('motorista_uuid', $motorista);
            $qIntervalos->where('motorista_uuid', $motorista);
        }
        $turnos = $qTurnos->get();
        $jornadas = $qJornadas->get();
        $intervalos = $qIntervalos->get();
        $motoristas = [];
        foreach ($turnos as $t) {
            $motoristas[$t->motorista_uuid] = true;
        }
        foreach ($jornadas as $j) {
            $motoristas[$j->motorista_uuid] = true;
        }
        foreach ($intervalos as $i) {
            $motoristas[$i->motorista_uuid] = true;
        }
        ksort($motoristas);
        $ids = array_keys($motoristas);
        if ($cursor !== null) {
            $c = Cursor::decode($cursor);
            if (!isset($c['motorista']) || !is_string($c['motorista']) || !Entrada::uuidValido($c['motorista'])) {
                throw new Erro(422, 'cursor_invalido');
            }
            $ids = array_values(array_filter($ids, static fn ($m) => $m > $c['motorista']));
        }
        $temMais = count($ids) > $limite;
        $ids = array_slice($ids, 0, $limite);

        $recorte = function (?string $a, ?string $b) use ($ini, $fim, $asOf): int {
            $iniSeg = strtotime($ini.' UTC');
            $fimSeg = strtotime($fim.' UTC');
            $asOfSeg = strtotime($asOf.' UTC');
            $s = max($iniSeg, strtotime((string) $a.' UTC'));
            $fimReal = $b === null ? $asOfSeg : strtotime((string) $b.' UTC');
            $e = min($fimSeg, $fimReal);
            if ($e <= $s) {
                return 0;
            }

            return $e - $s;
        };

        $data = [];
        foreach ($ids as $m) {
            $ts = $turnos->filter(fn ($t) => $t->motorista_uuid === $m);
            $js = $jornadas->filter(fn ($j) => $j->motorista_uuid === $m);
            $is = $intervalos->filter(fn ($i) => $i->motorista_uuid === $m);
            $contagem = ['total' => 0, 'agendados' => 0, 'em_andamento' => 0, 'concluidos' => 0, 'cancelados' => 0];
            $planejado = 0;
            foreach ($ts as $t) {
                $contagem['total']++;
                if ($t->status === 'agendado') {
                    $contagem['agendados']++;
                } elseif ($t->status === 'em_andamento') {
                    $contagem['em_andamento']++;
                } elseif ($t->status === 'concluido') {
                    $contagem['concluidos']++;
                } elseif ($t->status === 'cancelado') {
                    $contagem['cancelados']++;
                }
                if ($t->status !== 'cancelado') {
                    $planejado += $this->seg($t->inicio_em, $t->fim_em);
                }
            }
            $trabalhado = 0;
            foreach ($js as $j) {
                $trabalhado += $recorte($j->inicio_em, $j->fim_em);
            }
            $intervaloS = 0;
            foreach ($is as $i) {
                $intervaloS += $recorte($i->inicio_em, $i->fim_em);
            }
            $jornadaAberta = DB::table('expedicao_p4204_jornadas')->where('company_uuid', $this->company)->where('motorista_uuid', $m)->whereNull('fim_em')->orderByDesc('inicio_em')->first();
            $intervaloAberto = DB::table('expedicao_p4204_intervalos')->where('company_uuid', $this->company)->where('motorista_uuid', $m)->whereNull('fim_em')->orderByDesc('inicio_em')->first();
            $data[] = [
                'motorista_id'   => $m,
                'de'             => $janela['de'],
                'ate'            => $janela['ate'],
                'situacao'       => 'sem_regra',
                'planejado_s'    => $planejado,
                'trabalhado_s'   => $trabalhado,
                'intervalo_s'    => $intervaloS,
                'turnos'         => $contagem,
                'jornadas'       => ['quantidade' => $js->count(), 'aberta' => $jornadaAberta !== null],
                'em_jornada'     => $jornadaAberta !== null,
                'em_intervalo'   => $intervaloAberto !== null,
                'intervalo_atual' => $intervaloAberto !== null ? $this->intervaloOut($intervaloAberto) : null,
                'as_of'          => $this->iso($asOf),
            ];
        }
        $ultimo = $data !== [] ? $data[count($data) - 1]['motorista_id'] : null;
        $prox = $temMais && $ultimo !== null ? Cursor::encode(['motorista' => $ultimo]) : null;

        return [
            'data' => $data,
            'meta' => [
                'de' => $janela['de'], 'ate' => $janela['ate'], 'timezone' => $janela['tz'], 'regras' => null,
                'limite' => $limite, 'cursor' => $prox, 'tem_mais' => $temMais,
            ],
        ];
    }

    // -------------------------------------------------------------- auditoria

    public function auditoria(array $q): array
    {
        $limite = Entrada::limite($q);
        $cursor = Entrada::cursor($q);
        $query = DB::table('expedicao_p4204_auditoria')->where('company_uuid', $this->company);
        if (array_key_exists('acao', $q)) {
            $v = $q['acao'];
            if (!is_string($v) || preg_match('/^[a-z_]{1,40}(\.[a-z_]{1,40})?$/', $v) !== 1) {
                throw new Erro(422, 'filtro_invalido');
            }
            $query->where('acao', $v);
        }
        if (array_key_exists('recurso', $q)) {
            $v = $q['recurso'];
            if (!is_string($v) || preg_match('/^[a-z_]{1,40}$/', $v) !== 1) {
                throw new Erro(422, 'filtro_invalido');
            }
            $query->where('recurso', $v);
        }
        if ($cursor !== null) {
            $c = Cursor::decode($cursor);
            if (!isset($c['criado_em'], $c['id']) || !is_string($c['criado_em']) || !is_int($c['id'])) {
                throw new Erro(422, 'cursor_invalido');
            }
            $query->where(function ($w) use ($c) {
                $w->where('criado_em', '<', $c['criado_em'])->orWhere(function ($o) use ($c) {
                    $o->where('criado_em', '=', $c['criado_em'])->where('id', '<', $c['id']);
                });
            });
        }
        $linhas = $query->orderByDesc('criado_em')->orderByDesc('id')->limit($limite + 1)->get();
        $temMais = $linhas->count() > $limite;
        $linhas = $linhas->take($limite);
        $ultima = $linhas->last();
        $prox = $temMais && $ultima !== null ? Cursor::encode(['criado_em' => $ultima->criado_em, 'id' => (int) $ultima->id]) : null;
        $data = $linhas->map(fn ($a) => [
            'id'         => $a->uuid,
            'acao'       => $a->acao,
            'recurso'    => $a->recurso,
            'recurso_id' => $a->recurso_id,
            'ator_tipo'  => $a->ator_tipo,
            'antes'      => $a->antes !== null ? json_decode((string) $a->antes, true) : null,
            'depois'     => $a->depois !== null ? json_decode((string) $a->depois, true) : null,
            'criado_em'  => $this->iso($a->criado_em),
        ])->all();

        return ['data' => $data, 'meta' => ['limite' => $limite, 'cursor' => $prox, 'tem_mais' => $temMais, 'timezone' => $this->fuso()->getName()]];
    }
}
