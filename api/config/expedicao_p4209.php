<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — settings/flags).
// Catálogo fechado (allowlist) de configurações por organização, flags de
// módulo (P7, desligadas por padrão) e provedores via secret. Nada aqui é
// ativado em produção: a ativação de cada módulo exige L10 (decisão de
// negócio + adendo LGPD). Ver docs/EXPEDICAO-P4-2-09-SETTINGS-RELATORIOS.md.

return [

    // Versão do contrato exposta em GET /v1/expedicao/settings.
    'versao_contrato' => 'p4209-v1',

    // Limites de requisição (fail-closed: 415/413/400/422).
    'max_body_bytes' => 16384,
    'auditoria_limite_max' => 200,
    'cache_ttl_s' => 300,

    // Relatórios sob demanda: janela máxima de consulta (dias) e padrão.
    'relatorios' => [
        'dias_default' => 7,
        'dias_max' => 92,
    ],

    /*
    |--------------------------------------------------------------------------
    | Categorias e campos (allowlist estrita)
    |--------------------------------------------------------------------------
    | tipo: bool | int | enum | lista | url | hora | fuso
    | Nenhum campo aceita segredo/credencial: provedores usam `segredos` abaixo.
    */
    'categorias' => [
        'mapa' => [
            'rotulo' => 'Mapa',
            'campos' => [
                'provedor' => ['tipo' => 'enum', 'padrao' => 'openstreetmap', 'opcoes' => ['openstreetmap', 'openfreemap', 'google', 'interno']],
                'tiles_url' => ['tipo' => 'url', 'padrao' => '', 'max' => 300],
                'geocodificador' => ['tipo' => 'enum', 'padrao' => 'osm', 'opcoes' => ['osm', 'google', 'interno', 'desligado']],
                'exibir_precisao' => ['tipo' => 'bool', 'padrao' => true],
                'distancia_max_km' => ['tipo' => 'int', 'padrao' => 500, 'min' => 1, 'max' => 2000],
            ],
        ],
        'notificacoes' => [
            'rotulo' => 'Notificações',
            'campos' => [
                'email_ativo' => ['tipo' => 'bool', 'padrao' => false],
                'sms_ativo' => ['tipo' => 'bool', 'padrao' => false],
                'push_ativo' => ['tipo' => 'bool', 'padrao' => false],
                'resumo_diario' => ['tipo' => 'bool', 'padrao' => false],
                'eventos' => [
                    'tipo' => 'lista',
                    'padrao' => [],
                    'opcoes' => ['pedido_publicado', 'pedido_despachado', 'entrega_concluida', 'tentativa_falha', 'atraso'],
                    'max_itens' => 5,
                ],
            ],
        ],
        'push' => [
            'rotulo' => 'Push',
            'campos' => [
                'provedor' => ['tipo' => 'enum', 'padrao' => 'desligado', 'opcoes' => ['desligado', 'fcm', 'apns']],
                'prioridade' => ['tipo' => 'enum', 'padrao' => 'normal', 'opcoes' => ['normal', 'alta']],
                'som' => ['tipo' => 'bool', 'padrao' => true],
                'silencio_inicio' => ['tipo' => 'hora', 'padrao' => '22:00'],
                'silencio_fim' => ['tipo' => 'hora', 'padrao' => '07:00'],
            ],
        ],
        'routing' => [
            'rotulo' => 'Roteirização',
            'campos' => [
                'motor' => ['tipo' => 'enum', 'padrao' => 'valhalla', 'opcoes' => ['valhalla', 'vroom', 'osrm', 'google', 'interno']],
                'velocidade_media_kmh' => ['tipo' => 'int', 'padrao' => 40, 'min' => 5, 'max' => 120],
                'considerar_trafego' => ['tipo' => 'bool', 'padrao' => false],
                'max_paradas' => ['tipo' => 'int', 'padrao' => 50, 'min' => 1, 'max' => 200],
            ],
        ],
        'dispatch' => [
            'rotulo' => 'Despacho',
            'campos' => [
                'modo' => ['tipo' => 'enum', 'padrao' => 'manual', 'opcoes' => ['manual', 'automatico']],
                'tentativas_maximas' => ['tipo' => 'int', 'padrao' => 3, 'min' => 1, 'max' => 10],
                'timeout_s' => ['tipo' => 'int', 'padrao' => 300, 'min' => 30, 'max' => 3600],
                'raio_busca_km' => ['tipo' => 'int', 'padrao' => 50, 'min' => 1, 'max' => 500],
            ],
        ],
        'orchestrator' => [
            'rotulo' => 'Orquestrador',
            'campos' => [
                'habilitado' => ['tipo' => 'bool', 'padrao' => false],
                'intervalo_min' => ['tipo' => 'int', 'padrao' => 15, 'min' => 5, 'max' => 1440],
                'lote_max' => ['tipo' => 'int', 'padrao' => 25, 'min' => 1, 'max' => 200],
                'respeitar_janela_motorista' => ['tipo' => 'bool', 'padrao' => true],
            ],
        ],
        'custom_fields' => [
            'rotulo' => 'Campos personalizados',
            'campos' => [
                'habilitado' => ['tipo' => 'bool', 'padrao' => false],
                'max_campos' => ['tipo' => 'int', 'padrao' => 0, 'min' => 0, 'max' => 50],
                'tipos_permitidos' => [
                    'tipo' => 'lista',
                    'padrao' => ['texto', 'numero', 'data'],
                    'opcoes' => ['texto', 'numero', 'data', 'booleano', 'selecao'],
                    'max_itens' => 5,
                ],
                'pii_permitida' => ['tipo' => 'bool', 'padrao' => false],
            ],
        ],
        'retencao' => [
            'rotulo' => 'Retenção (L5)',
            'campos' => [
                'posicao_dias' => ['tipo' => 'int', 'padrao' => 90, 'min' => 90, 'max' => 3650],
                'credencial_dias' => ['tipo' => 'int', 'padrao' => 30, 'min' => 30, 'max' => 3650],
                'ip_dias' => ['tipo' => 'int', 'padrao' => 90, 'min' => 90, 'max' => 3650],
                'idempotencia_dias' => ['tipo' => 'int', 'padrao' => 7, 'min' => 7, 'max' => 365],
                'uploads_dias' => ['tipo' => 'int', 'padrao' => 30, 'min' => 1, 'max' => 365],
            ],
        ],
        'provedores' => [
            'rotulo' => 'Provedores (via secret)',
            'campos' => [
                'google_maps_ativo' => ['tipo' => 'bool', 'padrao' => false],
                'fcm_ativo' => ['tipo' => 'bool', 'padrao' => false],
                'apns_ativo' => ['tipo' => 'bool', 'padrao' => false],
                'whatsapp_ativo' => ['tipo' => 'bool', 'padrao' => false],
                'smtp_ativo' => ['tipo' => 'bool', 'padrao' => false],
            ],
        ],
        'expedicao' => [
            'rotulo' => 'Parâmetros da Expedição',
            'campos' => [
                'limite_selecao' => ['tipo' => 'int', 'padrao' => 200, 'min' => 1, 'max' => 200],
                'tipo_transporte_padrao' => ['tipo' => 'enum', 'padrao' => 'carro', 'opcoes' => ['carro', 'moto', 'van', 'caminhao', 'bicicleta']],
                'exigir_confirmacao_motorista' => ['tipo' => 'bool', 'padrao' => true],
                'fuso_horario' => ['tipo' => 'fuso', 'padrao' => 'America/Sao_Paulo'],
            ],
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Provedores: o segredo vive só no ambiente (nunca no browser/log/tabela)
    |--------------------------------------------------------------------------
    | O GET de settings/provedores expõe apenas `segredo_configurado` (bool).
    */
    'provedores' => [
        'google_maps' => ['rotulo' => 'Google Maps', 'campo' => 'google_maps_ativo'],
        'fcm' => ['rotulo' => 'Firebase Cloud Messaging', 'campo' => 'fcm_ativo'],
        'apns' => ['rotulo' => 'Apple Push Notification service', 'campo' => 'apns_ativo'],
        'whatsapp' => ['rotulo' => 'WhatsApp', 'campo' => 'whatsapp_ativo'],
        'smtp' => ['rotulo' => 'SMTP', 'campo' => 'smtp_ativo'],
    ],
    'segredos' => [
        'google_maps' => (string) env('EXPEDICAO_P4209_GOOGLE_MAPS_SECRET', ''),
        'fcm' => (string) env('EXPEDICAO_P4209_FCM_SECRET', ''),
        'apns' => (string) env('EXPEDICAO_P4209_APNS_SECRET', ''),
        'whatsapp' => (string) env('EXPEDICAO_P4209_WHATSAPP_SECRET', ''),
        'smtp' => (string) env('EXPEDICAO_P4209_SMTP_SECRET', ''),
    ],

    /*
    |--------------------------------------------------------------------------
    | Flags por organização (P7) — todas desligadas por padrão
    |--------------------------------------------------------------------------
    | Ativar qualquer módulo exige L10 (decisão de negócio + adendo LGPD).
    | `p4_2_09_relatorios_settings` controla os endpoints de relatórios.
    */
    'flags' => [
        'p4_2_02_manutencao' => ['rotulo' => 'P4.2-02 Manutenção / inspeções / DVIR', 'padrao' => false],
        'p4_2_03_combustivel' => ['rotulo' => 'P4.2-03 Combustível / despesas', 'padrao' => false],
        'p4_2_04_turnos' => ['rotulo' => 'P4.2-04 Turnos / horas', 'padrao' => false],
        'p4_2_05_financeiro' => ['rotulo' => 'P4.2-05 Financeiro / caixa', 'padrao' => false],
        'p4_2_06_tarifas' => ['rotulo' => 'P4.2-06 Tarifas / quotes / geofences', 'padrao' => false],
        'p4_2_07_chat' => ['rotulo' => 'P4.2-07 Chat', 'padrao' => false],
        'p4_2_08_rastreio' => ['rotulo' => 'P4.2-08 Rastreio / portal', 'padrao' => false],
        'p4_2_09_relatorios_settings' => ['rotulo' => 'P4.2-09 Relatórios / settings', 'padrao' => false],
        'p4_2_10_telemetria' => ['rotulo' => 'P4.2-10 Telemetria', 'padrao' => false],
        'p4_2_11_adjacentes' => ['rotulo' => 'P4.2-11 Módulos adjacentes', 'padrao' => false],
    ],

    // Flag que libera os relatórios sob demanda (GET /v1/expedicao/relatorios/*).
    'flag_relatorios' => 'p4_2_09_relatorios_settings',

];
