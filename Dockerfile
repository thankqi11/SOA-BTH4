FROM composer:2 AS sources
WORKDIR /src
# Chỉ lấy các tệp chạy ứng dụng từ hai commit của bài trước, bỏ .env và .git.
RUN git init -q && git fetch -q --depth 1 https://github.com/thankqi11/SOA-BTH3.git 89520c64b0e6ffd439819f95d5da7459b18e6406 \
    && git checkout FETCH_HEAD -- lumen-product-service/app lumen-product-service/bootstrap \
        lumen-product-service/database lumen-product-service/public lumen-product-service/routes \
    && sed -i 's|/api/user|/auth|g' lumen-product-service/app/Http/Middleware/VerifyAuthService.php

FROM composer:2 AS auth-source
WORKDIR /src
RUN git init -q && git fetch -q --depth 1 https://github.com/thankqi11/SOA-BTH2.git 695eb77159f8a89a53525b18d697dee139af5ab4 \
    && git checkout FETCH_HEAD -- app artisan bootstrap config database public resources routes storage composer.json composer.lock \
    && rm -rf .git
RUN --mount=type=cache,target=/tmp/cache COMPOSER_CACHE_DIR=/tmp/cache composer install --no-dev --no-interaction --no-progress --no-scripts --prefer-dist

FROM composer:2 AS packages
WORKDIR /src
COPY composer.json composer.lock ./
RUN --mount=type=cache,target=/tmp/cache COMPOSER_CACHE_DIR=/tmp/cache composer install --no-dev --no-interaction --no-progress --prefer-dist --ignore-platform-req=ext-pdo_mysql

FROM mariadb:11.4 AS product-db
COPY --from=sources /src/lumen-product-service/database/products.sql /docker-entrypoint-initdb.d/01-products.sql
COPY docker/seed-products.sql /docker-entrypoint-initdb.d/02-seed.sql

FROM php:8.3-cli-alpine AS php
RUN docker-php-ext-install pdo_mysql
WORKDIR /app
RUN mkdir -p storage/logs storage/framework/views && chown -R www-data:www-data storage
EXPOSE 8000
CMD ["php","-S","0.0.0.0:8000","-t","public","public/index.php"]

FROM php AS auth
COPY --from=auth-source --chown=www-data:www-data /src/ ./
RUN mkdir /data && chown www-data:www-data /data
USER www-data
CMD ["sh","-ec","touch /data/auth.sqlite && export JWT_SECRET=$(php -r 'echo bin2hex(random_bytes(32));') && php artisan migrate --seed --force && exec php -S 0.0.0.0:8000 -t public public/index.php"]

FROM php AS products
# Dùng bộ thư viện Lumen đã khóa phiên bản trong BTH4 cho mã nguồn BTH3.
COPY --from=packages /src/vendor ./vendor
COPY --from=sources /src/lumen-product-service/ ./
USER www-data

FROM php AS orders
COPY --from=packages /src/vendor ./vendor
COPY app ./app
COPY bootstrap ./bootstrap
COPY routes ./routes
COPY public ./public
USER www-data
