# Backup, restore e rotação — Zona AGPL (staging sintético e self-host)

Procedimento da zona AGPL. Em P1 os volumes contêm **apenas dados
sintéticos**; o ensaio abaixo é de staging. Em instância real, o controlador
define retenção, cifragem e destino fora do host.

## O que entra no backup

| Item | Onde vive | Observação |
|---|---|---|
| Banco MySQL | volume `expedicao_db` | `mysqldump --single-transaction --routines --triggers` |
| Storage privado | volume `expedicao_storage` (`/fleetbase/api/storage/app`) | provas/documentos ficam em `expedicao-uploads/`; não há disco público |
| Configuração/segredos | `.env.staging` ou `.env` local, fora do git | `APP_KEY`, `DB_PASSWORD`, `REDIS_PASSWORD`, `SOCKETCLUSTER_AUTH_KEY`, `EXPEDICAO_GATE_SECRET` (+ `_PREVIOUS`) |
| Código/imagens | commit + digests do CI | reconstruível pelo repo; registre no backup o mapa `commit ↔ digest` |

Valkey (compatível com Redis) guarda cache/fila/agendamentos; não é fonte da verdade, mas em produção
real pode ser incluído (`BGSAVE` + cópia do volume) para não perder fila.
O arquivo `.env.staging` nunca vai para o git (`compose/staging/.env.staging*`
está no `.gitignore`).

## Backup (staging sintético)

```bash
COMPOSE="docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging"
mkdir -p backups
TS=$(date -u +%Y%m%dT%H%M%SZ)
# O container MySQL usa MYSQL_RANDOM_ROOT_PASSWORD (não há MYSQL_ROOT_PASSWORD no
# ambiente). O dump usa o usuário da aplicação (expedicao), dono do banco:
$COMPOSE exec -T database sh -c 'exec mysqldump -uexpedicao -p"$MYSQL_PASSWORD" --single-transaction --routines --triggers --no-tablespaces expedicao' \
  | gzip -9 > "backups/expedicao-db-$TS.sql.gz"
docker run --rm -v nexus-expedicao-staging_expedicao_storage:/data:ro -v "$PWD/backups":/out alpine:3.20 \
  tar -czf "/out/expedicao-storage-$TS.tar.gz" -C /data .
sha256sum "backups/expedicao-db-$TS.sql.gz" "backups/expedicao-storage-$TS.tar.gz" > "backups/SHA256SUMS-$TS"
```

O nome do volume pode variar com o projeto do compose; confira com
`docker volume ls | grep expedicao_storage`. O `MYSQL_PASSWORD` está no `.env`
do container `database` (gerenciado pelo compose), não no shell do host.

## Restore (staging sintético, destino limpo)

```bash
COMPOSE="docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging"
$COMPOSE down -v                   # staging: destrói volumes SINTÉTICOS e recria do zero
$COMPOSE up -d database cache      # database sobe vazio (o entrypoint cria o schema DB)
# aguarde database healthy (docker compose ps)
gzip -dc backups/expedicao-db-<TS>.sql.gz \
  | $COMPOSE exec -T database sh -c 'exec mysql -uexpedicao -p"$MYSQL_PASSWORD" expedicao'
$COMPOSE up -d application        # cria o volume expedicao_storage
docker run --rm -v nexus-expedicao-staging_expedicao_storage:/data -v "$PWD/backups":/in:ro alpine:3.20 \
  tar -xzf "/in/expedicao-storage-<TS>.tar.gz" -C /data
$COMPOSE up -d
$COMPOSE exec -T application php artisan migrate --force   # idempotente se o dump já as tinha
curl -fsS http://127.0.0.1:8088/source.json >/dev/null && echo "restore OK: /source.json 200"
$COMPOSE ps
```

(O restore acima prova o dump em banco vazio; para banco já existente em
staging, pare aplicação/fila/scheduler antes ou recrie os volumes sintéticos.
Nunca faça `down -v` fora do staging sintético.)

Registro mínimo do ensaio no relatório: comandos executados, tamanho e sha256
dos arquivos, saída de `ps`/`curl` após o restore. Em P1 o restore é validado
em staging sintético; **restore de produção real exige janela e aprovação do
controlador** (fora do escopo desta rodada).

## Rotação de segredos

- **Gate (`EXPEDICAO_GATE_SECRET`)**: gere novo segredo (>=32 chars), mova o
  atual para `EXPEDICAO_GATE_SECRET_PREVIOUS`, atualize o emissor (BFF/extensão)
  e reinicie a aplicação; remova o `_PREVIOUS` após a janela de transição. O
  verificador aceita os dois segredos durante a rotação.
- **DB/Valkey/Socket**: altere no serviço e no `.env` na mesma janela; recrie os
  containers dependentes. O Valkey exige `--requirepass` igual em `cache` e nos
  clientes.
- **APP_KEY**: trocar invalida dados cifrados com a chave antiga; só rotacione
  com plano de re-cifragem.
- **LEGAL_*/`EXPEDICAO_BFF_ORIGINS`**: mudança de configuração, sem segredo;
  reinicie a aplicação e confira `/source.json`.

## Retenção

Defaults da zona: uploads expurgados após 30 dias
(`EXPEDICAO_UPLOAD_RETENTION_DAYS`, comando `expedicao:purge-uploads` diário);
logs em `stdout` sem PII/segredo. Retenção legal do controlador (posição 90
dias, credencial 30 dias, IP 90 dias, idempotência/fila 7 dias) é definida no
Nexus/BFF e nos documentos do controlador; backups seguem a rotação definida
pelo controlador e devem ser testados periodicamente.
