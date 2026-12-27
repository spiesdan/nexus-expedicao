# Sizing inicial da Zona AGPL

Referência conservadora para dimensionar **a zona AGPL** (API FrankenPHP/Octane,
queue, scheduler, socket, MySQL 8.4, Valkey 8.1 (compatível com Redis), ingress Caddy). É ponto de
partida, não promessa de SLA: meça no seu staging (`docker stats`, latência,
fila) antes de instância real.

## Perfis sugeridos (zona isolada)

| Perfil | vCPU | RAM | Disco SSD | Observação |
|---|---|---|---|---|
| Staging sintético local | 2 | 4 GB | 40 GB | 7 containers, sem carga real; sobe em minutos |
| Self-host pequeno (real, 1 tenant) | 4 | 8 GB | 80 GB | API + fila + socket no mesmo host; TLS/firewall do controlador |
| Self-host médio (real, poucos tenants) | 8 | 16 GB | 160 GB | separe MySQL/Valkey em volume/host dedicado e monitore fila |

Multi-arch (`linux/amd64`/`linux/arm64`) é suportado pela imagem; os limites
acima valem para ambos com folga para picos.

## Como estimar disco

- **Uploads/provas**: `bytes ≈ nº de provas por mês × tamanho médio × retenção
  (meses)`. Limite por arquivo: 8 MiB (`EXPEDICAO_UPLOAD_MAX_BYTES`); retenção
  default da zona: 30 dias (`EXPEDICAO_UPLOAD_RETENTION_DAYS`, expurgo diário).
  Exemplo: 2.000 provas/mês × 1,5 MiB × 1 mês ≈ 3 GB (só ilustrativo; ajuste
  ao seu volume).
- **MySQL**: cresce com pedidos, waypoints, eventos e auditoria; reserve ao
  menos 20 GB para base + binlogs/backups locais no perfil pequeno e monitore
  `information_schema.tables`. `--skip-log-bin` está ativo no staging.
- **Imagens Docker**: API ≈ 1,5–2,5 GB descompactada (FrankenPHP/PHP + vendor),
  socket ≈ 150–250 MB, MySQL ≈ 1,1 GB, Valkey/Caddy ≈ 100 MB cada. Reserve
  ~2× o tamanho das imagens para atualização por digest e rollback.
- **Logs**: vão para `stdout` (LOG_CHANNEL=stdout, LOG_LEVEL=info); dimensione
  o coletor de logs do host, não um volume na zona.

## CPU/RAM por componente (ordem de grandeza)

- **application (Octane/FrankenPHP)**: 1–2 vCPU e 1–2 GB é o que mais pesa em
  pico de requisições; `pm.max_requests` via `--max-requests=1000`.
- **queue / scheduler**: leves em regime normal; a fila cresce com exports,
  webhooks e jobs de geocodificação/relatórios (CPU sobe nesses picos).
- **socket**: centenas de conexões cabem em <512 MB; escala com conexões
  simultâneas.
- **MySQL**: RAM mínima 1–2 GB (buffer pool ~50–60% da RAM do container no
  perfil médio); Valkey com `appendonly yes`, ~256 MB basta para cache/fila.

## Medição no staging

```bash
docker stats --no-stream $(docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging ps -q)
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging ps
```

O relatório de evidência do staging registra a saída de `docker stats` e o
tempo de subida/healthchecks no commit exato. **Sizing de carga real (teste de
carga, pico de fila, crescimento de banco) não foi medido em P1** e deve ser
refeito com dados sintéticos de volume antes de qualquer instância real.
