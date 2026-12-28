<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Regressão real em MySQL (v0.1.8): roda o seed sintético 2× em banco limpo
 * (o CI da zona liga este job com MySQL 8.4 e G2_MYSQL_TEST=true; sem essa env
 * o teste é pulado para não pesar no job php sem banco).
 *
 * Prova: FK companies.owner_uuid -> users.uuid (owner só após usuários),
 * idempotência byte a byte (manifesto determinístico), --exigir-credenciais
 * fail-closed (rc=2), OrderConfig transport A/B, credenciais criadas e
 * nenhum valor de segredo no manifesto.
 */
class ExpedicaoSeedG2MysqlTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if ((string) getenv('G2_MYSQL_TEST') !== 'true') {
            $this->markTestSkipped('G2_MYSQL_TEST=true não definido (job seed-mysql do CI).');
        }
        Artisan::call('migrate:fresh', ['--force' => true]);
    }

    public function test_seed_2x_em_mysql_limpo_cumpre_fks_idempotencia_e_credenciais(): void
    {
        $fixtures = dirname(base_path()).'/qa/expedicao-p1-g2/catalogo/fixtures-g2.json';
        $this->assertFileExists($fixtures);
        $this->assertSame(
            'dc9d168e3bd7a9fc3fb670a9b87c85c957b18bd2f23fdd777093a357ee3b24f8',
            hash_file('sha256', $fixtures)
        );

        $segredoApiA = 'flb_test_'.str_repeat('a', 40);
        $segredoCliA1 = '5|'.str_repeat('C1', 20);
        $refs = [
            'G2_API_KEY_A' => $segredoApiA,
            'G2_API_KEY_B' => 'flb_test_'.str_repeat('b', 40),
            'G2_API_KEY_SUSPENSA' => 'flb_test_'.str_repeat('s', 40),
            'G2_DRIVER_TOKEN_A1' => '1|'.str_repeat('A1', 20),
            'G2_DRIVER_TOKEN_A2' => '2|'.str_repeat('A2', 20),
            'G2_DRIVER_TOKEN_B1' => '3|'.str_repeat('B1', 20),
            'G2_DRIVER_TOKEN_SUSPENSA' => '4|'.str_repeat('SS', 20),
            'G2_CUSTOMER_TOKEN_A1' => $segredoCliA1,
            'G2_CUSTOMER_TOKEN_B1' => '6|'.str_repeat('C2', 20),
            'G2_PERSONAL_TOKEN_A_MANAGER' => '7|'.str_repeat('MA', 20),
            'G2_PERSONAL_TOKEN_B_MANAGER' => '8|'.str_repeat('MB', 20),
            'G2_PERSONAL_TOKEN_SUSPENSA' => '9|'.str_repeat('MS', 20),
            'G2_EXPIRED_TOKEN' => '10|'.str_repeat('EX', 20),
            'G2_REVOKED_TOKEN' => '11|'.str_repeat('RV', 20),
        ];
        $credPath = tempnam(sys_get_temp_dir(), 'g2-seed-cred-');
        $this->assertIsString($credPath);
        chmod($credPath, 0600);

        try {
            file_put_contents($credPath, json_encode($refs, JSON_THROW_ON_ERROR));

            // 1) Falha fechada: arquivo sem uma ref esperada → rc=2, sem gravar.
            $incompleto = $refs;
            unset($incompleto['G2_REVOKED_TOKEN']);
            $incompletoPath = $credPath.'.incompleto.json';
            file_put_contents($incompletoPath, json_encode($incompleto, JSON_THROW_ON_ERROR));
            chmod($incompletoPath, 0600);
            $rcFalta = Artisan::call('expedicao:seed-g2', [
                '--fixtures' => $fixtures,
                '--credenciais-arquivo' => $incompletoPath,
                '--exigir-credenciais' => true,
            ]);
            @unlink($incompletoPath);
            $this->assertSame(2, $rcFalta, 'sem credencial esperada deve falhar fechado (rc=2)');
            $this->assertSame(0, (int) DB::table('companies')->count(), 'rc=2 não pode gravar nada');

            // 2) Seed 2× em banco limpo: FK companies.owner_uuid -> users.uuid ok.
            $man1 = $credPath.'.run1.json';
            $man2 = $credPath.'.run2.json';
            $rc1 = Artisan::call('expedicao:seed-g2', [
                '--fixtures' => $fixtures,
                '--credenciais-arquivo' => $credPath,
                '--exigir-credenciais' => true,
                '--manifest' => $man1,
            ]);
            $out1 = Artisan::output();
            $this->assertSame(0, $rc1, "run1 deveria passar (rc=0): {$out1}");
            $this->assertFileExists($man1);

            $rc2 = Artisan::call('expedicao:seed-g2', [
                '--fixtures' => $fixtures,
                '--credenciais-arquivo' => $credPath,
                '--exigir-credenciais' => true,
                '--manifest' => $man2,
            ]);
            $out2 = Artisan::output();
            $this->assertSame(0, $rc2, "run2 deveria passar (rc=0): {$out2}");
            $this->assertFileExists($man2);

            $out1 = (string) file_get_contents($man1);
            $out2 = (string) file_get_contents($man2);
            @unlink($man1);
            @unlink($man2);
            $this->assertSame($out1, $out2, 'manifesto do run2 deve ser byte a byte igual ao run1');

            $manifest = json_decode($out1, true, 64, JSON_THROW_ON_ERROR);
            $this->assertSame('g2-seed-manifest-v1', $manifest['schema']);
            $this->assertSame('1.7', $manifest['fixtures_versao']);
            $this->assertSame('dc9d168e3bd7a9fc3fb670a9b87c85c957b18bd2f23fdd777093a357ee3b24f8', $manifest['fixtures_sha256']);
            $this->assertSame(14, $manifest['credenciais_seed']['presentes']);

            // Nenhum valor de segredo vai para o manifesto/log.
            $this->assertStringNotContainsString($segredoApiA, $out1);
            $this->assertStringNotContainsString($segredoCliA1, $out1);
            $this->assertStringNotContainsString('flb_test_', $out1);

            // 3) Estado: companies com owner_uuid preenchido (não NULL).
            $companies = DB::table('companies')->orderBy('name')->get(['uuid', 'owner_uuid']);
            $this->assertCount(3, $companies);
            foreach ($companies as $c) {
                $this->assertNotNull($c->owner_uuid, "company {$c->uuid} sem owner_uuid");
                $this->assertTrue(DB::table('users')->where('uuid', $c->owner_uuid)->exists(), 'owner_uuid deve existir em users');
            }

            // A1: os 3 pedidos têm public_id determinístico (formato order_xxxxxxxxxx)
            // — o serializer devolve id=public_id e GET /v1/orders/{id} resolve.
            $pedidos = DB::table('orders')->orderBy('internal_id')->get(['uuid', 'public_id', 'internal_id']);
            $this->assertCount(3, $pedidos);
            foreach ($pedidos as $pedido) {
                $this->assertNotNull($pedido->public_id, "pedido {$pedido->uuid} sem public_id");
                $this->assertMatchesRegularExpression('/^order_[0-9a-f]{10}$/', (string) $pedido->public_id);
                $this->assertSame(
                    'order_'.substr(md5('order:'.$pedido->uuid), 0, 10),
                    (string) $pedido->public_id
                );
            }

            // Z3: orders têm payloads + payload_uuid/order_config_uuid da própria
            // company; a query pública (whereNotNull payload_uuid) devolve A.
            $this->assertSame(3, (int) DB::table('payloads')->count());
            foreach (DB::table('orders')->get(['uuid', 'company_uuid', 'payload_uuid', 'order_config_uuid']) as $pedido) {
                $this->assertNotNull($pedido->payload_uuid, "pedido {$pedido->uuid} sem payload_uuid");
                $payload = DB::table('payloads')->where('uuid', $pedido->payload_uuid)->first();
                $this->assertNotNull($payload, "pedido {$pedido->uuid} aponta payload inexistente");
                $this->assertSame($pedido->company_uuid, $payload->company_uuid);
                $this->assertSame('payload_'.substr(md5('payload:'.$pedido->uuid), 0, 10), (string) $payload->public_id);
                $this->assertNotNull($pedido->order_config_uuid, "pedido {$pedido->uuid} sem order_config_uuid");
                $this->assertSame(
                    $pedido->company_uuid,
                    DB::table('order_configs')->where('uuid', $pedido->order_config_uuid)->value('company_uuid')
                );
            }
            $this->assertSame(1, DB::table('orders')
                ->where('company_uuid', 'a0000000-0000-4000-8000-000000000001')
                ->whereNotNull('payload_uuid')
                ->count(), 'query pública de A deveria listar o pedido A');

            // Z3/API-01: public_id/internal_id preenchidos (serializer expõe id).
            foreach (DB::table('vehicles')->get(['uuid', 'public_id', 'internal_id']) as $veiculo) {
                $this->assertSame($veiculo->uuid, (string) $veiculo->public_id);
                $this->assertSame($veiculo->uuid, (string) $veiculo->internal_id);
            }
            foreach (DB::table('manifests')->get(['uuid', 'public_id', 'internal_id']) as $manifest) {
                $esperado = 'manifest_'.substr(md5('manifest:'.$manifest->uuid), 0, 10);
                $this->assertSame($esperado, (string) $manifest->public_id);
                $this->assertLessThanOrEqual(23, strlen((string) $manifest->public_id), 'public_id de manifest excede varchar(23)');
                $this->assertNotSame('', (string) $manifest->internal_id);
            }
            foreach (DB::table('issues')->get(['uuid', 'public_id']) as $issue) {
                $this->assertSame($issue->uuid, (string) $issue->public_id);
            }

            // Controle positivo do recurso: id exposto no corpo é o public_id do A.
            session(['company' => 'a0000000-0000-4000-8000-000000000001']);
            $manifestA = 'm0000000-0000-4000-8000-0000000000a1';
            $resposta = app(\Fleetbase\FleetOps\Http\Controllers\Api\v1\ManifestController::class)->show($manifestA);
            $corpo = $resposta->toResponse(\Illuminate\Http\Request::create('/v1/manifests/'.$manifestA, 'GET'))->getContent();
            $this->assertStringContainsString(
                'manifest_'.substr(md5('manifest:'.$manifestA), 0, 10),
                (string) $corpo,
                'resposta de GET /v1/manifests/:id_A deve expor id=public_id'
            );

            // 4) OrderConfig transport default A/B/SUSPENSA (system:order-config:transport).
            $configs = DB::table('order_configs')
                ->where('namespace', 'system:order-config:transport')
                ->where('key', 'transport')
                ->pluck('company_uuid')
                ->all();
            $this->assertContains('a0000000-0000-4000-8000-000000000001', $configs);
            $this->assertContains('b0000000-0000-4000-8000-000000000002', $configs);
            $this->assertContains('c0000000-0000-4000-8000-000000000003', $configs);

            // 5) Credenciais sintéticas criadas (e PAT só com hash SHA-256).
            $this->assertSame(3, (int) DB::table('api_credentials')->count());
            $this->assertSame(11, (int) DB::table('personal_access_tokens')->count());
            $hashEsperado = hash('sha256', substr($segredoCliA1, strpos($segredoCliA1, '|') + 1));
            $this->assertTrue(DB::table('personal_access_tokens')->where('token', $hashEsperado)->exists());
            $this->assertFalse(DB::table('personal_access_tokens')->where('token', 'like', '%'.$segredoCliA1.'%')->exists());

            // ADV-API-12 / ADV-API-08 (mapeamento aprovado): api_key_A sobre
            // recurso de B → 404 uniforme e B intacto (sobre o banco real).
            $orderB = '0b000000-0000-4000-8000-0000000000b1';
            $proofB = 'p0000000-0000-4000-8000-0000000000b1';
            session(['company' => 'a0000000-0000-4000-8000-000000000001']);

            $del = app(\App\Http\Controllers\Expedicao\G2\OrdersG2Controller::class)->destroy(
                $orderB,
                \Illuminate\Http\Request::create('/v1/orders/'.$orderB, 'DELETE')
            );
            $this->assertSame(404, $del->getStatusCode());
            $this->assertTrue(
                DB::table('orders')->where('uuid', $orderB)->whereNull('deleted_at')->exists(),
                'pedido de B foi alterado pelo DELETE cross-company'
            );

            $proof = app(\App\Http\Controllers\Expedicao\G2\RecursosG2Controller::class)->proof(
                \Illuminate\Http\Request::create('/v1/proofs/'.$proofB, 'GET'),
                $proofB
            );
            $this->assertSame(404, $proof->getStatusCode());
            $this->assertTrue(DB::table('proofs')->where('uuid', $proofB)->exists());
            $this->assertSame(
                'b0000000-0000-4000-8000-000000000002',
                DB::table('proofs')->where('uuid', $proofB)->value('company_uuid')
            );
        } finally {
            @unlink($credPath);
        }
    }
}
