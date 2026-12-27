<?php

namespace App\Support\Expedicao\G2;

/**
 * Guarda estática do query_config de relatórios/exports G2.
 *
 * Além do escopo obrigatório de company aplicado pelo ReportQueryConverter,
 * recusa explicitamente um query_config que tente fixar/forçar outra company
 * (company_uuid/company/organization_id/tenant_id) com valor diferente da
 * company autenticada, inclusive na forma estruturada real de condição
 * (field.name + value irmão), em grupos aninhados e em expressões de colunas
 * computadas. É lógica pura, testável sem banco.
 */
class QueryConfigGuard
{
    private const COMPANY_KEYS = 'company_uuid|company_id|company|organization_id|organization|tenant_id|tenant';

    /**
     * Joins manuais não são aceitos no export de relatórios (SEG-PR3-01):
     * o ReportQueryConverter upstream só aplica company_uuid no JOIN quando o
     * schema registrado declara a coluna, e o FleetOpsReportSchema atual não
     * declara company_uuid em nenhuma tabela. Enquanto o conversor não escopar
     * joins (ou o schema não declarar a coluna), qualquer `joins` não vazio é
     * recusado antes do validador/conversor.
     */
    public static function possuiJoins(array $queryConfig): bool
    {
        if (!array_key_exists('joins', $queryConfig)) {
            return false;
        }

        $joins = $queryConfig['joins'];

        return $joins !== null && $joins !== [] && $joins !== '';
    }

    public static function mencionaOutraEmpresa(array $queryConfig, string $companyUuid): bool
    {
        return self::varrer($queryConfig, strtolower(trim($companyUuid)), null);
    }

    /**
     * Chave/caminho de coluna de company: "company_uuid", "orders.company_uuid"
     * ou "customer.company_uuid".
     */
    private static function chaveDeEmpresa(mixed $nome): bool
    {
        if (!is_string($nome)) {
            return false;
        }

        $nome = trim($nome);
        if ($nome === '') {
            return false;
        }

        return preg_match('/^(?:[A-Za-z0-9_]+\.)*(' . self::COMPANY_KEYS . ')$/i', $nome) === 1;
    }

    private static function valorDeOutraEmpresa(mixed $candidato, string $company): bool
    {
        if (is_string($candidato) || is_int($candidato)) {
            $texto = trim((string) $candidato);
            if ($texto === '') {
                return false;
            }
            // Operador "in"/"not_in" aceita string separada por vírgula.
            if (str_contains($texto, ',')) {
                foreach (explode(',', $texto) as $parte) {
                    $parte = trim($parte);
                    if ($parte !== '' && strtolower($parte) !== $company) {
                        return true;
                    }
                }

                return false;
            }

            return strtolower($texto) !== $company;
        }

        if (is_array($candidato)) {
            foreach ($candidato as $entrada) {
                if (self::valorDeOutraEmpresa($entrada, $company)) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Valores comparados numa condição (forma real: value irmão de field.name;
     * operadores de lista/intervalo usam values/from/to).
     */
    private static function valoresDaCondicao(array $valor): array
    {
        $valores = [];
        foreach (['value', 'values', 'val', 'right', 'operand', 'from', 'to'] as $chave) {
            if (array_key_exists($chave, $valor)) {
                $valores[] = $valor[$chave];
            }
        }

        return $valores;
    }

    private static function pareceCampoDeEmpresa(mixed $campo): bool
    {
        if (is_string($campo)) {
            return self::chaveDeEmpresa($campo);
        }

        if (is_array($campo)) {
            foreach (['name', 'column', 'key'] as $chave) {
                if (isset($campo[$chave]) && self::chaveDeEmpresa($campo[$chave])) {
                    return true;
                }
            }
        }

        return false;
    }

    private static function varrer(mixed $valor, string $company, ?string $chavePai = null): bool
    {
        if (is_string($valor)) {
            if (in_array($chavePai, ['expression', 'formula', 'raw_expression', 'sql'], true)) {
                return self::expressaoMencionaOutraEmpresa($valor, $company);
            }

            return false;
        }

        if (!is_array($valor)) {
            return false;
        }

        // Chave direta de company com valor escalar/lista (ex.: {"company_uuid": "<uuid-de-B>"}).
        foreach ($valor as $chave => $item) {
            if (is_string($chave) && self::chaveDeEmpresa($chave)
                && self::valorDeOutraEmpresa($item, $company)) {
                return true;
            }
        }

        // Condição estruturada real: {"field":{"name":"company_uuid","table":"orders"},
        // "operator":{"value":"="},"value":"<uuid-de-B>"}. Também cobre a forma
        // legada plana ({"field":"company_uuid","value":"<uuid-de-B>"}).
        foreach (['field', 'column', 'name', 'key'] as $campo) {
            if (!array_key_exists($campo, $valor)) {
                continue;
            }
            $alvo = $valor[$campo];
            $ehCampoEmpresa = in_array($campo, ['field', 'column'], true)
                ? self::pareceCampoDeEmpresa($alvo)
                : self::chaveDeEmpresa($alvo);
            if (!$ehCampoEmpresa) {
                continue;
            }
            foreach (self::valoresDaCondicao($valor) as $candidato) {
                if (self::valorDeOutraEmpresa($candidato, $company)) {
                    return true;
                }
            }
        }

        foreach ($valor as $chave => $item) {
            if (is_array($item) || is_string($item)) {
                if (self::varrer($item, $company, is_string($chave) ? $chave : null)) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Procura literais de outra company em expressões de colunas computadas
     * (ex.: IF(company_uuid = 'uuid-de-B', 1, 0) ou company_uuid IN (...)).
     */
    private static function expressaoMencionaOutraEmpresa(string $expressao, string $company): bool
    {
        if (preg_match('/\b(?:' . self::COMPANY_KEYS . ')\b/i', $expressao) !== 1) {
            return false;
        }

        $uuid  = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
        $campo = '(?:[A-Za-z0-9_]+\.)*(?:' . self::COMPANY_KEYS . ')';
        $op    = '(?:=|!=|<>|<=>|LIKE|NOT\s+LIKE|IN|NOT\s+IN)';
        $alvo  = '\([^)]*\)|\'[^\']*\'|"[^"]*"|' . $uuid;
        $padrao = '/(?<![A-Za-z0-9_])' . $campo . '\s*' . $op . '\s*(' . $alvo . ')/i';

        if (preg_match_all($padrao, $expressao, $achados) === 0) {
            return false;
        }

        foreach ($achados[1] as $trecho) {
            $literais = [];
            if (preg_match_all('/' . $uuid . '/i', $trecho, $m) > 0) {
                $literais = array_merge($literais, $m[0]);
            }
            if (preg_match_all('/\'([^\']*)\'|"([^"]*)"/', $trecho, $m2, PREG_SET_ORDER) > 0) {
                foreach ($m2 as $hit) {
                    $texto = trim(($hit[1] ?? '') !== '' ? $hit[1] : ($hit[2] ?? ''));
                    if ($texto !== '') {
                        $literais[] = $texto;
                    }
                }
            }
            foreach ($literais as $literal) {
                if (strtolower(trim($literal)) !== $company) {
                    return true;
                }
            }
        }

        return false;
    }
}
