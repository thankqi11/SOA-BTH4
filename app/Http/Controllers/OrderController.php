<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Services\OrderService;
use Illuminate\Http\Request;

class OrderController extends Controller
{
    public function index()
    {
        return response()->json(Order::orderByDesc('id')->get());
    }

    public function show($id)
    {
        return response()->json(Order::with('items')->findOrFail($id));
    }

    public function store(Request $request, OrderService $orders)
    {
        $data = $this->body($request, [
            'customer_name' => ['bail', 'required', 'string', 'max:255',
                "regex:/^\p{L}[\p{L}\p{M}]*(?:[ .’'-]+[\p{L}\p{M}]+)*$/uD"],
            'customer_email' => 'bail|required|string|max:255|email',
            'items' => 'bail|required|array|list',
            'items.*' => 'required|array',
            'items.*.product_id' => [...$this->positiveInt(), 'distinct'],
            'items.*.quantity' => $this->positiveInt(),
        ]);

        return response()->json($orders->create($data), 201);
    }

    public function update(Request $request, $id, OrderService $orders)
    {
        $data = $this->body($request, ['status' => 'required|string|in:pending,completed,cancelled']);
        return response()->json($orders->changeStatus($id, $data['status']));
    }

    public function destroy($id, OrderService $orders)
    {
        $orders->delete($id);
        return response('', 204);
    }
}
