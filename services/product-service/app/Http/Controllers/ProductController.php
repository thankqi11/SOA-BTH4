<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProductRequest;
use App\Services\ProductService;
use Illuminate\Http\Request;

final class ProductController extends Controller
{
    public function __construct(private ProductService $products, private ProductRequest $input) {}

    public function index()
    {
        return response()->json($this->products->all());
    }

    public function show($id)
    {
        return response()->json($this->products->find($id));
    }

    public function store(Request $request)
    {
        return response()->json($this->products->create($this->input->validated($request)), 201);
    }

    public function update(Request $request, $id)
    {
        $data = $this->input->validated($request, true);
        return response()->json($this->products->update($id, $data));
    }

    public function destroy($id)
    {
        $this->products->delete($id);
        return response()->json(['message' => 'Product deleted successfully']);
    }
}
