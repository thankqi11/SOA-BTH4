// Node.js 18+ • Kiểm thử qua HTTP thật. Không phụ thuộc vào ID của dữ liệu mẫu.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const auth = process.env.AUTH_SERVICE_URL ?? 'http://127.0.0.1:8000';
const products = process.env.PRODUCT_SERVICE_URL ?? 'http://127.0.0.1:8001';
const orders = process.env.ORDER_SERVICE_URL ?? 'http://127.0.0.1:8002';
const email = 'bth4-' + randomUUID() + '@example.org';
const testProducts = new Set();
const testOrders = new Set();
let token;
let checks = 0;

async function request(base, method, path, body, expected, bearer = token) {
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
    if (bearer) headers.Authorization = 'Bearer ' + bearer;
    const res = await fetch(base + path, {
        method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(12000)
    });
    const raw = await res.text();
    const value = raw ? JSON.parse(raw) : null;
    if (method === 'POST' && res.ok && value?.id) {
        if (path === '/products') testProducts.add(value.id);
        if (path === '/orders') testOrders.add(value.id);
    }
    assert.ok([expected].flat().includes(res.status),
        method + ' ' + path + ' → ' + res.status + ' (cần ' + expected + '): ' + raw.slice(0, 400));
    checks++;
    return value;
}

const api = (...args) => request(orders, ...args);
const get = (path, code = 200) => api('GET', path, undefined, code);
const post = (path, body, code = 201) => api('POST', path, body, code);
const put = (path, body, code = 200) => api('PUT', path, body, code);
const del = (path, code = 204) => api('DELETE', path, undefined, code);
const product = (name, price, quantity) =>
    request(products, 'POST', '/products', { name, price, quantity }, 201);
const editProduct = (id, body) => request(products, 'PUT', '/products/' + id, body, 200);
const line = (p, quantity) => ({ product_id: p.id, quantity });
const order = (...items) => ({ customer_name: 'Nguyễn Minh Anh', customer_email: email, items });
const login = async () => (await request(auth, 'POST', '/login', {
    userName: 'student', password: Buffer.from('123456').toString('base64')
}, 200, null)).access_token;

try {
    await get('/orders', 401);
    await api('GET', '/order_items', undefined, 401, 'invalid');
    const oldToken = await login();
    token = await login();
    assert.ok(token);
    await api('GET', '/orders', undefined, 401, oldToken);
    console.log('✓ BTH2 từ chối token thiếu, sai hoặc bị thay thế sau lần đăng nhập khác');

    const a = await product('Thuốc A thử nghiệm', '10.15', 10);
    const b = await product('Thuốc B thử nghiệm', '4.30', 3);
    const c = await product('Thuốc C thử nghiệm', '0.20', 0);
    const costly = await product('Kiểm tra giới hạn', '99999999.99', 5);
    const initialCount = async () => (await get('/orders')).filter(o => o.customer_email === email).length;

    for (const q of [0, -1, 1.5, true, '3', 2147483648]) {
        await post('/orders', order(line(a, q)), 422);
    }
    await post('/orders', order(), 422);
    await post('/orders', { ...order(line(a, 1)), customer_name: '123!#' }, 422);
    await post('/orders', { ...order(line(a, 1)), customer_email: 'sai' }, 422);
    await post('/orders', order(line(a, 1), line(a, 2)), 422);
    await post('/orders', order({ product_id: 2147483647, quantity: 1 }), 422);
    await post('/orders', order(line(a, 11)), 409);
    await post('/orders', order(line(a, 3), line(c, 1)), 409);
    await post('/orders', order(line(costly, 2)), 422);
    await post('/orders', order(line(costly, 1), line(a, 1)), 422);
    assert.equal(await initialCount(), 0);
    console.log('✓ Kiểm tra đầu vào, thiếu hàng, tràn DECIMAL và hoàn tác toàn bộ đơn');

    const created = await post('/orders', {
        ...order({ ...line(a, 2), unit_price: 0, product_name: 'Giá giả', total_price: 0 }),
        status: 'completed', total_amount: 0
    });
    const path = '/orders/' + created.id;
    const first = '/order_items/' + created.items[0].id;
    assert.equal(created.status, 'pending');
    assert.equal(created.total_amount, '20.30');
    assert.match(created.created_at, /\+07:00$/);
    assert.ok(Math.abs(Date.now() - Date.parse(created.created_at)) < 60000);
    assert.equal((await get(path)).created_at, created.created_at);
    assert.equal((await get(first)).product_name, a.name);
    assert.ok((await get('/orders')).some(o => o.id === created.id));
    assert.ok((await get('/order_items')).some(i => i.id === created.items[0].id));
    const withId = p => ({ ...line(p, 2), order_id: created.id });
    await post('/order_items', withId(a), 409);
    await post('/order_items', withId(c), 409);
    const second = await post('/order_items', withId(b));
    assert.equal((await get(path)).total_amount, '28.90');
    assert.equal((await get('/order_items?order_id=' + created.id)).length, 2);
    await put(first, { product_id: b.id }, 409);
    await put(first, { quantity: 0 }, 422);
    await put(first, { quantity: 11 }, 409);
    await put(first, { unit_price: 100 }, 422);
    await editProduct(a.id, { price: '90.00', name: 'Tên đã đổi' });
    const changed = await put(first, { quantity: 3 });
    assert.equal(changed.unit_price, '10.15');
    assert.equal(changed.product_name, a.name);
    assert.equal(changed.total_price, '30.45');
    assert.equal((await get(path)).total_amount, '39.05');
    await del('/order_items/' + second.id);
    await get('/order_items/' + second.id, 404);
    assert.equal((await get(path)).total_amount, '30.45');
    assert.equal((await put(first, { product_id: b.id })).total_price, '12.90');
    await del(first);
    assert.equal((await get(path)).total_amount, '0.00');
    await put(path, { status: 'completed' }, 409);
    await post('/order_items', withId(a));
    assert.equal((await get(path)).total_amount, '180.00');
    console.log('✓ CRUD chi tiết đơn, giá tại thời điểm đặt, tổng tiền và đơn trống');

    await put(path, { status: 'unknown' }, 422);
    await post('/orders', order(line(a, 9)), 409);
    await editProduct(a.id, { quantity: 1 });
    await put(path, { status: 'completed' }, 409);
    assert.equal((await get(path)).status, 'pending');
    await editProduct(a.id, { quantity: 10 });
    const done = await put(path, { status: 'completed' });
    const itemPath = '/order_items/' + done.items[0].id;
    assert.equal(done.status, 'completed');
    await put(path, { status: 'completed' });
    await put(path, { status: 'pending' }, 409);
    await post('/order_items', withId(b), 409);
    await put(itemPath, { quantity: 1 }, 409);
    await del(itemPath, 409);
    await del(path);
    await get(itemPath, 404);
    await get(path, 404);
    await del(path, 404);
    testOrders.delete(created.id);
    console.log('✓ Trạng thái, kiểm tra lại tồn khi hoàn tất, khóa sửa và xóa liên kết');

    const pair = await Promise.all([1, 2].map(() => post('/orders', order(line(b, 3)), [201, 409])));
    const accepted = pair.filter(o => o.id);
    assert.equal(accepted.length, 1, 'Hai đơn đồng thời không được giữ quá tồn');
    const cancelled = await put('/orders/' + accepted[0].id, { status: 'cancelled' });
    assert.equal(cancelled.status, 'cancelled');
    await put('/orders/' + accepted[0].id, { status: 'completed' }, 409);
    const retry = await post('/orders', order(line(b, 3), line(a, 1)));
    assert.equal(retry.total_amount, '102.90');
    assert.equal(retry.items.length, 2);
    console.log('✓ Đặt đồng thời, hủy đơn, trả số lượng giữ chỗ và đặt lại');
} finally {
    for (const id of testOrders) await del('/orders/' + id, [204, 404]);
    for (const id of testProducts) await request(products, 'DELETE', '/products/' + id, undefined, [200, 404]);
}
console.log('Đạt ' + checks + ' kiểm tra phản hồi HTTP. Đã dọn dữ liệu kiểm thử.');
