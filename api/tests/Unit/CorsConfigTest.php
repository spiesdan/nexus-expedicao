<?php

namespace Tests\Unit;

use Tests\TestCase;

/**
 * C-10/F-Z6c: CORS fechado por padrão (sem origem = sem CORS) e só abre para
 * as origens explícitas do BFF (EXPEDICAO_BFF_ORIGINS); console localhost:4200
 * e wildcards deixam de existir.
 */
class CorsConfigTest extends TestCase
{
    private function loadCorsWith(?string $origins): array
    {
        $previousEnv = [$_ENV['EXPEDICAO_BFF_ORIGINS'] ?? null, $_SERVER['EXPEDICAO_BFF_ORIGINS'] ?? null, getenv('EXPEDICAO_BFF_ORIGINS')];
        if ($origins === null) {
            unset($_ENV['EXPEDICAO_BFF_ORIGINS'], $_SERVER['EXPEDICAO_BFF_ORIGINS']);
            putenv('EXPEDICAO_BFF_ORIGINS');
        } else {
            $_ENV['EXPEDICAO_BFF_ORIGINS'] = $origins;
            $_SERVER['EXPEDICAO_BFF_ORIGINS'] = $origins;
            putenv('EXPEDICAO_BFF_ORIGINS='.$origins);
        }

        try {
            return require base_path('config/cors.php');
        } finally {
            if ($previousEnv[0] === null) {
                unset($_ENV['EXPEDICAO_BFF_ORIGINS']);
            } else {
                $_ENV['EXPEDICAO_BFF_ORIGINS'] = $previousEnv[0];
            }
            if ($previousEnv[1] === null) {
                unset($_SERVER['EXPEDICAO_BFF_ORIGINS']);
            } else {
                $_SERVER['EXPEDICAO_BFF_ORIGINS'] = $previousEnv[1];
            }
            if ($previousEnv[2] === false) {
                putenv('EXPEDICAO_BFF_ORIGINS');
            } else {
                putenv('EXPEDICAO_BFF_ORIGINS='.$previousEnv[2]);
            }
        }
    }

    public function test_default_config_allows_no_cross_origin_and_no_wildcards(): void
    {
        $config = $this->loadCorsWith(null);

        $this->assertSame([], $config['allowed_origins']);
        $this->assertSame([], $config['allowed_origins_patterns']);
        $this->assertFalse($config['supports_credentials']);
        $this->assertNotContains('*', $config['allowed_methods']);
        $this->assertNotContains('*', $config['allowed_headers']);
        $this->assertNotContains('*', $config['paths']);
        $this->assertNotContains('http://localhost:4200', $config['allowed_origins']);
    }

    public function test_only_explicit_bff_origins_are_allowed_with_credentials(): void
    {
        $config = $this->loadCorsWith('https://bff.expedicao.example, https://bff2.expedicao.example/');

        $this->assertSame(['https://bff.expedicao.example', 'https://bff2.expedicao.example'], $config['allowed_origins']);
        $this->assertTrue($config['supports_credentials']);
        $this->assertNotContains('http://localhost:4200', $config['allowed_origins']);
    }

    public function test_wildcard_origin_is_filtered_out(): void
    {
        $config = $this->loadCorsWith('*');

        $this->assertSame([], $config['allowed_origins']);
        $this->assertFalse($config['supports_credentials']);
    }

    public function test_booted_app_exposes_the_safe_defaults(): void
    {
        $this->assertSame([], config('cors.allowed_origins'));
        $this->assertFalse(config('cors.supports_credentials'));
        $this->assertNotContains('*', config('cors.allowed_methods'));
    }
}
