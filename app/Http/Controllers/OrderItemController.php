<?php

namespace App\Http\Controllers;

use App\Models\OrderItem;
use App\Services\OrderService;
use Illuminate\Http\Request;

class OrderItemController extends Controller
{
    public function index(Request $request)
    {
        $query = OrderItem::orderBy('id');
        if ($request->query->has('order_id')) {
            $id = $request->query('order_id');
            if (!is_string($id) || !preg_match('/^[1-9][0-9]*$/D', $id) || $id > 2147483647) {
                abort(422, 'order_id không hợp lệ.');
            }
            $query->where('order_id', $id);
        }
        return response()->json($query->get());
    }

    public function show($id)
    {
        return response()->json(OrderItem::findOrFail($id));
    }

    public function store(Request $request, OrderService $orders)
    {
        $data = $this->body($request, [
            'order_id' => $this->positiveInt(),
            'product_id' => $this->positiveInt(),
            'quantity' => $this->positiveInt(),
        ]);
        return response()->json($orders->addItem($data), 201);
    }

    public function update(Request $request, $id, OrderService $orders)
    {
        $data = $this->body($request, [
            'product_id' => $this->positiveInt('required_without:quantity'),
            'quantity' => $this->positiveInt('required_without:product_id'),
        ]);
        return response()->json($orders->updateItem($id, $data));
    }

    public function destroy($id, OrderService $orders)
    {
        $orders->deleteItem($id);
        return response('', 204);
    }
}
