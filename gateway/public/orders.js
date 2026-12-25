import { $, all, api, heading, labels, badge, icon, code, escape as esc, money, localDate, search, searchKey, action, submitForm, modal, toast } from './ui.js';

const newButton = `<a class="btn primary" href="#new">${icon('plus')}Tạo đơn hàng</a>`;
const back = `<a class="back" href="#orders">${icon('back')}Danh sách đơn hàng</a>`;

export async function listOrders(page) {
    const orders = await api('orders');
    let status = 'all', index = 0;
    const size = 10;
    const types = {all:'orders', pending:'clock', completed:'done', cancelled:'cancel'};
    const stats = Object.keys(labels).map(key => `<button class="stat ${key}" data-filter="${key}">
        <span class="symbol">${icon(types[key])}</span>
        <span>${labels[key]}<strong>${orders.filter(o => key === 'all' || key === o.status).length}</strong></span></button>`);
    page.innerHTML = heading('Đơn hàng','Theo dõi và xử lý đơn đặt thuốc tại nhà thuốc.',newButton) +
        `<div class="stats">${stats.join('')}</div>
        <section class="content-card">
            <div class="toolbar">${search('Tìm mã đơn, tên hoặc email khách hàng')}
            <button type="button" class="btn" id="reload">${icon('refresh')}Làm mới</button></div>
            <div class="scroll"><table><thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Ngày tạo</th><th class="right">Tổng tiền</th><th>Trạng thái</th><th></th></tr></thead>
            <tbody id="rows"></tbody></table></div>
            <div class="foot" id="pages"></div>
        </section>`;

    function render() {
        const q = searchKey($('#search', page).value);
        const filtered = orders.filter(o => (status === 'all' || o.status === status)
            && searchKey([code(o.id), o.customer_name, o.customer_email].join(' ')).includes(q));
        const start = index * size;
        const end = Math.min(start + size, filtered.length);
        all('[data-filter]', page).forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.filter === status));
        $('#rows', page).innerHTML = filtered.slice(start, end).map(o => `<tr>
            <td><a class="link" href="#orders/${o.id}">${code(o.id)}</a></td>
            <td class="wrap"><strong>${esc(o.customer_name)}</strong><small>${esc(o.customer_email)}</small></td>
            <td>${localDate(o.created_at)}</td><td class="right"><strong>${money(o.total_amount)}</strong></td>
            <td>${badge(o.status)}</td><td><a class="link" href="#orders/${o.id}">Chi tiết ${icon('arrow')}</a></td></tr>`).join('')
            || `<tr><td colspan="6" class="empty"><div class="symbol">${icon('orders')}</div><h2>${orders.length ? 'Không có đơn phù hợp' : 'Chưa có đơn hàng'}</h2>
                <p class="muted">${orders.length ? 'Thử chọn trạng thái khác hoặc thay đổi từ khóa.' : 'Tạo đơn đầu tiên để bắt đầu theo dõi tại đây.'}</p>
                ${orders.length ? '' : newButton}</td></tr>`;
        const pagination = $('#pages', page);
        pagination.hidden = !filtered.length;
        pagination.innerHTML = `<span>${start + 1}–${end} trong ${filtered.length} đơn hàng</span>
            <div class="actions"><button class="btn small" id="prev" ${index ? '' : 'disabled'}>Trước</button>
            <button class="btn small" id="next" ${end < filtered.length ? '' : 'disabled'}>Sau</button></div>`;
        $('#prev', page).onclick = () => { index--; render(); };
        $('#next', page).onclick = () => { index++; render(); };
    }
    all('[data-filter]', page).forEach(btn => btn.onclick = () => { status = btn.dataset.filter; index = 0; render(); });
    $('#search', page).oninput = () => { index = 0; render(); };
    $('#reload', page).onclick = () => window.dispatchEvent(new Event('reload-page'));
    render();
}

// Theo mẫu kê đơn PIMS, mỗi lần chọn thuốc cập nhật giới hạn và các dòng còn lại.
function rowsEditor(form, products, existing = [], current = null, preselect = null) {
    const container = $('.lines', form);
    const add = $('#add', form);
    const blocked = new Set(existing.filter(i => i.id !== current?.id).map(i => i.product_id));
    const available = products.filter(p => !blocked.has(p.id)).map(p => {
        if (current?.product_id !== p.id) return p;
        return {...p, price: current.unit_price, name: current.product_name,
            available: Math.max(0, p.quantity - p.reserved + current.quantity)};
    });
    const selections = () => all('.drug-line', container).map(row => ({
        product_id: Number($('select', row).value),
        quantity: $('.quantity', row).valueAsNumber
    }));

    function update() {
        const values = selections();
        let total = 0, ready = true;
        all('.drug-line', container).forEach((row, index) => {
            const line = values[index];
            const product = available.find(p => p.id === line.product_id);
            all('option', row).forEach(opt => {
                const id = Number(opt.value);
                if (id) opt.disabled = !available.find(p => p.id === id)?.available ||
                    values.some((v, j) => j !== index && v.product_id === id);
            });
            const qty = $('.quantity', row);
            const limit = product?.available ?? 0;
            qty.max = String(limit);
            qty.disabled = !product;
            const invalid = product && (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > limit);
            qty.setCustomValidity(invalid ? `Nhập số nguyên từ 1 đến ${limit}.` : '');
            qty.setAttribute('aria-invalid', String(Boolean(invalid)));
            const stock = $('.stock', row);
            stock.classList.toggle('bad', Boolean(invalid));
            stock.textContent = !product ? 'Chọn thuốc để xem tồn kho' :
                `${invalid ? 'Số lượng không hợp lệ. ' : ''}Có thể đặt ${limit} · ${money(product.price)} / ${product.unit || 'đơn vị'}`;
            const cents = product && !invalid ? Math.round(Number(product.price) * 100) * line.quantity : 0;
            $('.line-sum', row).textContent = product && !invalid ? money(cents / 100) : '—';
            total += cents;
            if (!product || invalid) ready = false;
            $('.trash', row).disabled = values.length === 1;
        });
        if (add) add.disabled = !ready || values.length >= available.filter(p => p.available > 0).length;
        $('.sum', form).textContent = ready ? money(total / 100) : '—';
        $('button[type="submit"]', form).disabled = !ready;
    }
    function append(id, quantity = 1) {
        const row = document.createElement('div');
        row.className = 'drug-line';
        row.innerHTML = `<div><label>Thuốc<select aria-label="Thuốc" required>
            <option value="">Chọn thuốc</option>${available.map(p => `<option value="${p.id}">${esc(p.name)}${p.available ? '' : ' · Hết hàng'}</option>`).join('')}
            </select></label><small class="stock"></small></div>
            <label>Số lượng<input aria-label="Số lượng" class="quantity" type="number" min="1" step="1" value="${quantity}" required></label>
            <div><label>Thành tiền</label><strong class="line-sum"></strong></div>
            ${action('trash','Bỏ dòng thuốc','')}`;
        if (available.some(p => p.id === id && p.available)) $('select', row).value = id;
        $('.trash',row).onclick = () => { row.remove(); update(); };
        container.append(row);
        update();
    }
    if (add) add.onclick = () => append();
    container.oninput = container.onchange = update;
    append(current?.product_id || preselect, current?.quantity);
    return selections;
}

const total = `<div class="total">Tổng tiền <strong class="sum">—</strong></div>`;
export async function newOrder(page, id) {
    const products = await api('catalog');
    page.innerHTML = back + heading('Tạo đơn hàng','Đơn mới sẽ được lưu ở trạng thái chờ xử lý.') +
        `<form id="create">
            <section class="content-card pad"><h2>${icon('user')}Thông tin khách hàng</h2>
            <div class="fields">
                <label>Họ và tên<input name="name" autocomplete="name" placeholder="Nguyễn Minh Anh" maxlength="255" required></label>
                <label>Email<input name="email" autocomplete="email" type="email" placeholder="anh@example.com" maxlength="255" required></label>
            </div></section>
            <section class="content-card pad"><h2>${icon('pill')}Thuốc trong đơn</h2>
            <div class="lines"></div>
            <button id="add" type="button" class="btn light">${icon('plus')}Thêm thuốc</button>
            ${total}<p class="error" role="alert" hidden></p>
            <div class="actions end"><a href="#orders" class="btn">Quay lại</a><button type="submit" class="btn primary">${icon('orders')}Lưu đơn hàng</button></div>
            </section>
        </form>`;
    const form = $('#create',page);
    const selections = rowsEditor(form, products, [], null, Number(id));
    if (!products.some(p => p.available)) {
        $('.error',form).hidden = false;
        $('.error',form).textContent = 'Tất cả thuốc đều hết hàng hoặc đã được giữ chỗ.';
    }
    submitForm(form, async data => {
        const result = await api('orders', 'POST', {
            customer_name: data.get('name'), customer_email: data.get('email'), items: selections()
        });
        toast('Đã tạo đơn ' + code(result.id));
        location.hash = 'orders/' + result.id;
    });
}

export async function detail(page, id) {
    const order = await api('orders/' + id);
    const editable = order.status === 'pending';
    page.innerHTML = back + heading(`Đơn ${code(id)} ${badge(order.status)}`, 'Ngày tạo · ' + localDate(order.created_at),
        `<button class="btn danger" id="delete">${icon('trash')}Xóa đơn</button>`) +
        `<section class="content-card pad">
            <div class="patient-band"><span class="symbol">${icon('user')}</span>
            <div><strong>${esc(order.customer_name)}</strong><small>${esc(order.customer_email)}</small></div></div>
            <div class="heading"><h2>Thuốc trong đơn (${order.items.length})</h2>
            ${editable ? `<button class="btn light" id="add-line">${icon('plus')}Thêm thuốc</button>` : ''}</div>
            <div class="scroll"><table><thead><tr><th>Tên thuốc</th><th class="right">Số lượng</th><th class="right">Đơn giá</th><th class="right">Thành tiền</th><th></th></tr></thead>
            <tbody>${order.items.map(i => `<tr><td><strong>${esc(i.product_name)}</strong></td><td class="right">${i.quantity}</td>
            <td class="right">${money(i.unit_price)}</td><td class="right"><strong>${money(i.total_price)}</strong></td><td class="right">
            ${editable ? action('edit','Sửa dòng thuốc',`data-edit="${i.id}"`) + action('trash','Xóa dòng thuốc',`data-remove="${i.id}"`) : ''}</td></tr>`).join('') ||
            '<tr><td colspan="5" class="empty">Đơn trống. Hãy thêm thuốc để hoàn tất.</td></tr>'}</tbody></table></div>
            <div class="total">Tổng tiền <strong>${money(order.total_amount)}</strong></div>
            ${editable ? `<div class="actions end"><button class="btn danger" id="cancel">Hủy đơn</button>
            <button class="btn primary" id="complete" ${order.items.length ? '' : 'disabled'}>${icon('done')}Hoàn tất đơn</button></div>` : ''}
        </section>`;
    function changed(message) {
        toast(message);
        window.dispatchEvent(new Event('reload-page'));
    }
    function confirm(title, question, label, path, method, data) {
        modal(title, `<p>${question}</p>`, label, async () => {
            await api(path, method, data);
            if (method === 'DELETE' && path.startsWith('orders/')) {
                location.hash = 'orders';
                toast('Đã xóa đơn ' + code(id));
            } else {
                changed('Đã cập nhật đơn ' + code(id));
            }
        }, data?.status !== 'completed');
    }

    $('#delete',page).onclick = () => confirm('Xóa đơn hàng?', `Đơn ${code(id)} và mọi dòng thuốc sẽ bị xóa vĩnh viễn.`,
        'Xóa đơn', 'orders/' + id, 'DELETE');
    if (!editable) return;
    $('#cancel',page).onclick = () => confirm('Hủy đơn hàng?', 'Số lượng đang giữ sẽ được trả lại. Đơn đã hủy không thể sửa.',
        'Hủy đơn', 'orders/' + id, 'PUT', {status: 'cancelled'});
    $('#complete',page).onclick = () => confirm('Hoàn tất đơn hàng?', 'Hệ thống kiểm tra lại tồn và khóa chỉnh sửa đơn. Thao tác này không ghi phiếu xuất kho.',
        'Hoàn tất', 'orders/' + id, 'PUT', {status: 'completed'});

    async function edit(item) {
        try {
            const products = await api('catalog');
            if (!page.isConnected) return;
            const el = modal(item ? 'Sửa dòng thuốc' : 'Thêm thuốc', `<div class="lines"></div>${total}`,
                item ? 'Lưu thay đổi' : 'Thêm vào đơn', async () => {
                    const [line] = selections();
                    if (item) await api('order_items/' + item.id, 'PUT', line);
                    else await api('order_items', 'POST', {order_id:order.id, ...line});
                    changed('Đã cập nhật thuốc trong đơn');
                });
            const selections = rowsEditor($('form', el), products, order.items, item);
            if (!products.some(p => p.available && !order.items.some(i => i.product_id === p.id && i.id !== item?.id)) && !item) {
                $('.error',el).hidden = false;
                $('.error',el).textContent = 'Không còn thuốc khác có thể thêm. Hãy sửa số lượng trên dòng đã có.';
            }
        } catch (e) { toast(e.message); }
    }
    $('#add-line',page).onclick = () => edit(null);
    all('[data-edit]',page).forEach(b => b.onclick = () => edit(order.items.find(i => i.id === Number(b.dataset.edit))));
    all('[data-remove]',page).forEach(b => b.onclick = () => {
        const line = order.items.find(i => i.id === Number(b.dataset.remove));
        confirm('Xóa dòng thuốc?', `Bỏ ${esc(line.product_name)} khỏi đơn ${code(id)}?`, 'Xóa dòng', 'order_items/' + line.id, 'DELETE');
    });
}
