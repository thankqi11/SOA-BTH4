# Bài thực hành 4 · Dịch vụ quản lý đơn hàng

Dịch vụ quản lý đơn đặt thuốc cho bài thực hành SOA. BTH4 cung cấp 10 API REST trên cổng **8002**, lưu đơn vào **MariaDB** riêng, xác thực qua BTH2 và đọc sản phẩm qua BTH3. Mã nguồn dùng PHP 8.3, Lumen 11 và Eloquent.

## Chạy thử bằng Docker

Cần Git, Docker Desktop đang chạy Linux containers và ba cổng trống 8000–8002. Lần xây dựng đầu cần Internet để tải thư viện và mã của hai bài trước.

```powershell
git clone https://github.com/thankqi11/SOA-BTH4.git
cd SOA-BTH4
docker compose up -d --build --wait
docker compose ps
```

Nếu đã có mã nguồn, mở terminal tại thư mục chứa `compose.yaml` và chạy hai lệnh Docker. Truy cập [tình trạng BTH4](http://127.0.0.1:8002/health) để kiểm tra phản hồi `{"status":"ok"}`.

| Dịch vụ | Địa chỉ trên máy | Dữ liệu riêng |
|---|---|---|
| [BTH2 · Xác thực](https://github.com/thankqi11/SOA-BTH2/tree/695eb77159f8a89a53525b18d697dee139af5ab4) | http://127.0.0.1:8000 | SQLite, tài khoản mẫu `student` |
| [BTH3 · Sản phẩm](https://github.com/thankqi11/SOA-BTH3/tree/89520c64b0e6ffd439819f95d5da7459b18e6406/lumen-product-service) | http://127.0.0.1:8001 | MariaDB, `product_service_db` |
| BTH4 · Đơn hàng | http://127.0.0.1:8002 | MariaDB, `order_service_db` |

Compose khởi động 5 container, giữ dữ liệu trong 3 volume và chỉ mở HTTP trên máy cục bộ. Chạy `docker compose down` để dừng và giữ dữ liệu. Dùng `docker compose up -d --wait` để chạy lại.

## Thử bằng Postman

1. Import [SOA-BTH4.postman_collection.json](postman/SOA-BTH4.postman_collection.json).
2. Chọn cả collection, bấm **Run collection** và giữ nguyên thứ tự 18 yêu cầu. Collection tự lưu `token`, `orderId` và `itemId`.
3. Quan sát tổng tiền từ 3.000 đồng lên 10.500 đồng khi thêm và sửa Vitamin C. Sau khi bỏ dòng Vitamin C, đơn còn 3.000 đồng. Các bước cuối hoàn tất, thử hủy sai trạng thái, xóa đơn vừa tạo và kiểm tra mã 404.

Bộ Postman dùng dữ liệu [khởi tạo của BTH3](docker/seed-products.sql) trên volume mới.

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

- [Lược đồ](database/orders.sql) dùng `orders` và `order_items` theo tên API. Khóa ngoại `order_id` xóa liên đới. `product_id` chỉ tham chiếu mã ở dịch vụ sản phẩm qua HTTP.
- [Xử lý đơn](app/Services/OrderService.php) lấy tên và giá từ BTH3. Chỉ đổi số lượng sẽ giữ giá tại thời điểm đặt. Đổi sản phẩm sẽ lấy giá của sản phẩm mới. Mỗi mã xuất hiện một lần trong đơn. Giá trị dòng và tổng đơn được tính bằng số nguyên theo đơn vị 0,01, lưu kiểu `DECIMAL(10,2)`.
- **Giữ chỗ** được tính bằng tổng số lượng trong các đơn `pending` khác. Ví dụ kho có 10 viên, một đơn đang giữ 7 viên thì đơn mới chỉ đặt được 3 viên. Hủy hoặc xóa đơn sẽ giải phóng chỗ. Khi hoàn tất, dịch vụ kiểm tra lại tồn và kết thúc giữ chỗ.
- **Phạm vi tồn kho** theo đề là kiểm tra số lượng. BTH4 chỉ đọc BTH3, không tự trừ kho vật lý khi hoàn tất. Nếu dùng cho quy trình xuất kho thực tế, dịch vụ sản phẩm cần xử lý ghi giảm tồn khi giao hàng.
- Chỉ đơn `pending` được sửa chi tiết. Xóa dòng cuối đưa tổng về 0 và phải thêm hàng trước khi hoàn tất. Hai trạng thái cuối `completed` và `cancelled` không chuyển sang trạng thái khác. Gửi lại cùng trạng thái giữ nguyên dữ liệu. API DELETE vẫn cho phép xóa đơn theo đề.

## Kiểm thử tích hợp

Sau khi Compose báo khỏe, chạy với Node.js 18 trở lên. Không cần cài gói npm cho kịch bản này.

```powershell
node tests/integration.mjs
```

[Kịch bản](tests/integration.mjs) tạo sản phẩm và đơn thử riêng, kiểm tra đủ 10 API, token cũ, dữ liệu sai, tràn tiền, hoàn tác, đổi giá, thiếu tồn khi hoàn tất, hai yêu cầu đồng thời và xóa liên đới. Cuối lượt, kịch bản xóa dữ liệu nó đã tạo. Chạy riêng với Postman vì BTH2 chỉ duy trì một token cho mỗi tài khoản.

## Tích hợp với BTH2 và BTH3 đang chạy sẵn

[Dockerfile](Dockerfile) lấy mã theo commit cố định. Middleware gốc của BTH3 gọi `/api/user` trong khi BTH2 cung cấp `GET /auth`. Bản dựng Docker đổi đường dẫn này trong container BTH3 và dùng bộ thư viện Lumen 11 đã khóa của BTH4. Hai kho gốc được giữ nguyên.

Để chạy riêng BTH4, chuẩn bị PHP 8.3 với PDO MySQL, cURL, mbstring, Composer và MariaDB 11.4. Nhập [database/orders.sql](database/orders.sql), cấp quyền cho tài khoản của dịch vụ trên `order_service_db`, sau đó chạy các lệnh bên dưới.

```powershell
Copy-Item .env.example .env
# Cập nhật DB_*, AUTH_SERVICE_URL và PRODUCT_SERVICE_URL trong .env
composer install
php -S 127.0.0.1:8002 -t public public/index.php
```

Đảm bảo BTH3 đang dùng đúng `/auth` khi xác minh token với BTH2. Cấu hình mặc định, tài khoản và dữ liệu mẫu chỉ dành cho thực hành cục bộ.
