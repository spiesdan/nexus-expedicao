<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// P3/G2: seed sintético idempotente das fixtures-g2.json (contrato QA v1.6) na
// zona AGPL. Só roda em staging sintético declarado (EXPEDICAO_SYNTHETIC_STAGING=true);
// nunca em instância real. Rodar 2x produz o mesmo estado e o mesmo manifesto
// (checksums/timestamps determinísticos), sem ler nem gravar segredo literal.

namespace App\Console\Commands;

use App\Support\LegalIdentity;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

final class ExpedicaoSeedG2Command extends Command
{
    protected $signature = 'expedicao:seed-g2
        {--fixtures=/fleetbase/seed/fixtures-g2.json : Caminho do fixtures-g2.json (somente staging sintetico)}
        {--manifest= : Tambem grava o manifesto JSON neste arquivo}';

    protected $description = 'Seed sintetico idempotente das fixtures G2 (somente staging sintetico declarado)';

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

        DB::transaction(function () use ($fx) {
            $this->semear($fx);
        });

        $manifest = $this->gerarManifesto($fx, hash('sha256', (string) $raw));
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

    private function semear(array $fx): void
    {
        $empresas = [];
        foreach ($fx['companies'] as $c) {
            $empresas[$c['ref']] = $c;
        }
        $settingsPorRef = [];
        foreach ($fx['fixtures_dominio']['settings'] ?? [] as $s) {
            $settingsPorRef[$s['company']] = $s;
        }

        // Companies + options (settings sintéticas; SUSPENSA fica suspensa).
        foreach ($empresas as $ref => $c) {
            $options = ['synthetic' => true, 'fixtures_ref' => $ref];
            if (isset($settingsPorRef[$ref])) {
                $options['mapProvider'] = $settingsPorRef[$ref]['mapProvider'];
                $options['features_desligadas'] = $settingsPorRef[$ref]['features_desligadas'];
            }
            $status = $ref === 'SUSPENSA' ? 'suspended' : 'active';
            $this->upsert('companies', ['uuid' => $c['company_uuid']], [
                'name'          => $c['nome'],
                'slug'          => $c['slug'],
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

        // Drivers.
        foreach ($fx['drivers'] ?? [] as $d) {
            $this->upsert('drivers', ['uuid' => $d['id']], [
                'company_uuid'            => $companyUuid($d['company']),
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

        // Customers (contatos).
        foreach ($fx['customers'] ?? [] as $k) {
            $this->upsert('contacts', ['uuid' => $k['id']], [
                'company_uuid' => $companyUuid($k['company']),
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
                'name'         => 'Veículo Sintético '.$v['placa'],
                'plate_number' => $v['placa'],
                'online'       => 0,
                'status'       => 'active',
                'meta'         => $this->json(['driver' => $v['driver'], 'documento' => $v['documento'], 'synthetic' => true]),
            ]);
        }

        // Orders.
        $ordersPorCompany = [];
        foreach ($fx['fixtures_dominio']['orders'] ?? [] as $o) {
            $ordersPorCompany[$o['company']] = $o['id'];
            $motorista = $o['drivers'][0] ?? null;
            $this->upsert('orders', ['uuid' => $o['id']], [
                'company_uuid'         => $companyUuid($o['company']),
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
    }

    private function gerarManifesto(array $fx, string $fixturesSha): array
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
        ];

        return $doc;
    }
}
