<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// C-04 (zona): disco privado, allowlist de disco/MIME, limite de tamanho,
// reencode de imagens para remover EXIF/GPS e expurgo por retenção.

namespace App\Support;

use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

final class UploadPolicy
{
    /** MIME permitido => extensões aceitas para o nome original. */
    private const EXT_BY_MIME = [
        'image/jpeg' => ['jpg', 'jpeg'],
        'image/png' => ['png'],
        'image/webp' => ['webp'],
        'application/pdf' => ['pdf'],
    ];

    private const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

    /**
     * @return array<int, string>
     */
    public static function allowedDisks(): array
    {
        return array_values((array) config('expedicao.uploads.disk_allowlist', ['local', 's3']));
    }

    /**
     * @return array<int, string>
     */
    public static function mimeAllowlist(): array
    {
        return array_values((array) config('expedicao.uploads.mime_allowlist', array_keys(self::EXT_BY_MIME)));
    }

    public static function maxBytes(): int
    {
        return max(1, (int) config('expedicao.uploads.max_bytes', 8 * 1024 * 1024));
    }

    public static function maxPixels(): int
    {
        return max(1, (int) config('expedicao.uploads.max_pixels', 40_000_000));
    }

    public static function directory(): string
    {
        return trim((string) config('expedicao.uploads.directory', 'expedicao-uploads'), '/');
    }

    public static function assertDisk(?string $disk = null): string
    {
        $disk = ($disk === null || trim($disk) === '')
            ? (string) config('filesystems.default', 'local')
            : trim($disk);

        if ($disk === 'public' || !in_array($disk, self::allowedDisks(), true)) {
            throw new RuntimeException("Upload recusado: disco '{$disk}' fora da allowlist privada (C-04).");
        }

        return $disk;
    }

    public static function detectMime(string $bytes): string
    {
        if ($bytes === '') {
            return '';
        }
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->buffer($bytes);

        return is_string($mime) ? strtolower(trim($mime)) : '';
    }

    public static function assertMime(string $mime, ?string $filename = null): string
    {
        $mime = strtolower(trim(explode(';', $mime)[0]));
        if (!in_array($mime, self::mimeAllowlist(), true) || !isset(self::EXT_BY_MIME[$mime])) {
            throw new RuntimeException("Upload recusado: MIME '{$mime}' fora da allowlist (C-04).");
        }

        if ($filename !== null && $filename !== '') {
            $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
            if (!in_array($ext, self::EXT_BY_MIME[$mime], true)) {
                throw new RuntimeException("Upload recusado: extensão '.{$ext}' não corresponde ao MIME '{$mime}' (C-04).");
            }
        }

        return $mime;
    }

    public static function assertSize(int $bytes): void
    {
        if ($bytes <= 0) {
            throw new RuntimeException('Upload recusado: arquivo vazio (C-04).');
        }
        if ($bytes > self::maxBytes()) {
            throw new RuntimeException('Upload recusado: arquivo acima do limite de '.self::maxBytes().' bytes (C-04).');
        }
    }

    /**
     * Reencoda imagens via GD (descarta EXIF/GPS e chunks auxiliares). PDFs
     * seguem inalterados e ficam em disco privado. Sem GD = fail-closed.
     */
    public static function stripMetadata(string $bytes, string $mime): string
    {
        if (!in_array($mime, self::IMAGE_MIMES, true)) {
            return $bytes;
        }
        if (!function_exists('imagecreatefromstring') || !function_exists('imagejpeg')) {
            throw new RuntimeException('Upload recusado: extensão GD indisponível para remover EXIF (C-04 fail-closed).');
        }

        $info = @getimagesizefromstring($bytes);
        if ($info === false || empty($info[0]) || empty($info[1])) {
            throw new RuntimeException('Upload recusado: imagem inválida (C-04).');
        }
        $width = (int) $info[0];
        $height = (int) $info[1];
        if ($width < 1 || $height < 1 || ($width * $height) > self::maxPixels()) {
            throw new RuntimeException('Upload recusado: dimensões da imagem acima do limite (C-04).');
        }

        $source = @imagecreatefromstring($bytes);
        if (!$source instanceof \GdImage) {
            throw new RuntimeException('Upload recusado: não foi possível decodificar a imagem (C-04).');
        }
        $canvas = imagecreatetruecolor($width, $height);
        if (!$canvas instanceof \GdImage) {
            imagedestroy($source);
            throw new RuntimeException('Upload recusado: falha ao preparar a imagem (C-04).');
        }
        if ($mime === 'image/png' || $mime === 'image/webp') {
            imagealphablending($canvas, false);
            imagesavealpha($canvas, true);
            $transparent = imagecolorallocatealpha($canvas, 0, 0, 0, 127);
            imagefilledrectangle($canvas, 0, 0, $width, $height, $transparent);
        }
        imagecopy($canvas, $source, 0, 0, 0, 0, $width, $height);

        ob_start();
        $ok = match ($mime) {
            'image/jpeg' => imagejpeg($canvas, null, 90),
            'image/png' => imagepng($canvas, null, 6),
            'image/webp' => imagewebp($canvas, null, 90),
            default => false,
        };
        $out = ob_get_clean();
        imagedestroy($source);
        imagedestroy($canvas);

        if (!$ok || !is_string($out) || $out === '') {
            throw new RuntimeException('Upload recusado: falha ao regravar a imagem sem metadados (C-04).');
        }

        return $out;
    }

    /**
     * Valida e grava bytes em disco privado. Retorna metadados para auditoria.
     *
     * @return array{disk:string,path:string,mime:string,bytes:int,sha256:string,metadata_stripped:bool}
     */
    public static function storeBytes(string $bytes, string $originalName, ?string $disk = null): array
    {
        $disk = self::assertDisk($disk);
        self::assertSize(strlen($bytes));
        $mime = self::assertMime(self::detectMime($bytes), $originalName);
        $clean = self::stripMetadata($bytes, $mime);

        $ext = self::EXT_BY_MIME[$mime][0];
        $directory = self::directory().'/'.date('Y').'/'.date('m');
        $path = $directory.'/'.Str::uuid()->toString().'.'.$ext;

        Storage::disk($disk)->put($path, $clean);

        return [
            'disk' => $disk,
            'path' => $path,
            'mime' => $mime,
            'bytes' => strlen($clean),
            'sha256' => hash('sha256', $clean),
            'metadata_stripped' => in_array($mime, self::IMAGE_MIMES, true),
        ];
    }

    /**
     * @return array<string, string>
     */
    public static function downloadHeaders(string $filename, string $mime): array
    {
        $safe = preg_replace('/[^A-Za-z0-9._-]/', '_', $filename) ?: 'arquivo';

        return [
            'Content-Type' => $mime,
            'Content-Disposition' => 'attachment; filename="'.$safe.'"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ];
    }

    /**
     * Remove arquivos de upload mais antigos que a retenção configurada.
     *
     * @return array<int, string> caminhos relativos removidos
     */
    public static function purgeExpired(?string $disk = null, ?int $days = null, ?int $now = null): array
    {
        $disk = self::assertDisk($disk);
        $days = $days ?? max(1, (int) config('expedicao.uploads.retention_days', 30));
        $now = $now ?? time();
        $cutoff = $now - ($days * 86400);
        $storage = Storage::disk($disk);
        $removed = [];

        foreach ($storage->allFiles(self::directory()) as $file) {
            $modified = $storage->lastModified($file);
            if ($modified <= $cutoff) {
                $storage->delete($file);
                $removed[] = $file;
            }
        }

        return $removed;
    }
}
