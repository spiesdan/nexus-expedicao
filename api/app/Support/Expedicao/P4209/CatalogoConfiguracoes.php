<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — settings/flags).
// Catálogo fechado + validação estrita dos valores por tipo. Lógica pura
// (sem banco/cache) para ser testável isoladamente e servir de allowlist:
// qualquer chave fora do catálogo ou com cara de segredo é recusada.

namespace App\Support\Expedicao\P4209;

class CatalogoConfiguracoes
{
    private const PADRAO_CHAVE_SECRETA = '/(secret|segredo|senha|password|passwd|token|api[_-]?key|apikey|credencial|private[_-]?key|client[_-]?secret)/i';

    // SEG-02: parâmetro de query de URL (ex.: tiles_url) com cara de segredo.
    // Cobre token/access_token, key/api_key/apikey, signature, secret, auth,
    // senha, credencial etc. sem confundir parâmetros comuns (lang, v, style).
    private const PADRAO_QUERY_SECRETA = '/(secret|segredo|senha|password|passwd|token|api[_-]?key|apikey|credencial|credential|private[_-]?key|signature|(^|[^a-z0-9])(key|auth|authorization|sig)([^a-z0-9]|$))/i';

    /** @return array<string, array{rotulo:string, campos:array<string, array<string,mixed>>}> */
    public function categorias(): array
    {
        $categorias = config('expedicao_p4209.categorias', []);

        return is_array($categorias) ? $categorias : [];
    }

    /** @return array<string, array{rotulo:string, padrao:bool}> */
    public function flags(): array
    {
        $flags = config('expedicao_p4209.flags', []);

        return is_array($flags) ? $flags : [];
    }

    /** @return array<string, array{rotulo:string, campo:string}> */
    public function provedores(): array
    {
        $provedores = config('expedicao_p4209.provedores', []);

        return is_array($provedores) ? $provedores : [];
    }

    public function temCategoria(string $categoria): bool
    {
        return array_key_exists($categoria, $this->categorias());
    }

    /** @return array<string, array<string,mixed>> */
    public function campos(string $categoria): array
    {
        if (!$this->temCategoria($categoria)) {
            throw new RecursoNaoEncontrado('Categoria de configuração desconhecida.', 'categoria_desconhecida');
        }

        $campos = $this->categorias()[$categoria]['campos'] ?? [];

        return is_array($campos) ? $campos : [];
    }

    /**
     * Valores padrão do catálogo para a categoria.
     *
     * @return array<string, mixed>
     */
    public function padroes(string $categoria): array
    {
        $padroes = [];
        foreach ($this->campos($categoria) as $chave => $definicao) {
            $padroes[$chave] = $definicao['padrao'] ?? null;
        }

        return $padroes;
    }

    /**
     * Efetivos = padrões sobrepostos por overrides persistidos. Um override
     * inválido (ex.: catálogo mudou depois da gravação) é ignorado em favor do
     * padrão para nunca devolver valor fora do contrato.
     *
     * @param array<string, mixed> $overrides
     *
     * @return array<string, mixed>
     */
    public function efetivos(string $categoria, array $overrides): array
    {
        $campos = $this->campos($categoria);
        $valores = $this->padroes($categoria);

        foreach ($overrides as $chave => $valor) {
            if (!array_key_exists($chave, $campos)) {
                continue;
            }
            try {
                $valores[$chave] = $this->validarCampo($chave, $valor, $campos[$chave]);
            } catch (ConfiguracaoInvalida) {
                // mantém o padrão
            }
        }

        return $valores;
    }

    /**
     * Valida um corpo de atualização (mapa chave => valor) contra o catálogo.
     * Devolve só os valores validados/normalizados; lança ConfiguracaoInvalida
     * (422) com todos os erros de uma vez.
     *
     * @param array<mixed> $entrada
     *
     * @return array<string, mixed>
     */
    public function validarAtualizacao(string $categoria, array $entrada): array
    {
        $campos = $this->campos($categoria);

        if ($entrada === [] || array_is_list($entrada)) {
            throw new ConfiguracaoInvalida('Envie um objeto JSON com chave e valor.', 'payload_invalido');
        }

        $erros = [];
        $valores = [];
        $temSecreta = false;

        foreach ($entrada as $chave => $valor) {
            $chave = (string) $chave;

            if (!array_key_exists($chave, $campos)) {
                // Só chave FORA do catálogo fechado é classificada como segredo:
                // uma chave legítima do catálogo (ex.: retencao.credencial_dias)
                // nunca é confundida com credencial.
                if (preg_match(self::PADRAO_CHAVE_SECRETA, $chave) === 1) {
                    $temSecreta = true;
                    $erros[$chave] = 'Segredos/credenciais não são aceitos em settings; use variável de ambiente (secret) no provedor.';
                } else {
                    $erros[$chave] = 'Chave desconhecida no catálogo fechado.';
                }
                continue;
            }
            try {
                $valores[$chave] = $this->validarCampo($chave, $valor, $campos[$chave]);
            } catch (ConfiguracaoInvalida $e) {
                $erros[$chave] = $e->getMessage();
            }
        }

        if ($erros !== []) {
            $codigo = $temSecreta ? 'chave_secreta_proibida' : 'configuracao_invalida';

            throw new ConfiguracaoInvalida('Configuração inválida.', $codigo, $erros);
        }

        return $valores;
    }

    /** @param array<string, mixed> $definicao */
    private function validarCampo(string $chave, mixed $valor, array $definicao): mixed
    {
        $tipo = (string) ($definicao['tipo'] ?? '');
        $opcoes = is_array($definicao['opcoes'] ?? null) ? $definicao['opcoes'] : [];

        switch ($tipo) {
            case 'bool':
                if (!is_bool($valor)) {
                    throw new ConfiguracaoInvalida('Deve ser booleano (true/false).');
                }

                return $valor;

            case 'int':
                if (!is_int($valor)) {
                    throw new ConfiguracaoInvalida('Deve ser número inteiro.');
                }
                $min = $definicao['min'] ?? null;
                $max = $definicao['max'] ?? null;
                if (($min !== null && $valor < $min) || ($max !== null && $valor > $max)) {
                    throw new ConfiguracaoInvalida("Fora do intervalo permitido ({$min}..{$max}).");
                }

                return $valor;

            case 'enum':
                if (!is_string($valor) || !in_array($valor, $opcoes, true)) {
                    throw new ConfiguracaoInvalida('Valor fora das opções permitidas: '.implode(', ', $opcoes).'.');
                }

                return $valor;

            case 'lista':
                if (!is_array($valor) || !array_is_list($valor)) {
                    throw new ConfiguracaoInvalida('Deve ser uma lista JSON.');
                }
                $maxItens = (int) ($definicao['max_itens'] ?? count($opcoes));
                if (count($valor) > $maxItens) {
                    throw new ConfiguracaoInvalida("Lista excede o máximo de {$maxItens} itens.");
                }
                $limpa = [];
                foreach ($valor as $item) {
                    if (!is_string($item) || !in_array($item, $opcoes, true)) {
                        throw new ConfiguracaoInvalida('Item fora das opções permitidas: '.implode(', ', $opcoes).'.');
                    }
                    if (!in_array($item, $limpa, true)) {
                        $limpa[] = $item;
                    }
                }

                return $limpa;

            case 'url':
                if (!is_string($valor)) {
                    throw new ConfiguracaoInvalida('Deve ser texto (URL http/https ou vazio).');
                }
                $max = (int) ($definicao['max'] ?? 300);
                if (strlen($valor) > $max) {
                    throw new ConfiguracaoInvalida("URL excede {$max} caracteres.");
                }
                if ($valor !== '') {
                    $partes = parse_url($valor);
                    $esquema = strtolower((string) ($partes['scheme'] ?? ''));
                    if (!is_array($partes) || !filter_var($valor, FILTER_VALIDATE_URL) || !in_array($esquema, ['http', 'https'], true) || empty($partes['host'])) {
                        throw new ConfiguracaoInvalida('URL inválida (use http/https com host).');
                    }
                    // SEG-02: credencial embutida (user:pass@host) nunca é aceita.
                    if (array_key_exists('user', $partes) || array_key_exists('pass', $partes)) {
                        throw new ConfiguracaoInvalida('URL não pode conter usuário/senha embutidos (user:pass@host).');
                    }
                    // SEG-02: query não pode carregar segredo (token, key, signature...).
                    $query = [];
                    parse_str((string) ($partes['query'] ?? ''), $query);
                    if ($this->temChaveSecretaNaQuery($query)) {
                        throw new ConfiguracaoInvalida('URL não pode conter token/chave/assinatura/segredo na query.');
                    }
                }

                return $valor;

            case 'hora':
                if (!is_string($valor) || preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $valor) !== 1) {
                    throw new ConfiguracaoInvalida('Horário inválido (use HH:MM, 00:00..23:59).');
                }

                return $valor;

            case 'fuso':
                if (!is_string($valor) || !in_array($valor, timezone_identifiers_list(), true)) {
                    throw new ConfiguracaoInvalida('Fuso horário IANA inválido.');
                }

                return $valor;
        }

        throw new ConfiguracaoInvalida('Tipo de campo não suportado no catálogo.');
    }

    /**
     * Procura, em qualquer profundidade, nome de parâmetro de query com cara
     * de segredo (inclui notação aninhada a[token]=...).
     *
     * @param array<mixed> $query
     */
    private function temChaveSecretaNaQuery(array $query): bool
    {
        foreach ($query as $chave => $valor) {
            if (is_string($chave) && preg_match(self::PADRAO_QUERY_SECRETA, $chave) === 1) {
                return true;
            }
            if (is_array($valor) && $this->temChaveSecretaNaQuery($valor)) {
                return true;
            }
        }

        return false;
    }
}
