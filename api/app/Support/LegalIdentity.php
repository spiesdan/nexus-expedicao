<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// L1 fail-closed: instancia real sem controlador/DPO/politicas reais nao sobe
// nem serve placeholders; placeholders so sao aceitos em staging sintetico
// (EXPEDICAO_SYNTHETIC_STAGING=true).

namespace App\Support;

use RuntimeException;

final class LegalIdentity
{
    /** Marcadores textuais de placeholder (case-insensitive). */
    private const PLACEHOLDER_MARKERS = [
        'exemplo',
        'substituir',
        'placeholder',
        'troque',
        'defina',
        'configure',
        'preencha',
    ];

    public static function syntheticStaging(): bool
    {
        return (bool) config('expedicao.synthetic_staging', false);
    }

    /**
     * @return array{controller_name:string,dpo_contact:string,privacy_url:string,terms_url:string}
     */
    public static function data(): array
    {
        $legal = (array) config('expedicao.legal', []);

        return [
            'controller_name' => trim((string) ($legal['controller_name'] ?? '')),
            'dpo_contact'     => trim((string) ($legal['dpo_contact'] ?? '')),
            'privacy_url'     => trim((string) ($legal['privacy_url'] ?? '')),
            'terms_url'       => trim((string) ($legal['terms_url'] ?? '')),
        ];
    }

    public static function looksLikePlaceholder(string $value): bool
    {
        $value = trim($value);
        if ($value === '') {
            return true;
        }
        if (str_starts_with($value, '[') || str_contains($value, '...')) {
            return true;
        }
        $lower = mb_strtolower($value);
        foreach (self::PLACEHOLDER_MARKERS as $marker) {
            if (str_contains($lower, $marker)) {
                return true;
            }
        }

        return false;
    }

    public static function isRealUrl(string $value): bool
    {
        if (self::looksLikePlaceholder($value)) {
            return false;
        }
        if (filter_var($value, FILTER_VALIDATE_URL) === false) {
            return false;
        }
        $scheme = strtolower((string) parse_url($value, PHP_URL_SCHEME));

        return in_array($scheme, ['http', 'https'], true);
    }

    public static function isRealDpoContact(string $value): bool
    {
        if (self::looksLikePlaceholder($value)) {
            return false;
        }

        // E-mail ou URL https/http de canal de privacidade.
        return filter_var($value, FILTER_VALIDATE_EMAIL) !== false || self::isRealUrl($value);
    }

    public static function hasRealIdentity(): bool
    {
        $d = self::data();

        return !self::looksLikePlaceholder($d['controller_name'])
            && self::isRealDpoContact($d['dpo_contact'])
            && self::isRealUrl($d['privacy_url'])
            && self::isRealUrl($d['terms_url']);
    }

    public static function bootAllowed(): bool
    {
        return self::syntheticStaging() || self::hasRealIdentity();
    }

    /**
     * @return array{ok:bool,mode:string,reason:?string}
     */
    public static function status(): array
    {
        if (self::syntheticStaging()) {
            return ['ok' => true, 'mode' => 'synthetic_staging', 'reason' => null];
        }
        if (self::hasRealIdentity()) {
            return ['ok' => true, 'mode' => 'real', 'reason' => null];
        }

        return ['ok' => false, 'mode' => 'real', 'reason' => 'legal_identity_not_configured'];
    }

    public static function assertBootable(): void
    {
        if (!self::bootAllowed()) {
            throw new RuntimeException(
                'L1 fail-closed: instancia real sem LEGAL_CONTROLLER_NAME/LEGAL_DPO_CONTACT/'
                .'LEGAL_PRIVACY_URL/LEGAL_TERMS_URL reais. Configure a identidade legal do '
                .'controlador ou, apenas para staging sintetico, EXPEDICAO_SYNTHETIC_STAGING=true.'
            );
        }
    }
}
