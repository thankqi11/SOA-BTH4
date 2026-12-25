# Bài thực hành 4 · Dịch vụ quản lý đơn hàng

Giao diện **PIMS** dành cho bài thực hành SOA. Mở **[http://127.0.0.1:8082](http://127.0.0.1:8082)** sau khi khởi động Docker. Bấm **Điền nhanh** rồi **Đăng nhập** để dùng tài khoản mẫu `student` / `123456`. Chỉ sử dụng dữ liệu giả.

Gateway dùng **Laravel 12 và Blade** để phục vụ web, kết nối BTH2, BTH3 và BTH4 qua HTTP. Dịch vụ đơn hàng chạy độc lập trên cổng **8002** với 10 API của đề và một API tổng hợp số lượng đang giữ. Các phần điều hướng, danh sách trạng thái và chọn thuốc được điều chỉnh từ PIMS cho nghiệp vụ đặt hàng.

## Chạy thử bằng Docker

Cần Git, Docker Desktop đang chạy Linux containers và các cổng trống 8000, 8001, 8002 và 8082. Mã BTH2 và BTH3 đã có trong kho này. Lần dựng đầu cần Internet để tải ảnh Docker và thư viện theo các tệp `composer.lock`.

```powershell
git clone https://github.com/thankqi11/SOA-BTH4.git
cd SOA-BTH4
docker compose up -d --build --wait
docker compose ps
```

Nếu đã có mã nguồn, mở terminal tại thư mục chứa `compose.yaml` và chạy hai lệnh Docker. Truy cập [tình trạng BTH4](http://127.0.0.1:8002/health) để kiểm tra phản hồi `{"status":"ok"}`.

| Dịch vụ | Địa chỉ trên máy | Dữ liệu riêng |
|---|---|---|
| [PIMS Gateway](gateway/) | http://127.0.0.1:8082 | Phiên web, không có cơ sở dữ liệu nghiệp vụ |
| [BTH2 · Xác thực](https://github.com/thankqi11/SOA-BTH2/tree/695eb77159f8a89a53525b18d697dee139af5ab4) | http://127.0.0.1:8000 | SQLite, tài khoản mẫu `student` |
| [BTH3 · Sản phẩm](https://github.com/thankqi11/SOA-BTH3/tree/89520c64b0e6ffd439819f95d5da7459b18e6406/lumen-product-service) | http://127.0.0.1:8001 | MariaDB, `product_service_db` |
| BTH4 · Đơn hàng | http://127.0.0.1:8002 | MariaDB, `order_service_db` |

Compose khởi động 6 container, giữ dữ liệu trong 3 volume và chỉ mở HTTP trên máy cục bộ. Chạy `docker compose down` để dừng và giữ dữ liệu. Dùng `docker compose up -d --wait` để chạy lại.

## Trình bày kiến trúc SOA

```mermaid
flowchart TB
    UI["Trình duyệt"] -->|HTTP + cookie| GW["PIMS Gateway · 8082"]
    GW -->|Đăng nhập| A["Xác thực · 8000"]
    GW -->|Danh mục| P["Sản phẩm · 8001"]
    GW -->|Đơn và giữ chỗ| O["Đơn hàng · 8002"]
    O -->|GET /products/id| P
    P -->|GET /auth| A
    O -->|GET /auth| A
    A --> AD[("SQLite · users")]
    P --> PD[("MariaDB · products")]
    O --> OD[("MariaDB · orders + order_items")]
```

| Thư mục | Trách nhiệm |
|---|---|
| [gateway](gateway/) | Điểm vào của giao diện web. Laravel giữ JWT trong phiên phía máy chủ. [Các client](gateway/app/Clients/) gọi dịch vụ qua HTTP. Blade kết xuất từng trang. |
| [services/auth-service](services/auth-service/) | Chạy mã BTH2, đăng nhập, cấp và kiểm tra JWT. Tài khoản thuộc BTH2. |
| [services/product-service](services/product-service/) | Chạy mã BTH3, cung cấp danh mục, giá và tồn kho. |
| [services/order-service](services/order-service/) | PHP 8.3, Lumen 11 và Eloquent. Xử lý nghiệp vụ đặt hàng, kiểm tra tồn và tính tổng. |
| [packages/pims-common](packages/pims-common/) | Gói Composer nội bộ cho HTTP client, xác minh token qua BTH2, ngoại lệ từ dịch vụ và mã theo dõi `X-Correlation-ID`. |
| [tests](tests/) và [postman](postman/) | Kiểm thử trực tiếp từng API và qua gateway. |

Mỗi thành phần có mã nguồn, Dockerfile và cấu hình Composer riêng. Các dịch vụ dùng `pims/common` dựng từ thư mục gốc để Composer đọc được gói dùng chung. MariaDB sản phẩm và MariaDB đơn hàng nằm trên hai mạng nội bộ tách biệt. Gateway không có thông tin kết nối SQL. Các cổng 8000–8002 được giữ cho việc kiểm thử từng dịch vụ bằng Postman trên máy cục bộ.

### Tổ chức mã nguồn theo PIMS

```text
gateway/
├── app/Clients/                   AuthClient, ProductClient, OrderClient
├── app/Http/Controllers/          Đăng nhập, đơn hàng, dòng thuốc, danh mục, SOA
├── app/Http/Middleware/           Kiểm tra phiên web và yêu cầu JSON
├── app/Services/                  Ghép tồn BTH3 và số lượng giữ chỗ BTH4
├── resources/views/               Layout, partials và trang Blade
├── public/                        CSS, JS tương tác trên trang và biểu tượng
└── routes/                        web.php, api.php
services/
├── auth-service/                  BTH2 · Lumen 10
├── product-service/               BTH3 · Lumen 11
└── order-service/                 BTH4 · Lumen 11
    ├── app/Clients/               Đọc sản phẩm qua HTTP
    ├── app/Http/Controllers/      Nhận yêu cầu và trả phản hồi HTTP
    ├── app/Http/Requests/         Kiểm tra dữ liệu
    ├── app/Services/              Nghiệp vụ và giao dịch
    ├── app/Repositories/          Truy vấn và khóa bản ghi
    ├── app/Models/                Order và OrderItem
    ├── database/migrations/       Tạo bảng, khóa ngoại và ràng buộc
    └── routes/web.php             Hợp đồng REST
packages/pims-common/src/          Clients, Exceptions, Http/Middleware
```

**Đọc mã theo một lần tạo đơn**. [Trang tạo đơn](gateway/resources/views/orders/create.blade.php) dùng [order.js](gateway/public/order.js) để chọn thuốc và gửi JSON. [Controller ở gateway](gateway/app/Http/Controllers/OrderController.php) gọi [OrderClient](gateway/app/Clients/OrderClient.php). Bên BTH4, [route](services/order-service/routes/web.php) đi qua [middleware xác thực](packages/pims-common/src/Http/Middleware/VerifyAuthService.php) trước khi tới [OrderController](services/order-service/app/Http/Controllers/OrderController.php). [OrderRequest](services/order-service/app/Http/Requests/OrderRequest.php) kiểm tra đầu vào. [OrderService](services/order-service/app/Services/OrderService.php) đọc thông tin sản phẩm qua [ProductClient](services/order-service/app/Clients/ProductClient.php) và dùng [OrderRepository](services/order-service/app/Repositories/OrderRepository.php) để kiểm tra giữ chỗ trong giao dịch ghi đơn.

Trên web, truy cập `/login`, `/dashboard`, `/don-hang`, `/don-hang/tao`, `/don-hang/{id}`, `/thuoc` và `/kien-truc-soa` qua cổng 8082. Đăng nhập và đăng xuất dùng biểu mẫu Blade có CSRF. Các thao tác JSON đi qua `/api/*` của gateway với cookie phiên và header `X-PIMS: 1`. Postman gọi trực tiếp dịch vụ đơn hàng qua cổng 8002 với Bearer token.

### Kịch bản trình diễn trên web

1. Mở **Kiến trúc SOA**, bấm **Làm mới**. Gateway gọi thật ba endpoint và hiển thị mã HTTP cùng thời gian phản hồi. Đây là kết quả tại thời điểm bấm nút.
2. Vào **Danh mục thuốc**. Với dữ liệu ban đầu, Paracetamol có 100 viên. Natri clorid đã hết hàng nên không thể chọn khi tạo đơn.
3. Chọn **Tạo đơn** cạnh Paracetamol, nhập tên và email giả. Nhập 101 để xem cảnh báo rồi sửa thành 2. Thêm 3 viên Vitamin C. Tổng dự kiến là 10.500 đồng.
4. Lưu đơn. Xem **Danh mục thuốc** để đối chiếu số lượng có thể đặt còn 98 viên Paracetamol và 47 viên Vitamin C. Gateway ghép hai phản hồi `GET /products` từ BTH3 và `GET /reservations` từ BTH4 theo mã sản phẩm.
5. Vào **Đơn hàng**, lọc **Chờ xử lý**, mở **Chi tiết** để sửa hoặc bỏ một dòng thuốc. Hủy đơn để giải phóng lượng đã giữ hoặc hoàn tất để kiểm tra lại tồn và khóa sửa.
6. Đăng xuất trước khi thử Postman. Một lần đăng nhập BTH2 mới thay thế token cũ của cùng tài khoản.

## Thử bằng Postman

1. Import [SOA-BTH4.postman_collection.json](postman/SOA-BTH4.postman_collection.json).
2. Chọn cả collection, bấm **Run collection** và giữ nguyên thứ tự 18 yêu cầu. Collection tự lưu `token`, `orderId` và `itemId`.
3. Quan sát tổng tiền từ 3.000 đồng lên 10.500 đồng khi thêm và sửa Vitamin C. Sau khi bỏ dòng Vitamin C, đơn còn 3.000 đồng. Các bước cuối hoàn tất, thử hủy sai trạng thái, xóa đơn vừa tạo và kiểm tra mã 404.

Bộ Postman dùng dữ liệu [khởi tạo của BTH3](services/product-service/database/seeders/DatabaseSeeder.php) trên volume mới.

| ID | Sản phẩm | Giá (đồng) | Tồn |
|---|---|---:|---:|
| 1 | Paracetamol 500 mg | 1.500 | 100 |
| 2 | Vitamin C 500 mg | 2.500 | 50 |
| 3 | Natri clorid 0,9% | 8.500 | 0 |

## Thử bằng PowerShell

BTH2 nhận mật khẩu mã hóa Base64. Tài khoản minh họa là `student` với mật khẩu `123456`. Đăng nhập lại sẽ thay token cũ của tài khoản này. Sau khi khởi động lại container xác thực, hãy đăng nhập lại vì khóa ký được sinh khi khởi động.

```powershell
$login = @{ userName = 'student'; password = 'MTIzNDU2' } | ConvertTo-Json
$session = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8000/login' -ContentType 'application/json' -Body $login
$headers = @{ Authorization = "Bearer $($session.access_token)"; Accept = 'application/json' }
$base = 'http://127.0.0.1:8002'
Invoke-RestMethod -Uri 'http://127.0.0.1:8001/products' -Headers $headers

$body = @{
    customer_name = 'Nguyễn Minh Anh'
    customer_email = 'anh@example.com'
    items = @(
        @{ product_id = 1; quantity = 2 }
        @{ product_id = 2; quantity = 3 }
    )
} | ConvertTo-Json -Depth 4

$order = Invoke-RestMethod -Method Post -Uri "$base/orders" -Headers $headers -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body))
Invoke-RestMethod -Uri "$base/orders/$($order.id)" -Headers $headers | ConvertTo-Json -Depth 4
```

Đơn mới có `status = pending`, hai dòng hàng và `total_amount = "10500.00"`. Đổi `product_id` thành 3 để thử lỗi hết hàng.

## Hợp đồng API

Cả 10 API đều yêu cầu `Authorization: Bearer <access_token>`. Gửi JSON với `Content-Type: application/json` cho POST và PUT. Số tiền trả về là chuỗi có hai chữ số thập phân. Mốc thời gian hiển thị theo giờ Việt Nam (UTC+7).

| Phương thức | Đường dẫn | Nội dung | Thành công |
|---|---|---|---|
| GET | `/orders` | Danh sách đơn, đơn mới nhất trước | 200 |
| GET | `/orders/{id}` | Thông tin đơn và mảng `items` | 200 |
| POST | `/orders` | `customer_name`, `customer_email`, danh sách `items` có ít nhất một dòng gồm `product_id` và `quantity` | 201 |
| PUT | `/orders/{id}` | `{"status":"completed"}` hoặc `{"status":"cancelled"}` | 200 |
| DELETE | `/orders/{id}` | Xóa đơn cùng các dòng liên quan | 204 |
| GET | `/order_items` | Tất cả dòng hàng, có thể lọc bằng `?order_id=1` | 200 |
| GET | `/order_items/{id}` | Xem một dòng theo ID chi tiết | 200 |
| POST | `/order_items` | `{"order_id":1,"product_id":2,"quantity":3}` | 201 |
| PUT | `/order_items/{id}` | `{"quantity":4}`, `{"product_id":2}` hoặc cả hai | 200 |
| DELETE | `/order_items/{id}` | Xóa một dòng và tính lại tổng đơn | 204 |

| Mã lỗi | Trường hợp |
|---|---|
| 401, 403 | Token thiếu, sai, hết hạn hoặc thiếu quyền |
| 404, 405 | Không tìm thấy bản ghi, đường dẫn hoặc sai phương thức |
| 409 | Tồn không đủ, trùng sản phẩm với dòng đã có hoặc xung đột trạng thái |
| 415, 422 | Sai kiểu nội dung, dữ liệu không hợp lệ, sản phẩm không tồn tại hoặc số tiền vượt giới hạn |
| 502, 503 | BTH2 hoặc BTH3 trả phản hồi lỗi hoặc không kết nối được |

## Luồng xử lý

```mermaid
sequenceDiagram
    participant C as Postman
    participant A as BTH2
    participant O as BTH4
    participant P as BTH3
    participant D as order_service_db
    C->>A: POST /login
    A-->>C: access_token
    C->>O: POST /orders + Bearer token
    O->>A: GET /auth
    A-->>O: Tài khoản hợp lệ
    loop Từng sản phẩm
        O->>P: GET /products/{id} + Bearer token
        P->>A: GET /auth
        P-->>O: Tên, giá, tồn
    end
    O->>D: Khóa dòng, kiểm tra giữ chỗ và ghi trong giao dịch
    alt Đủ hàng và số tiền hợp lệ
        D-->>O: COMMIT
        O-->>C: 201 + đơn và chi tiết
    else Có dòng không hợp lệ
        D-->>O: ROLLBACK
        O-->>C: 409 hoặc 422
    end
```

- [Lược đồ](services/order-service/database/orders.sql) dùng `orders` và `order_items` theo tên API. Khóa ngoại `order_id` xóa liên đới. `product_id` chỉ tham chiếu mã ở dịch vụ sản phẩm qua HTTP.
- [Xử lý đơn](services/order-service/app/Services/OrderService.php) lấy tên và giá từ BTH3. Chỉ đổi số lượng sẽ giữ giá tại thời điểm đặt. Đổi sản phẩm sẽ lấy giá của sản phẩm mới. Mỗi mã xuất hiện một lần trong đơn. Giá trị dòng và tổng đơn được tính bằng số nguyên theo đơn vị 0,01, lưu kiểu `DECIMAL(10,2)`.
- **Giữ chỗ** được tính bằng tổng số lượng trong các đơn `pending` khác. Ví dụ kho có 10 viên, một đơn đang giữ 7 viên thì đơn mới chỉ đặt được 3 viên. Hủy hoặc xóa đơn sẽ giải phóng chỗ. Khi hoàn tất, dịch vụ kiểm tra lại tồn và kết thúc giữ chỗ.
- **Phạm vi tồn kho** theo đề là kiểm tra số lượng. BTH4 chỉ đọc BTH3, không tự trừ kho vật lý khi hoàn tất. Nếu dùng cho quy trình xuất kho thực tế, dịch vụ sản phẩm cần xử lý ghi giảm tồn khi giao hàng.
- Chỉ đơn `pending` được sửa chi tiết. Xóa dòng cuối đưa tổng về 0 và phải thêm hàng trước khi hoàn tất. Hai trạng thái cuối `completed` và `cancelled` không chuyển sang trạng thái khác. Gửi lại cùng trạng thái giữ nguyên dữ liệu. API DELETE vẫn cho phép xóa đơn theo đề.

## Kiểm thử tích hợp

Sau khi Compose báo khỏe, chạy với Node.js 18 trở lên. Không cần cài gói npm cho kịch bản này.

```powershell
node tests/integration.mjs
node tests/gateway.mjs
node tests/web.mjs
```

[Kịch bản](tests/integration.mjs) tạo sản phẩm và đơn thử riêng, kiểm tra đủ 10 API, token cũ, dữ liệu sai, tràn tiền, hoàn tác, đổi giá, thiếu tồn khi hoàn tất, hai yêu cầu đồng thời và xóa liên đới. Cuối lượt, kịch bản xóa dữ liệu nó đã tạo. Chạy riêng với Postman vì BTH2 chỉ duy trì một token cho mỗi tài khoản.

[Kiểm thử gateway](tests/gateway.mjs) kiểm tra phiên đăng nhập, trạng thái 3 dịch vụ, dữ liệu kết hợp, thao tác CRUD, giữ chỗ, hủy đơn và đăng xuất. Chạy tuần tự với bộ API. Cần ít nhất hai sản phẩm khả dụng có từ hai đơn vị để thử thêm, sửa và xóa dòng.

[Kiểm thử trang Blade](tests/web.mjs) kiểm tra đăng nhập bằng biểu mẫu, chuyển hướng, phiên, danh sách, chi tiết, danh mục và phản hồi kiểm tra SOA. Các bài kiểm thử tự dọn đơn của mình.

## Tích hợp với BTH2 và BTH3 đang chạy sẵn

Hai thư mục xác thực và sản phẩm được phát triển từ các phiên bản BTH2 và BTH3 liên kết ở bảng trên. Bản trong kho này gọi `GET /auth` của BTH2 thay cho `/api/user` cũ của BTH3. Hai kho gốc được giữ nguyên.

Để chạy riêng BTH4, chuẩn bị PHP 8.3 với PDO MySQL, cURL, mbstring, Composer và MariaDB 11.4. Tạo cơ sở dữ liệu trống và cấp quyền cho tài khoản của dịch vụ trên `order_service_db`, sau đó chạy các lệnh bên dưới.

```powershell
cd services/order-service
Copy-Item .env.example .env
# Cập nhật DB_*, AUTH_SERVICE_URL và PRODUCT_SERVICE_URL trong .env
composer install
php artisan migrate --force
php -S 127.0.0.1:8002 -t public public/index.php
```

Đảm bảo BTH3 đang dùng đúng `/auth` khi xác minh token với BTH2. Cấu hình mặc định, tài khoản và dữ liệu mẫu chỉ dành cho thực hành cục bộ.
