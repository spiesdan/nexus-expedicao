<?php

namespace Tests\Unit\Support\Expedicao\Sso;

use App\Http\Middleware\ExpedicaoGatePersonalAccessToken;
use Illuminate\Http\Request;
use PHPUnit\Framework\TestCase;

/**
 * SEG-ZONA-01: o exchange não persiste papel Administrator na membership; o
 * gate upstream é trocado por wrapper que só libera o PAT nexus-sso já
 * validado pelo RestrictNexusSsoToken (atributo expedicao.sso.validada).
 */
class EmissorTokenSsoSemPapelTest extends TestCase
{
    public function test_emissor_nao_persiste_papel_na_membership(): void
    {
        $fonte = file_get_contents(dirname(__DIR__, 5).'/app/Support/Expedicao/Sso/EmissorTokenSsoSanctum.php');
        $this->assertIsString($fonte);
        foreach (['assignRole', 'firstOrCreate', 'model_has_roles', 'Administrator', 'Role::'] as $proibido) {
            $this->assertStringNotContainsString($proibido, $fonte, "Emissor não pode conter {$proibido}");
        }
        $this->assertStringContainsString('createToken(', $fonte);
    }

    public function test_wrapper_libera_somente_atributo_validado_e_delega_o_resto(): void
    {
        $visto = 0;
        $next = function () use (&$visto) {
            $visto++;

            return 'next';
        };
        $middleware = new ExpedicaoGatePersonalAccessToken();

        $validado = Request::create('/v1/orders', 'GET');
        $validado->attributes->set('expedicao.sso.validada', true);
        $this->assertSame('next', $middleware->handle($validado, $next));
        $this->assertSame(1, $visto);

        // Sem o atributo (PAT comum/sem PAT), delega ao gate upstream; sem PAT
        // de pessoa no request, o gate upstream passa direto para o next.
        $comum = Request::create('/v1/orders', 'GET');
        $this->assertSame('next', $middleware->handle($comum, $next));
        $this->assertSame(2, $visto);
    }
}
