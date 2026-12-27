<?php

// Modificado/adicionado pela Expedição Nexus em 2026-12-26 (ver MODIFICATIONS.md).
// Oferta de fonte AGPL (Z3): rota pública /source e /licenses, sem login.

namespace App\Support;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

final class SourceOffer
{
    public static function payload(): array
    {
        $version = (string) (env('APP_VERSION') ?: getenv('APP_VERSION') ?: '0.0.0-dev');
        $commit = (string) (env('APP_COMMIT') ?: getenv('APP_COMMIT') ?: 'unknown');
        $url = rtrim((string) (env('APP_SOURCE_URL') ?: 'https://github.com/spiesdan/nexus-expedicao'), '/');
        $ref = $commit !== 'unknown' ? $commit : 'main';
        $legal = LegalIdentity::data();
        $synthetic = LegalIdentity::syntheticStaging();
        $controller = $legal['controller_name'] !== '' ? $legal['controller_name'] : ($synthetic ? '[controlador de exemplo — staging sintético]' : '');
        $dpo = $legal['dpo_contact'] !== '' ? $legal['dpo_contact'] : ($synthetic ? '[DPO de exemplo — staging sintético]' : '');
        $privacy = $legal['privacy_url'] !== '' ? $legal['privacy_url'] : ($synthetic ? '/legal/privacy' : '');
        $terms = $legal['terms_url'] !== '' ? $legal['terms_url'] : ($synthetic ? '/legal/terms' : '');

        return [
            'product' => 'Nexus Expedição — Zona AGPL',
            'version' => $version,
            'commit' => $commit,
            'license' => 'AGPL-3.0-or-later',
            'copyright' => 'Copyright (C) Fleetbase Pte Ltd. e autores upstream; modificações Nexus Expedição contributors.',
            'upstream_attribution' => 'Derivado de Fleetbase/Fleet-Ops; não afiliado nem endossado pela Fleetbase.',
            'source_url' => $url.'/tree/'.$ref,
            'machine_source_url' => $url,
            'corresponding_source' => [
                'license' => '/source/license',
                'notice' => '/source/notice',
                'third_party_notices' => '/source/third-party',
                'upstream_pins' => $url.'/blob/'.$ref.'/UPSTREAM.md',
                'modifications' => $url.'/blob/'.$ref.'/MODIFICATIONS.md',
            ],
            'synthetic_staging' => $synthetic,
            'legal_mode' => $synthetic ? 'synthetic_staging' : 'real',
            'controller' => $controller,
            'dpo' => $dpo,
            'privacy_url' => $privacy,
            'terms_url' => $terms,
            'source_offer_note' => 'Se você modificar esta zona e servi-la pela rede, a AGPL-3.0 exige oferecer a Corresponding Source desta versão aos usuários.',
        ];
    }

    public static function json(): JsonResponse
    {
        return response()->json(self::payload(), 200, [
            'Cache-Control' => 'no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public static function html(): Response
    {
        $p = self::payload();
        $e = static fn ($v) => htmlspecialchars((string) $v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $html = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'
            .'<meta name="viewport" content="width=device-width, initial-scale=1">'
            .'<meta name="robots" content="noindex,nofollow">'
            .'<title>Código-fonte (AGPL) — '.$e($p['product']).'</title>'
            .'<style>body{font-family:system-ui,sans-serif;max-width:52rem;margin:2rem auto;padding:0 1rem;line-height:1.5;color:#111;background:#fff}'
            .'a{color:#0b57d0}code{background:#f3f3f3;padding:.1rem .3rem;border-radius:4px}li{margin:.35rem 0}'
            .'footer{margin-top:2rem;font-size:.875rem;color:#555}</style></head><body>'
            .'<main><h1>Código-fonte (AGPL)</h1>'
            .'<p>Esta é a <strong>Zona AGPL da Expedição Nexus</strong>, derivada de Fleetbase/Fleet-Ops (atribuição nominativa; não afiliada nem endossada).</p>'
            .'<ul>'
            .'<li><strong>Versão:</strong> <code>'.$e($p['version']).'</code></li>'
            .'<li><strong>Commit:</strong> <code>'.$e($p['commit']).'</code></li>'
            .'<li><strong>Licença:</strong> '.$e($p['license']).'</li>'
            .'<li><strong>Código correspondente desta build:</strong> <a rel="noopener noreferrer" href="'.$e($p['source_url']).'">'.$e($p['source_url']).'</a></li>'
            .'<li><strong>Licença (texto):</strong> <a href="/source/license">LICENSE</a> · <a href="/source/notice">NOTICE</a> · <a href="/source/third-party">THIRD_PARTY_NOTICES</a></li>'
            .'<li><strong>Catálogo da máquina:</strong> <a href="/source.json">/source.json</a></li>'
            .'<li><strong>Modificações e upstream:</strong> <a href="'.$e($p['corresponding_source']['modifications']).'">MODIFICATIONS.md</a> · <a href="'.$e($p['corresponding_source']['upstream_pins']).'">UPSTREAM.md</a></li>'
            .'</ul>'
            .'<h2>Controlador e privacidade</h2>'
            .'<p>Controlador: '.$e($p['controller']).' · DPO/canal: '.$e($p['dpo']).' · '
            .'<a href="'.$e($p['privacy_url']).'">Política de privacidade</a> · <a href="'.$e($p['terms_url']).'">Termos</a>.</p>'
            .'<p>'.$e($p['copyright']).'</p>'
            .'<p>'.$e($p['source_offer_note']).'</p>'
            .'<footer>'.$e($p['upstream_attribution']).'</footer></main></body></html>';

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=utf-8',
            'Cache-Control' => 'no-store',
            'X-Content-Type-Options' => 'nosniff',
            'X-Frame-Options' => 'DENY',
            'Referrer-Policy' => 'no-referrer',
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        ]);
    }

    public static function file(string $name): Response
    {
        $allowed = [
            'license' => 'LICENSE',
            'notice' => 'NOTICE',
            'third-party' => 'THIRD_PARTY_NOTICES.md',
        ];
        if (!isset($allowed[$name])) {
            abort(404);
        }
        // Imagem Docker: /fleetbase/licenses/<arquivo> (COPY no Dockerfile).
        // Checkout do repositório (testes/CI): <raiz>/<arquivo>.
        $candidates = [
            base_path('../licenses/'.$allowed[$name]),
            base_path('../'.$allowed[$name]),
        ];
        $path = null;
        foreach ($candidates as $candidate) {
            if (is_file($candidate)) {
                $path = $candidate;
                break;
            }
        }
        if ($path === null) {
            abort(404);
        }

        return response(file_get_contents($path), 200, [
            'Content-Type' => 'text/plain; charset=utf-8',
            'Cache-Control' => 'no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
