<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — tracking público).
// Consulta pública (BFF->zona) por token forte (hash) + prazo + PIN opcional
// (comprovante de curta duração). Toda negação é o MESMO 404 uniforme; sem
// PII/GPS/ids internos; allowlist fechada; auditoria resumida sem segredos.

namespace App\Support\Expedicao\P4208;

use App\Models\Expedicao\P4208\LinkRastreio;
use App\Support\Expedicao\P4209\CatalogoConfiguracoes;
use App\Support\Expedicao\P4209\ConfiguracoesOrganizacao;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

final class RastreioPublico
{
    private const NUMERO_RE = '/^[A-Za-z0-9._-]{4,80}$/';

    private function __construct(private readonly ConfiguracoesOrganizacao $configuracoes)
    {
    }

    public static function criar(): self
    {
        return new self(new ConfiguracoesOrganizacao(new CatalogoConfiguracoes()));
    }

    /**
     * @param array<mixed> $corpo
     *
     * @return array<string, mixed>
     */
    public function consultar(array $corpo): array
    {
        $dados = $this->validarCorpo($corpo, ['numero', 'token', 'pin', 'comprovante_pin', 'ip_hmac', 'ip_key_id'], ['numero', 'token']);
        $numero = $dados['numero'];
        $token = $dados['token'];
        $pin = $dados['pin'] ?? null;
        $comprovante = $dados['comprovante_pin'] ?? null;
        $ipHmac = $dados['ip_hmac'] ?? null;
        $ipKeyId = $dados['ip_key_id'] ?? null;
        $this->tempoUniforme();

        LimitesRastreio::publico([
            'token'  => $token,
            'numero' => $numero,
            'ip'     => $this->bucketIp($ipHmac, $ipKeyId),
        ]);

        $link = $this->buscarLink($token);
        if (!$link instanceof LinkRastreio || !hash_equals((string) $link->numero, $numero) || !$link->ativo()) {
            RastreioUtil::queimarTempoPin($pin);
            throw $this->naoEncontrado();
        }
        $this->exigirModuloAtivo((string) $link->company_uuid);
        $pedido = $this->pedidoEmRota($link);
        if ($pedido === null) {
            throw $this->naoEncontrado();
        }
        $this->exigirPinSeNecessario($link, $pin, $comprovante);

        $payload = $this->montarPayload($link, $pedido);

        try {
            DB::table('expedicao_p4208_links')->where('id', $link->id)->update([
                'consultas'          => DB::raw('consultas + 1'),
                'ultima_consulta_em' => Carbon::now(),
                'updated_at'         => Carbon::now(),
            ]);
            RastreioAuditoria::registrar((string) $link->company_uuid, 'publico.consultado', 'link', (string) $link->uuid, ['tipo' => 'publico', 'uuid' => null], [
                'exigir_pin' => (bool) $link->exigir_pin,
                'com_provas' => (bool) $link->expor_provas,
            ]);
        } catch (\Throwable) {
            throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
        }

        return $payload;
    }

    /**
     * @param array<mixed> $corpo
     *
     * @return array{comprovante_pin:string, expira_em:string}
     */
    public function verificarPin(array $corpo): array
    {
        // C-03: PIN ausente/malformado não é 422; com token de link que exige
        // PIN cai no mesmo 404 uniforme (não distingue link com PIN).
        $dados = $this->validarCorpo($corpo, ['numero', 'token', 'pin', 'ip_hmac', 'ip_key_id'], ['numero', 'token']);
        $numero = $dados['numero'];
        $token = $dados['token'];
        $pin = $dados['pin'] ?? null;
        $ipHmac = $dados['ip_hmac'] ?? null;
        $ipKeyId = $dados['ip_key_id'] ?? null;
        $this->tempoUniforme();

        LimitesRastreio::publico([
            'token'  => $token,
            'numero' => $numero,
            'ip'     => $this->bucketIp($ipHmac, $ipKeyId),
        ]);

        $link = $this->buscarLink($token);
        if (!$link instanceof LinkRastreio || !hash_equals((string) $link->numero, $numero) || !$link->ativo() || !$link->exigir_pin) {
            RastreioUtil::queimarTempoPin($pin);
            throw $this->naoEncontrado();
        }
        $this->exigirModuloAtivo((string) $link->company_uuid);
        if ($this->pedidoEmRota($link) === null) {
            throw $this->naoEncontrado();
        }

        LimitesRastreio::pinTentativa((string) $link->uuid);
        if (!RastreioUtil::verificarPin($pin, $link->pin_hash)) {
            throw $this->naoEncontrado();
        }

        $ttl = max(60, min(600, (int) config('expedicao_p4208.link.comprovante_pin_ttl_s', 600)));
        $comprovante = RastreioUtil::tokenForte();
        try {
            \App\Support\Expedicao\Sso\CacheCompartilhado::exigirDisponivel();
            $ok = Cache::put('expedicao:p4208:pinprov:'.RastreioUtil::hashToken($comprovante), (string) $link->uuid, $ttl);
            if (!$ok) {
                throw new \RuntimeException('cache');
            }
        } catch (\Throwable) {
            throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
        }

        return [
            'comprovante_pin' => $comprovante,
            'expira_em'       => Carbon::now()->addSeconds($ttl)->toIso8601String(),
        ];
    }

    /**
     * @param array<mixed> $corpo
     * @param array<int, string> $permitidas
     * @param array<int, string> $obrigatorias
     *
     * @return array<string, mixed>
     */
    private function validarCorpo(array $corpo, array $permitidas, array $obrigatorias): array
    {
        if ($corpo === [] || array_is_list($corpo)) {
            throw new RastreioErro('Payload inválido.', 422, 'payload_invalido');
        }
        foreach (array_keys($corpo) as $chave) {
            if (!in_array($chave, $permitidas, true)) {
                throw new RastreioErro('Payload inválido.', 422, 'payload_invalido', [(string) $chave => 'Chave desconhecida.']);
            }
        }
        $erros = [];
        foreach ($obrigatorias as $chave) {
            if (!array_key_exists($chave, $corpo)) {
                $erros[$chave] = 'Campo obrigatório.';
            }
        }
        if (isset($corpo['numero']) && (!is_string($corpo['numero']) || preg_match(self::NUMERO_RE, trim($corpo['numero'])) !== 1)) {
            $erros['numero'] = 'Número inválido.';
        }
        if (isset($corpo['token']) && (!is_string($corpo['token']) || strlen(trim($corpo['token'])) < 8 || strlen(trim($corpo['token'])) > 200 || preg_match('/^[A-Za-z0-9._~-]+$/', trim($corpo['token'])) !== 1)) {
            $erros['token'] = 'Token inválido.';
        }
        // C-03: pin/comprovante_pin malformados não geram 422; são tratados como
        // PIN/comprovante inválido e, em link que exige PIN, respondem 404 uniforme.
        if (array_key_exists('ip_hmac', $corpo) && $corpo['ip_hmac'] !== null && (!is_string($corpo['ip_hmac']) || preg_match('/^[0-9a-f]{32,64}$/i', $corpo['ip_hmac']) !== 1)) {
            $erros['ip_hmac'] = 'HMAC de IP inválido.';
        }
        if (array_key_exists('ip_key_id', $corpo) && $corpo['ip_key_id'] !== null && (!is_string($corpo['ip_key_id']) || preg_match('/^[A-Za-z0-9._-]{1,32}$/', $corpo['ip_key_id']) !== 1)) {
            $erros['ip_key_id'] = 'Identificador de chave inválido.';
        }
        if ($erros !== []) {
            throw new RastreioErro('Payload inválido.', 422, 'payload_invalido', $erros);
        }
        $saida = [];
        foreach ($permitidas as $chave) {
            if (!array_key_exists($chave, $corpo)) {
                continue;
            }
            $valor = $corpo[$chave];
            if ($valor === null && !in_array($chave, $obrigatorias, true) && $chave !== 'pin' && $chave !== 'comprovante_pin') {
                continue;
            }
            $saida[$chave] = $valor;
        }
        $saida['numero'] = trim((string) ($saida['numero'] ?? ''));
        $saida['token'] = trim((string) ($saida['token'] ?? ''));

        return $saida;
    }

    private function buscarLink(string $token): ?LinkRastreio
    {
        try {
            return LinkRastreio::query()->where('token_hash', RastreioUtil::hashToken($token))->first();
        } catch (\Throwable) {
            throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
        }
    }

    private function exigirModuloAtivo(string $company): void
    {
        try {
            $ativo = $this->configuracoes->flagHabilitada($company, 'p4_2_08_rastreio');
        } catch (\Throwable) {
            throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
        }
        if (!$ativo) {
            throw $this->naoEncontrado();
        }
    }

    private function pedidoEmRota(LinkRastreio $link): ?object
    {
        try {
            $pedido = DB::table('orders')
                ->where('company_uuid', (string) $link->company_uuid)
                ->where('uuid', (string) $link->order_uuid)
                ->whereNull('deleted_at')
                ->first();
        } catch (\Throwable) {
            throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
        }
        if ($pedido === null || !PedidosRastreio::emRota($pedido)) {
            return null;
        }

        return $pedido;
    }

    private function exigirPinSeNecessario(LinkRastreio $link, mixed $pin, mixed $comprovante): void
    {
        if (!$link->exigir_pin) {
            return;
        }
        if (is_string($comprovante) && $comprovante !== '') {
            try {
                \App\Support\Expedicao\Sso\CacheCompartilhado::exigirDisponivel();
                $dono = Cache::get('expedicao:p4208:pinprov:'.RastreioUtil::hashToken($comprovante));
            } catch (\Throwable) {
                throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
            }
            if (is_string($dono) && hash_equals((string) $link->uuid, $dono)) {
                return;
            }
        }
        if ($pin !== null) {
            LimitesRastreio::pinTentativa((string) $link->uuid);
            if (RastreioUtil::verificarPin($pin, $link->pin_hash)) {
                return;
            }
        } else {
            RastreioUtil::queimarTempoPin(null);
        }
        throw $this->naoEncontrado();
    }

    private function bucketIp(mixed $ipHmac, mixed $ipKeyId): string
    {
        if (!is_string($ipHmac) || $ipHmac === '') {
            return '';
        }

        return (is_string($ipKeyId) && $ipKeyId !== '' ? $ipKeyId.':' : '').$ipHmac;
    }

    /**
     * @return array<string, mixed>
     */
    private function montarPayload(LinkRastreio $link, object $pedido): array
    {
        $criado = RastreioUtil::iso($pedido->created_at ?? null);
        $eventos = [];
        if ($criado !== null) {
            $eventos[] = ['descricao' => 'Pedido criado', 'criado_em' => $criado];
        }
        $saida = $pedido->dispatched_at ?? $pedido->started_at ?? null;
        if ($saida !== null && RastreioUtil::iso($saida) !== null) {
            $eventos[] = ['descricao' => 'Saiu para entrega', 'criado_em' => RastreioUtil::iso($saida)];
        }
        $eventos = array_slice($eventos, -50);

        $marca = $this->marca((string) $link->company_uuid);
        $provas = [];

        return [
            'numero'        => (string) $link->numero,
            'status'        => 'em_rota',
            'status_rotulo' => 'Em rota',
            'atualizado_em' => RastreioUtil::iso($pedido->updated_at ?? null),
            'em_rota'       => true,
            'expira_em'     => $link->expira_em?->toIso8601String(),
            'janela'        => null,
            'instrucoes'    => [
                ['codigo' => 'entrega_em_rota', 'texto' => 'Seu pedido está em rota de entrega.'],
            ],
            'eventos'   => $eventos,
            'provas'    => $provas,
            'marca'     => $marca,
        ];
    }

    /** @return array{nome:string, logo_url:?string, cor_primaria:?string, rodape_legal:string} */
    private function marca(string $company): array
    {
        try {
            $empresa = DB::table('companies')->where('uuid', $company)->whereNull('deleted_at')->first();
        } catch (\Throwable) {
            throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
        }
        $options = [];
        if ($empresa !== null && isset($empresa->options)) {
            $dec = is_string($empresa->options) ? json_decode($empresa->options, true) : $empresa->options;
            $options = is_array($dec) ? $dec : [];
        }
        $branding = is_array($options['branding'] ?? null) ? $options['branding'] : [];
        $nome = $branding['nome'] ?? ($empresa->name ?? null);
        $nome = is_string($nome) && trim($nome) !== '' ? mb_substr(trim($nome), 0, 80) : 'Nexus';
        // C-05: logo same-origin/relativa ou host em allowlist explícita; nunca
        // imagem de terceiro arbitrário (vaza IP/Referer do titular = L8).
        $origem = (string) config('expedicao_p4208.origem_publica', '');
        $hostsLogo = (array) config('expedicao_p4208.marca.logo_hosts', []);
        $logo = $branding['logo_url'] ?? null;
        $logo = is_string($logo) && RastreioUtil::logoUrlPermitida($logo, $origem, $hostsLogo) ? trim($logo) : null;
        $cor = $branding['cor_primaria'] ?? null;
        $cor = is_string($cor) && preg_match('/^#[0-9A-Fa-f]{6}$/', $cor) === 1 ? $cor : null;
        $rodape = $branding['rodape_legal'] ?? null;
        if (!is_string($rodape) || trim($rodape) === '') {
            $controlador = trim((string) config('expedicao.legal.controller_name', ''));
            $rodape = $controlador !== '' ? 'Controlador: '.$controlador : 'Expedição Nexus';
        }
        // C-05: rodape_legal é literal sem HTML/markup.
        $rodape = RastreioUtil::textoLiteral($rodape, 300);
        if ($rodape === '') {
            $rodape = 'Expedição Nexus';
        }
        if (stripos($rodape, 'fleetbase') !== false || stripos($nome, 'fleetbase') !== false) {
            $rodape = str_ireplace('fleetbase', 'Nexus', $rodape);
            $nome = str_ireplace('fleetbase', 'Nexus', $nome);
        }

        return ['nome' => $nome, 'logo_url' => $logo, 'cor_primaria' => $cor, 'rodape_legal' => $rodape];
    }

    private function naoEncontrado(): RastreioErro
    {
        return new RastreioErro('Rastreamento não encontrado.', 404, 'nao_encontrado');
    }

    private function tempoUniforme(): void
    {
        // Hash sempre calculado para manter custo semelhante entre existente e
        // inexistente (anti-enumeração); imprevisível não é necessário aqui.
        hash('sha256', random_bytes(16));
    }
}
