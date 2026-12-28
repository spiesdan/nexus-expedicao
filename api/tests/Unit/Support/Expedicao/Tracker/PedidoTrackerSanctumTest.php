<?php

namespace Tests\Unit\Support\Expedicao\Tracker;

use App\Support\Expedicao\Tracker\PedidoTrackerSanctum;
use PHPUnit\Framework\TestCase;

/** Tracker de cliente: allowlist da resposta sanitizada (sem banco). */
class PedidoTrackerSanctumTest extends TestCase
{
    public function test_quadro_allowlist_com_numero_e_sem_campos_sensiveis(): void
    {
        $quadro = PedidoTrackerSanctum::quadroDePedido([
            'internal_id' => 'SYNTH-ORD-A-0001',
            'public_id'   => 'order_abc',
            'uuid'        => 'o0000000-0000-4000-8000-0000000000a1',
            'status'      => 'created',
            'updated_at'  => '2026-12-27 10:45:00',
            'payload'     => ['pickup' => ['latitude' => 1.23]],
            'meta'        => ['drivers' => ['d1']],
            'notes'       => 'nota interna',
            'customer'    => ['email' => 'a@example.invalid'],
        ]);
        $this->assertSame(['numero', 'status', 'atualizado_em', 'eventos'], array_keys($quadro));
        $this->assertSame('SYNTH-ORD-A-0001', $quadro['numero']);
        $this->assertSame('created', $quadro['status']);
        $this->assertSame([], $quadro['eventos']);
        $this->assertStringNotContainsString('latitude', json_encode($quadro));
        $this->assertStringNotContainsString('notes', json_encode($quadro));
        $this->assertStringNotContainsString('@example.invalid', json_encode($quadro));
    }

    public function test_quadro_sem_numero_ou_vazio_recusa(): void
    {
        $this->assertNull(PedidoTrackerSanctum::quadroDePedido(['status' => 'created']));
        $this->assertNull(PedidoTrackerSanctum::quadroDePedido(['internal_id' => '']));
    }

    public function test_quadro_usa_public_id_quando_internal_id_ausente(): void
    {
        $q = PedidoTrackerSanctum::quadroDePedido(['public_id' => 'order_x']);
        $this->assertSame('order_x', $q['numero']);
        $this->assertNull($q['status']);
    }

    public function test_criterio_contato_sempre_amarra_user_uuid_do_tokenable(): void
    {
        $comNome = PedidoTrackerSanctum::criterioContatoUsuario('u-1', 'c-2');
        $this->assertSame('customer', $comNome['type']);
        $this->assertSame('u-1', $comNome['user_uuid']);
        $this->assertSame('c-2', $comNome['uuid']);

        $semNome = PedidoTrackerSanctum::criterioContatoUsuario('u-1', null);
        $this->assertSame('customer', $semNome['type']);
        $this->assertSame('u-1', $semNome['user_uuid']);
        $this->assertArrayNotHasKey('uuid', $semNome);
    }
}
