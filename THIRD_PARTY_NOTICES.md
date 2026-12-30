# THIRD_PARTY_NOTICES — Nexus Expedição (Zona AGPL)

**Gerado por:** `scripts/notices.py` a partir de `api/composer.lock`, `socket/package-lock.json`,
`console/pnpm-lock.yaml` e dos pinos de `UPSTREAM.md`. **Não edite à mão:** rode o gerador e commite o resultado.
O CI (`ci.yml`) falha se este arquivo divergir dos lockfiles.

Este arquivo responde aos avisos de terceiros citados em `NOTICE`, `README.md`,
`MODIFICATIONS.md` e `docker/Dockerfile:69`, e é servido pela rota pública
`/source/third-party` (ver `docs/SOURCE-OFFER.md`). Ele cobre os componentes
efetivamente distribuídos pela zona (API/imagens) e os submódulos fixados. Os
textos integrais das licenças estão nos repositórios/pacotes de origem; quando
um componente é distribuído dentro da imagem Docker, o texto acompanha o pacote
instalado (Composer/NPM) ou a imagem base correspondente.

## 1. Licença deste repositório

- **Nexus Expedição — Zona AGPL:** `AGPL-3.0-or-later` (`LICENSE`), derivada de
  Fleetbase/Fleet-Ops (atribuição nominativa; não afiliada nem endossada).
- **Copyright:** modificações (C) 2026 Nexus Expedição contributors; código base
  (C) Fleetbase Pte Ltd. e autores upstream. Detalhe em `NOTICE` e `UPSTREAM.md`.

## 2. Submódulos Fleetbase fixados por commit

| Caminho | Repositório público | Commit fixado | Licença | Papel |
|---|---|---|---|---|
| `packages/core-api` | https://github.com/fleetbase/core-api | `6c16207c4578a42ba16a2a7ed39754919be90bbb` | AGPL-3.0-or-later | identidade, company scoping, API/arquivos/webhooks |
| `packages/fleetops` | https://github.com/fleetbase/fleetops | `2a3f4214c397ed9978c8714888b3044866ced628` | AGPL-3.0-or-later | domínio logístico (Orders/Manifests/Proofs/frota) |
| `packages/fleetops-data` | https://github.com/fleetbase/fleetops-data | `30ac97c7ed6e1f7c535e0dfff894fbe7b46aba55` | AGPL-3.0-or-later | dados/modelos auxiliares upstream |
| `packages/iam-engine` | https://github.com/fleetbase/iam-engine | `adc550f8ef6053c32f9fc6096641b28f73d6a6b9` | AGPL-3.0-or-later | UI Ember de IAM |
| `packages/ember-core` | https://github.com/fleetbase/ember-core | `0d9d86aa420f4e8b5563df6a77e08cb212ff9f16` | AGPL-3.0-or-later | base Ember do console (P3.0) |
| `packages/ember-ui` | https://github.com/fleetbase/ember-ui | `49c9046ced410abfc7cc9206e8cd7ec3a12102ea` | AGPL-3.0-or-later | UI Ember do console (P3.0) |
| `packages/fleetbase-extensions-indexer` | https://github.com/fleetbase/fleetbase-extensions-indexer | `db26b8add36a53345997fe6263ef5b6a151c712f` | AGPL-3.0-or-later | indexer de extensões (P3.0) |
| `packages/valhalla` | https://github.com/fleetbase/valhalla | `e6c74f7b2f5ec4e9422e49877212903f9e23f00d` | AGPL-3.0-or-later | extensão de roteamento Valhalla |
| `packages/vroom` | https://github.com/fleetbase/vroom | `e90892054b4c32ad7f453624e03bd32bd07f7b27` | AGPL-3.0-or-later | extensão de otimização VROOM |
| `packages/ledger` | https://github.com/fleetbase/ledger | `d1e30f194250758d9f5f0388e726211f227b7368` | AGPL-3.0-or-later | extensão contábil/caixa (A-06) |

Submódulos ainda removidos/desligados em P3.0 (fora do escopo ou hosted/registry/
IA/portal): `ai`, `customer-portal`, `dev-engine`, `pallet`, `registry-bridge`,
`storefront`. O console Ember e as dependências `ember-core`/`ember-ui`/
`fleetbase-extensions-indexer` foram reincorporados em 2026-12-30 no pin
upstream `fleetbase/fleetbase @ bf22d431…` (ver `UPSTREAM.md`).

### 2.1 Família Fleetbase em `api/composer.lock` (inclui transitivos)

Além dos cinco pacotes Fleetbase citados em `UPSTREAM.md` (`core-api`,
`fleetops-api`, `ledger-api`, `valhalla-api`, `vroom-api`), o lock traz três
pacotes transitivos da família Fleetbase que também são declarados aqui:

| Pacote | Versão no lock | Licença | Origem |
|---|---|---|---|
| `fleetbase/countries` | 0.9.1 | BSD-3-Clause | https://github.com/fleetbase/countries @ `ba3a10a6b30bb8af767c76b8979e7de864075cf7` |
| `fleetbase/laravel-mysql-spatial` | 2.0.0 | MIT | https://github.com/fleetbase/laravel-mysql-spatial @ `918140ddec5c5f4cc1b5b57411f1497a44e50494` |
| `fleetbase/twilio` | 6.0.0 | MIT | https://github.com/fleetbase/laravel-twilio @ `709f273e14ba51ee31276e24cfe39f556e889f9a` |

## 3. Imagens, runtime e ferramentas de build

Imagens de terceiros fixadas por digest nos arquivos do repositório
(`docker/Dockerfile`, `socket/Dockerfile`, `docker/httpd/Dockerfile`,
`compose/staging/docker-compose.yml`):

| Componente | Onde é usado | Licença | Fonte |
|---|---|---|---|
| `dunglas/frankenphp:1.14.2-php8.4.29-bookworm` | base da API (runtime FrankenPHP) | MIT (FrankenPHP) + PHP-3.01 + Debian | https://github.com/dunglas/frankenphp · https://github.com/php/php-src/blob/PHP-8.4.29/LICENSE |
| PHP 8.4 (`php:8.4`) | runtime da API | PHP-3.01 | https://www.php.net/license/3_01.txt |
| Composer 2 | instalação de dependências na imagem | MIT | https://github.com/composer/composer |
| `install-php-extensions` | instala extensões PHP na imagem | MIT | https://github.com/mlocati/docker-php-extension-installer |
| `libgeos/php-geos` @ `dfe1ab17b0f155cc315bc13c75689371676e02e1` | extensão PHP `geos` (build) | LGPL-2.1 (geos.c/php_geos.h extraídos da GEOS) + MIT (restante) | https://github.com/libgeos/php-geos/blob/dfe1ab17b0f155cc315bc13c75689371676e02e1/COPYING |
| GEOS (`libgeos-dev`) | biblioteca nativa do `php-geos` | LGPL-2.1 | https://libgeos.org/ |
| `mysql:8.4-oracle` | banco do staging | GPL-2.0 com Universal FOSS Exception | https://github.com/mysql/mysql-server/blob/8.4/LICENSE |
| `valkey/valkey:8.1-alpine` | cache/fila do staging (compatível com Redis; substitui `redis:7.4`, RSALv2/SSPLv1) | BSD-3-Clause | https://github.com/valkey-io/valkey/blob/8.1/LICENSE |
| `caddy:2.10-alpine` | ingress do staging | Apache-2.0 | https://github.com/caddyserver/caddy |
| `node:22-alpine` | base do socket e do build do console | MIT (Node.js) + Alpine | https://github.com/nodejs/node/blob/main/LICENSE |
| `nginx:stable-alpine` | base do Dockerfile httpd e da imagem do console | BSD-2-Clause | https://github.com/nginx/nginx/blob/master/LICENSE |
| pnpm 11.0.9 (corepack) | instalação de dependências do console no build | MIT | https://github.com/pnpm/pnpm/blob/main/LICENSE |

Pacotes de sistema Debian/Alpine instalados pelas imagens base e pelos
`apt-get`/`apk` do Dockerfile mantêm as licenças de cada pacote (maioria
MIT/BSD/Apache-2.0/LGPL/GPL); os textos ficam em `/usr/share/doc/*/copyright`
dentro da própria imagem.

Removidos do build em 2026-12-27 (licença incompatível/desnecessária): o
binário `webdevops/go-crond` 23.12.0 (GPL-2.0) foi substituído pelo agendador
próprio `docker/scripts/run-scheduler.sh` (AGPL-3.0-or-later, executa
`php artisan schedule:run` a cada minuto); `pnpm` global não é mais instalado.
O cache do staging passou de `redis:7.4-alpine` (RSALv2 OR SSPLv1) para
`valkey/valkey:8.1-alpine` (BSD-3-Clause), compatível com o protocolo Redis.

### 3.1 Motores de roteamento (self-hosted, fora desta imagem)

A zona fala com motores internos por `ROUTING_API_HOST` (default
`http://valhalla:8002`); nenhum serviço hospedado da Fleetbase/Google é usado
por padrão. Quando o controlador sobe os motores, valem:

| Motor | Licença | Fonte |
|---|---|---|
| Valhalla | MIT | https://github.com/valhalla/valhalla/blob/master/COPYING |
| VROOM | BSD-2-Clause | https://github.com/VROOM-Project/vroom/blob/master/LICENSE |
| OSRM | BSD-2-Clause | https://github.com/Project-OSRM/osrm-backend/blob/master/LICENSE.TXT |

## 4. `api/composer.lock` — pacotes de runtime (PHP/Composer)

Os 234 pacotes abaixo são os de runtime (`packages`); os
38 pacotes de `packages-dev` (phpunit, faker, ignition etc.)
não são instalados na imagem (`composer install --no-dev`) e por isso não são
distribuídos. 2 pacote(s) sem metadado de licença no Packagist
foram resolvidos pelo arquivo de licença do commit fixado (seção 4.1).

| Pacote | Versão | Licença | Origem fixada |
|---|---|---|---|
| `aaronfrancis/fast-paginate` | v2.0.0 | MIT | https://github.com/aarondfrancis/fast-paginate/tree/a13cc25477c7327acb711767b18198722d6e2594 |
| `appstract/laravel-opcache` | 4.0.2 | MIT | https://github.com/appstract/laravel-opcache/tree/d2ce88cddda6af54c14d1f9ceaaf94b54f38f9d3 |
| `aws/aws-crt-php` | v1.2.7 | Apache-2.0 | https://github.com/awslabs/aws-crt-php/tree/d71d9906c7bb63a28295447ba12e74723bd3730e |
| `aws/aws-sdk-php` | 3.415.6 | Apache-2.0 | https://github.com/aws/aws-sdk-php/tree/ab74d191e79ed3cd940025e3d79f16786dfd03be |
| `aws/aws-sdk-php-laravel` | 3.11.0 | Apache-2.0 | https://github.com/aws/aws-sdk-php-laravel/tree/d55fe3329e5f4aad262a7757506913bb669644fd |
| `azure-oss/identity` | 1.0.4 | MIT | https://github.com/php-oss-for-azure/azure-identity-php/tree/ea794d1d766c2c03039479baa013b2ef10533a98 |
| `azure-oss/storage-blob` | 2.3.1 | MIT | https://github.com/php-oss-for-azure/azure-storage-blob-php/tree/2333cad9c507062a8ae5536b02ec1f8099f1d48e |
| `azure-oss/storage-blob-flysystem` | 2.2.2 | MIT | https://github.com/php-oss-for-azure/azure-storage-blob-flysystem-php/tree/85ae64006ae9b49dcec432cbfb95591a4b1c199b |
| `azure-oss/storage-blob-laravel` | 2.2.1 | MIT | https://github.com/php-oss-for-azure/azure-storage-blob-laravel-php/tree/d1c8d8ffa10057064dac8c6c1c4f5e1f6aa6598f |
| `azure-oss/storage-common` | 2.2.1 | MIT | https://github.com/php-oss-for-azure/azure-storage-common-php/tree/be9f2c36c2b16037aeab2762b40ebf807f1de5c9 |
| `barryvdh/laravel-dompdf` | v3.1.2 | MIT | https://github.com/barryvdh/laravel-dompdf/tree/ee3b72b19ccdf57d0243116ecb2b90261344dedc |
| `beste/clock` | 3.1.0 | MIT | https://github.com/beste/clock/tree/9818902960afc11d258c6d8a369e4a34aa6f9817 |
| `beste/in-memory-cache` | 1.6.0 | MIT | https://github.com/beste/in-memory-cache-php/tree/589fa552b3306438a4ccb8fd32e13ef93b16daea |
| `beste/json` | 1.8.0 | MIT | https://github.com/beste/json/tree/2424ee42e6e0397dc42776e37ca87add2fb0f35b |
| `brick/geo` | 0.7.2 | MIT | https://github.com/brick/geo/tree/725789f7c090235e230b9a666acf59e0fc7f8e24 |
| `brick/math` | 0.14.8 | MIT | https://github.com/brick/math/tree/63422359a44b7f06cae63c3b429b59e8efcc0629 |
| `carbonphp/carbon-doctrine-types` | 3.2.1 | MIT | https://github.com/CarbonPHP/carbon-doctrine-types/tree/5fa5eacafd9ef47c8c6ab9143fc901ba0194d3dc |
| `caseyamcl/guzzle_retry_middleware` | v2.13.0 | MIT | https://github.com/caseyamcl/guzzle_retry_middleware/tree/17c9299cde438b00bbeb099c6480319a81636a60 |
| `cknow/laravel-money` | v8.5.0 | MIT | https://github.com/cknow/laravel-money/tree/eda76ac0b7034bdeea40616021c9bb2d9568f8b3 |
| `composer/pcre` | 3.4.0 | MIT | https://github.com/composer/pcre/tree/d5a341b3fb61f3001970940afb1d332968a183ed |
| `composer/semver` | 3.6.2 | MIT | https://github.com/composer/semver/tree/b3f93f75858c53e9f064d1eacc6a8a00949ea643 |
| `cuyz/valinor` | 2.8.1 | MIT | https://github.com/CuyZ/Valinor/tree/4fbc7a331c46fcdee3125f2ede25c6188a26e182 |
| `defuse/php-encryption` | v2.4.0 | MIT | https://github.com/defuse/php-encryption/tree/f53396c2d34225064647a05ca76c1da9d99e5828 |
| `dflydev/dot-access-data` | v3.0.3 | MIT | https://github.com/dflydev/dflydev-dot-access-data/tree/a23a2bf4f31d3518f3ecb38660c95715dfead60f |
| `doctrine/inflector` | 2.1.1 | MIT | https://github.com/doctrine/inflector/tree/46351b6812b7b6d52b82c3efa5dfb786a198ec88 |
| `doctrine/lexer` | 3.0.3 | MIT | https://github.com/doctrine/lexer/tree/71d305eaa6480d3d3460c7d053d1da7749fa9cca |
| `dompdf/dompdf` | v3.1.6 | LGPL-2.1 | https://github.com/dompdf/dompdf/tree/6d4b4eb8500f7a786da8868ba463a71b725a4005 |
| `dompdf/php-font-lib` | 1.0.2 | LGPL-2.1-or-later | https://github.com/dompdf/php-font-lib/tree/a6e9a688a2a80016ac080b97be73d3e10c444c9a |
| `dompdf/php-svg-lib` | 1.0.2 | LGPL-3.0-or-later | https://github.com/dompdf/php-svg-lib/tree/8259ffb930817e72b1ff1caef5d226501f3dfeb1 |
| `dragonmantank/cron-expression` | v3.6.1 | MIT | https://github.com/dragonmantank/cron-expression/tree/4189372ffeff09bf14f731f67a9de90c7b413ebe |
| `edamov/pushok` | 0.19.1 | MIT | https://github.com/edamov/pushok/tree/34e97101ab4ead13ef3154cb389bca4d46dc0cba |
| `egulias/email-validator` | 4.0.5 | MIT | https://github.com/egulias/EmailValidator/tree/9bef884e12278a7b89b64adbfb9379c021d3c102 |
| `ezyang/htmlpurifier` | v4.19.1 | LGPL-2.1-or-later | https://github.com/ezyang/htmlpurifier/tree/5e0539132d934f936fbae2c88b55d58f9438623f |
| `fig/http-message-util` | 1.1.5 | MIT | https://github.com/php-fig/http-message-util/tree/9d94dc0154230ac39e5bf89398b324a86f63f765 |
| `firebase/php-jwt` | v7.3.1 | BSD-3-Clause | https://github.com/googleapis/php-jwt/tree/3fa0862d301f0a84395ae359332315206ae64bf3 |
| `fleetbase/core-api` | 2.1.1 | AGPL-3.0-or-later | https://github.com/fleetbase/core-api/tree/6c16207c4578a42ba16a2a7ed39754919be90bbb |
| `fleetbase/countries` | 0.9.1 | BSD-3-Clause | https://github.com/fleetbase/countries/tree/ba3a10a6b30bb8af767c76b8979e7de864075cf7 |
| `fleetbase/fleetops-api` | 0.8.1 | AGPL-3.0-or-later | https://github.com/fleetbase/fleetops/tree/2a3f4214c397ed9978c8714888b3044866ced628 |
| `fleetbase/laravel-mysql-spatial` | 2.0.0 | MIT | https://github.com/fleetbase/laravel-mysql-spatial/tree/918140ddec5c5f4cc1b5b57411f1497a44e50494 |
| `fleetbase/ledger-api` | 0.2.0 | AGPL-3.0-or-later | https://github.com/fleetbase/ledger/tree/d1e30f194250758d9f5f0388e726211f227b7368 |
| `fleetbase/twilio` | 6.0.0 | MIT | https://github.com/fleetbase/laravel-twilio/tree/709f273e14ba51ee31276e24cfe39f556e889f9a |
| `fleetbase/valhalla-api` | dev-main | AGPL-3.0-or-later | https://github.com/fleetbase/valhalla/tree/e6c74f7b2f5ec4e9422e49877212903f9e23f00d |
| `fleetbase/vroom-api` | dev-main | AGPL-3.0-or-later | https://github.com/fleetbase/vroom/tree/e90892054b4c32ad7f453624e03bd32bd07f7b27 |
| `fruitcake/php-cors` | v1.4.0 | MIT | https://github.com/fruitcake/php-cors/tree/38aaa6c3fd4c157ffe2a4d10aa8b9b16ba8de379 |
| `geo-io/interface` | v1.0.1 | MIT | https://github.com/geo-io/interface/tree/cf46fe7b013de20ab8b601238c7d91b480810644 |
| `geo-io/wkb-parser` | v1.0.2 | MIT | https://github.com/geo-io/wkb-parser/tree/d6c3101e6fa255c2a5064fedb33551c4d50e58f6 |
| `geocoder-php/chain-provider` | 4.6.0 | MIT | https://github.com/geocoder-php/chain-provider/tree/38e03ddb2c16ac3c964072f4f9d06837164341df |
| `geocoder-php/common-http` | 4.7.0 | MIT | https://github.com/geocoder-php/php-common-http/tree/4209be6c31946ed5a658f6240ab21faaf5413f61 |
| `geocoder-php/geo-plugin-provider` | 4.4.0 | MIT | https://github.com/geocoder-php/geo-plugin-provider/tree/0fffb478260d8c3ec6cb5388a67d0684b006191a |
| `geocoder-php/google-maps-places-provider` | 1.5.0 | MIT | https://github.com/geocoder-php/google-maps-places-provider/tree/eff3ced1b249d6a18418c47b3d7c90517879e0b0 |
| `geocoder-php/google-maps-provider` | 4.8.0 | MIT | https://github.com/geocoder-php/google-maps-provider/tree/587aac3647ebd2ce2090b613fc56c753b9dee9a7 |
| `giggsey/libphonenumber-for-php` | 9.0.46 | Apache-2.0 | https://github.com/giggsey/libphonenumber-for-php/tree/656d778c295d086af87171ef2055712ece453852 |
| `giggsey/locale` | 2.10.0 | MIT | https://github.com/giggsey/Locale/tree/c13d22635eac0e51d1dcd7f09b99fd7475209a51 |
| `google/apiclient` | v2.20.3 | Apache-2.0 | https://github.com/googleapis/google-api-php-client/tree/11f6b845bc044f44b5ffff3c03e008afcf3829af |
| `google/apiclient-services` | v0.471.0 | Apache-2.0 | https://github.com/googleapis/google-api-php-client-services/tree/430401d7a3f54ca60b2e3708c5369d1688578ce2 |
| `google/auth` | v1.56.1 | Apache-2.0 | https://github.com/googleapis/google-auth-library-php/tree/e69c613de20e26ac22ff5ebd45aedda35076c2e4 |
| `google/cloud-core` | v1.75.1 | Apache-2.0 | https://github.com/googleapis/google-cloud-php-core/tree/3e9eda4f0727c921b4aef80e35ac392e94162415 |
| `google/cloud-storage` | v1.51.0 | Apache-2.0 | https://github.com/googleapis/google-cloud-php-storage/tree/9ba3d5e8cbd53bf67fab644b5be310e719533def |
| `google/common-protos` | 4.15.0 | Apache-2.0 | https://github.com/googleapis/common-protos-php/tree/74893ae29540a7166dab074cee8b57e78c534702 |
| `google/gax` | v1.52.2 | BSD-3-Clause | https://github.com/googleapis/gax-php/tree/6a8e49afb97977ad76cfd9e0fe5ec2fb283459d7 |
| `google/grpc-gcp` | 0.5.0 | Apache-2.0 | https://github.com/GoogleCloudPlatform/grpc-gcp-php/tree/cecdf5ebe76a7b4e6e133a0c081f7be8ab274cd7 |
| `google/longrunning` | 0.9.1 | Apache-2.0 | https://github.com/googleapis/php-longrunning/tree/cd86d2c4bf939a74fc81cdf34a986159dcc832f7 |
| `google/protobuf` | v5.37.1 | BSD-3-Clause | https://github.com/protocolbuffers/protobuf-php/tree/6f62922d4227b0f6628e803c6c92fa852a46f0d9 |
| `graham-campbell/result-type` | v1.2.0 | MIT | https://github.com/GrahamCampbell/Result-Type/tree/adccca3324eece92ca35463648c12b9e6293c05b |
| `grpc/grpc` | 1.86.1 | Apache-2.0 | https://github.com/grpc/grpc-php/tree/a567ef7076dd10cbb88854df6ad82ad36806459d |
| `guzzlehttp/guzzle` | 7.19.2 | MIT | https://github.com/guzzle/guzzle/tree/aa93127dc199759e92aaba876cea19f9d1631fd7 |
| `guzzlehttp/promises` | 2.6.5 | MIT | https://github.com/guzzle/promises/tree/293a170c8f93052adda4a6b96d56f50e434fa36e |
| `guzzlehttp/psr7` | 2.13.9 | MIT | https://github.com/guzzle/psr7/tree/028e99fa327daac5d032c42c70d2f2c3eee69886 |
| `guzzlehttp/uri-template` | v1.0.11 | MIT | https://github.com/guzzle/uri-template/tree/d0058dccf4299d70c3d9da3378b8908b32780368 |
| `http-interop/http-factory-guzzle` | 1.2.1 | MIT | https://github.com/http-interop/http-factory-guzzle/tree/c2c859ceb05c3f42e710b60555f4c35b6a4a3995 |
| `igorw/get-in` | v1.0.3 | MIT | https://github.com/igorw/get-in/tree/170ded831f49abc6a6061f655aba9bdbcf7b8111 |
| `inkrot/php-compress-json` | v0.1.3 | BSD-2-Clause | https://github.com/inkrot/php-compress-json/tree/16226b495cd889a6069e8d93423480aea62dc6aa |
| `innoge/laravel-msgraph-mail` | v2.0.0 | MIT | https://github.com/InnoGE/laravel-msgraph-mail/tree/0d1ab4d7752ca3e86fcd5af76a66f45c9e37c1ca |
| `intervention/gif` | 4.2.4 | MIT | https://github.com/Intervention/gif/tree/c3598a16ebe7690cd55640c44144a9df383ea73c |
| `intervention/image` | 3.11.10 | MIT | https://github.com/Intervention/image/tree/af6e5cfa403233cec4c4347e475addcbdc5b8f07 |
| `jdorn/sql-formatter` | v1.2.17 | MIT | https://github.com/jdorn/sql-formatter/tree/64990d96e0959dff8e059dfcdc1af130728d92bc |
| `jean85/pretty-package-versions` | 2.1.1 | MIT | https://github.com/Jean85/pretty-package-versions/tree/4d7aa5dab42e2a76d99559706022885de0e18e1a |
| `jmikola/geojson` | 1.2.0 | MIT | https://github.com/jmikola/geojson/tree/e28f3855bb61a91aab32b74c176d76dd0b5658d7 |
| `kreait/firebase-php` | 7.24.1 | MIT | https://github.com/beste/firebase-php/tree/935292e2af33af0120654ce704f1dc8f1c03025b |
| `kreait/firebase-tokens` | 5.7.0 | MIT | https://github.com/beste/firebase-tokens-php/tree/606f4939203c90548ce8aecc381e0ef8612344cd |
| `kreait/laravel-firebase` | 6.2.0 | MIT | https://github.com/beste/laravel-firebase/tree/1928f8dbf7882f24f9d33eaf5d4bee24b2663981 |
| `laminas/laminas-diactoros` | 3.10.2 | BSD-3-Clause | https://github.com/laminas/laminas-diactoros/tree/b2c57f790a3e3157de8d97e9036a2a5483dde2be |
| `laravel-notification-channels/apn` | v6.5.0 | MIT | https://github.com/laravel-notification-channels/apn/tree/b792e056452311b279a6ad8395b05711a9ebedf4 |
| `laravel-notification-channels/fcm` | 5.1.0 | MIT | https://github.com/laravel-notification-channels/fcm/tree/a4df1477c2be07b96fb42b0e35eaf14dcd00ec41 |
| `laravel-notification-channels/twilio` | 4.2.0 | MIT | https://github.com/laravel-notification-channels/twilio/tree/31abf845e315dda8cd039bc433550d34df8df674 |
| `laravel/framework` | v12.78.0 | MIT | https://github.com/laravel/framework/tree/ad0d93eb6fcfb2a3236fe6f524ff37b0c496ae82 |
| `laravel/octane` | v2.28.0 | MIT | https://github.com/laravel/octane/tree/c6254f3e6e5da083b65ddd4f8fe9b99b82f2ea5d |
| `laravel/prompts` | v0.3.29 | MIT | https://github.com/laravel/prompts/tree/2620e1a43526a13e9e22a55fc5d3a681718e9ff2 |
| `laravel/sanctum` | v4.5.0 | MIT | https://github.com/laravel/sanctum/tree/a8f7ef1bd5f8b78159effa1ffae851b0dc72cd8b |
| `laravel/serializable-closure` | v2.2.0 | MIT | https://github.com/laravel/serializable-closure/tree/2bfb44e8af009b553ed2c060c94b0bc3c67b4769 |
| `laravel/socialite` | v5.33.0 | MIT | https://github.com/laravel/socialite/tree/8032bb1fa9d74aae54438f216e4d45db90d27ea9 |
| `laravel/tinker` | v2.11.1 | MIT | https://github.com/laravel/tinker/tree/c9f80cc835649b5c1842898fb043f8cc098dd741 |
| `lcobucci/clock` | 3.3.1 | MIT | https://github.com/lcobucci/clock/tree/db3713a61addfffd615b79bf0bc22f0ccc61b86b |
| `lcobucci/jwt` | 5.7.0 | BSD-3-Clause | https://github.com/lcobucci/jwt/tree/d7e47accd18c44268e1dcf01eec19f24d6904862 |
| `league/commonmark` | 2.11.5 | BSD-3-Clause | https://github.com/thephpleague/commonmark/tree/e2a3df68b1ab87afda1929016432f63f9c429809 |
| `league/config` | v1.2.0 | BSD-3-Clause | https://github.com/thephpleague/config/tree/754b3604fb2984c71f4af4a9cbe7b57f346ec1f3 |
| `league/event` | 2.3.0 | MIT | https://github.com/thephpleague/event/tree/062ebb450efbe9a09bc2478e89b7c933875b0935 |
| `league/flysystem` | 3.36.0 | MIT | https://github.com/thephpleague/flysystem/tree/f7fb152932f30072d573510cbd4dd657d6475b25 |
| `league/flysystem-aws-s3-v3` | 3.35.3 | MIT | https://github.com/thephpleague/flysystem-aws-s3-v3/tree/b03780cb97585ee7e48977f40ed599b33b751634 |
| `league/flysystem-google-cloud-storage` | 3.34.0 | MIT | https://github.com/thephpleague/flysystem-google-cloud-storage/tree/7ae8cd9ec58dd4b387ee1f7349e728ed8c455b09 |
| `league/flysystem-local` | 3.35.3 | MIT | https://github.com/thephpleague/flysystem-local/tree/a099b24dce160f3b2239043d13d47c4a1a214ea4 |
| `league/geotools` | 1.3.1 | MIT | https://github.com/thephpleague/geotools/tree/6aebc99f7b7dc8b928f815fa1db0217720def3ee |
| `league/mime-type-detection` | 1.17.0 | MIT | https://github.com/thephpleague/mime-type-detection/tree/f5f47eff7c48ed1003069a2ca67f316fb4021c76 |
| `league/oauth1-client` | v1.12.0 | MIT | https://github.com/thephpleague/oauth1-client/tree/aa8fe766f772f9233d6c06f9ef003fd8129e408d |
| `league/oauth2-server` | 8.5.5 | MIT | https://github.com/thephpleague/oauth2-server/tree/cc8778350f905667e796b3c2364a9d3bd7a73518 |
| `league/uri` | 7.10.1 | MIT | https://github.com/thephpleague/uri/tree/c376d3a2e99e6dee74708116fa8424dbec77021b |
| `league/uri-interfaces` | 7.10.1 | MIT | https://github.com/thephpleague/uri-interfaces/tree/fc6586f439980add067357477e4f6d7be4209ab0 |
| `lorisleiva/cron-translator` | v0.4.6 | MIT | https://github.com/lorisleiva/cron-translator/tree/082e3cd493de13bd5816bfdda484d07bb2326768 |
| `maatwebsite/excel` | 3.1.70 | MIT | https://github.com/SpartnerNL/Laravel-Excel/tree/b5cafdfcf7ec63924e83303763be8fcae340f70b |
| `maennchen/zipstream-php` | 3.1.2 | MIT | https://github.com/maennchen/ZipStream-PHP/tree/aeadcf5c412332eb426c0f9b4485f6accba2a99f |
| `markbaker/complex` | 3.0.2 | MIT | https://github.com/MarkBaker/PHPComplex/tree/95c56caa1cf5c766ad6d65b6344b807c1e8405b9 |
| `markbaker/matrix` | 3.0.1 | MIT | https://github.com/MarkBaker/PHPMatrix/tree/728434227fe21be27ff6d86621a1b13107a2562c |
| `masterminds/html5` | 2.13.0 | MIT | https://github.com/Masterminds/html5-php/tree/a0d4fa584963d60c6abef6606e1f11ad91df07fd |
| `milon/barcode` | v13.6.1 | LGPL-3.0 | https://github.com/milon/barcode/tree/c932657c259019bfc9f2f306e5538e0f87bef495 |
| `moneyphp/money` | v4.10.1 | MIT | https://github.com/moneyphp/money/tree/bb4fb84b5c1183e9c9a1c801d8d90ba7104e7e7a |
| `monolog/monolog` | 3.14.0 | MIT | https://github.com/Seldaek/monolog/tree/e371dd283fca4d46506428fef72ba85f49b60530 |
| `mossadal/math-parser` | v1.3.16 | LGPL-3.0 | https://github.com/mossadal/math-parser/tree/981b03ca603fd281049e092d75245ac029e13dec |
| `mtdowling/jmespath.php` | 2.11.0 | MIT | https://github.com/jmespath/jmespath.php/tree/eba15fffa2c76e272a41428548a0166d3075c35a |
| `nesbot/carbon` | 3.17.0 | MIT | https://github.com/CarbonPHP/carbon/tree/05dde16e4a413e72ac500454b4890fb5e4c27057 |
| `nette/caching` | v3.4.3 | BSD-3-Clause, GPL-2.0-only, GPL-3.0-only | https://github.com/nette/caching/tree/03619feb69580472ab0ba44c7730d4e74e68e86c |
| `nette/schema` | v1.4.0 | BSD-3-Clause, GPL-2.0-only, GPL-3.0-only | https://github.com/nette/schema/tree/af9fa8a86bfca9b02b10346220db26e62ef942ec |
| `nette/utils` | v4.1.7 | BSD-3-Clause, GPL-2.0-only, GPL-3.0-only | https://github.com/nette/utils/tree/08d394957db169a7295fcd455f63af200721610d |
| `nikic/php-parser` | v5.10.0 | BSD-3-Clause | https://github.com/nikic/PHP-Parser/tree/95d3450d7b8421795182fb4e310aa3c949423fa7 |
| `nunomaduro/termwind` | v2.4.1 | MIT | https://github.com/nunomaduro/termwind/tree/9b85ae4d802403bfc004ea633ce542bc262ee5c3 |
| `nyholm/psr7` | 1.8.3 | MIT | https://github.com/Nyholm/psr7/tree/26c1581611614447a5ff753a450390a23f3e323e |
| `paragonie/constant_time_encoding` | v3.1.5 | MIT | https://github.com/paragonie/constant_time_encoding/tree/ceed38ba49d98b85808edfc4f04750ff61eb9739 |
| `paragonie/random_compat` | v9.99.100 | MIT | https://github.com/paragonie/random_compat/tree/996434e5492cb4c3edcb9168db6fbb1359ef965a |
| `php-http/discovery` | 1.22.0 | MIT | https://github.com/php-http/discovery/tree/8fdd81fe05de32d28b33391771124a6080f6b8ce |
| `php-http/guzzle7-adapter` | 1.1.0 | MIT | https://github.com/php-http/guzzle7-adapter/tree/03a415fde709c2f25539790fecf4d9a31bc3d0eb |
| `php-http/httplug` | 2.4.1 | MIT | https://github.com/php-http/httplug/tree/5cad731844891a4c282f3f3e1b582c46839d22f4 |
| `php-http/promise` | 1.3.1 | MIT | https://github.com/php-http/promise/tree/fc85b1fba37c169a69a07ef0d5a8075770cc1f83 |
| `php-units-of-measure/php-units-of-measure` | v2.2.0 | MIT | https://github.com/PhpUnitsOfMeasure/php-units-of-measure/tree/cf1b83b1ef7615dd53f70864c9e7f496b1ec0fd1 |
| `phpoffice/phpspreadsheet` | 1.30.9 | MIT | https://github.com/PHPOffice/PhpSpreadsheet/tree/8046fafd702b3a5b92f6e2adcee9c30d6426ea65 |
| `phpoption/phpoption` | 1.10.0 | Apache-2.0 | https://github.com/schmittjoh/php-option/tree/67b192b6a42ec03944b972d6e633ddec78ad2c6d |
| `phpseclib/phpseclib` | 4.0.5 | MIT | https://github.com/phpseclib/phpseclib/tree/1b897b63639864ddc5506a806cb81162b16f7bef |
| `phrity/net-stream` | 1.3.0 | MIT | https://github.com/sirn-se/phrity-net-stream/tree/9105931b65ad90c75f4885a40b268b0f65802e3e |
| `phrity/net-uri` | 1.3.0 | MIT | https://github.com/sirn-se/phrity-net-uri/tree/3f458e0c4d1ddc0e218d7a5b9420127c63925f43 |
| `phrity/util-errorhandler` | 1.2.2 | MIT | https://github.com/sirn-se/phrity-util-errorhandler/tree/70a669cc22db2eed6a109ec66fd95168a4332c9b |
| `phrity/websocket` | 1.7.3 | ISC | https://github.com/sirn-se/websocket-php/tree/8a525da4457b599ab1960f24183f25626c96ce3c |
| `pragmarx/google2fa` | v8.0.3 | MIT | https://github.com/antonioribeiro/google2fa/tree/6f8d87ebd5afbf7790bde1ffc7579c7c705e0fad |
| `predis/predis` | v3.8.2 | MIT | https://github.com/predis/predis/tree/8ff5e849413ea5891fe64582dcb070467adfb748 |
| `psr/cache` | 3.0.0 | MIT | https://github.com/php-fig/cache/tree/aa5030cfa5405eccfdcb1083ce040c2cb8d253bf |
| `psr/clock` | 1.0.0 | MIT | https://github.com/php-fig/clock/tree/e41a24703d4560fd0acb709162f73b8adfc3aa0d |
| `psr/container` | 2.0.2 | MIT | https://github.com/php-fig/container/tree/c71ecc56dfe541dbd90c5360474fbc405f8d5963 |
| `psr/event-dispatcher` | 1.0.0 | MIT | https://github.com/php-fig/event-dispatcher/tree/dbefd12671e8a14ec7f180cab83036ed26714bb0 |
| `psr/http-client` | 1.0.3 | MIT | https://github.com/php-fig/http-client/tree/bb5906edc1c324c9a05aa0873d40117941e5fa90 |
| `psr/http-factory` | 1.1.0 | MIT | https://github.com/php-fig/http-factory/tree/2b4765fddfe3b508ac62f829e852b1501d3f6e8a |
| `psr/http-message` | 2.0 | MIT | https://github.com/php-fig/http-message/tree/402d35bcb92c70c026d1a6a9883f06b2ead23d71 |
| `psr/log` | 3.0.2 | MIT | https://github.com/php-fig/log/tree/f16e1d5863e37f8d8c2a01719f5b34baa2b714d3 |
| `psr/simple-cache` | 3.0.0 | MIT | https://github.com/php-fig/simple-cache/tree/764e0b3939f5ca87cb904f570ef9be2d78a07865 |
| `psy/psysh` | v0.12.24 | MIT | https://github.com/bobthecow/psysh/tree/ca0fdcf8a7617afa3adfdf1b5fef573dffb69ca1 |
| `ralouphie/getallheaders` | 3.0.3 | MIT | https://github.com/ralouphie/getallheaders/tree/120b605dfeb996808c31b6477290a714d356e822 |
| `ramsey/collection` | 2.1.1 | MIT | https://github.com/ramsey/collection/tree/344572933ad0181accbf4ba763e85a0306a8c5e2 |
| `ramsey/uuid` | 4.10.0 | MIT | https://github.com/ramsey/uuid/tree/f9aa3efc8015fcbc013d84d699583b268ccb593a |
| `react/event-loop` | v1.6.0 | MIT | https://github.com/reactphp/event-loop/tree/ba276bda6083df7e0050fd9b33f66ad7a4ac747a |
| `react/promise` | v3.3.0 | MIT | https://github.com/reactphp/promise/tree/23444f53a813a3296c1368bb104793ce8d88f04a |
| `resend/resend-php` | v0.14.0 | MIT | https://github.com/resend/resend-php/tree/d7900752bb9839421d40d9e66362bffb3ec07aac |
| `rize/uri-template` | 0.4.2 | MIT | https://github.com/rize/UriTemplate/tree/7ad22944daede547b4542e1c977ec4a81aa20832 |
| `rlanvin/php-rrule` | v2.6.0 | MIT | https://github.com/rlanvin/php-rrule/tree/2a389a9fa67dda58bc5a569a3264555152db3c49 |
| `s-ichikawa/laravel-sendgrid-driver` | 4.0.13 | MIT | https://github.com/s-ichikawa/laravel-sendgrid-driver/tree/58477b37953e560c5f5a44f6dec0db2669a88fe4 |
| `sabberworm/php-css-parser` | v9.5.0 | MIT | https://github.com/MyIntervals/PHP-CSS-Parser/tree/f284e63b6e891e0c28631e54ba06c3ed102a9ef3 |
| `sentry/sentry` | 4.40.0 | MIT | https://github.com/getsentry/sentry-php/tree/39f08352d655c63072cbac93ae6388c429107d89 |
| `sentry/sentry-laravel` | 4.32.0 | MIT | https://github.com/getsentry/sentry-laravel/tree/6cf9bf5def8426442a8ec215b138687eee4654eb |
| `spatie/browsershot` | 5.6.0 | MIT | https://github.com/spatie/browsershot/tree/41f338c4c62de601007ac47cd0d2274e139fee7f |
| `spatie/enum` | 3.13.0 | MIT | https://github.com/spatie/enum/tree/f1a0f464ba909491a53e60a955ce84ad7cd93a2c |
| `spatie/icalendar-generator` | 2.9.2 | MIT | https://github.com/spatie/icalendar-generator/tree/6fa4d5b20490afeebe711f6cad1733853c667aa2 |
| `spatie/laravel-activitylog` | 4.12.3 | MIT | https://github.com/spatie/laravel-activitylog/tree/2a2024fcac05628b0d1bfdbb1b94dda8b0661dc0 |
| `spatie/laravel-google-cloud-storage` | 2.4.1 | MIT | https://github.com/spatie/laravel-google-cloud-storage/tree/c145412e690d40ec4eb8aa8725c9c11c1f54460d |
| `spatie/laravel-package-tools` | 1.93.3 | MIT | https://github.com/spatie/laravel-package-tools/tree/7aeef26bd8d4909bec744dbf47aee7d1395588c1 |
| `spatie/laravel-pdf` | 1.9.0 | MIT | https://github.com/spatie/laravel-pdf/tree/65a803cb1fc2dcf9035eedfc53e58dcf19109864 |
| `spatie/laravel-permission` | 6.25.0 | MIT | https://github.com/spatie/laravel-permission/tree/d7d4cb0d58616722f1afc90e0484e4825155b9b3 |
| `spatie/laravel-responsecache` | 7.7.2 | MIT | https://github.com/spatie/laravel-responsecache/tree/039f8b9c2e2b2d838d0bfce32cfe52cf5d1cb8fc |
| `spatie/laravel-schedule-monitor` | 3.10.3 | MIT | https://github.com/spatie/laravel-schedule-monitor/tree/8731755b91d5d724a5bd2c7028e3d0c8c930e8a1 |
| `spatie/laravel-sluggable` | 3.8.1 | MIT | https://github.com/spatie/laravel-sluggable/tree/3624a2d7d8c8475d8561c53faf63f1af583ef76c |
| `spatie/temporary-directory` | 2.4.1 | MIT | https://github.com/spatie/temporary-directory/tree/61dcb6b6d337b5b3d2e8ff0996fa7ed5f13aba11 |
| `spomky-labs/pki-framework` | 1.7.0 | MIT | https://github.com/Spomky-Labs/pki-framework/tree/1b1f82dcc32c7d88257d73262899748160bbf135 |
| `sqids/sqids` | 0.4.1 | MIT | https://github.com/sqids/sqids-php/tree/ff3d1214c0c2119ae4b676cc00f3abb22f61da42 |
| `stripe/stripe-php` | v17.6.1 | MIT | https://github.com/stripe/stripe-php/tree/3b847b1612f1cdadde4254cf81c743ad7d3b12fe |
| `symfony/cache` | v7.4.27 | MIT | https://github.com/symfony/cache/tree/3c9eab0b094f9eb899272342fc7cef9be2593427 |
| `symfony/cache-contracts` | v3.8.1 | MIT | https://github.com/symfony/cache-contracts/tree/af26a91232085b7edd4e04be62f75e7c25159ece |
| `symfony/clock` | v8.2.0 | MIT | https://github.com/symfony/clock/tree/7e6b34563da2870b8041066a12f21e2f69101458 |
| `symfony/console` | v7.4.27 | MIT | https://github.com/symfony/console/tree/a5f72697a935ddf0a5ed58ce61f457a8a5c796e6 |
| `symfony/css-selector` | v8.2.1 | MIT | https://github.com/symfony/css-selector/tree/8eac8b05530c233c73fd63e939dcab1e60a028fc |
| `symfony/deprecation-contracts` | v3.8.1 | MIT | https://github.com/symfony/deprecation-contracts/tree/feb1edf4e546af3b85c5caebe8359a20db230ca3 |
| `symfony/error-handler` | v7.4.27 | MIT | https://github.com/symfony/error-handler/tree/8f4b1a67cce4706fe90e591caaeaf3982697d90b |
| `symfony/event-dispatcher` | v8.2.1 | MIT | https://github.com/symfony/event-dispatcher/tree/9ccf0f4703ad971e669055ef23312cce6800f830 |
| `symfony/event-dispatcher-contracts` | v3.8.1 | MIT | https://github.com/symfony/event-dispatcher-contracts/tree/658e29751424da3ef4758c60f769e59d1b2981eb |
| `symfony/filesystem` | v8.2.2 | MIT | https://github.com/symfony/filesystem/tree/600ad97ef5c2c8eebc200f0e962b049b1a1df43a |
| `symfony/finder` | v7.4.27 | MIT | https://github.com/symfony/finder/tree/96a6702a7a52b7c6d90788eb601f3741bbc494f3 |
| `symfony/http-foundation` | v7.4.27 | MIT | https://github.com/symfony/http-foundation/tree/fd087d43a4f723090e3675bb20bed43bd0e9c702 |
| `symfony/http-kernel` | v7.4.27 | MIT | https://github.com/symfony/http-kernel/tree/1e54aa00c01d804e6ce25be087a71313c75c76f0 |
| `symfony/mailer` | v7.4.27 | MIT | https://github.com/symfony/mailer/tree/e3d9a05f226a1359a1b711f5dd886572b058e5e5 |
| `symfony/mailgun-mailer` | v7.4.26 | MIT | https://github.com/symfony/mailgun-mailer/tree/4a93eb16891ccc84e16885c927a65636633474fc |
| `symfony/mime` | v7.4.27 | MIT | https://github.com/symfony/mime/tree/002f430e3b99a6295979f32ea5b9c735d77ebcb9 |
| `symfony/options-resolver` | v8.2.0 | MIT | https://github.com/symfony/options-resolver/tree/0a2aa769aced59924bbf5a370aa3def83c836a0f |
| `symfony/polyfill-ctype` | v1.37.0 | MIT | https://github.com/symfony/polyfill-ctype/tree/141046a8f9477948ff284fa65be2095baafb94f2 |
| `symfony/polyfill-deepclone` | v1.44.1 | MIT | https://github.com/symfony/polyfill-deepclone/tree/cd7a13b7105f67b3a4c72fc1ba7809053804353a |
| `symfony/polyfill-intl-grapheme` | v1.44.1 | MIT | https://github.com/symfony/polyfill-intl-grapheme/tree/68f4e4ee12c3f5195dc32ba01e9a2fb56c998ea9 |
| `symfony/polyfill-intl-idn` | v1.43.0 | MIT | https://github.com/symfony/polyfill-intl-idn/tree/533d68cf99c8f8ee2e8893c59ed59192e92cfd74 |
| `symfony/polyfill-intl-normalizer` | v1.43.0 | MIT | https://github.com/symfony/polyfill-intl-normalizer/tree/ebd57ccc7edb93d632e184efbe7693d2517bab3b |
| `symfony/polyfill-mbstring` | v1.44.1 | MIT | https://github.com/symfony/polyfill-mbstring/tree/405fab322b57b5de45db8af1b1ef00d2190c8637 |
| `symfony/polyfill-php80` | v1.43.0 | MIT | https://github.com/symfony/polyfill-php80/tree/9c6a5d6b01ca51d486c813e9a9c0ed55f208bb74 |
| `symfony/polyfill-php82` | v1.43.0 | MIT | https://github.com/symfony/polyfill-php82/tree/843bbe8b2a7934307b749751eede0f111f5d1cfc |
| `symfony/polyfill-php83` | v1.44.1 | MIT | https://github.com/symfony/polyfill-php83/tree/8d93f651f4021e21a5f4bf8d993062bd7665d1b0 |
| `symfony/polyfill-php84` | v1.43.0 | MIT | https://github.com/symfony/polyfill-php84/tree/22c6548499cbe5c5bb072fc0c42312dff062a015 |
| `symfony/polyfill-php85` | v1.44.0 | MIT | https://github.com/symfony/polyfill-php85/tree/94c794cb5ba51784bc259f11e9f128593297d8dc |
| `symfony/polyfill-time` | v1.42.0 | MIT | https://github.com/symfony/polyfill-time/tree/ac9f1ed802dd58f37e720388130c088434aa09fc |
| `symfony/polyfill-uuid` | v1.43.0 | MIT | https://github.com/symfony/polyfill-uuid/tree/b23ff8245cc5c4479ea2be3d0132d2e6dd433993 |
| `symfony/postmark-mailer` | v7.4.24 | MIT | https://github.com/symfony/postmark-mailer/tree/f5d3a95f062bcdb9941a4a56df705bef479a1246 |
| `symfony/process` | v7.4.27 | MIT | https://github.com/symfony/process/tree/78d3d82468c38702c3ab14afdb5429cf24a5f7c4 |
| `symfony/property-access` | v7.4.27 | MIT | https://github.com/symfony/property-access/tree/68d575d42255d83eefc5abf3aa3e7e6d91ce1ae7 |
| `symfony/property-info` | v8.1.15 | MIT | https://github.com/symfony/property-info/tree/923d71257b56972d3a4ce048ec2d12c48ffae3ea |
| `symfony/psr-http-message-bridge` | v7.4.27 | MIT | https://github.com/symfony/psr-http-message-bridge/tree/2f7e2b5c602d3341e031a79738e17aabba2fc5b2 |
| `symfony/routing` | v7.4.27 | MIT | https://github.com/symfony/routing/tree/5ee3c5828c1ed99e1b2e44b8baff96072d7ac1d1 |
| `symfony/serializer` | v7.4.27 | MIT | https://github.com/symfony/serializer/tree/3218a8720e83838f9b0343581b775145463ee5de |
| `symfony/service-contracts` | v3.8.1 | MIT | https://github.com/symfony/service-contracts/tree/052852a96fd5e5ebdb617dba22031e41a3300fb5 |
| `symfony/string` | v8.2.2 | MIT | https://github.com/symfony/string/tree/ec5772c79eb8ed2d3467b88ba407f25bec5e1c43 |
| `symfony/translation` | v8.1.15 | MIT | https://github.com/symfony/translation/tree/7cdf35fc82029116354501a4fd5041eb9c6a3d36 |
| `symfony/translation-contracts` | v3.8.1 | MIT | https://github.com/symfony/translation-contracts/tree/0a3ae917402632fcba2aeddae9c98332f3d7dd05 |
| `symfony/type-info` | v8.2.1 | MIT | https://github.com/symfony/type-info/tree/4fa285725e6920c2e86600018b34f78770759839 |
| `symfony/uid` | v7.4.26 | MIT | https://github.com/symfony/uid/tree/92cb6f0e2017f74ecb289b0f9182c1078584391b |
| `symfony/var-dumper` | v7.4.26 | MIT | https://github.com/symfony/var-dumper/tree/00202824a5ab9d2db841a6ead8b869f7692180b5 |
| `symfony/var-exporter` | v8.2.2 | MIT | https://github.com/symfony/var-exporter/tree/c92a25ec1bd1533bf3459ef1f7e20453c61f903a |
| `tijsverkoyen/css-to-inline-styles` | v2.4.0 | BSD-3-Clause | https://github.com/tijsverkoyen/CssToInlineStyles/tree/f0292ccf0ec75843d65027214426b6b163b48b41 |
| `toin0u/geocoder-laravel` | 13.2.2 | MIT | https://github.com/geocoder-php/GeocoderLaravel/tree/7f80d3761b25ce836907d8df6440d014aa9f6042 |
| `twilio/sdk` | 8.15.1 | MIT | https://github.com/twilio/twilio-php/tree/db454d04db19f7af749b639eac744867047bcb60 |
| `vlucas/phpdotenv` | v5.8.1 | BSD-3-Clause | https://github.com/phpdotenv/phpdotenv/tree/ba37876e98122ca15151247ce1187d20ee8bf4e0 |
| `voku/portable-ascii` | 2.1.1 | MIT | https://github.com/voku/portable-ascii/tree/8e1051fe39379367aecf014f41744ce7539a856f |
| `web-token/jwt-library` | 4.4.0 | MIT | https://github.com/web-token/jwt-library/tree/72aa2ebbd6ff7e53d411346e7a27dfcd53e4ccf4 |
| `web-token/jwt-rsa15` | 4.4.0 | MIT | https://github.com/web-token/jwt-rsa15/tree/bce451b280715f502d46f0882b5311b964015c19 |
| `web-token/jwt-unsecured` | 4.4.0 | MIT | https://github.com/web-token/jwt-unsecured/tree/d0e63e289da9b654275d93bcf9292c0c8e5971b3 |
| `webit/eval-math` | 1.0.2 | BSD-3-Clause | https://github.com/dbojdo/eval-math/tree/ffe48f6d86eb461795918b754b83aa63e645ef87 |
| `willdurand/geocoder` | 5.0.0 | MIT | https://github.com/geocoder-php/php-common/tree/a749e00819d2929bd0ec40fb79853956332970ba |
| `xantios/mimey` | v2.2.0 | MIT | https://github.com/Xantios/mimey/tree/8cb6f0c29b8eadde38777ed947847f4253c00b60 |

### 4.1 Licenças resolvidas (sem metadado no Packagist / `NOASSERTION`)

- `azure-oss/identity` 1.0.4: **MIT** — LICENSE do commit ea794d1d766c2c03039479baa013b2ef10533a98 (MIT, Copyright 2024 PHP OSS for Azure).
- `webit/eval-math` 1.0.2: **BSD-3-Clause** — LICENSE do commit ffe48f6d86eb461795918b754b83aa63e645ef87 (3 cláusulas, clássico BSD-3-Clause).

Nenhum outro pacote dos lockfiles ficou com licença vazia, `NOASSERTION` ou
desconhecida. Licenças copyleft (GPL/LGPL/AGPL) em dependências de runtime são
compatíveis com a distribuição da zona sob AGPL-3.0-or-later no sentido de
agregação/obras separadas; qualquer inclusão de código novo deve passar pelo
gate de licença do CI (`scripts/ci/license_gate.py`).

## 5. `socket/package-lock.json` — pacotes de runtime (Node/NPM)

Pacotes de produção instalados por `npm ci --omit=dev` na imagem do socket
(59). Dependências `dev` (ex.: `socketcluster-client`) ficam fora da
imagem. O pacote raiz `fleetbase-socket` é `AGPL-3.0-or-later` (este repositório).

| Pacote | Versão | Licença | Origem |
|---|---|---|---|
| `ag-auth` | 2.1.1 | MIT | https://registry.npmjs.org/ag-auth/-/ag-auth-2.1.1.tgz |
| `ag-channel` | 5.0.0 | MIT | https://registry.npmjs.org/ag-channel/-/ag-channel-5.0.0.tgz |
| `ag-request` | 1.1.0 | MIT | https://registry.npmjs.org/ag-request/-/ag-request-1.1.0.tgz |
| `ag-simple-broker` | 5.0.1 | MIT | https://registry.npmjs.org/ag-simple-broker/-/ag-simple-broker-5.0.1.tgz |
| `async-stream-emitter` | 4.1.0 | MIT | https://registry.npmjs.org/async-stream-emitter/-/async-stream-emitter-4.1.0.tgz |
| `async-stream-emitter` | 6.0.1 | MIT | https://registry.npmjs.org/async-stream-emitter/-/async-stream-emitter-6.0.1.tgz |
| `base64-js` | 1.5.1 | MIT | https://registry.npmjs.org/base64-js/-/base64-js-1.5.1.tgz |
| `base64id` | 2.0.0 | MIT | https://registry.npmjs.org/base64id/-/base64id-2.0.0.tgz |
| `bl` | 1.2.3 | MIT | https://registry.npmjs.org/bl/-/bl-1.2.3.tgz |
| `buffer-equal-constant-time` | 1.0.1 | BSD-3-Clause | https://registry.npmjs.org/buffer-equal-constant-time/-/buffer-equal-constant-time-1.0.1.tgz |
| `buffer` | 5.7.1 | MIT | https://registry.npmjs.org/buffer/-/buffer-5.7.1.tgz |
| `clone-deep` | 4.0.1 | MIT | https://registry.npmjs.org/clone-deep/-/clone-deep-4.0.1.tgz |
| `consumable-stream` | 2.0.0 | MIT | https://registry.npmjs.org/consumable-stream/-/consumable-stream-2.0.0.tgz |
| `consumable-stream` | 3.0.0 | MIT | https://registry.npmjs.org/consumable-stream/-/consumable-stream-3.0.0.tgz |
| `core-util-is` | 1.0.3 | MIT | https://registry.npmjs.org/core-util-is/-/core-util-is-1.0.3.tgz |
| `ecdsa-sig-formatter` | 1.0.11 | Apache-2.0 | https://registry.npmjs.org/ecdsa-sig-formatter/-/ecdsa-sig-formatter-1.0.11.tgz |
| `ieee754` | 1.2.1 | BSD-3-Clause | https://registry.npmjs.org/ieee754/-/ieee754-1.2.1.tgz |
| `inherits` | 2.0.4 | ISC | https://registry.npmjs.org/inherits/-/inherits-2.0.4.tgz |
| `is-plain-object` | 2.0.4 | MIT | https://registry.npmjs.org/is-plain-object/-/is-plain-object-2.0.4.tgz |
| `isarray` | 1.0.0 | MIT | https://registry.npmjs.org/isarray/-/isarray-1.0.0.tgz |
| `isobject` | 3.0.1 | MIT | https://registry.npmjs.org/isobject/-/isobject-3.0.1.tgz |
| `jsonwebtoken` | 9.0.3 | MIT | https://registry.npmjs.org/jsonwebtoken/-/jsonwebtoken-9.0.3.tgz |
| `jwa` | 2.0.1 | MIT | https://registry.npmjs.org/jwa/-/jwa-2.0.1.tgz |
| `jws` | 4.0.1 | MIT | https://registry.npmjs.org/jws/-/jws-4.0.1.tgz |
| `kind-of` | 6.0.3 | MIT | https://registry.npmjs.org/kind-of/-/kind-of-6.0.3.tgz |
| `linked-list` | 0.1.0 | MIT | https://registry.npmjs.org/linked-list/-/linked-list-0.1.0.tgz |
| `lodash.includes` | 4.3.0 | MIT | https://registry.npmjs.org/lodash.includes/-/lodash.includes-4.3.0.tgz |
| `lodash.isboolean` | 3.0.3 | MIT | https://registry.npmjs.org/lodash.isboolean/-/lodash.isboolean-3.0.3.tgz |
| `lodash.isinteger` | 4.0.4 | MIT | https://registry.npmjs.org/lodash.isinteger/-/lodash.isinteger-4.0.4.tgz |
| `lodash.isnumber` | 3.0.3 | MIT | https://registry.npmjs.org/lodash.isnumber/-/lodash.isnumber-3.0.3.tgz |
| `lodash.isplainobject` | 4.0.6 | MIT | https://registry.npmjs.org/lodash.isplainobject/-/lodash.isplainobject-4.0.6.tgz |
| `lodash.isstring` | 4.0.1 | MIT | https://registry.npmjs.org/lodash.isstring/-/lodash.isstring-4.0.1.tgz |
| `lodash.once` | 4.1.1 | MIT | https://registry.npmjs.org/lodash.once/-/lodash.once-4.1.1.tgz |
| `ms` | 2.1.3 | MIT | https://registry.npmjs.org/ms/-/ms-2.1.3.tgz |
| `process-nextick-args` | 2.0.1 | MIT | https://registry.npmjs.org/process-nextick-args/-/process-nextick-args-2.0.1.tgz |
| `readable-stream` | 2.3.8 | MIT | https://registry.npmjs.org/readable-stream/-/readable-stream-2.3.8.tgz |
| `safe-buffer` | 5.1.2 | MIT | https://registry.npmjs.org/safe-buffer/-/safe-buffer-5.1.2.tgz |
| `safe-buffer` | 5.2.1 | MIT | https://registry.npmjs.org/safe-buffer/-/safe-buffer-5.2.1.tgz |
| `sc-errors` | 2.0.3 | MIT | https://registry.npmjs.org/sc-errors/-/sc-errors-2.0.3.tgz |
| `sc-errors` | 3.0.0 | MIT | https://registry.npmjs.org/sc-errors/-/sc-errors-3.0.0.tgz |
| `sc-formatter` | 4.0.0 | MIT | https://registry.npmjs.org/sc-formatter/-/sc-formatter-4.0.0.tgz |
| `scc-broker-client` | 9.0.1 | MIT | https://registry.npmjs.org/scc-broker-client/-/scc-broker-client-9.0.1.tgz |
| `semver` | 7.8.5 | ISC | https://registry.npmjs.org/semver/-/semver-7.8.5.tgz |
| `shallow-clone` | 3.0.1 | MIT | https://registry.npmjs.org/shallow-clone/-/shallow-clone-3.0.1.tgz |
| `skeleton-rendezvous` | 1.1.3 | MIT | https://registry.npmjs.org/skeleton-rendezvous/-/skeleton-rendezvous-1.1.3.tgz |
| `socketcluster-client` | 17.2.2 | MIT | https://registry.npmjs.org/socketcluster-client/-/socketcluster-client-17.2.2.tgz |
| `socketcluster-server` | 17.4.1 | MIT | https://registry.npmjs.org/socketcluster-server/-/socketcluster-server-17.4.1.tgz |
| `stream-demux` | 8.1.0 | MIT | https://registry.npmjs.org/stream-demux/-/stream-demux-8.1.0.tgz |
| `stream-demux` | 9.0.2 | MIT | https://registry.npmjs.org/stream-demux/-/stream-demux-9.0.2.tgz |
| `string_decoder` | 1.1.1 | MIT | https://registry.npmjs.org/string_decoder/-/string_decoder-1.1.1.tgz |
| `through2` | 2.0.5 | MIT | https://registry.npmjs.org/through2/-/through2-2.0.5.tgz |
| `util-deprecate` | 1.0.2 | MIT | https://registry.npmjs.org/util-deprecate/-/util-deprecate-1.0.2.tgz |
| `uuid` | 8.3.2 | MIT | https://registry.npmjs.org/uuid/-/uuid-8.3.2.tgz |
| `vinyl-buffer` | 1.0.1 | MIT | https://registry.npmjs.org/vinyl-buffer/-/vinyl-buffer-1.0.1.tgz |
| `writable-consumable-stream` | 2.0.0 | MIT | https://registry.npmjs.org/writable-consumable-stream/-/writable-consumable-stream-2.0.0.tgz |
| `writable-consumable-stream` | 3.0.1 | MIT | https://registry.npmjs.org/writable-consumable-stream/-/writable-consumable-stream-3.0.1.tgz |
| `writable-consumable-stream` | 4.2.0 | MIT | https://registry.npmjs.org/writable-consumable-stream/-/writable-consumable-stream-4.2.0.tgz |
| `ws` | 8.22.0 | MIT | https://registry.npmjs.org/ws/-/ws-8.22.0.tgz |
| `xtend` | 4.0.2 | MIT | https://registry.npmjs.org/xtend/-/xtend-4.0.2.tgz |

## 6. Console Ember (P3.0) — lockfile PNPM e SBOM

O console Ember (`console/`) é derivado do upstream `fleetbase/fleetbase @ bf22d431…` (AGPL-3.0-or-later); o lockfile `console/pnpm-lock.yaml` fixa 2145 entradas de pacote por integridade. Dependências Fleetbase de runtime incluem `@fleetbase/ember-core` 0.5.2, `@fleetbase/ember-ui` 0.5.0, `@fleetbase/fleetops-data` 0.2.6, `@fleetbase/fleetops-engine` 0.8.1, `@fleetbase/iam-engine` 0.2.0, `@fleetbase/valhalla-engine` 0.2.0, `@fleetbase/vroom-engine` 0.2.0 e `@fleetbase/ledger-engine` 0.2.0. O SBOM CycloneDX da imagem `nexus-expedicao-console` é gerado pelo CI da zona (`sbom-console.cyclonedx.json`) e publicado no run/release-map.
