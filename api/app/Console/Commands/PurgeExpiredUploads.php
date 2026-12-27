<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// C-04/L5 (zona): expurgo dos uploads vencidos conforme retenção configurada.

namespace App\Console\Commands;

use App\Support\UploadPolicy;
use Illuminate\Console\Command;

class PurgeExpiredUploads extends Command
{
    protected $signature = 'expedicao:purge-uploads {--disk= : Disco privado (default: filesystems.default)} {--days= : Retenção em dias (default: expedicao.uploads.retention_days)}';

    protected $description = 'Remove uploads da zona mais antigos que a retenção configurada (C-04/L5)';

    public function handle(): int
    {
        $disk = $this->option('disk');
        $days = $this->option('days');
        $removed = UploadPolicy::purgeExpired(
            is_string($disk) && $disk !== '' ? $disk : null,
            is_numeric($days) ? (int) $days : null
        );

        $this->info('Uploads expirados removidos: '.count($removed));

        return self::SUCCESS;
    }
}
