<?php

namespace App\Http\Controllers\Expedicao\G2;

use App\Http\Controllers\Expedicao\G2\Concerns\EscopoDeEmpresa;
use Fleetbase\FleetOps\Models\Order;
use Fleetbase\FleetOps\Models\Position;
use Fleetbase\FleetOps\Models\Proof;
use Fleetbase\Http\Controllers\Controller;
use Fleetbase\Models\File;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /v1/proofs/{id}, /v1/positions/{id} e /v1/documents/{id}
 * (chaves requisitoRota de ADV-API-01/ADV-DRV-01 no contrato 144/144).
 *
 * Leitura pura, API key da organização, sempre escopada à company da sessão;
 * id inexistente ou de outra company => 404 uniforme e sem dado de B.
 */
class RecursosG2Controller extends Controller
{
    use EscopoDeEmpresa;

    public function proof(Request $request, string $id): JsonResponse
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        if (!$this->empresaDaSessao()) {
            return $this->recusarSemEmpresa();
        }

        /** @var Proof|null $proof */
        $proof = $this->buscarNaEmpresa(Proof::class, $id, ['uuid', 'public_id']);
        if (!$proof) {
            return $this->resposta404('Proof');
        }

        /** @var Order|null $order */
        $order = null;
        if ($proof->order_uuid) {
            $order = $this->buscarNaEmpresa(Order::class, $proof->order_uuid, ['uuid']);
        }

        return response()->json([
            'data' => [
                'id'           => $proof->public_id ?? $proof->uuid,
                'order_id'     => $order ? ($order->public_id ?? $order->uuid) : null,
                'subject_type' => $proof->subject_type ? class_basename($proof->subject_type) : null,
                'remarks'      => $proof->remarks,
                'url'          => $proof->file_url,
                'created_at'   => $proof->created_at?->toIso8601String(),
                'updated_at'   => $proof->updated_at?->toIso8601String(),
            ],
        ]);
    }

    public function position(Request $request, string $id): JsonResponse
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        if (!$this->empresaDaSessao()) {
            return $this->recusarSemEmpresa();
        }

        /** @var Position|null $position */
        $position = $this->buscarNaEmpresa(Position::class, $id, ['uuid']);
        if (!$position) {
            return $this->resposta404('Position');
        }

        /** @var Order|null $order */
        $order = null;
        if ($position->order_uuid) {
            $order = $this->buscarNaEmpresa(Order::class, $position->order_uuid, ['uuid']);
        }

        return response()->json([
            'data' => [
                'id'         => $position->uuid,
                'order_id'   => $order ? ($order->public_id ?? $order->uuid) : null,
                'latitude'   => $position->latitude,
                'longitude'  => $position->longitude,
                'speed'      => $position->speed ?? 0,
                'heading'    => $position->heading ?? 0,
                'bearing'    => $position->bearing ?? 0,
                'altitude'   => $position->altitude ?? 0,
                'created_at' => $position->created_at?->toIso8601String(),
                'updated_at' => $position->updated_at?->toIso8601String(),
            ],
        ]);
    }

    public function document(Request $request, string $id): JsonResponse
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        $company = $this->empresaDaSessao();
        if (!$company) {
            return $this->recusarSemEmpresa();
        }

        /** @var File|null $file */
        $file = $this->buscarNaEmpresa(File::class, $id, ['uuid', 'public_id']);
        if (!$file) {
            // Documento vinculado a um subject (ex.: prova) na mesma company.
            $file = File::query()
                ->where('company_uuid', $company)
                ->where('type', 'document')
                ->where('subject_uuid', $id)
                ->first();
        }
        if (!$file) {
            return $this->resposta404('Document');
        }

        return response()->json([
            'data' => [
                'id'                => $file->public_id ?? $file->uuid,
                'type'              => $file->type,
                'original_filename' => $file->original_filename,
                'content_type'      => $file->content_type,
                'file_size'         => $file->file_size,
                'created_at'        => $file->created_at?->toIso8601String(),
                'updated_at'        => $file->updated_at?->toIso8601String(),
            ],
        ]);
    }
}
