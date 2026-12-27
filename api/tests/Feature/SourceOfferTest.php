<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * Oferta de fonte AGPL (Z3) e avisos de terceiros (F-Z1): as rotas públicas
 * precisam responder 200 sem login e /source/third-party não pode ser 404.
 */
class SourceOfferTest extends TestCase
{
    public function test_source_page_lists_the_offer_links(): void
    {
        $response = $this->get('/source');

        $response->assertOk();
        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertSee('/source.json', false);
        $response->assertSee('Código-fonte (AGPL)', false);
    }

    public function test_source_json_offers_third_party_notices(): void
    {
        $response = $this->get('/source.json');

        $response->assertOk();
        $response->assertJsonPath('license', 'AGPL-3.0-or-later');
        $response->assertJsonPath('corresponding_source.third_party_notices', '/source/third-party');
        $response->assertJsonPath('corresponding_source.license', '/source/license');
        $response->assertJsonPath('corresponding_source.notice', '/source/notice');
    }

    public function test_third_party_notices_route_returns_the_notice_file(): void
    {
        $response = $this->get('/source/third-party');

        $response->assertOk();
        $response->assertHeader('Content-Type', 'text/plain; charset=utf-8');
        $response->assertSee('THIRD_PARTY_NOTICES', false);
        $response->assertSee('fleetbase/core-api', false);
        $response->assertSee('fleetbase/countries', false);
    }

    public function test_license_and_notice_routes_serve_the_files(): void
    {
        $this->get('/source/license')->assertOk()->assertSee('GNU AFFERO GENERAL PUBLIC LICENSE', false);
        $this->get('/source/notice')->assertOk()->assertSee('Fleetbase', false);
        $this->get('/licenses')->assertOk()->assertSee('Código-fonte (AGPL)', false);
    }
}
