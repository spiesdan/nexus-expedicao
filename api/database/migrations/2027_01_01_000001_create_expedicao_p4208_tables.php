<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — rastreio/portal).
// Links públicos de rastreio (token/PIN só em hash) e auditoria append-only.
// Nenhuma tabela nova guarda GPS/PII: posições continuam em `positions`.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('expedicao_p4208_links')) {
            Schema::create('expedicao_p4208_links', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->uuid('uuid')->unique();
                $table->uuid('company_uuid');
                $table->uuid('order_uuid');
                $table->string('numero', 80);
                $table->char('token_hash', 64)->unique();
                $table->string('pin_hash', 255)->nullable();
                $table->boolean('exigir_pin')->default(false);
                $table->boolean('expor_provas')->default(false);
                $table->timestamp('expira_em');
                $table->timestamp('revogado_em')->nullable();
                $table->string('criado_por_tipo', 20)->default('api_key');
                $table->uuid('criado_por_uuid')->nullable();
                $table->unsignedInteger('consultas')->default(0);
                $table->timestamp('ultima_consulta_em')->nullable();
                $table->timestamps();

                $table->index(['company_uuid', 'order_uuid'], 'exp_p4208_links_org_order_idx');
                $table->index(['company_uuid', 'created_at'], 'exp_p4208_links_org_criado_idx');
                $table->index(['company_uuid', 'expira_em'], 'exp_p4208_links_org_expira_idx');
                $table->index('order_uuid', 'exp_p4208_links_order_idx');
            });
        }

        if (!Schema::hasTable('expedicao_p4208_auditoria')) {
            Schema::create('expedicao_p4208_auditoria', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->uuid('uuid')->unique();
                $table->uuid('company_uuid');
                $table->string('acao', 40);
                $table->string('recurso', 40);
                $table->string('recurso_id', 80)->nullable();
                $table->string('ator_tipo', 20)->default('api_key');
                $table->uuid('ator_uuid')->nullable();
                $table->json('detalhes')->nullable();
                $table->timestamp('criado_em')->useCurrent();

                $table->index(['company_uuid', 'criado_em'], 'exp_p4208_aud_org_data_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('expedicao_p4208_auditoria');
        Schema::dropIfExists('expedicao_p4208_links');
    }
};
