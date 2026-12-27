<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// P5/G2 — fonte viva de contagens/checksums por company (A/B/SUSPENSA) na zona
// AGPL, lida do MySQL e do storage privado no momento da chamada. Devolve
// somente contagens, booleanos e hashes SHA-256; nenhum valor de PII/segredo.
// Exige staging sintetico declarado e fixtures G2 (G2_CONTAGENS_FIXTURES).

namespace App\Support;

use Illuminate\Support\Facades\DB;
use RuntimeException;

final class G2Contagens
{
    public const EMPRESAS = ['A', 'B', 'SUSPENSA'];

    /** Mesmas tabelas do manifesto do seed (expedicao:seed-g2). */
    private const TABELAS_EMPRESA = [
        'companies'              => ['col' => 'uuid', 'order' => 'uuid'],
        'users'                  => ['col' => 'company_uuid', 'order' => 'uuid'],
        'company_users'          => ['col' => 'company_uuid', 'order' => 'uuid'],
        'drivers'                => ['col' => 'company_uuid', 'order' => 'uuid'],
        'contacts'               => ['col' => 'company_uuid', 'order' => 'uuid'],
        'vehicles'               => ['col' => 'company_uuid', 'order' => 'uuid'],
        'orders'                 => ['col' => 'company_uuid', 'order' => 'uuid'],
        'manifests'              => ['col' => 'company_uuid', 'order' => 'uuid'],
        'proofs'                 => ['col' => 'company_uuid', 'order' => 'uuid'],
        'files'                  => ['col' => 'company_uuid', 'order' => 'uuid'],
        'positions'              => ['col' => 'company_uuid', 'order' => 'uuid'],
        'issues'                 => ['col' => 'company_uuid', 'order' => 'uuid'],
        'fuel_reports'           => ['col' => 'company_uuid', 'order' => 'uuid'],
        'inspection_forms'       => ['col' => 'company_uuid', 'order' => 'uuid'],
        'inspection_submissions' => ['col' => 'company_uuid', 'order' => 'uuid'],
        'chat_channels'          => ['col' => 'company_uuid', 'order' => 'uuid'],
        'chat_participants'      => ['col' => 'company_uuid', 'order' => 'uuid'],
        'chat_messages'          => ['col' => 'company_uuid', 'order' => 'uuid'],
        'webhook_endpoints'      => ['col' => 'company_uuid', 'order' => 'uuid'],
        'tracking_numbers'       => ['col' => 'company_uuid', 'order' => 'uuid'],
    ];

    /** Tabelas de auditoria/inbox que tambem entram no snapshot vivo. */
    private const TABELAS_AUDITORIA = [
        'admin_audit_logs',
        'report_audit_logs',
        'api_request_logs',
        'webhook_request_logs',
        'manifest_events',
    ];

    private const GEOMETRIA = [
        'drivers'      => 'location',
        'issues'       => 'location',
        'fuel_reports' => 'location',
        'positions'    => 'coordinates',
    ];

    /** @var array<string, list<string>>|null */
    private ?array $colunasPorTabela = null;

    /** @var array<string, bool>|null */
    private ?array $tabelasExistentes = null;

    /**
     * @return array<string, mixed>
     */
    public function snapshot(): array
    {
        if (!LegalIdentity::syntheticStaging()) {
            throw new RuntimeException('P5/G2 fail-closed: contagens so em staging sintetico declarado.');
        }
        $path = G2Config::fixturesPath();
        $raw = file_get_contents($path);
        if ($raw === false) {
            throw new RuntimeException('P5/G2 fail-closed: fixtures G2 ilegivel.');
        }
        try {
            $fx = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new RuntimeException('P5/G2 fail-closed: fixtures G2 invalida.');
        }
        if (!is_array($fx)) {
            throw new RuntimeException('P5/G2 fail-closed: fixtures G2 invalida.');
        }
        $porRef = $this->validarFixtures($fx);

        $companies = [];
        foreach (self::EMPRESAS as $ref) {
            $companies[$ref] = $this->bucket($ref, $porRef[$ref], $fx['data_utc'] ?? null);
        }

        return [
            'schema'                            => 'g2-contagens-v1',
            'origem'                            => 'expedicao:contagens-g2 (zona AGPL, staging sintetico)',
            'fixtures_versao'                   => $fx['versao'] ?? null,
            'fixtures_data_utc'                 => $fx['data_utc'] ?? null,
            'fixtures_sha256'                   => hash('sha256', $raw),
            'synthetic_staging'                 => true,
            'manifesto_contagens_obrigatorio'   => $fx['manifesto_contagens']['obrigatorio_por_caso'] ?? [],
            'companies'                         => $companies,
        ];
    }

    /**
     * @return array<string, array{company_uuid:string, slug:string, estado:string}>
     */
    private function validarFixtures(array $fx): array
    {
        $porRef = [];
        foreach (($fx['companies'] ?? []) as $c) {
            $ref = (string) ($c['ref'] ?? '');
            if (!in_array($ref, self::EMPRESAS, true) || isset($porRef[$ref])) {
                continue;
            }
            $uuid = (string) ($c['company_uuid'] ?? '');
            $slug = (string) ($c['slug'] ?? '');
            if (!preg_match('/^[0-9a-f-]{36}$/', $uuid) || !str_starts_with($slug, 'org-sintetica-')) {
                continue;
            }
            $porRef[$ref] = [
                'company_uuid' => $uuid,
                'slug'         => $slug,
                'estado'       => (string) ($c['estado'] ?? ''),
            ];
        }
        foreach (self::EMPRESAS as $ref) {
            if (!isset($porRef[$ref])) {
                throw new RuntimeException("P5/G2 fail-closed: company {$ref} ausente nas fixtures.");
            }
        }
        $texto = (string) json_encode($fx, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (!str_contains((string) ($fx['aviso'] ?? ''), 'SINTÉTICAS') || !str_contains($texto, 'SYNTH-')) {
            throw new RuntimeException('P5/G2 fail-closed: fixtures fora do contrato sintetico.');
        }

        return $porRef;
    }

    /**
     * @return array<string, mixed>
     */
    private function bucket(string $ref, array $company, ?string $referenciaUtc): array
    {
        $uuid = $company['company_uuid'];
        $contagens = [];
        $checksums = [];
        $timestamps = [];

        foreach (self::TABELAS_EMPRESA as $tabela => $def) {
            $rows = $this->linhas($tabela, $def['col'], $uuid, $def['order']);
            $this->acumular($tabela, $rows, $contagens, $checksums, $timestamps);
        }

        foreach (self::TABELAS_AUDITORIA as $tabela) {
            if (!$this->existeTabela($tabela) || !in_array('company_uuid', $this->colunas($tabela), true)) {
                continue;
            }
            $ordem = in_array('id', $this->colunas($tabela), true) ? 'id' : 'uuid';
            $rows = $this->linhas($tabela, 'company_uuid', $uuid, $ordem);
            $this->acumular($tabela, $rows, $contagens, $checksums, $timestamps);
        }

        // Notificações (company via notifiable_id/notifiable_type).
        $notificacoes = $this->linhas(
            'notifications',
            'notifiable_id',
            $uuid,
            'id',
            ['notifiable_type' => 'Fleetbase\\Models\\Company']
        );
        $this->acumular('notifications', $notificacoes, $contagens, $checksums, $timestamps);

        // Storage privado por company (hash dos arquivos vivos no disco local).
        $arquivos = DB::table('files')->where('company_uuid', $uuid)->orderBy('path')->get();
        $storageRoot = storage_path('app');
        $hashes = [];
        $bucket = [];
        foreach ($arquivos as $arq) {
            $rel = (string) $arq->path;
            $abs = $storageRoot.'/'.ltrim($rel, '/');
            $sha = is_file($abs) ? hash_file('sha256', $abs) : 'AUSENTE';
            $hashes[$rel] = $sha;
            $bucket[] = $rel.':'.$sha;
        }
        ksort($hashes);
        sort($bucket);

        $linhasAudit = 0;
        foreach (self::TABELAS_AUDITORIA as $tabela) {
            $linhasAudit += (int) ($contagens[$tabela] ?? 0);
        }

        return [
            'company_uuid'                     => $uuid,
            'slug'                             => $company['slug'],
            'estado'                           => $company['estado'],
            'contagens_por_tabela'             => $contagens,
            'checksums_por_tabela'             => $checksums,
            'contagens_zona_por_tabela'        => $contagens,
            'objetos_storage_por_company'      => count($arquivos),
            'checksum_arquivos'                => $hashes,
            'sha256_arquivos_bucket'           => $bucket,
            'linhas_audit'                     => $linhasAudit,
            'eventos_inbox_socket_notificacao' => [
                'notifications'         => (int) ($contagens['notifications'] ?? 0),
                'webhook_request_logs'  => (int) ($contagens['webhook_request_logs'] ?? 0),
                'manifest_events'       => (int) ($contagens['manifest_events'] ?? 0),
            ],
            'timestamps_inalterados'           => [
                'sha256_por_tabela' => $timestamps,
                'referencia_utc'    => $referenciaUtc,
            ],
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @param  array<string, int>  $contagens
     * @param  array<string, string>  $checksums
     * @param  array<string, string>  $timestamps
     */
    private function acumular(string $tabela, array $rows, array &$contagens, array &$checksums, array &$timestamps): void
    {
        $contagens[$tabela] = count($rows);
        $checksums[$tabela] = hash('sha256', $this->json($rows));
        $ts = array_map(static fn ($r) => [
            $r['uuid'] ?? $r['id'] ?? null,
            $r['created_at'] ?? null,
            $r['updated_at'] ?? null,
        ], $rows);
        $timestamps[$tabela] = hash('sha256', $this->json($ts));
    }

    /**
     * Consulta deterministica de uma tabela escopada por company. Identificadores
     * vem apenas do schema/constantes; valores vao parametrizados.
     *
     * @param  array<string, string>  $equals
     * @return list<array<string, mixed>>
     */
    private function linhas(string $tabela, string $coluna, string $valor, string $ordem, array $equals = []): array
    {
        if (!$this->existeTabela($tabela)) {
            return [];
        }
        $cols = $this->colunas($tabela);
        if ($cols === [] || !in_array($coluna, $cols, true) || !in_array($ordem, $cols, true)) {
            throw new RuntimeException("P5/G2 fail-closed: coluna ausente em {$tabela}.");
        }
        $select = [];
        $geom = self::GEOMETRIA[$tabela] ?? null;
        foreach ($cols as $c) {
            $q = '`'.str_replace('`', '``', $c).'`';
            $select[] = $c === $geom ? "ST_AsText({$q}) AS {$q}" : $q;
        }
        $sql = 'SELECT '.implode(', ', $select).' FROM `'.str_replace('`', '``', $tabela).'` WHERE `'
            .str_replace('`', '``', $coluna).'` = ?';
        $bind = [$valor];
        foreach ($equals as $k => $v) {
            $sql .= ' AND `'.str_replace('`', '``', $k).'` = ?';
            $bind[] = $v;
        }
        $sql .= ' ORDER BY `'.str_replace('`', '``', $ordem).'`';

        return array_map(static fn ($r) => (array) $r, DB::select($sql, $bind));
    }

    /**
     * @return list<string>
     */
    private function colunas(string $tabela): array
    {
        if ($this->colunasPorTabela === null) {
            $this->colunasPorTabela = [];
        }
        if (!array_key_exists($tabela, $this->colunasPorTabela)) {
            $rows = DB::select(
                'SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? ORDER BY ordinal_position',
                [$tabela]
            );
            $cols = [];
            foreach ($rows as $row) {
                $arr = (array) $row;
                $name = $arr['column_name'] ?? $arr['COLUMN_NAME'] ?? reset($arr);
                if (is_string($name) && $name !== '') {
                    $cols[] = $name;
                }
            }
            $this->colunasPorTabela[$tabela] = $cols;
        }

        return $this->colunasPorTabela[$tabela];
    }

    private function existeTabela(string $tabela): bool
    {
        if ($this->tabelasExistentes === null) {
            $this->tabelasExistentes = [];
            foreach (DB::select('SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()') as $row) {
                $arr = (array) $row;
                $name = $arr['table_name'] ?? $arr['TABLE_NAME'] ?? reset($arr);
                if (is_string($name)) {
                    $this->tabelasExistentes[$name] = true;
                }
            }
        }

        return isset($this->tabelasExistentes[$tabela]);
    }

    private function json(mixed $v): string
    {
        return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
    }
}
