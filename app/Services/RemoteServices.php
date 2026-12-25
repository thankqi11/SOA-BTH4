<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Request;

class RemoteServices
{
    public function __construct(private Request $request, private Factory $http)
    {
    }

    public function authenticate(): array
    {
        $url = rtrim(env('AUTH_SERVICE_URL', 'http://127.0.0.1:8000'), '/');
        $data = $this->get($url.'/auth', 'BTH2');
        if (!isset($data['user']['IdUser'])) {
            abort(502, 'BTH2 không trả về tài khoản hợp lệ.');
        }
        return $data['user'];
    }

    public function product(int $id): array
    {
        $url = rtrim(env('PRODUCT_SERVICE_URL', 'http://127.0.0.1:8001'), '/');
        $product = $this->get($url.'/products/'.$id, 'BTH3', $id);
        if (($product['id'] ?? null) !== $id
            || !is_string($product['name'] ?? null) || trim($product['name']) === ''
            || mb_strlen($product['name']) > 255
            || !is_int($product['quantity'] ?? null) || $product['quantity'] < 0
            || !is_scalar($product['price'] ?? null) || is_bool($product['price'])
            || !preg_match('/^\d{1,8}(\.\d{1,2})?$/D', (string) $product['price'])) {
            abort(502, "Dữ liệu sản phẩm #$id từ BTH3 không hợp lệ.");
        }
        return $product;
    }

    private function get(string $url, string $service, ?int $productId = null): array
    {
        try {
            $response = $this->http->acceptJson()
                ->withToken($this->request->bearerToken())
                ->withoutRedirecting()
                ->connectTimeout(2)->timeout(5)
                ->get($url);
        } catch (ConnectionException $e) {
            abort(503, "Không kết nối được tới $service.");
        }

        if ($response->status() === 401) {
            abort(401, 'Token không hợp lệ hoặc đã hết hạn.', ['WWW-Authenticate' => 'Bearer']);
        }
        if ($response->status() === 403) {
            abort(403, 'Tài khoản không có quyền truy cập.');
        }
        if ($productId !== null && $response->notFound()) {
            abort(422, "Sản phẩm #$productId không tồn tại trong BTH3.");
        }
        if (!$response->ok() || !is_array($response->json())) {
            abort(502, "$service trả về phản hồi không hợp lệ.");
        }
        return $response->json();
    }
}
