<?php

// Adicionado pela Expedição Nexus em 2027-01-01 (P4.2-04 — turnos/horas).
// 24 rotas de console /v1/expedicao/turnos/** no grupo fleetbase.api:
// company_uuid SEMPRE de session('company'); token pessoal -> 403
// credencial_nao_permitida; flag p4_2_04_turnos=false (default) -> 404
// modulo_desativado constante sem consultar tabelas do módulo; HMAC + ator
// assinado obrigatórios (C-03/C-04/C-06); rate -> Idempotency-Key (mutação) ->
// validação -> execução/auditoria. Erros flat, 5xx constante, sem eco/PII.

namespace App\Http\Controllers\Expedicao\P4204;

use App\Http\Controllers\Expedicao\G2\Concerns\EscopoDeEmpresa;
use App\Support\Expedicao\P4204\AutenticacaoInterna;
use App\Support\Expedicao\P4204\Entrada;
use App\Support\Expedicao\P4204\Erro;
use App\Support\Expedicao\P4204\Idempotencia;
use App\Support\Expedicao\P4204\Limites;
use App\Support\Expedicao\P4204\Motor;
use App\Support\Expedicao\P4209\ConfiguracoesOrganizacao;
use Fleetbase\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class TurnosController extends Controller
{
    use EscopoDeEmpresa;

    public function __construct(private readonly ConfiguracoesOrganizacao $configuracoes)
    {
    }

    /** @return array<string, string> */
    private function headersBase(): array
    {
        return [
            'Cache-Control'          => 'no-store, private',
            'Pragma'                 => 'no-cache',
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy'        => 'no-referrer',
            'X-Request-Id'           => (string) Str::uuid(),
        ];
    }

    private function erroJson(Erro $e): Response
    {
        $corpo = ['error' => $e->getMessage(), 'codigo' => $e->codigo];
        if ($e->erros !== []) {
            $corpo['erros'] = $e->erros;
        }
        $headers = $this->headersBase();
        if ($e->retryAfter !== null) {
            $headers['Retry-After'] = (string) max(1, $e->retryAfter);
        }

        return response()->json($corpo, $e->status, $headers);
    }

    public function listarTurnos(Request $r): Response
    {
        return $this->executar($r, false, function (Motor $m) use ($r) {
            Entrada::semCorpo($r);
            $q = Entrada::query($r, ['de', 'ate', 'motorista', 'status', 'limite', 'cursor']);

            return $m->listarTurnos($q);
        });
    }

    public function criarTurno(Request $r): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r) {
            $b = Entrada::corpo($r, ['motorista_id', 'inicio_em', 'fim_em', 'titulo', 'notas', 'publicar']);

            return $m->criarTurno($b);
        });
    }

    public function auditoria(Request $r): Response
    {
        return $this->executar($r, false, function (Motor $m) use ($r) {
            Entrada::semCorpo($r);
            $q = Entrada::query($r, ['acao', 'recurso', 'limite', 'cursor']);

            return $m->auditoria($q);
        });
    }

    public function horas(Request $r): Response
    {
        return $this->executar($r, false, function (Motor $m) use ($r) {
            Entrada::semCorpo($r);
            $q = Entrada::query($r, ['de', 'ate', 'motorista', 'limite', 'cursor']);

            return $m->horas($q);
        });
    }

    public function listarIntervalos(Request $r): Response
    {
        return $this->executar($r, false, function (Motor $m) use ($r) {
            Entrada::semCorpo($r);
            $q = Entrada::query($r, ['de', 'ate', 'motorista', 'situacao', 'limite', 'cursor']);

            return $m->listarIntervalos($q);
        });
    }

    public function criarIntervalo(Request $r): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r) {
            $b = Entrada::corpo($r, ['motorista_id', 'inicio_em', 'fim_em', 'duracao_prevista_min', 'turno_id']);

            return $m->criarIntervalo($b);
        });
    }

    public function editarIntervalo(Request $r, string $id): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $id) {
            if (!Entrada::uuidValido($id)) {
                throw Erro::naoEncontrado();
            }
            $b = Entrada::corpo($r, ['fim_em']);

            return $m->editarIntervalo($id, $b);
        });
    }

    public function cancelarIntervalo(Request $r, string $id): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $id) {
            Entrada::semCorpo($r);
            if (!Entrada::uuidValido($id)) {
                throw Erro::naoEncontrado();
            }
            $m->cancelarIntervalo($id);

            return ['status' => 204, 'payload' => null];
        });
    }

    public function listarJornadas(Request $r): Response
    {
        return $this->executar($r, false, function (Motor $m) use ($r) {
            Entrada::semCorpo($r);
            $q = Entrada::query($r, ['de', 'ate', 'motorista', 'situacao', 'limite', 'cursor']);

            return $m->listarJornadas($q);
        });
    }

    public function criarJornada(Request $r): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r) {
            $b = Entrada::corpo($r, ['motorista_id', 'inicio_em', 'fim_em', 'turno_id']);

            return $m->criarJornada($b);
        });
    }

    public function editarJornada(Request $r, string $id): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $id) {
            if (!Entrada::uuidValido($id)) {
                throw Erro::naoEncontrado();
            }
            $b = Entrada::corpo($r, ['fim_em']);

            return $m->editarJornada($id, $b);
        });
    }

    public function listarDisponibilidade(Request $r): Response
    {
        return $this->executar($r, false, function (Motor $m) use ($r) {
            Entrada::semCorpo($r);
            $q = Entrada::query($r, ['motorista', 'limite', 'cursor']);

            return $m->listarDisponibilidade($q);
        });
    }

    public function putDisponibilidade(Request $r, string $motorista): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $motorista) {
            if (!Entrada::uuidValido($motorista)) {
                throw Erro::naoEncontrado();
            }
            $b = Entrada::corpo($r, ['semanal']);

            return $m->putDisponibilidade($motorista, $b);
        });
    }

    public function aprovarDisponibilidade(Request $r, string $motorista): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $motorista) {
            if (!Entrada::uuidValido($motorista)) {
                throw Erro::naoEncontrado();
            }
            Entrada::corpo($r, [], true);

            return $m->aprovarDisponibilidade($motorista);
        });
    }

    public function recusarDisponibilidade(Request $r, string $motorista): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $motorista) {
            if (!Entrada::uuidValido($motorista)) {
                throw Erro::naoEncontrado();
            }
            $b = Entrada::corpo($r, ['motivo'], true);

            return $m->recusarDisponibilidade($motorista, $b);
        });
    }

    public function listarAusencias(Request $r): Response
    {
        return $this->executar($r, false, function (Motor $m) use ($r) {
            Entrada::semCorpo($r);
            $q = Entrada::query($r, ['status', 'motorista', 'limite', 'cursor']);

            return $m->listarAusencias($q);
        });
    }

    public function criarAusencia(Request $r): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r) {
            $b = Entrada::corpo($r, ['motorista_id', 'de', 'ate', 'motivo']);

            return $m->criarAusencia($b);
        });
    }

    public function aprovarAusencia(Request $r, string $id): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $id) {
            if (!Entrada::uuidValido($id)) {
                throw Erro::naoEncontrado();
            }
            Entrada::corpo($r, [], true);

            return $m->aprovarAusencia($id);
        });
    }

    public function recusarAusencia(Request $r, string $id): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $id) {
            if (!Entrada::uuidValido($id)) {
                throw Erro::naoEncontrado();
            }
            $b = Entrada::corpo($r, ['motivo'], true);

            return $m->recusarAusencia($id, $b);
        });
    }

    public function cancelarAusencia(Request $r, string $id): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $id) {
            Entrada::semCorpo($r);
            if (!Entrada::uuidValido($id)) {
                throw Erro::naoEncontrado();
            }
            $m->cancelarAusencia($id);

            return ['status' => 204, 'payload' => null];
        });
    }

    public function obterTurno(Request $r, string $id): Response
    {
        return $this->executar($r, false, function (Motor $m) use ($r, $id) {
            Entrada::semCorpo($r);
            if (!Entrada::uuidValido($id)) {
                throw Erro::naoEncontrado();
            }

            return $m->obterTurno($id);
        });
    }

    public function editarTurno(Request $r, string $id): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $id) {
            if (!Entrada::uuidValido($id)) {
                throw Erro::naoEncontrado();
            }
            $b = Entrada::corpo($r, ['versao', 'inicio_em', 'fim_em', 'titulo', 'notas', 'status']);

            return $m->editarTurno($id, $b);
        });
    }

    public function publicarTurno(Request $r, string $id): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $id) {
            if (!Entrada::uuidValido($id)) {
                throw Erro::naoEncontrado();
            }
            Entrada::corpo($r, [], true);

            return $m->publicarTurno($id);
        });
    }

    public function cancelarTurno(Request $r, string $id): Response
    {
        return $this->executar($r, true, function (Motor $m) use ($r, $id) {
            if (!Entrada::uuidValido($id)) {
                throw Erro::naoEncontrado();
            }
            $b = Entrada::corpo($r, ['motivo'], true);

            return $m->cancelarTurno($id, $b);
        });
    }

    /**
     * Pipeline único: PAT 403 -> company da sessão -> flag (false 404 constante;
     * erro DB 503) -> HMAC+ator -> rate -> Idempotency-Key (mutação) ->
     * validação/execução/auditoria em transação -> resposta.
     */
    private function executar(Request $r, bool $escrita, callable $acao): Response
    {
        try {
            if ($this->recusarTokenPessoal($r)) {
                throw new Erro(403, 'credencial_nao_permitida');
            }
            $company = $this->empresaDaSessao();
            if ($company === null) {
                throw new Erro(403, 'sem_organizacao');
            }
            try {
                $habilitada = $this->configuracoes->flagHabilitada($company, 'p4_2_04_turnos');
            } catch (\Throwable) {
                throw new Erro(503, 'indisponivel');
            }
            if (!$habilitada) {
                throw new Erro(404, 'modulo_desativado');
            }
            $ator = AutenticacaoInterna::verificar($r);
            $credencial = session('api_credential');
            Limites::console($escrita, $company, is_string($credencial) ? $credencial : null);

            $idemId = null;
            if ($escrita) {
                $key = Idempotencia::validarKey($r->header('Idempotency-Key'));
                $caminho = '/'.ltrim($r->path(), '/');
                $res = Idempotencia::reservar($company, $r->method(), $caminho, (string) $r->getContent(), $key);
                if ($res['replay']) {
                    $statusReplay = (int) ($res['status'] ?? 200);
                    $headers = $this->headersBase();
                    if ($statusReplay !== 204) {
                        $headers['Content-Type'] = 'application/json';
                    }
                    $headers['Idempotency-Replayed'] = 'true';

                    return response($statusReplay === 204 ? '' : (string) ($res['corpo'] ?? ''), $statusReplay, $headers);
                }
                $idemId = $res['id'];
            }

            $motor = Motor::para($company, $ator);
            $concluiu = false;
            try {
                $resultado = DB::transaction(function () use ($acao, $motor, $company, $idemId, $escrita, &$concluiu) {
                    $res = $acao($motor);
                    $status = (int) ($res['status'] ?? 200);
                    $payload = $res['payload'] ?? $res;
                    if (array_key_exists('meta', $res) || array_key_exists('data', $res)) {
                        $payload = array_filter(['data' => $res['data'] ?? null, 'meta' => $res['meta'] ?? null], static fn ($v) => $v !== null);
                    }
                    if ($escrita && $idemId !== null && $status >= 200 && $status < 300) {
                        $corpo = $status === 204 ? '' : (string) json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                        Idempotencia::concluir($company, $idemId, $status, $corpo);
                        $concluiu = true;
                    }

                    return ['status' => $status, 'payload' => $payload];
                });
            } catch (\Throwable $e) {
                if ($escrita && !$concluiu) {
                    Idempotencia::liberar($company, $idemId);
                }
                throw $e;
            }

            if ($resultado['status'] === 204) {
                return response()->noContent(204, $this->headersBase());
            }

            return response()->json($resultado['payload'], $resultado['status'], $this->headersBase());
        } catch (Erro $e) {
            return $this->erroJson($e);
        } catch (\Throwable) {
            return $this->erroJson(new Erro(503, 'indisponivel'));
        }
    }
}
