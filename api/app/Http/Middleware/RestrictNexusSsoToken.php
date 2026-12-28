<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// A-03b: guarda fail-closed dos tokens curtos SSO (ability nexus-sso) em
// qualquer rota do app. Só /v1/** com escopo Nexus; vínculo usuário/company/
// membership ativo conferido a cada requisição; nunca age em PAT/API key de
// outros fluxos (sem ability nexus-sso).

namespace App\Http\Middleware;

use App\Support\Expedicao\Sso\EscopoTokenSso;
use Closure;
use Fleetbase\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class RestrictNexusSsoToken
{
    public function handle(Request $request, Closure $next)
    {
        $bearer = $request->bearerToken();
        if (!is_string($bearer) || !preg_match('/^\d+\|[A-Za-z0-9]{40,}$/', $bearer)) {
            return $next($request);
        }

        try {
            $token = PersonalAccessToken::findToken($bearer);
        } catch (\Throwable) {
            return $next($request);
        }
        if (!$token instanceof PersonalAccessToken) {
            return $next($request);
        }
        $abilities = is_array($token->abilities) ? $token->abilities : [];
        if (!in_array('nexus-sso', $abilities, true)) {
            return $next($request);
        }

        $analise = EscopoTokenSso::analisar($abilities);
        if ($analise === null) {
            return $this->negar();
        }
        if (!EscopoTokenSso::permitir($analise, $request->getMethod(), $request->path())) {
            return $this->negar();
        }

        $tokenable = $token->tokenable;
        if (!$tokenable instanceof User || (string) $tokenable->getType() !== 'user') {
            return $this->negar();
        }
        if ((string) $tokenable->status !== 'active' || $tokenable->deleted_at !== null) {
            return $this->negar();
        }
        if ((string) $tokenable->company_uuid !== $analise['company']) {
            return $this->negar();
        }
        try {
            $empresaAtiva = DB::table('companies')
                ->where('uuid', $analise['company'])
                ->where('status', 'active')
                ->whereNull('suspended_at')
                ->whereNull('deleted_at')
                ->exists();
            $membroAtivo = DB::table('company_users')
                ->where('user_uuid', $tokenable->uuid)
                ->where('company_uuid', $analise['company'])
                ->where('status', 'active')
                ->exists();
        } catch (\Throwable) {
            return $this->negar();
        }
        if (!$empresaAtiva || !$membroAtivo) {
            return $this->negar();
        }

        // Marca para ExpedicaoGatePersonalAccessToken: só este PAT, já validado
        // aqui + allowlist, dispensa o GatePersonalAccessToken upstream (que
        // exigiria papel Administrator persistido na membership).
        $request->attributes->set('expedicao.sso.validada', true);

        return $next($request);
    }

    private function negar(): Response
    {
        return response()->json(['error' => 'Forbidden.'], 403, [
            'Cache-Control'          => 'no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
