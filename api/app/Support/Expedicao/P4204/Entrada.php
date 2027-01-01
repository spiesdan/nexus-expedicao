<?php

// C-11: entrada estrita do console (query allowlisted/case-sensitive/sem
// repetição; JSON só; <=16 KiB; objeto; chaves exatas em todos os níveis;
// tenant/protótipo -> 422 antes de qualquer efeito), distinção L de formato
// inválido (path -> 404 sem banco; corpo -> 422; query -> 422; allowlist -> 400).

namespace App\Support\Expedicao\P4204;

use Illuminate\Http\Request;

final class Entrada
{
    public const UUID_RE = '/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/';

    private const TENANT_KEYS = ['company_uuid', 'organization_id', 'tenant', 'organization', 'company', 'empresa', 'org'];
    private const PROTO_KEYS = ['__proto__', 'constructor', 'prototype'];

    public static function uuidValido(mixed $v): bool
    {
        return is_string($v) && preg_match(self::UUID_RE, $v) === 1;
    }

    public static function uuidMinusculo(mixed $v): ?string
    {
        return self::uuidValido($v) ? strtolower((string) $v) : null;
    }

    /**
     * Query: só chaves allowlisted (case-sensitive, sem repetição; qualquer
     * chave desconhecida/tenant/timezone -> 400 invalid_request). Valores
     * chegam decodificados.
     *
     * @param array<int, string> $permitidas
     *
     * @return array<string, string>
     */
    public static function query(Request $request, array $permitidas): array
    {
        $raw = (string) ($request->server('QUERY_STRING') ?? '');
        if ($raw === '') {
            return [];
        }
        $permitidasSet = array_fill_keys($permitidas, true);
        $saida = [];
        foreach (explode('&', $raw) as $parte) {
            if ($parte === '') {
                throw new Erro(400, 'invalid_request');
            }
            $pos = strpos($parte, '=');
            $chave = $pos === false ? $parte : substr($parte, 0, $pos);
            $valor = $pos === false ? '' : substr($parte, $pos + 1);
            if ($chave === '' || !isset($permitidasSet[$chave]) || array_key_exists($chave, $saida)) {
                throw new Erro(400, 'invalid_request');
            }
            $dec = urldecode($valor);
            if (preg_match('/[\x00-\x1f\x7f]/', $dec) === 1) {
                throw new Erro(422, 'filtro_invalido');
            }
            $saida[$chave] = $dec;
        }

        return $saida;
    }

    /** GET/DELETE não aceitam corpo: qualquer corpo não vazio -> 400 invalid_request. */
    public static function semCorpo(Request $request): void
    {
        if ((string) $request->getContent() !== '') {
            throw new Erro(400, 'invalid_request');
        }
    }

    /**
     * Corpo JSON estrito. `$vazioPermitido` vale para POST de ação sem payload
     * (corpo vazio = {}). Chaves top-level fora de `$permitidas` (inclui
     * tenant/protótipo) -> 422 payload_invalido com erros por campo.
     *
     * @param array<int, string>|null $permitidas
     *
     * @return array<string, mixed>
     */
    public static function corpo(Request $request, ?array $permitidas = null, bool $vazioPermitido = false): array
    {
        $raw = (string) $request->getContent();
        if ($raw === '') {
            if ($vazioPermitido) {
                return [];
            }
            $ct = strtolower(trim(explode(';', (string) $request->header('Content-Type', ''))[0] ?? ''));
            if ($ct !== 'application/json') {
                throw new Erro(415, 'content_type_invalido');
            }
            throw new Erro(400, 'json_invalido');
        }
        $ct = strtolower(trim(explode(';', (string) $request->header('Content-Type', ''))[0] ?? ''));
        if ($ct !== 'application/json') {
            throw new Erro(415, 'content_type_invalido');
        }
        $max = max(1, (int) config('expedicao_p4204.max_body_bytes', 16384));
        if (strlen($raw) > $max) {
            throw new Erro(413, 'payload_muito_grande');
        }
        try {
            $obj = json_decode($raw, false, 32, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new Erro(400, 'json_invalido');
        }
        if (!$obj instanceof \stdClass) {
            throw new Erro(422, 'payload_invalido');
        }
        $assoc = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
        if (!is_array($assoc)) {
            $assoc = [];
        }
        self::rejeitarPrototipo($assoc);
        if ($permitidas !== null) {
            $set = array_fill_keys($permitidas, true);
            $erros = [];
            foreach (array_keys($assoc) as $chave) {
                $chave = (string) $chave;
                if (!isset($set[$chave])) {
                    $segura = preg_match('/^[A-Za-z0-9_.-]{1,40}$/', $chave) === 1 && !in_array($chave, self::PROTO_KEYS, true) && !in_array($chave, self::TENANT_KEYS, true)
                        ? $chave : 'payload';
                    $erros[$segura] = in_array($chave, self::TENANT_KEYS, true) ? 'Campo não permitido.' : 'Chave desconhecida.';
                }
            }
            if ($erros !== []) {
                throw new Erro(422, 'payload_invalido', null, $erros);
            }
        }

        return $assoc;
    }

    /** Rejeita chaves de protótipo em qualquer nível (inclusive dentro de listas). */
    public static function rejeitarPrototipo(mixed $valor, string $caminho = 'payload'): void
    {
        if (!is_array($valor)) {
            return;
        }
        foreach ($valor as $k => $v) {
            if (is_string($k) && in_array($k, self::PROTO_KEYS, true)) {
                throw new Erro(422, 'payload_invalido', null, [$caminho => 'Chave não permitida.']);
            }
            if (in_array((string) $k, self::PROTO_KEYS, true)) {
                throw new Erro(422, 'payload_invalido', null, [$caminho => 'Chave não permitida.']);
            }
            self::rejeitarPrototipo($v, $caminho);
        }
    }

    /** Limite inteiro de paginação: `limite` 1..200 (default 50). */
    public static function limite(array $query): int
    {
        $max = max(1, (int) config('expedicao_p4204.limite_max', 200));
        $default = min($max, max(1, (int) config('expedicao_p4204.limite_default', 50)));
        if (!array_key_exists('limite', $query)) {
            return $default;
        }
        $v = $query['limite'];
        if (!is_string($v) || preg_match('/^\d{1,6}$/', $v) !== 1) {
            throw new Erro(422, 'filtro_invalido');
        }
        $n = (int) $v;
        if ($n < 1 || $n > $max) {
            throw new Erro(422, 'filtro_invalido');
        }

        return $n;
    }

    public static function cursor(array $query): ?string
    {
        if (!array_key_exists('cursor', $query)) {
            return null;
        }
        $c = $query['cursor'];
        if (!is_string($c) || $c === '' || strlen($c) > 400) {
            throw new Erro(422, 'cursor_invalido');
        }

        return $c;
    }

    /** Janela de/ate (YYYY-MM-DD) no fuso informado; default hoje-6..hoje; max 62 dias. */
    public static function janela(array $query, \DateTimeZone $tz): array
    {
        $dias = array_values(array_filter(array_keys($query), static fn ($k) => in_array($k, ['de', 'ate'], true)));
        if ($dias !== []) {
            foreach ($dias as $k) {
                $v = $query[$k];
                if (!is_string($v) || preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) !== 1) {
                    throw new Erro(422, 'filtro_invalido');
                }
                $d = \DateTimeImmutable::createFromFormat('!Y-m-d', $v, $tz);
                if ($d === false || $d->format('Y-m-d') !== $v) {
                    throw new Erro(422, 'filtro_invalido');
                }
            }
        }
        $hoje = new \DateTimeImmutable('now', $tz);
        $de = $query['de'] ?? $hoje->modify('-'.max(0, (int) config('expedicao_p4204.janela_default_dias', 7) - 1).' days')->format('Y-m-d');
        $ate = $query['ate'] ?? $hoje->format('Y-m-d');
        $dDe = new \DateTimeImmutable($de.' 00:00:00', $tz);
        $dAte = new \DateTimeImmutable($ate.' 00:00:00', $tz);
        if ($dDe > $dAte) {
            throw new Erro(422, 'janela_invalida');
        }
        $diasDif = (int) $dDe->diff($dAte)->days;
        if ($diasDif + 1 > max(1, (int) config('expedicao_p4204.janela_max_dias', 62))) {
            throw new Erro(422, 'janela_invalida');
        }
        $fim = $dAte->modify('+1 day');

        return ['de' => $de, 'ate' => $ate, 'inicio_utc' => $dDe->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d H:i:s'), 'fim_utc' => $fim->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d H:i:s'), 'tz' => $tz->getName()];
    }

    public static function csv(mixed $v, array $permitidos): array
    {
        if (!is_string($v) || $v === '') {
            throw new Erro(422, 'filtro_invalido');
        }
        $itens = explode(',', $v);
        $set = array_fill_keys($permitidos, true);
        $out = [];
        foreach ($itens as $item) {
            if ($item === '' || !isset($set[$item]) || in_array($item, $out, true)) {
                throw new Erro(422, 'filtro_invalido');
            }
            $out[] = $item;
        }

        return $out;
    }
}
