<?php

namespace Tests\Unit\Console;

use PHPUnit\Framework\TestCase;

/**
 * Z3 (v0.1.11): o seed sintético precisa preencher payloads/payload_uuid/
 * order_config_uuid das orders e public_id/internal_id dos recursos, senão a
 * query pública (payload_uuid NOT NULL) devolve lista vazia e o serializer
 * expõe id null em manifests/vehicles/issues.
 */
class ExpedicaoSeedG2Z3Test extends TestCase
{
    public function test_seed_grava_payloads_ids_e_order_config_antes_das_orders(): void
    {
        $fonte = file_get_contents(dirname(__DIR__, 3).'/app/Console/Commands/ExpedicaoSeedG2Command.php');
        $this->assertIsString($fonte);

        $config = strpos($fonte, "OrderConfig transport default A/B/SUSPENSA antes das orders");
        $orders = strpos($fonte, "// Orders (+ payloads sintéticos");
        $this->assertNotFalse($config);
        $this->assertNotFalse($orders);
        $this->assertLessThan($orders, $config);

        foreach ([
            '$this->upsert(\'payloads\'',
            "'payload_uuid'         => \$payloadUuid",
            "'order_config_uuid'    => \$orderConfigPorCompany",
            "'public_id'    => 'vehicle_'",
            "'internal_id'  => 'SYNTH-VEI-'",
            "'public_id'        => 'manifest_'",
            "'internal_id'      => 'SYNTH-MAN-'",
            "'public_id'    => 'proof_'",
            "'public_id'    => 'issue_'",
            "'public_id'         => 'file_'",
            "foreach (['A', 'B', 'SUSPENSA'] as \$ref)",
        ] as $trecho) {
            $this->assertStringContainsString($trecho, $fonte, "seed sem {$trecho}");
        }
    }
}
