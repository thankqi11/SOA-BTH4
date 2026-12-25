import { $, all, api, heading, icon, escape as esc, money, search, searchKey, refresh, submitForm, toast } from './ui.js';
import { listOrders, newOrder, detail } from './orders.js';

const pages = {orders: 'Đơn hàng', new: 'Tạo đơn hàng', catalog: 'Danh mục thuốc', services: 'Kiến trúc SOA'};
let user = null;
all('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));

function showLogin(message = '') {
    user = null;
    $('#modal').close();
    $('#modal').replaceChildren();
    $('#workspace').hidden = true;
    $('#page').replaceChildren();
    $('#login').hidden = false;
    $('#login-error').textContent = message;
    $('#login-error').hidden = !message;
    $('#sign-in').reset();
    $('#password').type = 'password';
    $('#reveal').innerHTML = icon('eye');
    document.title = 'Đăng nhập · PIMS';
}

function signIn(data) {
    user = data;
    $('#account').textContent = user.name;
    $('#avatar').textContent = user.name.slice(0,1).toUpperCase();
    $('#password').value = '';
    $('#login').hidden = true;
    $('#workspace').hidden = false;
    render();
}

$('#demo').onclick = () => {
    $('#username').value = 'student';
    $('#password').value = '123456';
    $('#sign-in button[type="submit"]').focus();
};
$('#reveal').onclick = () => {
    const visible = $('#password').type === 'password';
    $('#password').type = visible ? 'text' : 'password';
    $('#reveal').innerHTML = icon(visible ? 'blind' : 'eye');
    $('#reveal').setAttribute('aria-label', visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
};
submitForm($('#sign-in'), async data => signIn(await api('login', 'POST', Object.fromEntries(data))));
$('#logout').onclick = async () => {
    try {
        await api('logout','POST');
        history.replaceState(null, '', '/');
        showLogin();
    } catch (e) { toast(e.message); }
};
$('#menu').onclick = () => $('#workspace').classList.add('open');
$('#hide-menu').onclick = () => $('#workspace').classList.remove('open');
$('nav').onclick = $('#hide-menu').onclick;
window.addEventListener('expired', () => showLogin('Phiên đã hết hạn. Vui lòng đăng nhập lại.'));
window.addEventListener('reload-page', render);
window.addEventListener('hashchange', render);

async function catalog(page) {
    const products = await api('catalog');
    page.innerHTML = heading('Danh mục thuốc','Tồn có thể đặt bằng tồn kho trừ số lượng của các đơn chờ xử lý.',refresh) +
        `<section class="content-card">
            <div class="toolbar">${search('Tìm theo tên hoặc mã thuốc')}<label class="check"><input id="in-stock" type="checkbox">Chỉ hiện thuốc còn hàng</label></div>
            <div class="scroll"><table><thead><tr><th>Thuốc</th><th class="right">Đơn giá</th><th class="right">Tồn kho</th><th class="right">Đang giữ</th><th class="right">Có thể đặt</th><th></th></tr></thead>
            <tbody id="medicines"></tbody></table></div>
            <div class="foot">Tồn kho từ dịch vụ sản phẩm BTH3 · Giữ chỗ từ dịch vụ đơn hàng BTH4</div>
        </section>`;
    function update() {
        const term = searchKey($('#search',page).value);
        const visible = products.filter(p => searchKey('#' + p.id + ' ' + p.name).includes(term)
            && (!$('#in-stock',page).checked || p.available));
        $('#medicines', page).innerHTML = visible.map(p => `<tr>
            <td><div class="medicine"><span class="symbol">${icon('pill')}</span><div><strong>${esc(p.name)}</strong>
                <small>#${p.id} · ${esc(p.unit || 'Đơn vị')}</small></div></div></td>
            <td class="right">${money(p.price)}</td><td class="right">${p.quantity}</td><td class="right">${p.reserved}</td>
            <td class="right"><span class="badge ${p.available ? 'completed' : 'cancelled'}">${p.available || 'Hết hàng'}</span></td>
            <td class="right">${p.available ? `<a class="btn light small" href="#new/${p.id}">${icon('plus')}Tạo đơn</a>` : ''}</td></tr>`).join('') ||
            '<tr><td class="empty" colspan="6">Không có thuốc phù hợp.</td></tr>';
    }
    $('#search',page).oninput = $('#in-stock',page).onchange = update;
    update();
}

async function services(page) {
    const checks = await api('services');
    const info = {
        AUTH: ['Xác thực', 'BTH2', 8000, 'SQLite · auth.sqlite', 'Đăng nhập, cấp JWT và xác minh phiên làm việc.'],
        PRODUCT: ['Sản phẩm', 'BTH3', 8001, 'MariaDB · product_service_db', 'Cung cấp tên, giá bán và số lượng tồn của từng thuốc.'],
        ORDER: ['Đơn hàng', 'BTH4', 8002, 'MariaDB · order_service_db', 'Quản lý đơn, giữ chỗ và tính tổng tiền từng đơn.']
    };
    page.innerHTML = heading('Kiến trúc SOA', 'Kiểm tra kết nối trực tiếp từ gateway tới từng dịch vụ.', refresh) +
        `<section class="content-card pad topology">
            <div class="gateway">${icon('layers')}<div><strong>PIMS Gateway · 8082</strong><small>Giao diện web và điều phối HTTP</small></div></div>
            <div class="branches">${checks.map(c => {
                const [title, lab, port, db, text] = info[c.service];
                return `<article><div class="node"><span>${lab} · ${port}</span>
                    <span class="badge ${c.status === 200 ? 'completed' : 'cancelled'}">HTTP ${c.status}</span></div>
                    <h2>${title}</h2><p>${text}</p><code>GET ${c.path} · ${c.ms} ms</code>
                    <div class="db">${icon('server')}${db}</div></article>`;
            }).join('')}</div>
        </section>
        <section class="content-card pad"><h2>Luồng tạo đơn hàng</h2>
            <ol class="flow"><li>Gateway gửi yêu cầu <code>POST /orders</code> kèm token của phiên đăng nhập đến BTH4.</li>
            <li>BTH4 gọi <code>GET /auth</code> tại BTH2 để xác thực và <code>GET /products/{id}</code> tại BTH3 để kiểm tra từng thuốc.</li>
            <li>BTH4 đối chiếu lượng đang giữ, ghi đơn cùng các dòng thuốc trong một giao dịch và trả kết quả cho gateway.</li></ol>
        </section>`;
}

async function render() {
    if (!user) return;
    $('#modal').close();
    $('#workspace').classList.remove('open');
    const route = location.hash.match(/^#(orders|new|catalog|services)(?:\/([1-9]\d*))?$/);
    const section = route?.[1] || 'orders', id = route?.[2];
    document.title = pages[section] + ' · PIMS';
    $('#crumb').textContent = pages[section];
    $('#date').innerHTML = icon('calendar') + new Date().toLocaleDateString('vi-VN', {
        weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh'
    });
    all('[data-section]').forEach(a => a.classList.toggle('active', a.dataset.section === section));
    const page = document.createElement('div');
    $('#page').replaceChildren(page);
    window.scrollTo(0, 0);
    page.innerHTML = '<div class="loading">Đang tải dữ liệu…</div>';
    try {
        const open = {orders: id ? detail : listOrders, new: newOrder, catalog, services}[section];
        await open(page, id);
    } catch (e) {
        page.innerHTML = `<div class="content-card empty"><p>${esc(e.message)}</p>${refresh} <a class="btn" href="#orders">Danh sách đơn</a></div>`;
    }
    if ($('#refresh',page)) $('#refresh',page).onclick = render;
}

api('session').then(signIn).catch(e => showLogin(e.status === 401 ? '' : e.message));
