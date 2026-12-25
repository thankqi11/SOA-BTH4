FROM php:8.3-cli-alpine
WORKDIR /app
COPY public ./public
COPY src ./src
COPY router.php ./
USER www-data
EXPOSE 8000
CMD ["php","-d","display_errors=0","-d","session.use_strict_mode=1","-d","session.gc_maxlifetime=3600","-S","0.0.0.0:8000","-t","public","router.php"]
