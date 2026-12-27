<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// C-08: verificação fail-closed do gate de publicação/despacho/transição.
// A zona só aceita a escrita protegida com um comprovante HMAC-SHA256 emitido
// pelo serviço de gate (BFF/extensão), vinculado a método, caminho, corpo,
// timestamp curto e decisão. Segredo ausente = 503; sem assinatura válida = 403;
// decisão "deny" = 422 estruturado. Ver docs/GATE-C08.md.

namespace App\Support;

use Illuminate\Http\Request;

final class GateVerifier
{
    public const HEADER = 'X-Expedicao-Gate';

    private const MIN_SECRET_LENGTH = 32;

    private const REF_PATTERN = '/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/';

    private const REASON_PATTERN = '/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/';

    /**
     * @return array<int, string>
     */
    public static function secrets(): array
    {
        $secrets = [
            (string) config('expedicao.gate.secret', ''),
            (string) config('expedicao.gate.secret_previous', ''),
        ];

        return array_values(array_filter($secrets, static fn (string $s) => strlen($s) >= self::MIN_SECRET_LENGTH));
    }

    public static function configured(): bool
    {
        return count(self::secrets()) > 0;
    }

    public static function maxSkewSeconds(): int
    {
        return max(1, (int) config('expedicao.gate.max_skew_seconds', 300));
    }

    public static function canonical(
        string $method,
        string $path,
        string $body,
        int $timestamp,
        string $decision,
        string $ref,
        string $reason = ''
    ): string {
        return strtoupper($method)."\n"
            .$path."\n"
            .hash('sha256', $body)."\n"
            .$timestamp."\n"
            .$decision."\n"
            .$ref."\n"
            .$reason;
    }

    public static function sign(
        string $secret,
        string $method,
        string $path,
        string $body,
        int $timestamp,
        string $decision,
        string $ref,
        string $reason = ''
    ): string {
        return hash_hmac(
            'sha256',
            self::canonical($method, $path, $body, $timestamp, $decision, $ref, $reason),
            $secret
        );
    }

    /**
     * Monta o header assinado (usado pelos testes e como referência do formato).
     */
    public static function headerValue(
        string $secret,
        string $method,
        string $path,
        string $body,
        int $timestamp,
        string $decision,
        string $ref,
        string $reason = ''
    ): string {
        $parts = [
            't='.$timestamp,
            'v1='.self::sign($secret, $method, $path, $body, $timestamp, $decision, $ref, $reason),
            'decision='.$decision,
            'ref='.$ref,
        ];
        if ($reason !== '') {
            $parts[] = 'reason='.$reason;
        }

        return implode(',', $parts);
    }

    /**
     * @return array<string, string>|null
     */
    public static function parseHeader(string $header): ?array
    {
        $fields = [];
        foreach (explode(',', $header) as $chunk) {
            $chunk = trim($chunk);
            if ($chunk === '') {
                continue;
            }
            $pos = strpos($chunk, '=');
            if ($pos === false) {
                return null;
            }
            $key = trim(substr($chunk, 0, $pos));
            $value = trim(substr($chunk, $pos + 1));
            if ($key === '' || array_key_exists($key, $fields)) {
                return null;
            }
            $fields[$key] = $value;
        }

        return $fields;
    }

    /**
     * @return array{ok:bool,status:int,body:array<string,mixed>}
     */
    public static function verify(Request $request): array
    {
        if (!self::configured()) {
            return self::fail(503, 'gate_unavailable', 'GATE_NOT_CONFIGURED');
        }

        $raw = trim((string) $request->header(self::HEADER, ''));
        if ($raw === '') {
            return self::fail(403, 'gate_required', 'GATE_REQUIRED');
        }

        $fields = self::parseHeader($raw);
        if ($fields === null || !isset($fields['t'], $fields['v1'], $fields['decision'], $fields['ref'])) {
            return self::fail(403, 'gate_invalid', 'GATE_MALFORMED');
        }

        $timestamp = $fields['t'];
        if (preg_match('/^\d{1,12}$/', $timestamp) !== 1) {
            return self::fail(403, 'gate_invalid', 'GATE_MALFORMED');
        }
        $timestampInt = (int) $timestamp;
        $decision = $fields['decision'];
        if (!in_array($decision, ['approve', 'deny'], true)) {
            return self::fail(403, 'gate_invalid', 'GATE_INVALID_DECISION');
        }
        $ref = $fields['ref'];
        if (preg_match(self::REF_PATTERN, $ref) !== 1) {
            return self::fail(403, 'gate_invalid', 'GATE_MALFORMED');
        }
        $reason = $fields['reason'] ?? '';
        if ($reason !== '' && preg_match(self::REASON_PATTERN, $reason) !== 1) {
            return self::fail(403, 'gate_invalid', 'GATE_MALFORMED');
        }
        $signature = strtolower($fields['v1']);
        if (preg_match('/^[0-9a-f]{64}$/', $signature) !== 1) {
            return self::fail(403, 'gate_invalid', 'GATE_MALFORMED');
        }

        if (abs(time() - $timestampInt) > self::maxSkewSeconds()) {
            return self::fail(403, 'gate_expired', 'GATE_EXPIRED');
        }

        $path = '/'.ltrim($request->path(), '/');
        $canonical = self::canonical(
            $request->method(),
            $path,
            $request->getContent(),
            $timestampInt,
            $decision,
            $ref,
            $reason
        );

        $signatureValid = false;
        foreach (self::secrets() as $secret) {
            $expected = hash_hmac('sha256', $canonical, $secret);
            if (hash_equals($expected, $signature)) {
                $signatureValid = true;
                break;
            }
        }
        if (!$signatureValid) {
            return self::fail(403, 'gate_invalid', 'GATE_INVALID_SIGNATURE');
        }

        if ($decision === 'deny') {
            return [
                'ok' => false,
                'status' => 422,
                'body' => [
                    'error' => 'gate_blocked',
                    'code' => 'GATE_DENIED',
                    'decision' => 'deny',
                    'ref' => $ref,
                    'reason' => $reason !== '' ? $reason : 'gate_denied',
                ],
            ];
        }

        return ['ok' => true, 'status' => 200, 'body' => []];
    }

    /**
     * @return array{ok:bool,status:int,body:array<string,mixed>}
     */
    private static function fail(int $status, string $error, string $code): array
    {
        return [
            'ok' => false,
            'status' => $status,
            'body' => ['error' => $error, 'code' => $code],
        ];
    }
}
