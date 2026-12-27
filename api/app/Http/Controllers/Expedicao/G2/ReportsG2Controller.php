<?php

namespace App\Http\Controllers\Expedicao\G2;

use App\Http\Controllers\Expedicao\G2\Concerns\EscopoDeEmpresa;
use App\Support\Expedicao\G2\QueryConfigGuard;
use Fleetbase\Http\Controllers\Controller;
use Fleetbase\Http\Resources\Report as ReportResource;
use Fleetbase\Models\File;
use Fleetbase\Models\Report;
use Fleetbase\Support\Reporting\ReportQueryConverter;
use Fleetbase\Support\Reporting\ReportQueryValidator;
use Fleetbase\Support\Reporting\ReportSchemaRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /v1/reports/{id} e POST /v1/reports/export (P4/P7 144/144).
 *
 * Sempre escopados à company da sessão. Export recusa joins manuais com 422
 * (SEG-PR3-01: o conversor upstream não escopa joins sem company_uuid no
 * schema), executa apenas query_config validado pelo ReportQueryValidator e
 * convertido pelo ReportQueryConverter (que aplica company_uuid =
 * session('company') na raiz); qualquer referência explícita a outra company
 * (condição em forma real, chave direta ou expressão) é recusada com 422
 * antes de executar.
 */
class ReportsG2Controller extends Controller
{
    use EscopoDeEmpresa;

    public function find(Request $request, string $id): JsonResponse|ReportResource
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        $company = $this->empresaDaSessao();
        if (!$company) {
            return $this->recusarSemEmpresa();
        }

        /** @var Report|null $report */
        $report = $this->buscarNaEmpresa(Report::class, $id, ['uuid', 'public_id']);
        if ($report) {
            return new ReportResource($report);
        }

        // Export sintético/salvo da company: metadados apenas (sem download
        // cross-company). O id do fixture é o subject_uuid do File export.
        $file = File::query()
            ->where('company_uuid', $company)
            ->where('type', 'export')
            ->where('subject_uuid', $id)
            ->first();
        if ($file) {
            return response()->json([
                'data' => [
                    'id'             => $file->subject_uuid,
                    'tipo'           => 'export',
                    'arquivo'        => $file->original_filename,
                    'content_type'   => $file->content_type,
                    'file_size'      => $file->file_size,
                    'created_at'     => $file->created_at?->toIso8601String(),
                    'updated_at'     => $file->updated_at?->toIso8601String(),
                ],
            ]);
        }

        return $this->resposta404('Report');
    }

    public function export(Request $request): JsonResponse
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        $company = $this->empresaDaSessao();
        if (!$company) {
            return $this->recusarSemEmpresa();
        }

        $data = $request->validate([
            'format'       => ['nullable', 'string', 'in:csv,xlsx,excel,json,pdf,xml'],
            'report_id'    => ['nullable', 'string', 'max:191'],
            'query_config' => ['nullable', 'array'],
            'options'      => ['nullable', 'array'],
        ]);

        $queryConfig = $data['query_config'] ?? null;
        if (isset($data['report_id']) && is_string($data['report_id']) && $data['report_id'] !== '') {
            /** @var Report|null $report */
            $report = $this->buscarNaEmpresa(Report::class, $data['report_id'], ['uuid', 'public_id']);
            if (!$report) {
                return $this->resposta404('Report');
            }
            $queryConfig = $report->query_config;
        }

        if (!is_array($queryConfig) || $queryConfig === []) {
            return response()->apiError('query_config or report_id is required.', 422);
        }

        // SEG-PR3-01: joins manuais não são aceitos. O conversor upstream só
        // escopa company_uuid no JOIN quando o schema declara a coluna, e o
        // FleetOpsReportSchema atual não declara; recusa antes do validador e
        // do conversor para nunca executar join sem escopo de tenant.
        if (QueryConfigGuard::possuiJoins($queryConfig)) {
            return response()->apiError('Manual joins are not allowed in reports export.', 422);
        }

        if (QueryConfigGuard::mencionaOutraEmpresa($queryConfig, $company)) {
            return response()->apiError('query_config references another organization.', 422);
        }

        $registry  = app(ReportSchemaRegistry::class);
        $validator = new ReportQueryValidator($registry);
        $validacao = $validator->validate($queryConfig);
        if (!($validacao['valid'] ?? false)) {
            return response()->json([
                'success' => false,
                'error'   => [
                    'code'    => 'INVALID_CONFIGURATION',
                    'message' => 'Invalid query configuration',
                    'errors'  => $validacao['errors'] ?? [],
                ],
            ], 422);
        }

        $format = strtolower((string) ($data['format'] ?? 'csv'));
        if ($format === 'xlsx') {
            $format = 'excel';
        }

        try {
            $converter = new ReportQueryConverter($registry, $queryConfig);
            $allowed   = array_keys($converter->getAvailableExportFormats());
            if (!in_array($format, $allowed, true)) {
                return response()->json([
                    'success' => false,
                    'error'   => [
                        'code'            => 'INVALID_CONFIGURATION',
                        'message'         => 'Invalid export format',
                        'allowed_formats' => $allowed,
                    ],
                ], 422);
            }

            $export = $converter->export($format, (array) ($data['options'] ?? []));
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'error'   => [
                    'code'    => 'EXPORT_FAILED',
                    'message' => 'Report export failed.',
                ],
            ], 422);
        }

        if (($export['success'] ?? true) === false) {
            return response()->json([
                'success' => false,
                'error'   => [
                    'code'    => 'EXPORT_FAILED',
                    'message' => 'Report export failed.',
                ],
            ], 422);
        }

        return response()->json($export);
    }
}
