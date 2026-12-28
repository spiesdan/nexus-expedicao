<?php

namespace Tests\Unit\Console;

use PHPUnit\Framework\TestCase;

/**
 * Regressão (v0.1.8): o seed insere companies.owner_uuid = NULL porque
 * companies.owner_uuid tem FK para users.uuid e os usuários de console são
 * inseridos depois (users.company_uuid também tem FK para companies). O dono
 * é gravado num UPDATE posterior, após o loop de usuarios_console.
 * CI da zona não sobe MySQL; a prova real é o seed 2x em MySQL limpo.
 */
class ExpedicaoSeedG2OrdemFkTest extends TestCase
{
    public function test_company_nasce_sem_owner_e_recebe_dono_depois_dos_usuarios(): void
    {
        $fonte = file_get_contents(dirname(__DIR__, 3).'/app/Console/Commands/ExpedicaoSeedG2Command.php');
        $this->assertIsString($fonte);

        $inicioCompanies = strpos($fonte, "\$this->upsert('companies'");
        $loopUsuarios = strpos($fonte, "foreach (\$fx['usuarios_console'] ?? [] as \$u)");
        $updateDono = strpos($fonte, "->update(['owner_uuid' => \$dono");
        $this->assertNotFalse($inicioCompanies);
        $this->assertNotFalse($loopUsuarios);
        $this->assertNotFalse($updateDono);

        // O UPDATE do dono vem depois do loop de usuários (FK users.uuid).
        $this->assertGreaterThan($loopUsuarios, $updateDono);

        // O INSERT/UPSERT da company não grava o dono (seria FK violada).
        $trechoCompanies = substr($fonte, $inicioCompanies, $loopUsuarios - $inicioCompanies);
        $this->assertStringContainsString("'owner_uuid'    => null,", $trechoCompanies);
        $this->assertStringNotContainsString("'owner_uuid'    => \$ownerUuid(\$ref),", $trechoCompanies);
    }
}
