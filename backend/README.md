# PicAssist API (Laravel)

REST API for the PicAssist website and free-trial signup. PostgreSQL database, Sanctum token auth.

```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan serve
```

See the root `README.md` for the endpoint list.
