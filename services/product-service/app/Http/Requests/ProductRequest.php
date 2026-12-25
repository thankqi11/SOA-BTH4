<?php

namespace App\Http\Requests;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

final class ProductRequest
{
    public function validated(Request $request, bool $partial = false): array
    {
        $presence = $partial ? 'sometimes|required' : 'required';

        return Validator::make($request->all(), [
            'name' => "$presence|string|max:255",
            'description' => 'nullable|string',
            'price' => "$presence|numeric|decimal:0,2|min:0|max:99999999.99",
            'quantity' => "$presence|integer|min:0|max:2147483647",
        ])->validate();
    }
}
