# nginx для leadsbuysell.ru

Копии рабочих конфигов nginx с сервера. Источник истины — сервер, здесь
хранится версия под контролем Git.

## Файлы

| Файл | Куда на сервере |
|---|---|
| `conf.d/leadsbuysell-ratelimit.conf` | `/etc/nginx/conf.d/leadsbuysell-ratelimit.conf` |
| `sites-available/leadsbuysell` | `/etc/nginx/sites-available/leadsbuysell` |

## Что делает ratelimit

Защита от сканеров, которые перебирают пути (`/.env`, `/wp-config.php`,
`/wp-content/uploads/dump.sql` и т.п.). 21.12.2026 один IP с GCP сделал
2027 запросов за 9 секунд (пик 410 r/s), из них 1340 — 404.

| Зона | Лимит | Зачем |
|---|---|---|
| `lbs_general` | 20 r/s, burst 60 | Общий лимит на IP. Реальные пользователи дают пик ~27 r/s в одну секунду (prefetch Next.js), сканер — 410 r/s. |
| `lbs_auth` | 5 r/m, burst 10 | `/api/auth/login`, `/register`, `/resend-verification`, `/verify-email` — защита от перебора паролей. |
| `lbs_conn` | 20 соединений | Ограничение параллельных соединений на IP. |

Превышение отдаёт `429`.

### Кого не ограничиваем

- `127.0.0.1`, `::1` — сам сервер.
- `185.41.160.89` — публичный IP сервера (cron, MCP, health-check ходят
  на сайт по HTTPS).

Для этих адресов ключ зоны пустой, поэтому nginx их вообще не считает.

Поисковые боты (Googlebot, Yandex, bingbot) отдельно не выделены: их
реальный темп — единицы запросов в секунду, что намного ниже лимита.
Отдельный whitelist по User-Agent не нужен и был бы небезопасен
(UA подделывается).

## Деплой

```bash
STAMP=$(date +%Y%m%d%H%M%S)
cp -a /etc/nginx/sites-available/leadsbuysell /etc/nginx/sites-available/leadsbuysell.bak.$STAMP
cp conf.d/leadsbuysell-ratelimit.conf /etc/nginx/conf.d/
cp sites-available/leadsbuysell /etc/nginx/sites-available/
nginx -t && systemctl reload nginx
```

Проверка после деплоя:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://leadsbuysell.ru/
curl -s -o /dev/null -w '%{http_code}\n' https://leadsbuysell.ru/robots.txt
curl -s -o /dev/null -w '%{http_code}\n' https://leadsbuysell.ru/sitemap.xml
```

## Откат

```bash
cp /etc/nginx/sites-available/leadsbuysell.bak.<STAMP> /etc/nginx/sites-available/leadsbuysell
rm /etc/nginx/conf.d/leadsbuysell-ratelimit.conf
nginx -t && systemctl reload nginx
```
