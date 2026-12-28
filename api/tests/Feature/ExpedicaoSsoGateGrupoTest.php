<?php

namespace Tests\Feature;

use App\Http\Middleware\ExpedicaoGatePersonalAccessToken;
use Fleetbase\Http\Middleware\GatePersonalAccessToken;
use Tests\TestCase;

/**
 * SEG-ZONA-01: os grupos da API pública usam o wrapper do gate (não o
 * GatePersonalAccessToken upstream direto), então o PAT nexus-sso validado
 * pelo RestrictNexusSsoToken + allowlist passa sem papel Administrator.
 */
class ExpedicaoSsoGateGrupoTest extends TestCase
{
    public function test_grupos_da_api_usam_wrapper_do_gate(): void
    {
        $grupos = app('router')->getMiddlewareGroups();
        foreach (['fleetbase.api', 'fleetbase.api-or-platform'] as $nome) {
            $this->assertArrayHasKey($nome, $grupos, "grupo {$nome} ausente");
            $this->assertContains(ExpedicaoGatePersonalAccessToken::class, $grupos[$nome], "wrapper ausente em {$nome}");
            $this->assertNotContains(GatePersonalAccessToken::class, $grupos[$nome], "gate upstream direto ainda em {$nome}");
        }
    }
}
