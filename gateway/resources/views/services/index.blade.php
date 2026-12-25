@extends('layouts.app')
@section('title', 'Kiến trúc SOA')
@section('content')
@php
    $info = [
        'AUTH' => ['Xác thực', 'BTH2', 8000, 'SQLite · auth.sqlite', 'Đăng nhập, cấp JWT và xác minh phiên làm việc.'],
        'PRODUCT' => ['Sản phẩm', 'BTH3', 8001, 'MariaDB · product_service_db', 'Cung cấp tên, giá bán và số lượng tồn của từng thuốc.'],
        'ORDER' => ['Đơn hàng', 'BTH4', 8002, 'MariaDB · order_service_db', 'Quản lý đơn, giữ chỗ và tính tổng tiền từng đơn.'],
    ];
@endphp
<div class="heading">
    <div><h1>Kiến trúc SOA</h1><p class="muted">Kiểm tra kết nối trực tiếp từ gateway tới từng dịch vụ.</p></div>
    <a class="btn" href="{{ route('services.index') }}"><span data-icon="refresh"></span>Làm mới</a>
</div>
<section class="content-card pad topology">
    <div class="gateway"><span data-icon="layers"></span><div><strong>PIMS Gateway · 8082</strong><small>Giao diện web và điều phối HTTP</small></div></div>
    <div class="branches">
        @foreach ($checks as $check)
            @php([$title, $lab, $port, $db, $text] = $info[$check['service']])
            <article>
                <div class="node">
                    <span>{{ $lab }} · {{ $port }}</span>
                    <span class="badge {{ $check['status'] === 200 ? 'completed' : 'cancelled' }}">HTTP {{ $check['status'] }}</span>
                </div>
                <h2>{{ $title }}</h2>
                <p>{{ $text }}</p>
                <code>GET {{ $check['path'] }} · {{ $check['ms'] }} ms</code>
                <div class="db"><span data-icon="server"></span>{{ $db }}</div>
            </article>
        @endforeach
    </div>
</section>
<section class="content-card pad">
    <h2>Luồng tạo đơn hàng</h2>
    <ol class="flow">
        <li>Gateway gửi yêu cầu <code>POST /orders</code> kèm token của phiên đăng nhập đến BTH4.</li>
        <li>BTH4 gọi <code>GET /auth</code> tại BTH2 để xác thực và <code>GET /products/{id}</code> tại BTH3 để kiểm tra từng thuốc.</li>
        <li>BTH4 đối chiếu lượng đang giữ, ghi đơn cùng các dòng thuốc trong một giao dịch và trả kết quả cho gateway.</li>
    </ol>
</section>
@endsection
