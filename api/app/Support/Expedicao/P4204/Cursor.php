<?php

namespace App\Support\Expedicao\P4204;

final class Cursor
{
    public static function encode(array $payload): string
    {
        $json = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $b64 = rtrim(strtr(base64_encode((string) $json), '+/', '-_'), '=');
        $mac = substr(hash_hmac('sha256', $b64, Segredos::chaveRate()), 0, 32);

        return $b64.'.'.$mac;
    }

    /** @return array<string, mixed> */
    public static function decode(string $cursor): array
    {
        if (strlen($cursor) > 400) {
            throw new Erro(422, 'cursor_invalido');
        }
        $partes = explode('.', $cursor);
        if (count($partes) !== 2) {
            throw new Erro(422, 'cursor_invalido');
        }
        [$b64, $mac] = $partes;
        if ($b64 === '' || preg_match('/^[A-Za-z0-9_-]+$/', $b64) !== 1 || preg_match('/^[0-9a-f]{32}$/', $mac) !== 1) {
            throw new Erro(422, 'cursor_invalido');
        }
        $esperado = substr(hash_hmac('sha256', $b64, Segredos::chaveRate()), 0, 32);
        if (!hash_equals($esperado, $mac)) {
            throw new Erro(422, 'cursor_invalido');
        }
        $json = base64_decode(strtr($b64, '-_', '+/'), true);
        if ($json === false) {
            throw new Erro(422, 'cursor_invalido');
        }
        try {
            $dados = json_decode($json, true, 8, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new Erro(422, 'cursor_invalido');
        }
        if (!is_array($dados)) {
            throw new Erro(422, 'cursor_invalido');
        }

        return $dados;
    }
}
