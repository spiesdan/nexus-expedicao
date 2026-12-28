<?php

// Adicionado pela Expedição Nexus em 2026-12-27 e estendido em 2026-12-28
// (ver MODIFICATIONS.md).
// P3/G2: seed sintético idempotente das fixtures-g2.json (v1.6/v1.7) na zona
// AGPL. Só roda em staging sintético declarado (EXPEDICAO_SYNTHETIC_STAGING=true);
// nunca em instância real. Rodar 2x produz o mesmo estado e o mesmo manifesto
// (checksums/timestamps determinísticos). O seed v0.1.7 cria também:
// OrderConfig transport default A/B; usuários driver/customer e vínculos; e,
// quando as refs sintéticas chegam por env ou --credenciais-arquivo, as
// credenciais não-BFF (API keys, driver/customer/personal tokens, expirado e
// revogado). Valores de token nunca são impressos nem incluídos no manifesto.

namespace App\Console\Commands;

use App\Support\LegalIdentity;
use Fleetbase\FleetOps\Support\OrderConfig\OrderConfigTemplates;
use Fleetbase\Models\Company;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

final class ExpedicaoSeedG2Command extends Command
{
    protected $signature = 'expedicao:seed-g2
        {--fixtures=/fleetbase/seed/fixtures-g2.json : Caminho do fixtures-g2.json (somente staging sintetico)}
        {--manifest= : Tambem grava o manifesto JSON neste arquivo}
        {--credenciais-arquivo= : JSON opcional { G2_...: valor } com as credenciais sinteticas nao-BFF (nunca logado)}
        {--exigir-credenciais : Falha fechado (rc=2) se faltar alguma credencial sintetica esperada}';

    protected $description = 'Seed sintetico idempotente das fixtures G2 (somente staging sintetico declarado)';

    /** Refs sinteticas nao-BFF aceitas por env ou --credenciais-arquivo (nomes somente; nunca valores em log). */
    public const CREDENCIAIS_ESPERADAS = [
        'G2_API_KEY_A',
        'G2_API_KEY_B',
        'G2_API_KEY_SUSPENSA',
        'G2_DRIVER_TOKEN_A1',
        'G2_DRIVER_TOKEN_A2',
        'G2_DRIVER_TOKEN_B1',
        'G2_DRIVER_TOKEN_SUSPENSA',
        'G2_CUSTOMER_TOKEN_A1',
        'G2_CUSTOMER_TOKEN_B1',
        'G2_PERSONAL_TOKEN_A_MANAGER',
        'G2_PERSONAL_TOKEN_B_MANAGER',
        'G2_PERSONAL_TOKEN_SUSPENSA',
        'G2_EXPIRED_TOKEN',
        'G2_REVOKED_TOKEN',
    ];

    // data_utc das fixtures v1.6 (2026-12-27T10:45:00Z): timestamps fixos para
    // a 2a execução não alterar linhas nem checksums.
    private const TS = '2026-12-27 10:45:00';

    // bcrypt de uma senha placeholder sintética (não é segredo; staging sem login real).
    private const PASSWORD_HASH = '$2y$12$gVYukowX9126Hr5beHNDq.M.OwBKZWG/D8dYZQtfEF90OKKIhqdNi';

    public function handle(): int
    {
        if (!LegalIdentity::syntheticStaging()) {
            fwrite(STDERR, "RECUSADO: expedicao:seed-g2 so roda com EXPEDICAO_SYNTHETIC_STAGING=true (staging sintetico).\n");

            return 2;
        }

        $fixturesPath = (string) $this->option('fixtures');
        if (!is_file($fixturesPath)) {
            fwrite(STDERR, "fixtures ausente: {$fixturesPath}\n");

            return 2;
        }
        $raw = file_get_contents($fixturesPath);
        $fx = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        $erros = $this->validarFixtures($fx);
        if ($erros !== []) {
            foreach ($erros as $e) {
                fwrite(STDERR, "fixture invalida: {$e}\n");
            }

            return 2;
        }

        $credenciais = $this->carregarCredenciais();
        if ((bool) $this->option('exigir-credenciais')) {
            $faltando = array_values(array_diff(self::CREDENCIAIS_ESPERADAS, array_keys($credenciais)));
            if ($faltando !== []) {
                fwrite(STDERR, 'RECUSADO: credenciais sinteticas ausentes (nomes): '.implode(', ', $faltando)."\n");

                return 2;
            }
        }

        DB::transaction(function () use ($fx, $credenciais) {
            $this->semear($fx, $credenciais);
        });

        $manifest = $this->gerarManifesto($fx, hash('sha256', (string) $raw), $credenciais);
        $json = json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)."\n";
        $destino = $this->option('manifest');
        if ($destino) {
            $dir = dirname((string) $destino);
            if (!is_dir($dir)) {
                mkdir($dir, 0750, true);
            }
            file_put_contents((string) $destino, $json);
        }
        fwrite(STDOUT, $json);

        return 0;
    }

    /**
     * Le credenciais sinteticas de --credenciais-arquivo (JSON) e/ou do ambiente
     * do processo. Devolve somente refs nao vazias e sem espacos; valores nunca
     * sao impressos. Ref fora da lista esperada e ignorada.
     *
     * @return array<string, string>
     */
    private function carregarCredenciais(): array
    {
        $encontradas = [];
        $arquivo = $this->option('credenciais-arquivo');
        if (is_string($arquivo) && $arquivo !== '') {
            if (!is_file($arquivo)) {
                fwrite(STDERR, "credenciais-arquivo ilegivel (caminho nao encontrado)\n");
                $encontradas = [];
            } else {
                try {
                    $bruto = json_decode((string) file_get_contents($arquivo), true, 64, JSON_THROW_ON_ERROR);
                } catch (\JsonException) {
                    $bruto = null;
                }
                if (is_array($bruto)) {
                    foreach (self::CREDENCIAIS_ESPERADAS as $ref) {
                        $v = $bruto[$ref] ?? null;
                        if (is_string($v) && $v !== '' && trim($v) === $v && preg_match('/\s/', $v) !== 1) {
                            $encontradas[$ref] = $v;
                        }
                    }
                }
            }
        }
        foreach (self::CREDENCIAIS_ESPERADAS as $ref) {
            if (isset($encontradas[$ref])) {
                continue;
            }
            $v = $_ENV[$ref] ?? $_SERVER[$ref] ?? getenv($ref);
            if (is_string($v) && $v !== '' && trim($v) === $v && preg_match('/\s/', $v) !== 1) {
                $encontradas[$ref] = $v;
            }
        }
        ksort($encontradas);

        return $encontradas;
    }

    private function validarFixtures(array $fx): array
    {
        $erros = [];
        $refs = array_map(static fn ($c) => $c['ref'] ?? null, $fx['companies'] ?? []);
        foreach (['A', 'B', 'SUSPENSA'] as $r) {
            if (!in_array($r, $refs, true)) {
                $erros[] = "company {$r} ausente";
            }
        }
        if (count($refs) !== 3) {
            $erros[] = 'companies deve ter exatamente A/B/SUSPENSA';
        }
        foreach ($fx['companies'] ?? [] as $c) {
            if (!str_starts_with((string) ($c['slug'] ?? ''), 'org-sintetica-')) {
                $erros[] = 'slug fora do padrao sintetico org-sintetica-*';
            }
            if (!preg_match('/^[0-9a-f-]{36}$/', (string) ($c['company_uuid'] ?? ''))) {
                $erros[] = 'company_uuid invalido';
            }
        }
        $texto = json_encode($fx, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '';
        if (!str_contains((string) ($fx['aviso'] ?? ''), 'SINTÉTICAS')) {
            $erros[] = 'aviso de fixtures sintéticas ausente';
        }
        if (preg_match('/@(?!example\.invalid|[a-z0-9.-]*\.invalid)[a-z0-9.-]+\.[a-z]{2,}/i', $texto)) {
            $erros[] = 'email fora de .invalid';
        }
        if (!str_contains($texto, 'SYNTH-')) {
            $erros[] = 'marcador SYNTH- ausente';
        }

        return $erros;
    }

    private function json($v): string
    {
        return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    }

    private function upsert(string $table, array $key, array $values): void
    {
        $values['created_at'] = $values['created_at'] ?? self::TS;
        $values['updated_at'] = $values['updated_at'] ?? self::TS;
        DB::table($table)->updateOrInsert($key, $values);
    }

    private function uuidDeterministico(string $seed): string
    {
        $h = md5($seed);

        return substr($h, 0, 8).'-'.substr($h, 8, 4).'-4'.substr($h, 13, 3).'-8'.substr($h, 17, 3).'-'.substr($h, 20, 12);
    }

    private function semear(array $fx, array $credenciais = []): void
    {
        $empresas = [];
        foreach ($fx['companies'] as $c) {
            $empresas[$c['ref']] = $c;
        }
        $settingsPorRef = [];
        foreach ($fx['fixtures_dominio']['settings'] ?? [] as $s) {
            $settingsPorRef[$s['company']] = $s;
        }

        // Dono/owner da company (FK companies.owner_uuid -> users.uuid; exigido
        // por AuthenticateOnceWithBasicAuth via company.owner) e mapa dos
        // usuarios de console por company/papel.
        $ownerPorRef = [];
        $prioridadePapel = ['admin' => 4, 'manager' => 3, 'agent' => 2, 'viewer' => 1];
        $usuariosConsolePorRef = [];
        foreach ($fx['usuarios_console'] ?? [] as $u) {
            $ref = $u['company'];
            $usuariosConsolePorRef[$ref][] = $u;
            $prio = $prioridadePapel[$u['papel']] ?? 0;
            if (!isset($ownerPorRef[$ref]) || $prio > ($ownerPorRef[$ref]['prio'] ?? 0)) {
                $ownerPorRef[$ref] = ['id' => $u['id'], 'prio' => $prio];
            }
        }
        $ownerUuid = static fn (string $ref): ?string => $ownerPorRef[$ref]['id'] ?? null;

        // Companies + options (settings sintéticas; SUSPENSA fica suspensa).
        foreach ($empresas as $ref => $c) {
            $options = ['synthetic' => true, 'fixtures_ref' => $ref];
            if (isset($settingsPorRef[$ref])) {
                $options['mapProvider'] = $settingsPorRef[$ref]['mapProvider'];
                $options['features_desligadas'] = $settingsPorRef[$ref]['features_desligadas'];
            }
            $status = $ref === 'SUSPENSA' ? 'suspended' : 'active';
            // owner_uuid fica NULL aqui: companies.owner_uuid tem FK para
            // users.uuid e os usuários de console só entram depois (users.company_uuid
            // também tem FK para companies). O dono é gravado após o loop de usuários.
            $this->upsert('companies', ['uuid' => $c['company_uuid']], [
                'name'          => $c['nome'],
                'slug'          => $c['slug'],
                'owner_uuid'    => null,
                'description'   => 'Fixture sintética G2 — staging isolado (sem dado real)',
                'status'        => $status,
                'status_reason' => $ref === 'SUSPENSA' ? 'fixture sintética G2' : null,
                'suspended_at'  => $ref === 'SUSPENSA' ? self::TS : null,
                'currency'      => 'BRL',
                'country'       => 'BR',
                'timezone'      => 'America/Sao_Paulo',
                'options'       => $this->json($options),
                'meta'          => $this->json(['synthetic' => true, 'fixtures_ref' => $ref]),
                'type'          => 'shipper',
            ]);
        }

        $companyUuid = static fn (string $ref): string => $empresas[$ref]['company_uuid'];

        // Usuários de console + vínculo company_users.
        $primeiroUsuario = [];
        foreach ($fx['usuarios_console'] ?? [] as $u) {
            $cu = $companyUuid($u['company']);
            $this->upsert('users', ['uuid' => $u['id']], [
                'company_uuid'      => $cu,
                'email'             => $u['email'],
                'name'              => $u['nome'],
                'password'          => self::PASSWORD_HASH,
                'type'              => 'user',
                'status'            => $u['papel'] === 'removido' ? 'suspended' : 'active',
                'email_verified_at' => self::TS,
                'meta'              => $this->json(['papel' => $u['papel'], 'synthetic' => true]),
            ]);
            $linkUuid = $this->uuidDeterministico('company_user:'.$u['id']);
            $this->upsert('company_users', ['uuid' => $linkUuid], [
                'company_uuid' => $cu,
                'user_uuid'    => $u['id'],
                'status'       => 'active',
                'external'     => 0,
            ]);
            $primeiroUsuario[$u['company']] ??= $u['id'];
        }

        // owner_uuid da company só depois dos usuários (FK companies.owner_uuid ->
        // users.uuid; AuthenticateOnceWithBasicAuth exige company.owner resolvido).
        foreach ($empresas as $ref => $c) {
            $dono = $ownerUuid($ref);
            if ($dono !== null) {
                DB::table('companies')
                    ->where('uuid', $c['company_uuid'])
                    ->update(['owner_uuid' => $dono, 'updated_at' => self::TS]);
            }
        }

        // Drivers + usuario Fleetbase (User type driver) para PAT Sanctum
        // (FleetOps DriverToken liga session user -> drivers.user_uuid).
        $driverUserPorDriver = [];
        foreach ($fx['drivers'] ?? [] as $d) {
            $cu = $companyUuid($d['company']);
            $driverUserId = $this->uuidDeterministico('user:driver:'.$d['id']);
            $driverUserPorDriver[$d['id']] = $driverUserId;
            $this->upsert('users', ['uuid' => $driverUserId], [
                'company_uuid'      => $cu,
                'email'             => $d['email'],
                'name'              => $d['nome'],
                'password'          => self::PASSWORD_HASH,
                'type'              => 'driver',
                'status'            => 'active',
                'email_verified_at' => self::TS,
                'meta'              => $this->json(['driver_uuid' => $d['id'], 'synthetic' => true]),
            ]);
            $this->upsert('drivers', ['uuid' => $d['id']], [
                'company_uuid'            => $cu,
                'user_uuid'               => $driverUserId,
                'drivers_license_number'  => $d['documento'],
                'location'                => DB::raw('ST_SRID(POINT(0, 0), 4326)'),
                'status'                  => 'active',
                'slug'                    => 'driver-'.substr($d['id'], -12),
                'meta'                    => $this->json([
                    'nome'      => $d['nome'],
                    'email'     => $d['email'],
                    'telefone'  => $d['telefone'],
                    'documento' => $d['documento'],
                    'synthetic' => true,
                ]),
            ]);
        }

        // Customers (contatos) + usuario Fleetbase (User type customer) para o
        // PAT Sanctum convencional (name = UUID do Contact customer).
        $customerUserPorContact = [];
        foreach ($fx['customers'] ?? [] as $k) {
            $cu = $companyUuid($k['company']);
            $customerUserId = $this->uuidDeterministico('user:customer:'.$k['id']);
            $customerUserPorContact[$k['id']] = $customerUserId;
            $this->upsert('users', ['uuid' => $customerUserId], [
                'company_uuid'      => $cu,
                'email'             => $k['email'],
                'name'              => $k['nome'],
                'password'          => self::PASSWORD_HASH,
                'type'              => 'customer',
                'status'            => 'active',
                'email_verified_at' => self::TS,
                'meta'              => $this->json(['contact_uuid' => $k['id'], 'synthetic' => true]),
            ]);
            $this->upsert('contacts', ['uuid' => $k['id']], [
                'company_uuid' => $cu,
                'user_uuid'    => $customerUserId,
                'name'         => $k['nome'],
                'email'        => $k['email'],
                'type'         => 'customer',
                'meta'         => $this->json(['synthetic' => true]),
            ]);
        }

        // Veículos.
        $veiculosPorCompany = [];
        foreach ($fx['fixtures_dominio']['vehicles_trailers_documents'] ?? [] as $v) {
            $veiculosPorCompany[$v['company']] = $v['id'];
            $this->upsert('vehicles', ['uuid' => $v['id']], [
                'company_uuid' => $companyUuid($v['company']),
                // Z3/API-01: o serializer expõe id=public_id e esconde uuid; o
                // public_id igual ao uuid da fixture mantém o id de A no corpo.
                'public_id'    => $v['id'],
                'internal_id'  => $v['id'],
                'name'         => 'Veículo Sintético '.$v['placa'],
                'plate_number' => $v['placa'],
                'online'       => 0,
                'status'       => 'active',
                'meta'         => $this->json(['driver' => $v['driver'], 'documento' => $v['documento'], 'synthetic' => true]),
            ]);
        }

        // OrderConfig transport default A/B/SUSPENSA antes das orders, para o
        // seed preencher orders.order_config_uuid (Z3: criação/listagem/exports).
        $orderConfigPorCompany = [];
        foreach (['A', 'B', 'SUSPENSA'] as $ref) {
            if (!isset($empresas[$ref])) {
                continue;
            }
            /** @var Company|null $company */
            $company = Company::withoutGlobalScopes()->where('uuid', $companyUuid($ref))->first();
            if ($company instanceof Company) {
                OrderConfigTemplates::create('transport', $company);
                $orderConfigPorCompany[$ref] = DB::table('order_configs')
                    ->where('company_uuid', $companyUuid($ref))
                    ->where('namespace', 'system:order-config:transport')
                    ->where('key', 'transport')
                    ->orderBy('id')
                    ->value('uuid');
            }
        }

        // Orders (com payloads sintéticos; Z3: a query pública exige payload_uuid).
        $ordersPorCompany = [];
        foreach ($fx['fixtures_dominio']['orders'] ?? [] as $o) {
            $ordersPorCompany[$o['company']] = $o['id'];
            $motorista = $o['drivers'][0] ?? null;
            $payloadUuid = $this->uuidDeterministico('payload:'.$o['id']);
            $this->upsert('payloads', ['uuid' => $payloadUuid], [
                'company_uuid' => $companyUuid($o['company']),
                'public_id'    => 'payload_'.substr(md5('payload:'.$o['id']), 0, 10),
                'type'         => 'fleetops',
                'meta'         => $this->json(['synthetic' => true, 'origem' => 'seed-g2']),
            ]);
            // A1: public_id determinístico (formato Fleetbase order_xxxxxxxxxx) —
            // o serializer usa public_id como `id` e GET /v1/orders/{id} precisa
            // resolver; antes ficava NULL no MySQL da zona.
            $this->upsert('orders', ['uuid' => $o['id']], [
                'company_uuid'         => $companyUuid($o['company']),
                'public_id'            => 'order_'.substr(md5('order:'.$o['id']), 0, 10),
                'payload_uuid'         => $payloadUuid,
                'order_config_uuid'    => $orderConfigPorCompany[$o['company']] ?? null,
                'customer_uuid'        => $o['cliente'],
                'customer_type'        => 'Fleetbase\\FleetOps\\Models\\Contact',
                'driver_assigned_uuid' => $motorista,
                'internal_id'          => $o['numero'],
                'status'               => 'created',
                'type'                 => 'fleetops',
                'notes'                => 'Fixture sintética G2 — pedido '.$o['numero'],
                'meta'                 => $this->json([
                    'numero'    => $o['numero'],
                    'waypoints' => $o['waypoints'],
                    'drivers'   => $o['drivers'],
                    'synthetic' => true,
                ]),
            ]);
        }

        // Manifests (stops/events sintéticos em meta) e posições.
        foreach ($fx['fixtures_dominio']['manifests_stops_events'] ?? [] as $m) {
            $pedidoDaEmpresa = null;
            foreach ($fx['fixtures_dominio']['orders'] ?? [] as $ord) {
                if ($ord['company'] === $m['company']) {
                    $pedidoDaEmpresa = $ord;
                    break;
                }
            }
            $this->upsert('manifests', ['uuid' => $m['manifest_id']], [
                'company_uuid'     => $companyUuid($m['company']),
                // Z3/API-01: id exposto = public_id. A coluna no submódulo
                // fleetops é varchar(23); 'manifest_'+10 = 19 chars cabe.
                'public_id'        => 'manifest_'.substr(md5('manifest:'.$m['manifest_id']), 0, 10),
                'internal_id'      => 'SYNTH-MAN-'.strtoupper(substr($m['manifest_id'], -2)),
                'driver_uuid'      => $pedidoDaEmpresa['drivers'][0] ?? null,
                'vehicle_uuid'     => $veiculosPorCompany[$m['company']] ?? null,
                'status'           => 'draft',
                'revision'         => 1,
                'scheduled_date'   => '2026-12-27',
                'stop_count'       => count($m['stops']),
                'total_distance_m' => 0,
                'total_duration_s' => 0,
                'meta'             => $this->json([
                    'order'     => $m['order'],
                    'stops'     => $m['stops'],
                    'events'    => $m['events'],
                    'synthetic' => true,
                ]),
            ]);
        }
        foreach ($fx['fixtures_dominio']['positions'] ?? [] as $p) {
            $lat = (float) $p['lat'];
            $lng = (float) $p['lng'];
            DB::table('positions')->updateOrInsert(['uuid' => $p['id']], [
                'company_uuid' => $companyUuid($p['company']),
                'order_uuid'   => $p['order'],
                'coordinates'  => DB::raw("ST_SRID(POINT({$lng}, {$lat}), 4326)"),
                'created_at'   => self::TS,
                'updated_at'   => self::TS,
            ]);
        }

        // Arquivos sintéticos no storage privado (local): provas e exports.
        $storageRoot = storage_path('app');
        $arquivos = [];
        $criarArquivo = static function (string $relPath, string $conteudo) use ($storageRoot, &$arquivos): array {
            $abs = $storageRoot.'/'.ltrim($relPath, '/');
            $dir = dirname($abs);
            if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
                throw new \RuntimeException("nao foi possivel criar diretorio de storage: {$dir}");
            }
            file_put_contents($abs, $conteudo);
            $arquivos[$relPath] = hash('sha256', $conteudo);

            return ['path' => $relPath, 'size' => strlen($conteudo), 'sha256' => $arquivos[$relPath]];
        };
        $bytesJpeg = static function (string $marca): string {
            $c = "\xFF\xD8\xFF\xE0".'SYNTHETIC-JPEG-'.$marca.'-';
            $alvo = 20480;

            return substr(str_pad($c, $alvo, str_repeat('SYNTH-'.$marca.'-', 400)), 0, $alvo);
        };

        // Proofs + files.
        $provaFile = [
            'p0000000-0000-4000-8000-0000000000a1' => ['f1000000-0000-4000-8000-0000000000a1', 'proof-sintetica-a1.jpg', 'image/jpeg', 'A'],
            'p0000000-0000-4000-8000-0000000000b1' => ['f1000000-0000-4000-8000-0000000000b1', 'proof-sintetica-b1.jpg', 'image/jpeg', 'B'],
            'p0000000-0000-4000-8000-0000000000a2' => ['f1000000-0000-4000-8000-0000000000a2', 'malicioso-sintetico.svg', 'image/svg+xml', 'A'],
            'p0000000-0000-4000-8000-0000000000c1' => ['f1000000-0000-4000-8000-0000000000c1', 'proof-sintetica-c1.jpg', 'image/jpeg', 'SUSPENSA'],
        ];
        foreach ($fx['fixtures_dominio']['proofs_proof_files'] ?? [] as $p) {
            $proofUuid = str_ends_with($p['proof_id'], '-mal') ? substr($p['proof_id'], 0, -4) : $p['proof_id'];
            if (!isset($provaFile[$proofUuid])) {
                continue;
            }
            [$fileUuid, $nomeArquivo, $mime, $ref] = $provaFile[$proofUuid];
            $rel = 'expedicao-uploads/synthetic/'.$nomeArquivo;
            $conteudo = $mime === 'image/svg+xml'
                ? substr(str_pad('<svg xmlns="http://www.w3.org/2000/svg"><text>SYNTHETIC G2</text></svg>', 512, ' '), 0, 512)
                : $bytesJpeg($ref.$proofUuid);
            $meta = $criarArquivo($rel, $conteudo);
            $this->upsert('files', ['uuid' => $fileUuid], [
                'company_uuid'      => $companyUuid($ref),
                'subject_uuid'      => $proofUuid,
                'subject_type'      => 'Fleetbase\\FleetOps\\Models\\Proof',
                'disk'              => 'local',
                'path'              => $rel,
                'original_filename' => $nomeArquivo,
                'content_type'      => $mime,
                'file_size'         => $meta['size'],
                'type'              => 'document',
                'meta'              => $this->json(['synthetic' => true, 'sha256' => $meta['sha256']]),
            ]);
            $this->upsert('proofs', ['uuid' => $proofUuid], [
                'company_uuid' => $companyUuid($ref),
                'order_uuid'   => $p['order'] ?? null,
                'subject_uuid' => $p['order'] ?? null,
                'subject_type' => 'Fleetbase\\FleetOps\\Models\\Order',
                'file_uuid'    => $fileUuid,
                'remarks'      => 'Fixture sintética G2: '.($p['observacao'] ?? $p['arquivo_sintetico']),
            ]);
        }

        // Exports sintéticos (arquivo sintético de relatório) no storage privado.
        foreach ($fx['fixtures_dominio']['reports_exports'] ?? [] as $r) {
            $fileUuid = $this->uuidDeterministico('export_file:'.$r['id']);
            $rel = 'expedicao-exports/synthetic/'.$r['arquivo_sintetico'];
            $conteudo = "id,company,tipo,expira_em,synthetic\n{$r['id']},{$r['company']},{$r['tipo']},{$r['expira_em']},true\n";
            $meta = $criarArquivo($rel, $conteudo);
            $this->upsert('files', ['uuid' => $fileUuid], [
                'company_uuid'      => $companyUuid($r['company']),
                'subject_uuid'      => $r['id'],
                'subject_type'      => 'expedicao:export',
                'disk'              => 'local',
                'path'              => $rel,
                'original_filename' => $r['arquivo_sintetico'],
                'content_type'      => 'text/csv',
                'file_size'         => $meta['size'],
                'type'              => 'export',
                'meta'              => $this->json(['synthetic' => true, 'expira_em' => $r['expira_em'], 'sha256' => $meta['sha256']]),
            ]);
        }

        // Issues.
        foreach ($fx['fixtures_dominio']['issues'] ?? [] as $i) {
            $this->upsert('issues', ['uuid' => $i['id']], [
                'company_uuid' => $companyUuid($i['company']),
                // Z3/API-01: public_id = uuid da fixture (coluna varchar(191)).
                'public_id'    => $i['id'],
                'order_uuid'   => $i['order'] ?? null,
                'location'     => DB::raw('ST_SRID(POINT(0, 0), 4326)'),
                'title'        => $i['titulo'],
                'type'         => 'general',
                'report'       => 'Fixture sintética G2',
                'status'       => 'open',
            ]);
        }

        // Fuel reports.
        foreach ($fx['fixtures_dominio']['fuel_reports'] ?? [] as $fr) {
            $this->upsert('fuel_reports', ['uuid' => $fr['id']], [
                'company_uuid' => $companyUuid($fr['company']),
                'vehicle_uuid' => $fr['vehicle'] ?? null,
                'location'     => DB::raw('ST_SRID(POINT(0, 0), 4326)'),
                'report'       => 'Fixture sintética G2',
                'status'       => 'pending',
            ]);
        }

        // Inspection forms/submissions.
        $forms = [];
        foreach ($fx['fixtures_dominio']['inspection_forms_submissions'] ?? [] as $ins) {
            $forms[$ins['company']] = $ins['form_id'];
            $this->upsert('inspection_forms', ['uuid' => $ins['form_id']], [
                'company_uuid' => $companyUuid($ins['company']),
                'name'         => 'Formulário Sintético '.$ins['company'],
                'description'  => 'Fixture sintética G2',
                'type'         => 'inspection',
                'status'       => 'active',
                'frequency'    => 'once',
                'meta'         => $this->json(['token_ref' => $ins['token_ref'], 'estado' => $ins['estado'], 'synthetic' => true]),
            ]);
            $this->upsert('inspection_submissions', ['uuid' => $ins['submission_id']], [
                'company_uuid'          => $companyUuid($ins['company']),
                'inspection_form_uuid'  => $ins['form_id'],
                'status'                => 'active',
                'result'                => 'pass',
                'source'                => 'synthetic',
                'meta'                  => $this->json(['token_ref' => $ins['token_ref'], 'estado' => $ins['estado'], 'synthetic' => true]),
            ]);
        }

        // Chat channels/messages.
        foreach ($fx['fixtures_dominio']['chat_channels_messages'] ?? [] as $ch) {
            $this->upsert('chat_channels', ['uuid' => $ch['channel_id']], [
                'company_uuid'    => $companyUuid($ch['company']),
                'created_by_uuid' => $primeiroUsuario[$ch['company']] ?? null,
                'name'            => 'Canal Sintético '.$ch['company'],
                'slug'            => 'canal-sintetico-'.strtolower($ch['company']),
                'meta'            => $this->json(['synthetic' => true]),
            ]);
            $participanteUuid = $this->uuidDeterministico('chat_participant:'.$ch['channel_id']);
            $this->upsert('chat_participants', ['uuid' => $participanteUuid], [
                'public_id'         => 'part_'.substr(md5($participanteUuid), 0, 12),
                'company_uuid'      => $companyUuid($ch['company']),
                'user_uuid'         => $primeiroUsuario[$ch['company']] ?? null,
                'chat_channel_uuid' => $ch['channel_id'],
                'meta'              => $this->json(['synthetic' => true]),
            ]);
            foreach (($ch['mensagens'] ?? []) as $idx => $msg) {
                $msgUuid = $this->uuidDeterministico('chat_message:'.$ch['channel_id'].':'.$idx);
                $this->upsert('chat_messages', ['uuid' => $msgUuid], [
                    'public_id'         => 'chat_'.substr(md5($msgUuid), 0, 12),
                    'company_uuid'      => $companyUuid($ch['company']),
                    'sender_uuid'       => $participanteUuid,
                    'chat_channel_uuid' => $ch['channel_id'],
                    'content'           => $msg,
                    'meta'              => $this->json(['synthetic' => true]),
                ]);
            }
        }

        // Notificações (id char36; company via notifiable_id).
        foreach ($fx['fixtures_dominio']['notifications'] ?? [] as $n) {
            $this->upsert('notifications', ['id' => $n['id']], [
                'type'            => 'Nexus\\Expedicao\\SyntheticNotification',
                'notifiable_type' => 'Fleetbase\\Models\\Company',
                'notifiable_id'   => $companyUuid($n['company']),
                'data'            => $this->json([
                    'company'      => $n['company'],
                    'destinatario' => $n['destinatario'],
                    'template'     => $n['template'],
                    'synthetic'    => true,
                ]),
            ]);
        }

        // Webhook endpoints (URLs .invalid; sem segredo literal).
        foreach ($fx['fixtures_dominio']['webhook_endpoints'] ?? [] as $w) {
            $estado = $w['estado'] ?? 'ativo';
            $this->upsert('webhook_endpoints', ['uuid' => $w['id']], [
                'company_uuid' => $companyUuid($w['company']),
                'url'          => 'https://coletor-'.strtolower($w['company']).'-'.substr($w['id'], -2).'.example.invalid/webhook',
                'mode'         => 'sync',
                'version'      => 'v1',
                'secret'       => null,
                'description'  => $w['destino'].' (secret_ref '.$w['secret_ref'].')',
                'events'       => $this->json(['order.created', 'order.updated']),
                'status'       => $estado === 'arquivado' ? 'archived' : 'active',
            ]);
        }

        // Tracking público (tracking_numbers).
        foreach ($fx['fixtures_dominio']['tracking_publico'] ?? [] as $idx => $t) {
            $uuid = $this->uuidDeterministico('tracking_number:'.$t['numero']);
            $orderUuid = $ordersPorCompany[$t['company']] ?? null;
            $this->upsert('tracking_numbers', ['uuid' => $uuid], [
                'company_uuid'    => $companyUuid($t['company']),
                'owner_uuid'      => $orderUuid,
                'owner_type'      => 'Fleetbase\\FleetOps\\Models\\Order',
                'tracking_number' => $t['numero'],
                'region'          => 'SYNTH',
            ]);
        }

        // v0.1.7 — credenciais nao-BFF a partir das refs sinteticas (opcionais;
        // fail-closed com --exigir-credenciais). Valores nunca vao para log/manifesto.
        $this->semearCredenciais($fx, $credenciais, $companyUuid, $ownerUuid, $driverUserPorDriver, $customerUserPorContact);

    }

    /**
     * @param array<string, string> $credenciais
     * @param callable(string): string $companyUuid
     * @param callable(string): ?string $ownerUuid
     * @param array<string, string> $driverUserPorDriver
     * @param array<string, string> $customerUserPorContact
     */
    private function semearCredenciais(array $fx, array $credenciais, callable $companyUuid, callable $ownerUuid, array $driverUserPorDriver, array $customerUserPorContact): void
    {
        if ($credenciais === []) {
            return;
        }

        // API keys por company (api_credentials.key = token da ref; nunca logado).
        foreach (['A', 'B', 'SUSPENSA'] as $ref) {
            $envRef = 'G2_API_KEY_'.$ref;
            if (empty($credenciais[$envRef])) {
                continue;
            }
            $cu = $companyUuid($ref);
            $dono = $ownerUuid($ref);
            if (!$dono) {
                continue;
            }
            $uuid = $this->uuidDeterministico('api_credential:nexus-g2:'.$ref);
            $existente = DB::table('api_credentials')->where('uuid', $uuid)->first();
            $valores = [
                'uuid'         => $uuid,
                'company_uuid' => $cu,
                'user_uuid'    => $dono,
                'name'         => 'nexus-g2-api-key-'.strtolower($ref),
                'key'          => $credenciais[$envRef],
                'secret'       => is_object($existente) && is_string($existente->secret ?? null) && $existente->secret !== ''
                    ? $existente->secret
                    : Hash::make('synthetic-g2-'.$uuid),
                'test_mode'    => 0,
                'expires_at'   => null,
                'created_at'   => self::TS,
                'updated_at'   => self::TS,
            ];
            DB::table('api_credentials')->updateOrInsert(['uuid' => $uuid], $valores);
        }

        // Driver tokens: PAT Sanctum de User driver, name = drivers.uuid.
        foreach ($fx['drivers'] ?? [] as $d) {
            $sufixo = strtoupper(substr((string) $d['id'], -2));
            $envRef = 'G2_DRIVER_TOKEN_'.($d['company'] === 'SUSPENSA' ? 'SUSPENSA' : $sufixo);
            if (empty($credenciais[$envRef])) {
                continue;
            }
            $userId = $driverUserPorDriver[$d['id']] ?? null;
            if (!$userId) {
                continue;
            }
            $this->upsertPersonalToken(
                $envRef,
                'Fleetbase\\Models\\User',
                $userId,
                (string) $d['id'],
                $credenciais[$envRef],
                null
            );
        }

        // Customer tokens: PAT Sanctum de User customer, name = contacts.uuid.
        foreach ($fx['customers'] ?? [] as $k) {
            $sufixo = strtoupper(substr((string) $k['id'], -2));
            $envRef = 'G2_CUSTOMER_TOKEN_'.$sufixo;
            if (empty($credenciais[$envRef]) || !in_array($sufixo, ['A1', 'B1'], true)) {
                continue;
            }
            $userId = $customerUserPorContact[$k['id']] ?? null;
            if (!$userId) {
                continue;
            }
            $this->upsertPersonalToken(
                $envRef,
                'Fleetbase\\Models\\User',
                $userId,
                (string) $k['id'],
                $credenciais[$envRef],
                null
            );
        }

        // Personal tokens de manager (console): tokenable User manager/admin da company.
        $personalRefs = [
            'G2_PERSONAL_TOKEN_A_MANAGER'    => 'A',
            'G2_PERSONAL_TOKEN_B_MANAGER'    => 'B',
            'G2_PERSONAL_TOKEN_SUSPENSA'     => 'SUSPENSA',
        ];
        foreach ($personalRefs as $envRef => $ref) {
            if (empty($credenciais[$envRef])) {
                continue;
            }
            $userId = $ownerUuid($ref);
            if (!$userId) {
                continue;
            }
            $this->upsertPersonalToken(
                $envRef,
                'Fleetbase\\Models\\User',
                $userId,
                'nexus-g2-personal-'.strtolower(str_replace('G2_PERSONAL_TOKEN_', '', $envRef)),
                $credenciais[$envRef],
                null
            );
        }

        // Tokens expirado e revogado da company A (linha presente com expires_at
        // no passado -> 401 uniforme; nunca aceitos).
        $userA = $ownerUuid('A');
        if ($userA) {
            foreach (['G2_EXPIRED_TOKEN' => 'nexus-g2-expired-token', 'G2_REVOKED_TOKEN' => 'nexus-g2-revoked-token'] as $envRef => $nome) {
                if (empty($credenciais[$envRef])) {
                    continue;
                }
                $this->upsertPersonalToken(
                    $envRef,
                    'Fleetbase\\Models\\User',
                    $userA,
                    $nome,
                    $credenciais[$envRef],
                    '2026-12-01 00:00:00'
                );
            }
        }
    }

    private function upsertPersonalToken(string $envRef, string $tokenableType, string $tokenableId, string $name, string $token, ?string $expiresAtFixo): void
    {
        $agora = now();
        $expiraAtivo = $agora->copy()->addDays(30)->format('Y-m-d H:i:s');
        $abilities = json_encode(['*'], JSON_THROW_ON_ERROR);
        $expiracaoDesejada = $expiresAtFixo ?? $expiraAtivo;

        if (preg_match('/^(\d+)\|([^\s|]+)$/', $token, $m) === 1) {
            $id = (int) $m[1];
            $hash = hash('sha256', $m[2]);
            $existente = DB::table('personal_access_tokens')->where('id', $id)->first();
            if ($existente && !hash_equals((string) $existente->token, $hash)) {
                throw new \RuntimeException("conflito de id de token sintetico para {$envRef}");
            }
            $expira = $expiresAtFixo ?? (is_object($existente) && $existente->expires_at ? (string) $existente->expires_at : $expiraAtivo);
            DB::table('personal_access_tokens')->updateOrInsert(
                ['id' => $id],
                [
                    'tokenable_type' => $tokenableType,
                    'tokenable_id'   => $tokenableId,
                    'name'           => $name,
                    'token'          => $hash,
                    'abilities'      => $abilities,
                    'expires_at'     => $expira,
                    'created_at'     => is_object($existente) && $existente->created_at ? (string) $existente->created_at : self::TS,
                    'updated_at'     => self::TS,
                ]
            );

            return;
        }

        $hash = hash('sha256', $token);
        $existente = DB::table('personal_access_tokens')->where('token', $hash)->first();
        $expira = $expiresAtFixo ?? (is_object($existente) && $existente->expires_at ? (string) $existente->expires_at : $expiraAtivo);
        DB::table('personal_access_tokens')->updateOrInsert(
            ['token' => $hash],
            [
                'tokenable_type' => $tokenableType,
                'tokenable_id'   => $tokenableId,
                'name'           => $name,
                'abilities'      => $abilities,
                'expires_at'     => $expira,
                'created_at'     => is_object($existente) && $existente->created_at ? (string) $existente->created_at : self::TS,
                'updated_at'     => self::TS,
            ]
        );
    }

    private function gerarManifesto(array $fx, string $fixturesSha, array $credenciais = []): array
    {
        $tabelas = [
            'companies'               => ['col' => 'uuid', 'order' => 'uuid'],
            'users'                   => ['col' => 'company_uuid', 'order' => 'uuid'],
            'company_users'           => ['col' => 'company_uuid', 'order' => 'uuid'],
            'drivers'                 => ['col' => 'company_uuid', 'order' => 'uuid'],
            'contacts'                => ['col' => 'company_uuid', 'order' => 'uuid'],
            'vehicles'                => ['col' => 'company_uuid', 'order' => 'uuid'],
            'orders'                  => ['col' => 'company_uuid', 'order' => 'uuid'],
            'manifests'               => ['col' => 'company_uuid', 'order' => 'uuid'],
            'proofs'                  => ['col' => 'company_uuid', 'order' => 'uuid'],
            'files'                   => ['col' => 'company_uuid', 'order' => 'uuid'],
            'positions'               => ['col' => 'company_uuid', 'order' => 'uuid'],
            'issues'                  => ['col' => 'company_uuid', 'order' => 'uuid'],
            'fuel_reports'            => ['col' => 'company_uuid', 'order' => 'uuid'],
            'inspection_forms'        => ['col' => 'company_uuid', 'order' => 'uuid'],
            'inspection_submissions'  => ['col' => 'company_uuid', 'order' => 'uuid'],
            'chat_channels'           => ['col' => 'company_uuid', 'order' => 'uuid'],
            'chat_participants'       => ['col' => 'company_uuid', 'order' => 'uuid'],
            'chat_messages'           => ['col' => 'company_uuid', 'order' => 'uuid'],
            'webhook_endpoints'       => ['col' => 'company_uuid', 'order' => 'uuid'],
            'tracking_numbers'        => ['col' => 'company_uuid', 'order' => 'uuid'],
        ];
        $storageRoot = storage_path('app');
        $companies = [];
        $flatContagens = [];
        $flatStorage = [];
        $flatChecksum = [];
        $flatBucket = [];
        $flatAudit = [];
        $flatEventos = [];
        $flatTimestamps = [];

        foreach ($fx['companies'] as $c) {
            $ref = $c['ref'];
            $uuid = $c['company_uuid'];
            $contagens = [];
            $checksums = [];
            $timestamps = [];
            foreach ($tabelas as $tabela => $def) {
                $geom = ['drivers' => 'location', 'issues' => 'location', 'fuel_reports' => 'location', 'positions' => 'coordinates'];
                if (isset($geom[$tabela])) {
                    $colunas = DB::getSchemaBuilder()->getColumnListing($tabela);
                    $select = implode(', ', array_map(
                        static fn ($c) => $c === $geom[$tabela] ? "ST_AsText(`{$c}`) as `{$c}`" : "`{$c}`",
                        $colunas
                    ));
                    $rows = array_map(
                        static fn ($row) => (array) $row,
                        DB::select("SELECT {$select} FROM `{$tabela}` WHERE `{$def['col']}` = ? ORDER BY `{$def['order']}`", [$uuid])
                    );
                } else {
                    $rows = DB::table($tabela)->where($def['col'], $uuid)->orderBy($def['order'])
                        ->get()->map(static fn ($row) => (array) $row)->all();
                }
                $contagens[$tabela] = count($rows);
                $checksums[$tabela] = hash('sha256', $this->json($rows));
                $ts = array_map(static fn ($r) => [
                    $r['uuid'] ?? $r['id'] ?? null,
                    $r['created_at'] ?? null,
                    $r['updated_at'] ?? null,
                ], $rows);
                $timestamps[$tabela] = hash('sha256', $this->json($ts));
            }
            $notifs = DB::table('notifications')
                ->where('notifiable_id', $uuid)
                ->where('notifiable_type', 'Fleetbase\\Models\\Company')
                ->orderBy('id')->get()->map(static fn ($row) => (array) $row)->all();
            $contagens['notifications'] = count($notifs);
            $checksums['notifications'] = hash('sha256', $this->json($notifs));
            $timestamps['notifications'] = hash('sha256', $this->json(array_map(static fn ($r) => [$r['id'], $r['created_at'], $r['updated_at']], $notifs)));

            $arquivosEmpresa = DB::table('files')->where('company_uuid', $uuid)->orderBy('path')->get();
            $hashes = [];
            $bucket = [];
            foreach ($arquivosEmpresa as $arq) {
                $abs = $storageRoot.'/'.ltrim((string) $arq->path, '/');
                $sha = is_file($abs) ? hash_file('sha256', $abs) : 'AUSENTE';
                $hashes[(string) $arq->path] = $sha;
                $bucket[] = $arq->path.':'.$sha;
            }
            ksort($hashes);
            sort($bucket);

            $companies[$ref] = [
                'company_uuid'                        => $uuid,
                'slug'                                => $c['slug'],
                'estado'                              => $c['estado'],
                'contagens_por_tabela'                => $contagens,
                'checksums_por_tabela'                => $checksums,
                'contagens_zona_por_tabela'           => $contagens,
                'objetos_storage_por_company'         => count($arquivosEmpresa),
                'checksum_arquivos'                   => $hashes,
                'sha256_arquivos_bucket'              => $bucket,
                'linhas_audit'                        => 0,
                'eventos_inbox_socket_notificacao'    => ['notifications' => count($notifs)],
                'timestamps_inalterados'              => [
                    'sha256_por_tabela' => $timestamps,
                    'referencia_utc'    => self::TS,
                ],
            ];
            $flatContagens[$ref] = $contagens;
            $flatStorage[$ref] = count($arquivosEmpresa);
            $flatChecksum[$ref] = $hashes;
            $flatBucket[$ref] = $bucket;
            $flatAudit[$ref] = 0;
            $flatEventos[$ref] = ['notifications' => count($notifs)];
            $flatTimestamps[$ref] = $timestamps;
        }

        $obrig = $fx['manifesto_contagens']['obrigatorio_por_caso'] ?? [];
        $doc = [
            'schema'                    => 'g2-seed-manifest-v1',
            'origem'                    => 'expedicao:seed-g2 (zona AGPL, staging sintético)',
            'fixtures_versao'           => $fx['versao'] ?? null,
            'fixtures_data_utc'         => $fx['data_utc'] ?? null,
            'fixtures_sha256'           => $fixturesSha,
            'synthetic_staging'         => true,
            'observacao'                => 'Seed idempotente rodado 2x: manifesto determinístico (sem timestamp dinâmico) e contagens/checksums por company (A/B/SUSPENSA). Nenhum valor de segredo/PII real.',
            'manifesto_contagens_obrigatorio' => $obrig,
            'companies'                 => $companies,
            'contagens_por_tabela_company_A'       => $flatContagens['A'] ?? [],
            'contagens_por_tabela_company_B'       => $flatContagens['B'] ?? [],
            'contagens_por_tabela_company_SUSPENSA'=> $flatContagens['SUSPENSA'] ?? [],
            'objetos_storage_por_company'          => $flatStorage,
            'checksum_arquivos'                    => $flatChecksum,
            'sha256_arquivos_bucket'               => $flatBucket,
            'linhas_audit'                         => $flatAudit,
            'eventos_inbox_socket_notificacao'     => $flatEventos,
            'timestamps_inalterados'               => [
                'sha256_por_tabela' => $flatTimestamps,
                'referencia_utc'    => self::TS,
            ],
            'credenciais_seed'          => [
                'esperadas'      => count(self::CREDENCIAIS_ESPERADAS),
                'presentes'      => count(array_intersect(self::CREDENCIAIS_ESPERADAS, array_keys($credenciais))),
                'presentes_refs' => array_values(array_intersect(self::CREDENCIAIS_ESPERADAS, array_keys($credenciais))),
                'ausentes_refs'  => array_values(array_diff(self::CREDENCIAIS_ESPERADAS, array_keys($credenciais))),
                'valores_incluidos' => false,
            ],
            'order_config_transport'    => [
                'A' => DB::table('order_configs')
                    ->where('company_uuid', collect($fx['companies'])->firstWhere('ref', 'A')['company_uuid'] ?? '')
                    ->where('namespace', 'system:order-config:transport')
                    ->where('key', 'transport')
                    ->exists(),
                'B' => DB::table('order_configs')
                    ->where('company_uuid', collect($fx['companies'])->firstWhere('ref', 'B')['company_uuid'] ?? '')
                    ->where('namespace', 'system:order-config:transport')
                    ->where('key', 'transport')
                    ->exists(),
            ],
        ];

        return $doc;
    }
}
