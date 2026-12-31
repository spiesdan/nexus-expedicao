<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — settings/flags).
// Settings e flags por organização (company_uuid SEMPRE vindo da sessão
// autenticada), com cache por tenant, auditoria append-only e invalidação
// seletiva por organização/categoria/flag.

namespace App\Support\Expedicao\P4209;

use App\Models\Expedicao\P4209\AuditoriaConfiguracao;
use App\Models\Expedicao\P4209\ConfiguracaoOrganizacao;
use App\Models\Expedicao\P4209\FlagOrganizacao;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class ConfiguracoesOrganizacao
{
    public function __construct(private readonly CatalogoConfiguracoes $catalogo)
    {
    }

    /** @return array<string, mixed> */
    public function listar(string $company): array
    {
        $categorias = [];
        foreach ($this->catalogo->categorias() as $categoria => $definicao) {
            $categorias[$categoria] = $this->montarCategoria($company, $categoria, $definicao['rotulo'] ?? $categoria);
        }

        return [
            'versao'     => (string) config('expedicao_p4209.versao_contrato', 'p4209-v1'),
            'categorias' => $categorias,
        ];
    }

    /** @return array<string, mixed> */
    public function categoria(string $company, string $categoria): array
    {
        $definicao = $this->catalogo->categorias()[$categoria] ?? null;
        if (!$definicao) {
            throw new RecursoNaoEncontrado('Categoria de configuração desconhecida.', 'categoria_desconhecida');
        }

        return $this->montarCategoria($company, $categoria, (string) ($definicao['rotulo'] ?? $categoria));
    }

    /**
     * Atualiza parcialmente uma categoria (allowlist estrita). Só grava o que
     * mudou; cada alteração gera auditoria antes/depois. Valor igual ao padrão
     * remove o override.
     *
     * @param array<mixed>                          $entrada
     * @param array{tipo:string, uuid:?string}      $ator
     *
     * @return array<string, mixed>
     */
    public function atualizarCategoria(string $company, string $categoria, array $entrada, array $ator): array
    {
        $validados = $this->catalogo->validarAtualizacao($categoria, $entrada);
        $padroes   = $this->catalogo->padroes($categoria);

        $alteracoes = DB::transaction(function () use ($company, $categoria, $validados, $padroes, $ator) {
            /** @var \Illuminate\Support\Collection<string, ConfiguracaoOrganizacao> $existentes */
            $existentes = ConfiguracaoOrganizacao::query()
                ->where('company_uuid', $company)
                ->where('categoria', $categoria)
                ->lockForUpdate()
                ->get()
                ->keyBy('chave');

            $overrides = $existentes->map(fn (ConfiguracaoOrganizacao $m) => $m->valor)->all();
            $antes     = $this->catalogo->efetivos($categoria, $overrides);
            $mudancas  = [];
            $antesAud  = [];
            $depoisAud = [];

            foreach ($validados as $chave => $novo) {
                $antigo = $antes[$chave] ?? null;
                if ($antigo === $novo) {
                    continue;
                }
                $mudancas[$chave] = ['antes' => $antigo, 'depois' => $novo];
                $antesAud[$chave] = $antigo;
                $depoisAud[$chave] = $novo;

                $registro = $existentes->get($chave);
                if ($novo === ($padroes[$chave] ?? null)) {
                    $registro?->delete();

                    continue;
                }

                ConfiguracaoOrganizacao::query()->updateOrCreate(
                    ['company_uuid' => $company, 'categoria' => $categoria, 'chave' => $chave],
                    ['valor' => $novo, 'atualizado_por_uuid' => $ator['uuid'] ?? null]
                );
            }

            if ($mudancas !== []) {
                AuditoriaConfiguracao::query()->create([
                    'company_uuid' => $company,
                    'ator_tipo'    => (string) ($ator['tipo'] ?? 'api_key'),
                    'ator_uuid'    => $ator['uuid'] ?? null,
                    'acao'         => 'configuracao.atualizada',
                    'recurso'      => $categoria,
                    'antes'        => $antesAud,
                    'depois'       => $depoisAud,
                ]);
            }

            return $mudancas;
        });

        if ($alteracoes !== []) {
            Cache::forget($this->chaveCache($company, 'settings:'.$categoria));
        }

        $atual = $this->montarCategoria($company, $categoria, (string) ($this->catalogo->categorias()[$categoria]['rotulo'] ?? $categoria));
        $atual['alteracoes'] = $alteracoes;

        return $atual;
    }

    /** @return array<int, array<string, mixed>> */
    public function flags(string $company): array
    {
        $persistidas = $this->overridesFlags($company);
        $itens = [];
        foreach ($this->catalogo->flags() as $flag => $definicao) {
            $padrao   = (bool) ($definicao['padrao'] ?? false);
            $registro = $persistidas[$flag] ?? null;
            $itens[]  = [
                'flag'          => $flag,
                'rotulo'        => (string) ($definicao['rotulo'] ?? $flag),
                'habilitada'    => $registro ? (bool) $registro['habilitada'] : $padrao,
                'padrao'        => $padrao,
                'atualizada_em' => $registro['atualizada_em'] ?? null,
            ];
        }

        return $itens;
    }

    /** @return array<string, mixed> */
    public function atualizarFlag(string $company, string $flag, bool $habilitada, array $ator): array
    {
        $definicao = $this->catalogo->flags()[$flag] ?? null;
        if (!$definicao) {
            throw new RecursoNaoEncontrado('Flag desconhecida no catálogo.', 'flag_desconhecida');
        }
        $padrao = (bool) ($definicao['padrao'] ?? false);

        $alterada = DB::transaction(function () use ($company, $flag, $habilitada, $padrao, $ator) {
            /** @var FlagOrganizacao|null $registro */
            $registro = FlagOrganizacao::query()
                ->where('company_uuid', $company)
                ->where('flag', $flag)
                ->lockForUpdate()
                ->first();

            $antes = $registro ? (bool) $registro->habilitada : $padrao;
            if ($antes === $habilitada) {
                return false;
            }

            if ($habilitada === $padrao) {
                $registro?->delete();
            } else {
                FlagOrganizacao::query()->updateOrCreate(
                    ['company_uuid' => $company, 'flag' => $flag],
                    ['habilitada' => $habilitada, 'atualizado_por_uuid' => $ator['uuid'] ?? null]
                );
            }

            AuditoriaConfiguracao::query()->create([
                'company_uuid' => $company,
                'ator_tipo'    => (string) ($ator['tipo'] ?? 'api_key'),
                'ator_uuid'    => $ator['uuid'] ?? null,
                'acao'         => 'flag.atualizada',
                'recurso'      => $flag,
                'antes'        => ['habilitada' => $antes],
                'depois'       => ['habilitada' => $habilitada],
            ]);

            return true;
        });

        if ($alterada) {
            Cache::forget($this->chaveCache($company, 'flags'));
        }

        $registro = null;
        foreach ($this->flags($company) as $item) {
            if ($item['flag'] === $flag) {
                $registro = $item;
                break;
            }
        }

        $registro['alterada'] = $alterada;

        return $registro;
    }

    public function flagHabilitada(string $company, string $flag): bool
    {
        $definicao = $this->catalogo->flags()[$flag] ?? null;
        if (!$definicao) {
            return false;
        }
        $persistidas = $this->overridesFlags($company);
        if (isset($persistidas[$flag])) {
            return (bool) $persistidas[$flag]['habilitada'];
        }

        return (bool) ($definicao['padrao'] ?? false);
    }

    /** @return array{itens: array<int, array<string, mixed>>, total: int} */
    public function auditoria(string $company, int $limite = 50): array
    {
        $max = (int) config('expedicao_p4209.auditoria_limite_max', 200);
        $limite = max(1, min($max, $limite));

        $query = AuditoriaConfiguracao::query()
            ->where('company_uuid', $company)
            ->orderByDesc('id');

        $total = (clone $query)->count();
        $itens = $query->limit($limite)->get()->map(fn (AuditoriaConfiguracao $a) => [
            'id'         => $a->uuid,
            'acao'       => $a->acao,
            'recurso'    => $a->recurso,
            'ator_tipo'  => $a->ator_tipo,
            'ator_uuid'  => $a->ator_uuid,
            'antes'      => $a->antes,
            'depois'     => $a->depois,
            'criado_em'  => $a->criado_em?->toIso8601String(),
        ])->all();

        return ['itens' => $itens, 'total' => $total];
    }

    /** @return array<string, mixed> */
    private function montarCategoria(string $company, string $categoria, string $rotulo): array
    {
        $overrides = $this->overridesCategoria($company, $categoria);
        $valores   = $this->catalogo->efetivos($categoria, $overrides);

        $sobrescritos = [];
        foreach (array_keys($overrides) as $chave) {
            if (array_key_exists($chave, $valores)) {
                $sobrescritos[] = $chave;
            }
        }
        sort($sobrescritos);

        $saida = [
            'categoria'   => $categoria,
            'rotulo'      => $rotulo,
            'valores'     => $valores,
            'sobrescritos' => $sobrescritos,
        ];

        if ($categoria === 'provedores') {
            $saida['provedores'] = $this->provedores($valores);
        }

        return $saida;
    }

    /**
     * Metadados de provedores: apenas se está ativo no settings e se o secret
     * existe no ambiente (booleano). O valor do secret nunca sai daqui.
     *
     * @param array<string, mixed> $valores
     *
     * @return array<int, array<string, mixed>>
     */
    private function provedores(array $valores): array
    {
        $segredos = config('expedicao_p4209.segredos', []);
        $itens = [];
        foreach ($this->catalogo->provedores() as $chave => $definicao) {
            $campo = (string) ($definicao['campo'] ?? '');
            $secret = is_array($segredos) ? (string) ($segredos[$chave] ?? '') : '';
            $itens[] = [
                'chave'              => $chave,
                'rotulo'             => (string) ($definicao['rotulo'] ?? $chave),
                'campo'              => $campo,
                'ativo'              => $campo !== '' ? (bool) ($valores[$campo] ?? false) : false,
                'segredo_configurado' => trim($secret) !== '',
            ];
        }

        return $itens;
    }

    /** @return array<string, mixed> */
    private function overridesCategoria(string $company, string $categoria): array
    {
        $ttl = max(1, (int) config('expedicao_p4209.cache_ttl_s', 300));

        return Cache::remember(
            $this->chaveCache($company, 'settings:'.$categoria),
            now()->addSeconds($ttl),
            function () use ($company, $categoria) {
                return ConfiguracaoOrganizacao::query()
                    ->where('company_uuid', $company)
                    ->where('categoria', $categoria)
                    ->get(['chave', 'valor'])
                    ->mapWithKeys(fn (ConfiguracaoOrganizacao $m) => [(string) $m->chave => $m->valor])
                    ->all();
            }
        );
    }

    /** @return array<string, array{habilitada:bool, atualizada_em:?string}> */
    private function overridesFlags(string $company): array
    {
        $ttl = max(1, (int) config('expedicao_p4209.cache_ttl_s', 300));

        return Cache::remember(
            $this->chaveCache($company, 'flags'),
            now()->addSeconds($ttl),
            function () use ($company) {
                return FlagOrganizacao::query()
                    ->where('company_uuid', $company)
                    ->get(['flag', 'habilitada', 'updated_at'])
                    ->mapWithKeys(fn (FlagOrganizacao $m) => [
                        (string) $m->flag => [
                            'habilitada'    => (bool) $m->habilitada,
                            'atualizada_em' => $m->updated_at?->toIso8601String(),
                        ],
                    ])
                    ->all();
            }
        );
    }

    private function chaveCache(string $company, string $sufixo): string
    {
        return 'expedicao:p4209:tenant:'.$company.':'.$sufixo;
    }
}
