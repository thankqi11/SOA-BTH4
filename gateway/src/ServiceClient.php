<?php

declare(strict_types=1);

final class ServiceClient
{
    public function __construct(private readonly ?string $token)
    {
    }

    /** Địa chỉ đích chỉ lấy từ cấu hình trên máy chủ. */
    public function call(string $service, string $method, string $path, ?array $payload = null): array
    {
        $url = rtrim((string) getenv($service.'_SERVICE_URL'), '/').$path;
        $headers = ['Accept: application/json'];
        if ($this->token !== null) {
            $headers[] = 'Authorization: Bearer '.$this->token;
        }
        $http = curl_init($url);
        if ($payload !== null) {
            $headers[] = 'Content-Type: application/json';
            curl_setopt($http, CURLOPT_POSTFIELDS, json_encode($payload, JSON_THROW_ON_ERROR));
        }
        curl_setopt_array($http, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_TIMEOUT => 20,
        ]);
        $raw = curl_exec($http);
        $code = (int) curl_getinfo($http, CURLINFO_HTTP_CODE);
        $elapsed = (int) round(curl_getinfo($http, CURLINFO_TOTAL_TIME) * 1000);
        curl_close($http);
        if ($raw === false) {
            return [503, ['message' => 'Không kết nối được dịch vụ '.$service.'.'], $elapsed];
        }
        $data = json_decode($raw, true);
        if ($code !== 204 && (!is_array($data) || $code >= 500 || ($code >= 300 && $code < 400))) {
            return [502, ['message' => 'Dịch vụ '.$service.' chưa sẵn sàng. Hãy thử lại.'], $elapsed];
        }
        return [$code, $data, $elapsed];
    }
}
