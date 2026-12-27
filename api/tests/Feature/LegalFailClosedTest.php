<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * L1 fail-closed (F-Z5): em modo real sem identidade legal valida, /health e
 * toda a oferta de fonte/legal respondem 503 sem servir placeholders; em
 * staging sintetico declarado os placeholders aparecem marcados; com
 * identidade real configurada, /source mostra o controlador real e /legal/*
 * redireciona para as URLs reais.
 */
class LegalFailClosedTest extends TestCase
{
    private array $originalLegal;

    protected function setUp(): void
    {
        parent::setUp();
        $this->originalLegal = (array) config('expedicao.legal', []);
        $this->setRealModeWithEmptyIdentity();
    }

    protected function tearDown(): void
    {
        config([
            'expedicao.synthetic_staging' => true,
            'expedicao.legal' => $this->originalLegal,
        ]);
        parent::tearDown();
    }

    private function setRealModeWithEmptyIdentity(): void
    {
        config([
            'expedicao.synthetic_staging' => false,
            'expedicao.legal' => [
                'controller_name' => '',
                'dpo_contact' => '',
                'privacy_url' => '',
                'terms_url' => '',
            ],
        ]);
    }

    private function setPlaceholders(): void
    {
        config(['expedicao.legal' => [
            'controller_name' => '[controlador de exemplo — staging sintético]',
            'dpo_contact' => '[DPO de exemplo — staging sintético]',
            'privacy_url' => '/legal/privacy',
            'terms_url' => '/legal/terms',
        ]]);
    }

    private function setRealIdentity(): void
    {
        config(['expedicao.legal' => [
            'controller_name' => 'Transportes Horizonte Ltda',
            'dpo_contact' => 'privacidade@horizonte.example',
            'privacy_url' => 'https://horizonte.example/privacidade',
            'terms_url' => 'https://horizonte.example/termos',
        ]]);
    }

    public function test_real_mode_without_identity_returns_503_and_serves_no_placeholder(): void
    {
        $this->get('/health')
            ->assertStatus(503)
            ->assertJsonPath('status', 'unavailable')
            ->assertJsonPath('reason', 'legal_identity_not_configured');

        foreach (['/source', '/licenses', '/source.json', '/source/license', '/source/notice', '/source/third-party', '/legal/privacy', '/legal/terms'] as $path) {
            $response = $this->get($path);
            $response->assertStatus(503);
            $response->assertDontSee('exemplo — staging', false);
        }
    }

    public function test_real_mode_with_placeholder_identity_is_blocked(): void
    {
        $this->setPlaceholders();

        $this->get('/health')->assertStatus(503);
        $this->get('/source')->assertStatus(503)->assertDontSee('controlador de exemplo', false);
        $this->get('/source.json')->assertStatus(503);
        $this->get('/legal/privacy')->assertStatus(503);
    }

    public function test_synthetic_staging_serves_source_with_marked_placeholders(): void
    {
        config(['expedicao.synthetic_staging' => true]);
        $this->setPlaceholders();

        $this->get('/health')->assertOk()->assertJsonPath('status', 'ok');

        $this->get('/source.json')
            ->assertOk()
            ->assertJsonPath('synthetic_staging', true)
            ->assertJsonPath('legal_mode', 'synthetic_staging')
            ->assertJsonPath('controller', '[controlador de exemplo — staging sintético]');

        $this->get('/legal/privacy')->assertOk()->assertSee('exemplo — staging sintético', false);
    }

    public function test_real_mode_with_real_identity_serves_real_controller_and_redirects_legal(): void
    {
        $this->setRealIdentity();

        $this->get('/health')->assertOk()->assertJsonPath('status', 'ok');

        $this->get('/source.json')
            ->assertOk()
            ->assertJsonPath('synthetic_staging', false)
            ->assertJsonPath('legal_mode', 'real')
            ->assertJsonPath('controller', 'Transportes Horizonte Ltda')
            ->assertJsonPath('dpo', 'privacidade@horizonte.example');

        $this->get('/source')->assertOk()->assertSee('Transportes Horizonte Ltda', false);
        $this->get('/legal/privacy')->assertRedirect('https://horizonte.example/privacidade');
        $this->get('/legal/terms')->assertRedirect('https://horizonte.example/termos');
    }
}
