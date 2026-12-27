<?php

namespace Tests\Unit\Support;

use App\Support\LegalIdentity;
use RuntimeException;
use Tests\TestCase;

class LegalIdentityTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['expedicao.synthetic_staging' => false]);
        config(['expedicao.legal' => [
            'controller_name' => '',
            'dpo_contact' => '',
            'privacy_url' => '',
            'terms_url' => '',
        ]]);
    }

    private function realIdentity(): void
    {
        config(['expedicao.legal' => [
            'controller_name' => 'Transportes Horizonte Ltda',
            'dpo_contact' => 'dpo@horizonte.example',
            'privacy_url' => 'https://horizonte.example/privacidade',
            'terms_url' => 'https://horizonte.example/termos',
        ]]);
    }

    public function test_real_mode_without_identity_blocks_boot(): void
    {
        $this->assertFalse(LegalIdentity::bootAllowed());
        $this->assertSame('real', LegalIdentity::status()['mode']);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('L1 fail-closed');
        LegalIdentity::assertBootable();
    }

    public function test_real_mode_with_placeholders_blocks_boot(): void
    {
        config(['expedicao.legal' => [
            'controller_name' => '[controlador de exemplo — staging sintético]',
            'dpo_contact' => '[DPO de exemplo — staging sintético]',
            'privacy_url' => '/legal/privacy',
            'terms_url' => '/legal/terms',
        ]]);

        $this->assertFalse(LegalIdentity::bootAllowed());
    }

    public function test_real_mode_with_real_identity_is_allowed(): void
    {
        $this->realIdentity();

        $this->assertTrue(LegalIdentity::bootAllowed());
        LegalIdentity::assertBootable();
        $this->assertSame(['ok' => true, 'mode' => 'real', 'reason' => null], LegalIdentity::status());
    }

    public function test_real_mode_requires_absolute_http_urls(): void
    {
        $this->realIdentity();
        config(['expedicao.legal.privacy_url' => '/legal/privacy']);
        $this->assertFalse(LegalIdentity::hasRealIdentity());
        config(['expedicao.legal.privacy_url' => 'ftp://horizonte.example/privacidade']);
        $this->assertFalse(LegalIdentity::hasRealIdentity());
        config(['expedicao.legal.privacy_url' => 'https://horizonte.example/privacidade']);
        config(['expedicao.legal.dpo_contact' => 'whatsapp qualquer']);
        $this->assertFalse(LegalIdentity::hasRealIdentity());
    }

    public function test_synthetic_staging_allows_placeholders_only_with_explicit_flag(): void
    {
        config(['expedicao.synthetic_staging' => true]);

        $this->assertTrue(LegalIdentity::bootAllowed());
        LegalIdentity::assertBootable();
        $this->assertSame(['ok' => true, 'mode' => 'synthetic_staging', 'reason' => null], LegalIdentity::status());
    }
}
