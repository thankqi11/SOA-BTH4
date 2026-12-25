<?php

declare(strict_types=1);

require __DIR__.'/src/ServiceClient.php';

header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];
if (in_array($path, ['/clinic.css', '/app.js', '/ui.js', '/orders.js', '/brand.svg'], true)) {
    return false;
}
if ($path === '/' && $method === 'GET') {
    readfile(__DIR__.'/public/index.html');
    exit;
}
if ($path === '/health' && $method === 'GET') {
    reply(200, ['status' => 'ok']);
}

function reply(int $status, ?array $body = null): never
{
    http_response_code($status);
    if ($status !== 204) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    exit;
}

function endSession(): void
{
    $_SESSION = [];
    setcookie(session_name(), '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'samesite' => 'Strict']);
    session_destroy();
}

function forward(array $result): never
{
    [$status, $body] = $result;
    if ($status === 401) {
        endSession();
    }
    reply($status, $body);
}

if (!str_starts_with($path, '/api/')) {
    reply(404, ['message' => 'Không tìm thấy trang.']);
}
// Chỉ chấp nhận fetch cùng nguồn. Gateway không bật CORS và không nhận URL tùy ý.
if (($_SERVER['HTTP_X_PIMS'] ?? '') !== '1' || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') === 'cross-site') {
    reply(403, ['message' => 'Yêu cầu không hợp lệ.']);
}
session_name('pims_bth4');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict', 'path' => '/']);
session_start();

$body = null;
if (in_array($method, ['POST', 'PUT'], true) && $path !== '/api/logout') {
    if (!str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
        reply(415, ['message' => 'Yêu cầu cần có nội dung JSON.']);
    }
    $body = json_decode(file_get_contents('php://input'), true);
    if (!is_array($body) || array_is_list($body)) {
        reply(422, ['message' => 'Dữ liệu gửi lên không hợp lệ.']);
    }
}

if ($path === '/api/login' && $method === 'POST') {
    if (!is_string($body['userName'] ?? null) || !is_string($body['password'] ?? null)) {
        reply(422, ['message' => 'Vui lòng nhập tài khoản và mật khẩu.']);
    }
    [$status, $data] = (new ServiceClient(null))->call('AUTH', 'POST', '/login', [
        'userName' => trim($body['userName']),
        'password' => base64_encode($body['password']),
    ]);
    if ($status !== 200 || empty($data['access_token']) || empty($data['user']['UserName'])) {
        if ($status >= 500) {
            reply(503, ['message' => 'Dịch vụ xác thực đang gián đoạn.']);
        }
        reply(401, ['message' => 'Tên đăng nhập hoặc mật khẩu chưa đúng.']);
    }
    session_regenerate_id(true);
    $_SESSION = ['token' => $data['access_token']];
    reply(200, ['name' => $data['user']['UserName']]);
}
if ($path === '/api/logout' && $method === 'POST') {
    endSession();
    reply(204);
}
if (!isset($_SESSION['token'])) {
    reply(401, ['message' => 'Vui lòng đăng nhập.']);
}

$client = new ServiceClient($_SESSION['token']);
if ($method === 'GET' && $path === '/api/session') {
    [$status, $data] = $client->call('AUTH', 'GET', '/auth');
    if ($status !== 200) {
        forward([$status, $data]);
    }
    reply(200, ['name' => $data['user']['UserName']]);
}
if ($method === 'GET' && $path === '/api/catalog') {
    $products = $client->call('PRODUCT', 'GET', '/products');
    if ($products[0] !== 200) {
        forward($products);
    }
    $holds = $client->call('ORDER', 'GET', '/reservations');
    if ($holds[0] !== 200) {
        forward($holds);
    }
    $reserved = array_column($holds[1], 'reserved', 'product_id');
    $rows = [];
    foreach ($products[1] as $product) {
        $quantity = (int) ($reserved[$product['id']] ?? 0);
        $rows[] = [
            'id' => $product['id'], 'name' => $product['name'],
            'price' => $product['price'], 'unit' => $product['description'] ?? '',
            'quantity' => $product['quantity'], 'reserved' => $quantity,
            'available' => max(0, $product['quantity'] - $quantity),
        ];
    }
    reply(200, $rows);
}
if ($method === 'GET' && $path === '/api/services') {
    $checks = [];
    foreach (['AUTH' => '/auth', 'PRODUCT' => '/products', 'ORDER' => '/reservations'] as $name => $endpoint) {
        [$code, , $time] = $client->call($name, 'GET', $endpoint);
        if ($name === 'AUTH' && $code === 401) {
            forward([401, ['message' => 'Phiên đăng nhập đã hết hạn.']]);
        }
        $checks[] = ['service' => $name, 'path' => $endpoint, 'status' => $code, 'ms' => $time];
    }
    reply(200, $checks);
}
if (preg_match('~^/api/(orders|order_items)(/[1-9][0-9]*)?$~D', $path, $matches)) {
    $allowed = isset($matches[2]) ? ['GET', 'PUT', 'DELETE'] : ['GET', 'POST'];
    if (!in_array($method, $allowed, true)) {
        reply(405, ['message' => 'Phương thức không được hỗ trợ.']);
    }
    $target = substr($path, 4);
    if ($method === 'GET' && $target === '/order_items' && isset($_GET['order_id'])) {
        $target .= '?'.http_build_query(['order_id' => $_GET['order_id']]);
    }
    forward($client->call('ORDER', $method, $target, $body));
}
reply(404, ['message' => 'Không tìm thấy API.']);
