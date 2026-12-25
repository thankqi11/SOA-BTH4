<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

final class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        if (!app()->environment(['local', 'testing'])) {
            return;
        }
        DB::table('products')->insertOrIgnore([
            ['id' => 1, 'name' => 'Paracetamol 500 mg', 'description' => 'Viên', 'price' => '1500.00', 'quantity' => 100],
            ['id' => 2, 'name' => 'Vitamin C 500 mg', 'description' => 'Viên', 'price' => '2500.00', 'quantity' => 50],
            ['id' => 3, 'name' => 'Natri clorid 0,9%', 'description' => 'Chai', 'price' => '8500.00', 'quantity' => 0],
        ]);
    }
}
