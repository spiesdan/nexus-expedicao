<?php

namespace Tests\Unit\Support\Expedicao\P4209;

use App\Support\Expedicao\P4209\CatalogoConfiguracoes;
use App\Support\Expedicao\P4209\ConfiguracaoInvalida;
use App\Support\Expedicao\P4209\ConfiguracoesOrganizacao;
use App\Support\Expedicao\P4209\RecursoNaoEncontrado;
use Tests\TestCase;

/**
 * P4.2-09: catálogo fechado de settings (allowlist), validação estrita por
 * tipo, recusa de segredos em settings, padrões e flags P7 desligadas por
 * padrão. Sem banco: lógica pura + cache array.
 */
class CatalogoConfiguracoesTest extends TestCase
{
    private const EMPRESA_A = '0a000000-0000-4000-8000-000000000001';

    private function catalogo(): CatalogoConfiguracoes
    {
        return new CatalogoConfiguracoes();
    }

    public function test_catalogo_tem_10_categorias_e_flags_todas_desligadas_por_padrao(): void
    {
        $cat = $this->catalogo();
        $categorias = $cat->categorias();
        $this->assertSame(
            ['mapa', 'notificacoes', 'push', 'routing', 'dispatch', 'orchestrator', 'custom_fields', 'retencao', 'provedores', 'expedicao'],
            array_keys($categorias)
        );

        $flags = $cat->flags();
        $this->assertCount(10, $flags);
        foreach ($flags as $flag => $definicao) {
            $this->assertFalse($definicao['padrao'], "flag {$flag} precisa nascer desligada por padrão");
        }
        $this->assertArrayHasKey('p4_2_09_relatorios_settings', $flags);
        $this->assertSame('p4_2_09_relatorios_settings', config('expedicao_p4209.flag_relatorios'));
    }

    public function test_padroes_das_categorias(): void
    {
        $cat = $this->catalogo();
        $this->assertSame([
            'provedor'         => 'openstreetmap',
            'tiles_url'        => '',
            'geocodificador'   => 'osm',
            'exibir_precisao'  => true,
            'distancia_max_km' => 500,
        ], $cat->padroes('mapa'));

        $ret = $cat->padroes('retencao');
        $this->assertSame(90, $ret['posicao_dias']);
        $this->assertSame(30, $ret['credencial_dias']);
        $this->assertSame(90, $ret['ip_dias']);
        $this->assertSame(7, $ret['idempotencia_dias']);
        $this->assertSame(30, $ret['uploads_dias']);

        foreach (['provedores' => 5, 'orchestrator' => 4, 'custom_fields' => 4, 'expedicao' => 4, 'routing' => 4, 'dispatch' => 4, 'push' => 5, 'notificacoes' => 5] as $categoria => $total) {
            $this->assertCount($total, $cat->padroes($categoria), "campos de {$categoria}");
        }
        foreach ($cat->padroes('provedores') as $valor) {
            $this->assertFalse($valor);
        }
        $this->assertFalse($cat->padroes('orchestrator')['habilitado']);
        $this->assertFalse($cat->padroes('custom_fields')['habilitado']);
        $this->assertFalse($cat->padroes('custom_fields')['pii_permitida']);
    }

    public function test_categoria_desconhecida_e_campo_desconhecido_sao_recusados(): void
    {
        $cat = $this->catalogo();
        try {
            $cat->padroes('inexistente');
            $this->fail('categoria desconhecida deveria falhar');
        } catch (RecursoNaoEncontrado $e) {
            $this->assertSame('categoria_desconhecida', $e->codigo);
        }

        try {
            $cat->validarAtualizacao('mapa', ['campo_fora_do_catalogo' => 1]);
            $this->fail('chave desconhecida deveria falhar');
        } catch (ConfiguracaoInvalida $e) {
            $this->assertArrayHasKey('campo_fora_do_catalogo', $e->erros);
        }
    }

    public function test_chaves_com_cara_de_segredo_sao_recusadas_com_codigo_proprio(): void
    {
        $cat = $this->catalogo();
        foreach (['google_maps_secret', 'api_key', 'token', 'senha_smtp', 'password', 'credencial', 'private_key'] as $chave) {
            try {
                $cat->validarAtualizacao('provedores', [$chave => 'valor-sintetico']);
                $this->fail("chave secreta aceita: {$chave}");
            } catch (ConfiguracaoInvalida $e) {
                $this->assertSame('chave_secreta_proibida', $e->codigo, $chave);
                $this->assertStringNotContainsString('valor-sintetico', json_encode($e->erros));
            }
        }
    }

    public function test_validacao_estrita_por_tipo_e_limites(): void
    {
        $cat = $this->catalogo();

        $invalidos = [
            ['mapa', ['exibir_precisao' => 'sim']],
            ['mapa', ['distancia_max_km' => '300']],
            ['mapa', ['distancia_max_km' => 0]],
            ['mapa', ['distancia_max_km' => 2001]],
            ['mapa', ['provedor' => 'bing']],
            ['mapa', ['tiles_url' => 'javascript:alert(1)']],
            ['mapa', ['tiles_url' => 'ftp://exemplo.test/x']],
            // SEG-02: credencial embutida (userinfo) e segredo na query.
            ['mapa', ['tiles_url' => 'https://usuario:senha@tiles.exemplo.test/x']],
            ['mapa', ['tiles_url' => 'https://usuario@tiles.exemplo.test/x']],
            ['mapa', ['tiles_url' => 'https://tiles.exemplo.test/x?token=abc']],
            ['mapa', ['tiles_url' => 'https://tiles.exemplo.test/x?access_token=abc']],
            ['mapa', ['tiles_url' => 'https://tiles.exemplo.test/x?key=abc']],
            ['mapa', ['tiles_url' => 'https://tiles.exemplo.test/x?api_key=abc']],
            ['mapa', ['tiles_url' => 'https://tiles.exemplo.test/x?apiKey=abc']],
            ['mapa', ['tiles_url' => 'https://tiles.exemplo.test/x?X-Amz-Signature=abc']],
            ['mapa', ['tiles_url' => 'https://tiles.exemplo.test/x?signature=abc']],
            ['mapa', ['tiles_url' => 'https://tiles.exemplo.test/x?secret=abc']],
            ['mapa', ['tiles_url' => 'https://tiles.exemplo.test/x?auth=abc']],
            ['mapa', ['tiles_url' => 'https://tiles.exemplo.test/x?a[token]=abc']],
            ['notificacoes', ['eventos' => 'pedido_publicado']],
            ['notificacoes', ['eventos' => ['evento_inventado']]],
            ['push', ['silencio_inicio' => '24:00']],
            ['push', ['silencio_fim' => '7:00']],
            ['retencao', ['posicao_dias' => 89]],
            ['retencao', ['credencial_dias' => 29]],
            ['retencao', ['idempotencia_dias' => 6]],
            ['expedicao', ['fuso_horario' => 'Marte/Olympus']],
            ['expedicao', ['limite_selecao' => 201]],
            ['custom_fields', ['tipos_permitidos' => ['texto', 'pii']]],
        ];
        foreach ($invalidos as [$categoria, $payload]) {
            try {
                $cat->validarAtualizacao($categoria, $payload);
                $this->fail('payload inválido aceito em '.$categoria.': '.json_encode($payload));
            } catch (ConfiguracaoInvalida $e) {
                $this->assertSame('configuracao_invalida', $e->codigo, json_encode($payload));
            }
        }

        $this->assertSame(
            ['provedor' => 'openfreemap', 'tiles_url' => 'https://mapas.interno.test/tiles', 'distancia_max_km' => 120],
            $cat->validarAtualizacao('mapa', ['provedor' => 'openfreemap', 'tiles_url' => 'https://mapas.interno.test/tiles', 'distancia_max_km' => 120])
        );
        // SEG-02 positivo: URL https limpa (com query comum, sem segredo) passa.
        $this->assertSame(
            ['tiles_url' => 'https://mapas.interno.test/tiles?lang=pt-BR&v=2'],
            $cat->validarAtualizacao('mapa', ['tiles_url' => 'https://mapas.interno.test/tiles?lang=pt-BR&v=2'])
        );
        $this->assertSame(
            ['eventos' => ['pedido_publicado', 'atraso']],
            $cat->validarAtualizacao('notificacoes', ['eventos' => ['pedido_publicado', 'pedido_publicado', 'atraso']])
        );
    }

    public function test_corpo_vazio_lista_ou_nao_objeto_e_recusado(): void
    {
        $cat = $this->catalogo();
        foreach ([[], ['a', 'b']] as $payload) {
            try {
                $cat->validarAtualizacao('mapa', $payload);
                $this->fail('payload vazio/lista deveria falhar');
            } catch (ConfiguracaoInvalida $e) {
                $this->assertSame('payload_invalido', $e->codigo);
            }
        }
    }

    public function test_efetivos_ignoram_override_invalido_e_mesclam_padrao(): void
    {
        $cat = $this->catalogo();
        $valores = $cat->efetivos('mapa', [
            'provedor' => 'google',
            'distancia_max_km' => 99999,
            'campo_fora' => 'x',
        ]);
        $this->assertSame('google', $valores['provedor']);
        $this->assertSame(500, $valores['distancia_max_km']);
        $this->assertArrayNotHasKey('campo_fora', $valores);
    }

    public function test_flags_listam_todas_desligadas_sem_banco_e_provedores_nao_vazam_segredo(): void
    {
        config(['expedicao_p4209.segredos.google_maps' => 'segredo-sintetico-nao-vazar']);
        $servico = new ConfiguracoesOrganizacao($this->catalogo());

        // Cache array semeado com "sem overrides" para não tocar o banco no teste unitário.
        \Illuminate\Support\Facades\Cache::put('expedicao:p4209:tenant:'.self::EMPRESA_A.':flags', [], 300);
        $flags = $servico->flags(self::EMPRESA_A);
        $this->assertCount(10, $flags);
        foreach ($flags as $item) {
            $this->assertFalse($item['habilitada'], $item['flag']);
            $this->assertFalse($item['padrao'], $item['flag']);
        }
        $this->assertFalse($servico->flagHabilitada(self::EMPRESA_A, 'p4_2_09_relatorios_settings'));
        $this->assertFalse($servico->flagHabilitada(self::EMPRESA_A, 'flag_inexistente'));

        \Illuminate\Support\Facades\Cache::put('expedicao:p4209:tenant:'.self::EMPRESA_A.':settings:provedores', [], 300);
        $provedores = $servico->categoria(self::EMPRESA_A, 'provedores');
        $mapa = [];
        foreach ($provedores['provedores'] as $p) {
            $mapa[$p['chave']] = $p;
        }
        $this->assertTrue($mapa['google_maps']['segredo_configurado']);
        $this->assertFalse($mapa['google_maps']['ativo']);
        $this->assertFalse($mapa['fcm']['segredo_configurado']);
        $this->assertStringNotContainsString('segredo-sintetico-nao-vazar', json_encode($provedores));
    }
}
