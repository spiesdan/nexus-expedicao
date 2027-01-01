<?php

// Adicionado pela Expedição Nexus em 2027-01-01 (P4.2-04 — turnos/horas).
// Tabelas por organização (company_uuid NOT NULL) do módulo Turnos/Horas:
// turnos, jornadas, intervalos, disponibilidade, ausências, idempotência e
// auditoria append-only (trigger MySQL BEFORE UPDATE/DELETE -> SIGNAL 45000).
// Defaults técnicos conservadores; nenhuma seed/migration ativa a flag.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('expedicao_p4204_turnos')) {
            Schema::create('expedicao_p4204_turnos', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->uuid('uuid')->unique();
                $table->uuid('company_uuid');
                $table->uuid('motorista_uuid');
                $table->dateTime('inicio_em');
                $table->dateTime('fim_em');
                $table->string('status', 20)->default('agendado');
                $table->dateTime('publicado_em')->nullable();
                $table->dateTime('iniciado_em')->nullable();
                $table->dateTime('concluido_em')->nullable();
                $table->dateTime('cancelado_em')->nullable();
                $table->string('cancelado_motivo', 200)->nullable();
                $table->string('titulo', 120)->nullable();
                $table->string('notas', 500)->nullable();
                $table->json('alteracao_pendente')->nullable();
                $table->dateTime('visto_em')->nullable();
                $table->unsignedInteger('versao')->default(1);
                $table->string('criado_por_tipo', 20)->default('console');
                $table->uuid('criado_por_uuid')->nullable();
                $table->timestamps();

                $table->index(['company_uuid', 'inicio_em'], 'exp_p4204_turnos_org_inicio_idx');
                $table->index(['company_uuid', 'motorista_uuid', 'inicio_em'], 'exp_p4204_turnos_org_mot_inicio_idx');
                $table->index(['company_uuid', 'status'], 'exp_p4204_turnos_org_status_idx');
            });
        }

        foreach (['jornadas' => false, 'intervalos' => true] as $sufixo => $comPlanejado) {
            $tabela = 'expedicao_p4204_'.$sufixo;
            if (Schema::hasTable($tabela)) {
                continue;
            }
            Schema::create($tabela, function (Blueprint $table) use ($comPlanejado, $sufixo) {
                $table->bigIncrements('id');
                $table->uuid('uuid')->unique();
                $table->uuid('company_uuid');
                $table->uuid('motorista_uuid');
                $table->uuid('turno_uuid')->nullable();
                $table->dateTime('inicio_em');
                $table->dateTime('fim_em')->nullable();
                if ($comPlanejado) {
                    $table->unsignedSmallInteger('duracao_prevista_min')->nullable();
                    $table->dateTime('cancelado_em')->nullable();
                }
                $table->string('origem', 20)->default('console');
                $table->string('criado_por_tipo', 20)->default('console');
                $table->uuid('criado_por_uuid')->nullable();
                $table->timestamps();
                // Coluna de fechamento (1 aberto por motorista) — gerada no MySQL.
                $table->uuid('aberta_chave')->nullable();

                $table->index(['company_uuid', 'motorista_uuid', 'inicio_em'], 'exp_p4204_'.substr($sufixo, 0, 3).'_org_mot_inicio_idx');
                $table->unique(['company_uuid', 'aberta_chave'], 'exp_p4204_'.substr($sufixo, 0, 3).'_org_aberta_unique');
            });
            if (DB::getDriverName() === 'mysql') {
                DB::statement("ALTER TABLE `{$tabela}` MODIFY `aberta_chave` CHAR(36) GENERATED ALWAYS AS (CASE WHEN `fim_em` IS NULL THEN `motorista_uuid` ELSE NULL END) STORED");
            }
        }

        if (!Schema::hasTable('expedicao_p4204_disponibilidade')) {
            Schema::create('expedicao_p4204_disponibilidade', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->uuid('company_uuid');
                $table->uuid('motorista_uuid');
                $table->string('timezone', 64)->nullable();
                $table->json('semanal');
                $table->json('pedido')->nullable();
                // Projeção do JSON canônico `pedido` (mesma transação; nunca diverge).
                $table->string('pedido_status', 20)->nullable();
                $table->dateTime('pedido_enviado_em')->nullable();
                $table->dateTime('pedido_revisado_em')->nullable();
                $table->string('pedido_motivo_recusa', 200)->nullable();
                $table->uuid('pedido_revisado_por_uuid')->nullable();
                $table->uuid('atualizado_por_uuid')->nullable();
                $table->timestamps();

                $table->unique(['company_uuid', 'motorista_uuid'], 'exp_p4204_disp_org_mot_unique');
            });
        }

        if (!Schema::hasTable('expedicao_p4204_ausencias')) {
            Schema::create('expedicao_p4204_ausencias', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->uuid('uuid')->unique();
                $table->uuid('company_uuid');
                $table->uuid('motorista_uuid');
                $table->date('de');
                $table->date('ate');
                $table->string('status', 20)->default('pendente');
                $table->string('motivo', 200)->nullable();
                $table->string('motivo_recusa', 200)->nullable();
                $table->string('criado_por_tipo', 20)->default('console');
                $table->uuid('criado_por_uuid')->nullable();
                $table->dateTime('revisado_em')->nullable();
                $table->uuid('revisado_por_uuid')->nullable();
                $table->timestamps();

                $table->index(['company_uuid', 'motorista_uuid', 'de'], 'exp_p4204_aus_org_mot_de_idx');
                $table->index(['company_uuid', 'status'], 'exp_p4204_aus_org_status_idx');
                $table->index(['company_uuid', 'created_at'], 'exp_p4204_aus_org_criado_idx');
            });
        }

        if (!Schema::hasTable('expedicao_p4204_idempotencia')) {
            Schema::create('expedicao_p4204_idempotencia', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->uuid('company_uuid');
                $table->char('key_hash', 64);
                $table->string('metodo', 10);
                $table->string('caminho', 200);
                $table->char('hash_corpo', 64);
                $table->string('estado', 20)->default('em_andamento');
                $table->unsignedSmallInteger('status_resposta')->nullable();
                $table->longText('corpo_resposta')->nullable();
                $table->dateTime('criado_em');
                $table->dateTime('expira_em');

                $table->unique(['company_uuid', 'key_hash'], 'exp_p4204_idem_org_key_unique');
                $table->index(['company_uuid', 'expira_em'], 'exp_p4204_idem_org_expira_idx');
            });
        }

        if (!Schema::hasTable('expedicao_p4204_auditoria')) {
            Schema::create('expedicao_p4204_auditoria', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->uuid('uuid')->unique();
                $table->uuid('company_uuid');
                $table->string('ator_tipo', 20);
                $table->uuid('ator_uuid')->nullable();
                $table->string('acao', 40);
                $table->string('recurso', 40);
                $table->string('recurso_id', 80)->nullable();
                $table->json('antes')->nullable();
                $table->json('depois')->nullable();
                $table->dateTime('criado_em');

                $table->index(['company_uuid', 'criado_em'], 'exp_p4204_aud_org_data_idx');
                $table->index(['company_uuid', 'recurso', 'recurso_id'], 'exp_p4204_aud_org_rec_idx');
            });
            if (DB::getDriverName() === 'mysql') {
                DB::unprepared("CREATE TRIGGER expedicao_p4204_auditoria_no_update BEFORE UPDATE ON expedicao_p4204_auditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'auditoria append-only'");
                DB::unprepared("CREATE TRIGGER expedicao_p4204_auditoria_no_delete BEFORE DELETE ON expedicao_p4204_auditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'auditoria append-only'");
            }
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'mysql') {
            DB::unprepared('DROP TRIGGER IF EXISTS expedicao_p4204_auditoria_no_update');
            DB::unprepared('DROP TRIGGER IF EXISTS expedicao_p4204_auditoria_no_delete');
        }
        Schema::dropIfExists('expedicao_p4204_auditoria');
        Schema::dropIfExists('expedicao_p4204_idempotencia');
        Schema::dropIfExists('expedicao_p4204_ausencias');
        Schema::dropIfExists('expedicao_p4204_disponibilidade');
        Schema::dropIfExists('expedicao_p4204_intervalos');
        Schema::dropIfExists('expedicao_p4204_jornadas');
        Schema::dropIfExists('expedicao_p4204_turnos');
    }
};
