<?php

namespace App\Http\Controllers\Expedicao\G2;

use App\Http\Controllers\Expedicao\G2\Concerns\EscopoDeEmpresa;
use App\Support\Expedicao\G2\AtualizacaoDePedidoProibida;
use Fleetbase\FleetOps\Exports\OrderExport;
use Fleetbase\FleetOps\Http\Controllers\Api\v1\OrderController as BaseOrderController;
use Fleetbase\FleetOps\Http\Requests\UpdateOrderRequest;
use Fleetbase\FleetOps\Models\Driver;
use Fleetbase\FleetOps\Models\Order;
use Fleetbase\FleetOps\Models\Vehicle;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Maatwebsite\Excel\Facades\Excel;

/**
 * Rotas G2 de /v1/orders que faltavam no /v1 público (P4/P7 144/144).
 *
 * Todas as resoluções são escopadas à company autenticada; recurso de outra
 * company responde 404 uniforme (sem escrita). Ações em lote/importação são
 * atômicas (transação) e nunca aceitam company_uuid vindo do corpo.
 */
class OrdersG2Controller extends BaseOrderController
{
    use EscopoDeEmpresa;

    /**
     * Resolve Order por uuid, public_id ou internal_id dentro da company,
     * mantendo o contrato de 404 do OrderController pai.
     */
    protected function findOrder(string $id, array $with = [], array $withCount = []): Order
    {
        $company = $this->empresaDaSessao();
        if (!$company || $id === '') {
            throw (new ModelNotFoundException())->setModel(Order::class, [$id]);
        }

        $query = Order::query()
            ->where((new Order())->qualifyColumn('company_uuid'), $company)
            ->where(function ($q) use ($id) {
                $q->where('uuid', $id)
                    ->orWhere('public_id', $id)
                    ->orWhere('internal_id', $id);
            });

        if ($with !== []) {
            $query->with($with);
        }
        if ($withCount !== []) {
            $query->withCount($withCount);
        }

        $order = $query->first();
        if (!$order) {
            throw (new ModelNotFoundException())->setModel(Order::class, [$id]);
        }

        return $order;
    }

    /**
     * GET /v1/orders/{id}: resolve por uuid, public_id ou internal_id dentro
     * da company da sessão (A1 — pedidos semeados têm uuid da fixture; a rota
     * pública resolve estável e 404 uniforme cross-company).
     */
    public function show($id, Request $request)
    {
        // SEG-ZONA-07: o PAT nexus-sso validado pelo middleware (atributo
        // expedicao.sso.validada) passa aqui como no vendor do b7; findOrder
        // segue escopado por company_uuid = session('company') (404 uniforme).
        // Z1: PAT de motorista/cliente lê o próprio pedido na própria company;
        // pedido de outra company/inexistente segue 404 uniforme e escrita
        // continua 403 (demais rotas não chamam escopoLeituraPessoal).
        $escopoPessoal = $this->escopoLeituraPessoal($request);
        if ($recusa = $this->recusarTokenPessoal($request)) {
            if ($escopoPessoal === null) {
                return $recusa;
            }
        }
        if (!$this->empresaDaSessao()) {
            return $this->recusarSemEmpresa();
        }

        try {
            $order = $this->findOrder($id, [
                'trackingNumber',
                'trackingStatuses',
                'driverAssigned',
                'vehicleAssigned',
                'purchaseRate.serviceQuote.items',
                'customer',
                'facilitator',
            ]);
        } catch (ModelNotFoundException) {
            return $this->jsonResponse(['error' => 'Order resource not found.'], 404);
        }

        if ($escopoPessoal !== null && !$this->pedidoVisivelAoEscopoPessoal($escopoPessoal, $order)) {
            return $this->jsonResponse(['error' => 'Order resource not found.'], 404);
        }

        return $this->orderResource($order);
    }

    /**
     * DELETE /v1/orders/{id}: exclusão escopada à company por uuid/public_id/
     * internal_id; recurso de outra company → 404 uniforme sem escrita.
     */
    public function destroy($id, Request $request)
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        if (!$this->empresaDaSessao()) {
            return $this->recusarSemEmpresa();
        }

        try {
            $order = $this->findOrder($id);
        } catch (ModelNotFoundException) {
            return $this->jsonResponse(['error' => 'Order resource not found.'], 404);
        }

        $order->delete();

        return $this->deletedOrderResource($order);
    }

    /**
     * PATCH /v1/orders/{id}: alias PATCH do update público /v1/orders/{id}.
     * Reaproveita validação e efeitos do OrderController do pacote; o lookup
     * aceita uuid/public_id/internal_id escopado à company.
     */
    public function update($id, UpdateOrderRequest $request)
    {
        // ADV-GATE-09: defense in depth (o middleware global já barra antes);
        // campos de gate/versão/status não passam pelo PATCH/PUT direto.
        $proibidos = AtualizacaoDePedidoProibida::presentes($request->all());
        if ($proibidos !== []) {
            return AtualizacaoDePedidoProibida::resposta($proibidos);
        }
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        if (!$this->empresaDaSessao()) {
            return $this->recusarSemEmpresa();
        }

        return parent::update($id, $request);
    }

    /**
     * POST /v1/orders/bulk
     * Corpo: {"action":"cancel|dispatch","ids":["<id>"],"reason":"opcional"}.
     * Qualquer id fora da company => 404 uniforme e zero escrita (atômico).
     */
    public function bulk(Request $request): JsonResponse
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        if (!$this->empresaDaSessao()) {
            return $this->recusarSemEmpresa();
        }

        $data = $request->validate([
            'action' => ['required', 'string', 'in:cancel,dispatch'],
            'ids'    => ['required', 'array', 'min:1', 'max:100'],
            'ids.*'  => ['required', 'string', 'max:191'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $ids = array_values(array_unique(array_map('strval', $data['ids'])));
        /** @var array<int, Order> $orders */
        $orders = [];
        foreach ($ids as $id) {
            /** @var Order|null $order */
            $order = $this->buscarNaEmpresa(Order::class, $id, ['uuid', 'public_id', 'internal_id']);
            if (!$order) {
                return $this->resposta404('Order');
            }
            $orders[] = $order;
        }

        $action = $data['action'];
        $reason = isset($data['reason']) && is_string($data['reason']) && trim($data['reason']) !== ''
            ? trim($data['reason'])
            : null;

        try {
            DB::transaction(function () use ($orders, $action, $reason): void {
                foreach ($orders as $order) {
                    if ($action === 'cancel') {
                        if ($reason !== null) {
                            $order->cancelWithReason($reason);
                        } else {
                            $order->cancel();
                        }
                        continue;
                    }

                    if ($order->status !== 'created') {
                        throw ValidationException::withMessages([
                            'ids' => ['Order is not in created status.'],
                        ]);
                    }
                    $order->dispatch();
                }
            });
        } catch (ValidationException $e) {
            throw $e;
        } catch (\Throwable $e) {
            return response()->apiError('Bulk action failed.', 500);
        }

        return response()->json([
            'status' => 'OK',
            'action' => $action,
            'count'  => count($orders),
            'orders' => array_map(fn (Order $order) => $order->public_id ?? $order->uuid, $orders),
        ]);
    }

    /**
     * POST /v1/orders/import
     * Corpo: {"orders":[{"internal_id":"...","notes":"opcional","type":"opcional"}]}.
     * company_uuid/company do corpo são ignorados; grava sempre na company da
     * API key, de forma atômica (tudo ou nada).
     */
    public function importOrders(Request $request): JsonResponse
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        if (!$this->empresaDaSessao()) {
            return $this->recusarSemEmpresa();
        }

        $company = $this->empresaDaSessao();
        $data    = $request->validate([
            'orders'                    => ['required', 'array', 'min:1', 'max:100'],
            'orders.*'                  => ['array'],
            'orders.*.internal_id'      => ['required', 'string', 'max:191'],
            'orders.*.notes'            => ['nullable', 'string', 'max:5000'],
            'orders.*.type'             => ['nullable', 'string', 'max:64'],
        ]);

        $userUuid = session('user');
        try {
            $criados = DB::transaction(function () use ($data, $company, $userUuid): array {
                $ordens = [];
                foreach ($data['orders'] as $linha) {
                    $ordens[] = Order::create([
                        'company_uuid'      => $company,
                        'internal_id'       => $linha['internal_id'],
                        'notes'             => $linha['notes'] ?? null,
                        'type'              => $linha['type'] ?? 'fleetops',
                        'status'            => 'created',
                        'created_by_uuid'   => is_string($userUuid) ? $userUuid : null,
                        'updated_by_uuid'   => is_string($userUuid) ? $userUuid : null,
                    ]);
                }

                return $ordens;
            });
        } catch (\Throwable $e) {
            return response()->apiError('Order import failed.', 422);
        }

        return response()->json([
            'status'   => 'OK',
            'imported' => count($criados),
            'orders'   => array_map(fn (Order $order) => $order->public_id ?? $order->uuid, $criados),
        ]);
    }

    /**
     * POST /v1/orders/export
     * Corpo/query: {"format":"csv|xlsx|xls","selections":["<id>"]} (até 500
     * seleções). Filtros de company do request são ignorados; OrderExport
     * sempre parte de company_uuid = session('company'). Seleções de outra
     * company são descartadas (nunca entram no arquivo); se todas as seleções
     * informadas forem de outra company, responde 422 sem exportar nada.
     */
    public function exportOrders(Request $request)
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        if (!$this->empresaDaSessao()) {
            return $this->recusarSemEmpresa();
        }

        $format = strtolower((string) $request->input('format', 'csv'));
        if (!in_array($format, ['csv', 'xlsx', 'xls'], true)) {
            return response()->apiError('Invalid export format.', 422);
        }

        $brutas = $request->input('selections', $request->input('ids', []));
        if ($brutas === null || $brutas === '') {
            $brutas = [];
        }
        if (!is_array($brutas)) {
            return response()->apiError('selections must be an array.', 422);
        }
        if (count($brutas) > 500) {
            return response()->apiError('Too many order selections (max 500).', 422);
        }

        $selecaoUuids = [];
        foreach ($brutas as $id) {
            if (!is_string($id) || trim($id) === '') {
                continue;
            }
            /** @var Order|null $order */
            $order = $this->buscarNaEmpresa(Order::class, $id, ['uuid', 'public_id', 'internal_id']);
            if ($order) {
                $selecaoUuids[] = $order->uuid;
            }
        }
        $selecaoUuids = array_values(array_unique($selecaoUuids));
        // Fail-closed: seleções informadas e nenhuma resolvida na company =>
        // 422, nunca cair no fallback de exportar todos os pedidos da company.
        if ($brutas !== [] && $selecaoUuids === []) {
            return response()->apiError('No orders found for export selections.', 422);
        }

        $fileName = trim(Str::slug('orders-' . date('Y-m-d-H:i')) . '.' . $format);

        return Excel::download(new OrderExport($selecaoUuids), $fileName);
    }

    /**
     * POST /v1/orders/{id}/for-assign
     * Corpo: {"driver":"<id>"|"driver_id":"<id>","vehicle":"<id>"|"vehicle_id":"<id>"}
     * (ao menos um). Driver/veículo de outra company => 404 uniforme, sem escrita.
     */
    public function forAssign(Request $request, string $id): JsonResponse
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        if (!$this->empresaDaSessao()) {
            return $this->recusarSemEmpresa();
        }

        /** @var Order|null $order */
        $order = $this->buscarNaEmpresa(Order::class, $id, ['uuid', 'public_id', 'internal_id']);
        if (!$order) {
            return $this->resposta404('Order');
        }

        $data = $request->validate([
            'driver'     => ['nullable', 'string', 'max:191'],
            'driver_id'  => ['nullable', 'string', 'max:191'],
            'vehicle'    => ['nullable', 'string', 'max:191'],
            'vehicle_id' => ['nullable', 'string', 'max:191'],
        ]);

        $driverId  = $data['driver'] ?? $data['driver_id'] ?? null;
        $vehicleId = $data['vehicle'] ?? $data['vehicle_id'] ?? null;
        if (!$driverId && !$vehicleId) {
            return response()->apiError('A driver or vehicle is required.', 422);
        }

        /** @var Driver|null $driver */
        $driver = null;
        if ($driverId) {
            $driver = $this->buscarNaEmpresa(Driver::class, $driverId, ['uuid', 'public_id', 'internal_id']);
            if (!$driver) {
                return $this->resposta404('Driver');
            }
        }

        /** @var Vehicle|null $vehicle */
        $vehicle = null;
        if ($vehicleId) {
            $vehicle = $this->buscarNaEmpresa(Vehicle::class, $vehicleId, ['uuid', 'public_id', 'internal_id']);
            if (!$vehicle) {
                return $this->resposta404('Vehicle');
            }
        }

        DB::transaction(function () use ($order, $driver, $vehicle): void {
            if ($driver) {
                $order->driver_assigned_uuid = $driver->uuid;
            }
            if ($vehicle) {
                $order->vehicle_assigned_uuid = $vehicle->uuid;
            }
            $order->save();
        });

        return response()->json([
            'status'   => 'OK',
            'order_id' => $order->public_id ?? $order->uuid,
            'driver_id' => $driver ? ($driver->public_id ?? $driver->uuid) : null,
            'vehicle_id' => $vehicle ? ($vehicle->public_id ?? $vehicle->uuid) : null,
        ]);
    }

    /**
     * POST /v1/orders/{id}/clone
     * Copia o pedido de origem (mesma company) para um novo pedido em status
     * created; pedido de outra company => 404 uniforme, sem cópia.
     */
    public function cloneOrder(Request $request, string $id): JsonResponse
    {
        if ($recusa = $this->recusarTokenPessoal($request)) {
            return $recusa;
        }
        if (!$this->empresaDaSessao()) {
            return $this->recusarSemEmpresa();
        }

        $company = $this->empresaDaSessao();
        /** @var Order|null $origem */
        $origem = $this->buscarNaEmpresa(Order::class, $id, ['uuid', 'public_id', 'internal_id']);
        if (!$origem) {
            return $this->resposta404('Order');
        }

        $userUuid = session('user');
        $copia    = DB::transaction(function () use ($origem, $company, $userUuid): Order {
            return Order::create([
                'company_uuid'      => $company,
                'order_config_uuid' => $origem->order_config_uuid,
                'type'              => $origem->type,
                'payload_uuid'      => $origem->payload_uuid,
                'notes'             => $origem->notes,
                'status'            => 'created',
                'created_by_uuid'   => is_string($userUuid) ? $userUuid : null,
                'updated_by_uuid'   => is_string($userUuid) ? $userUuid : null,
            ]);
        });

        return response()->json([
            'status'          => 'OK',
            'order_id'        => $copia->public_id ?? $copia->uuid,
            'source_order_id' => $origem->public_id ?? $origem->uuid,
        ], 201);
    }
}
