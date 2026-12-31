<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — settings/flags).
// Tabelas por organização (company_uuid): configurações (overrides sobre o
// catálogo fechado), flags de módulo (P7, default false) e auditoria
// append-only das alterações de settings/flags.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('expedicao_p4209_configuracoes')) {
            Schema::create('expedicao_p4209_configuracoes', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->uuid('company_uuid');
                $table->string('categoria', 40);
                $table->string('chave', 80);
                $table->json('valor');
                $table->uuid('atualizado_por_uuid')->nullable();
                $table->timestamps();

                $table->unique(['company_uuid', 'categoria', 'chave'], 'exp_p4209_cfg_org_cat_chave_unique');
                $table->index(['company_uuid', 'categoria'], 'exp_p4209_cfg_org_cat_idx');
            });
        }

        if (!Schema::hasTable('expedicao_p4209_flags')) {
            Schema::create('expedicao_p4209_flags', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->uuid('company_uuid');
                $table->string('flag', 80);
                $table->boolean('habilitada')->default(false);
                $table->uuid('atualizado_por_uuid')->nullable();
                $table->timestamps();

                $table->unique(['company_uuid', 'flag'], 'exp_p4209_flags_org_flag_unique');
            });
        }

        if (!Schema::hasTable('expedicao_p4209_auditoria')) {
            Schema::create('expedicao_p4209_auditoria', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->uuid('uuid')->unique();
                $table->uuid('company_uuid');
                $table->string('ator_tipo', 20)->default('api_key');
                $table->uuid('ator_uuid')->nullable();
                $table->string('acao', 60);
                $table->string('recurso', 100);
                $table->json('antes')->nullable();
                $table->json('depois')->nullable();
                $table->timestamp('criado_em')->useCurrent();

                $table->index(['company_uuid', 'criado_em'], 'exp_p4209_aud_org_data_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('expedicao_p4209_auditoria');
        Schema::dropIfExists('expedicao_p4209_flags');
        Schema::dropIfExists('expedicao_p4209_configuracoes');
    }
};
