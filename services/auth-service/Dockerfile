FROM composer:2 AS auth-source
WORKDIR /src
RUN git init -q && git fetch -q --depth 1 https://github.com/thankqi11/SOA-BTH2.git 695eb77159f8a89a53525b18d697dee139af5ab4 \
    && git checkout FETCH_HEAD -- app artisan bootstrap config database public resources routes storage composer.json composer.lock \
    && rm -rf .git
RUN --mount=type=cache,target=/tmp/cache COMPOSER_CACHE_DIR=/tmp/cache composer install --no-dev --no-interaction --no-progress --no-scripts --prefer-dist

FROM php:8.3-cli-alpine
WORKDIR /app
RUN mkdir -p storage/logs storage/framework/views && chown -R www-data:www-data storage
EXPOSE 8000
CMD ["php","-S","0.0.0.0:8000","-t","public","public/index.php"]

COPY --from=auth-source --chown=www-data:www-data /src/ ./
RUN mkdir /data && chown www-data:www-data /data
USER www-data
CMD ["sh","-ec","touch /data/auth.sqlite && export JWT_SECRET=$(php -r 'echo bin2hex(random_bytes(32));') && php artisan migrate --seed --force && exec php -S 0.0.0.0:8000 -t public public/index.php"]
