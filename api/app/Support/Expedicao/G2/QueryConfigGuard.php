<?php

namespace App\Support\Expedicao\G2;

/**
 * Guarda estática do query_config de relatórios/exports G2.
 *
 * Além do escopo obrigatório de company aplicado pelo ReportQueryConverter,
 * recusa explicitamente um query_config que tente fixar/forçar outra company
 * (company_uuid/company/organization_id/tenant_id) com valor diferente da
 * company autenticada. É lógica pura, testável sem banco.
 */
class QueryConfigGuard
{
    private const COMPANY_KEYS = '^(company_uuid|company_id|company|organization_id|organization|tenant_id|tenant)$';

    public static function mencionaOutraEmpresa(array $queryConfig, string $companyUuid): bool
    {
        return self::varrer($queryConfig, $companyUuid);
    }

    private static function varrer(mixed $valor, string $companyUuid): bool
    {
        if (!is_array($valor)) {
            return false;
        }

        // Chave direta (ex.: {"company_uuid": "<uuid-de-B>"}).
        foreach ($valor as $chave => $item) {
            if (is_string($chave) && preg_match('/' . self::COMPANY_KEYS . '/i', $chave) === 1) {
                if (is_string($item) || is_int($item)) {
                    $texto = trim((string) $item);
                    if ($texto !== '' && $texto !== $companyUuid) {
                        return true;
                    }
                }
            }
        }

        // Condição estruturada (ex.: {"field": "company_uuid", "value": "<uuid-de-B>"}).
        $campoEmpresa = false;
        foreach (['field', 'column', 'name', 'key'] as $campo) {
            if (isset($valor[$campo]) && is_string($valor[$campo])
                && preg_match('/' . self::COMPANY_KEYS . '/i', trim($valor[$campo])) === 1) {
                $campoEmpresa = true;
                break;
            }
        }

        if ($campoEmpresa) {
            foreach (['value', 'values', 'val', 'right', 'operand'] as $chaveValor) {
                if (!array_key_exists($chaveValor, $valor)) {
                    continue;
                }
                $candidato = $valor[$chaveValor];
                if (is_string($candidato) || is_int($candidato)) {
                    $texto = trim((string) $candidato);
                    if ($texto !== '' && $texto !== $companyUuid) {
                        return true;
                    }
                }
                if (is_array($candidato)) {
                    foreach ($candidato as $entrada) {
                        if ((is_string($entrada) || is_int($entrada))
                            && trim((string) $entrada) !== ''
                            && trim((string) $entrada) !== $companyUuid) {
                            return true;
                        }
                    }
                }
            }
        }

        foreach ($valor as $item) {
            if (is_array($item) && self::varrer($item, $companyUuid)) {
                return true;
            }
        }

        return false;
    }
}
