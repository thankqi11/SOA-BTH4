FROM composer:2 AS packages
WORKDIR /src
COPY composer.json composer.lock ./
RUN --mount=type=cache,target=/tmp/cache COMPOSER_CACHE_DIR=/tmp/cache composer install --no-dev --no-interaction --no-progress --prefer-dist --ignore-platform-req=ext-pdo_mysql

FROM php:8.3-cli-alpine
RUN docker-php-ext-install pdo_mysql
WORKDIR /app
RUN mkdir -p storage/logs storage/framework/views && chown -R www-data:www-data storage
EXPOSE 8000
CMD ["php","-S","0.0.0.0:8000","-t","public","public/index.php"]

COPY --from=packages /src/vendor ./vendor
COPY app ./app
COPY bootstrap ./bootstrap
COPY routes ./routes
COPY public ./public
USER www-data
