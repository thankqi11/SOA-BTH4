FROM composer:2 AS sources
WORKDIR /src
# Chỉ lấy các tệp chạy ứng dụng từ BTH3, bỏ .env và .git.
RUN git init -q && git fetch -q --depth 1 https://github.com/thankqi11/SOA-BTH3.git 89520c64b0e6ffd439819f95d5da7459b18e6406 \
    && git checkout FETCH_HEAD -- lumen-product-service/app lumen-product-service/bootstrap \
        lumen-product-service/database lumen-product-service/public lumen-product-service/routes lumen-product-service/composer.json \
    && sed -i 's|/api/user|/auth|g' lumen-product-service/app/Http/Middleware/VerifyAuthService.php

FROM mariadb:11.4 AS product-db
COPY --from=sources /src/lumen-product-service/database/products.sql /docker-entrypoint-initdb.d/01-products.sql
COPY seed-products.sql /docker-entrypoint-initdb.d/02-seed.sql

FROM sources AS dependencies
WORKDIR /src/lumen-product-service
# BTH3 không có lock. Dùng Lumen 11 tương thích với các controller hiện có.
RUN --mount=type=cache,target=/tmp/cache export COMPOSER_CACHE_DIR=/tmp/cache \
    && composer config platform.php 8.3.0 \
    && composer require "laravel/lumen-framework:^11.0" --update-no-dev --no-interaction --no-progress --prefer-dist

FROM php:8.3-cli-alpine
RUN docker-php-ext-install pdo_mysql
WORKDIR /app
RUN mkdir -p storage/logs storage/framework/views && chown -R www-data:www-data storage
EXPOSE 8000
CMD ["php","-S","0.0.0.0:8000","-t","public","public/index.php"]

COPY --from=dependencies /src/lumen-product-service/ ./
USER www-data
