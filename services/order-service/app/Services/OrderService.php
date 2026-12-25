<?php

namespace App\Services;

use App\Clients\ProductClient;
use App\Repositories\OrderRepository;
use App\Models\Order;
use Illuminate\Support\Collection;
use App\Models\OrderItem;
use Illuminate\Support\Facades\DB;

class OrderService
{
    private const MAX_CENTS = 9999999999; // DECIMAL(10,2)

    public function __construct(private ProductClient $products, private OrderRepository $repository)
    {
    }

    public function all(): Collection
    {
        return $this->repository->all();
    }

    public function find(string $id): Order
    {
        return $this->repository->find($id);
    }

    public function items(?int $orderId): Collection
    {
        return $this->repository->items($orderId);
    }

    public function findItem(string $id): OrderItem
    {
        return $this->repository->findItem($id);
    }

    public function reservations(): Collection
    {
        return $this->repository->reservations();
    }

    public function create(array $data): Order
    {
        // Đọc dữ liệu liên dịch vụ trước khi mở giao dịch ghi nhiều dòng.
        $products = [];
        foreach ($data['items'] as $line) {
            $id = $line['product_id'];
            $products[$id] = $this->products->product($id);
        }

        return DB::transaction(function () use ($data, $products) {
            $order = $this->repository->create([
                'customer_name' => $data['customer_name'],
                'customer_email' => $data['customer_email'],
            ]);
            foreach ($data['items'] as $line) {
                $this->saveItem($order, new OrderItem(), $products[$line['product_id']], $line['quantity']);
            }
            $this->recalculate($order);

            return $order->load('items');
        }, 3);
    }

    public function changeStatus(string $id, string $status): Order
    {
        return DB::transaction(function () use ($id, $status) {
            $order = $this->repository->lock($id);
            if ($order->status === $status) {
                return $order->load('items');
            }
            $this->ensurePending($order);
            if ($status === 'completed') {
                $items = $order->items()->get();
                if ($items->isEmpty()) {
                    abort(409, 'Không thể hoàn tất đơn trống.');
                }
                foreach ($items as $item) {
                    $product = $this->products->product($item->product_id);
                    $this->checkStock($product, $item->quantity, $order->id);
                }
            }
            $order->status = $status;
            $order->save();

            return $order->load('items');
        }, 3);
    }

    public function delete(string $id): void
    {
        // Khóa ngoại ON DELETE CASCADE xóa các dòng thuộc đơn trong cùng giao dịch.
        DB::transaction(fn () => $this->repository->lock($id)->delete(), 3);
    }

    public function addItem(array $data): OrderItem
    {
        return DB::transaction(function () use ($data) {
            $order = $this->repository->lock($data['order_id']);
            $this->ensurePending($order);
            $product = $this->products->product($data['product_id']);
            $item = new OrderItem();
            $this->saveItem($order, $item, $product, $data['quantity']);
            $this->recalculate($order);

            return $item;
        }, 3);
    }

    public function updateItem(string $id, array $data): OrderItem
    {
        return DB::transaction(function () use ($id, $data) {
            [$order, $item] = $this->editableItem($id);
            $product = $this->products->product($data['product_id'] ?? $item->product_id);
            $this->saveItem($order, $item, $product, $data['quantity'] ?? $item->quantity);
            $this->recalculate($order);

            return $item;
        }, 3);
    }

    public function deleteItem(string $id): void
    {
        DB::transaction(function () use ($id) {
            [$order, $item] = $this->editableItem($id);
            $item->delete();
            $this->recalculate($order);
        }, 3);
    }

    private function editableItem(string $id): array
    {
        $owner = $this->repository->findItem($id);
        $order = $this->repository->lock($owner->order_id);
        $this->ensurePending($order);
        $item = $this->repository->lockItem($order, $id);
        return [$order, $item];
    }

    private function ensurePending(Order $order): void
    {
        if ($order->status !== 'pending') {
            abort(409, 'Đơn đã hoàn tất hoặc đã hủy, không thể chỉnh sửa.');
        }
    }

    private function saveItem(Order $order, OrderItem $item, array $product, int $quantity): void
    {
        if ($item->product_id !== $product['id']) {
            if ($this->repository->hasProduct($order, $product['id'])) {
                abort(409, 'Sản phẩm đã có trong đơn. Hãy cập nhật số lượng dòng hiện tại.');
            }
            // Giữ nguyên tên và đơn giá khi chỉ sửa số lượng.
            $item->product_id = $product['id'];
            $item->product_name = $product['name'];
            $item->unit_price = $product['price'];
        }

        $this->checkStock($product, $quantity, $order->id);
        $price = $this->cents($item->unit_price);
        if ($price > intdiv(self::MAX_CENTS, $quantity)) {
            abort(422, 'Thành tiền vượt giới hạn DECIMAL(10,2).');
        }
        $item->quantity = $quantity;
        $item->total_price = $this->decimal($price * $quantity);
        $order->items()->save($item);
    }

    private function checkStock(array $product, int $quantity, int $orderId): void
    {
        // Khóa các dòng cùng sản phẩm. Mỗi đơn chỉ có tối đa một dòng cho mã này.
        $reserved = $this->repository->lockedQuantity($product['id'], $orderId);

        $available = max(0, $product['quantity'] - $reserved);
        if ($quantity > $available) {
            abort(409, "{$product['name']} chỉ còn $available sản phẩm có thể đặt, yêu cầu $quantity.");
        }
    }

    private function recalculate(Order $order): void
    {
        // Đọc có khóa để lấy cả thay đổi vừa commit nếu phải đợi một giao dịch khác.
        $total = 0;
        foreach ($this->repository->lineTotals($order) as $item) {
            $total += $this->cents($item->total_price);
            if ($total > self::MAX_CENTS) {
                abort(422, 'Tổng tiền vượt giới hạn DECIMAL(10,2).');
            }
        }
        $order->total_amount = $this->decimal($total);
        $order->updated_at = $order->freshTimestamp();
        $order->save();
    }

    // Eloquent decimal:2 trả về chuỗi. Tính tiền theo đơn vị 0,01, tránh sai số float.
    private function cents(string $amount): int
    {
        return (int) str_replace('.', '', $amount);
    }

    private function decimal(int $cents): string
    {
        return sprintf('%d.%02d', intdiv($cents, 100), $cents % 100);
    }
}
