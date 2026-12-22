# Mentingo на BL-Home

Локальная разработка выполняется в `/home/max/Projects/learning-system` без Docker и `sudo`.
Node.js, PostgreSQL/pgvector, Redis, RustFS, MailHog и Caddy установлены в пользовательские
каталоги. Продуктовые настройки отличает только опциональная переменная `HOST` в API: на этой
машине она ограничивает listener адресом `127.0.0.1`.

## Fork и ветки

- `origin` — `https://github.com/maximforbusiness/mentingo.git`, наш fork; push разрешён.
- `upstream` — `https://github.com/Selleo/mentingo.git`, исходный репозиторий; push отключён.
- `main` отслеживает `upstream/main` и содержит только код upstream.
- `custom` отслеживает `origin/custom`; все наши изменения делаются и публикуются только здесь.

Получение обновлений без force-push в рабочую ветку:

```bash
git switch main
git fetch --prune upstream
git merge --ff-only upstream/main
git push origin main

git switch custom
git merge main
# Разрешить конфликты и проверить приложение, если они возникли.
git push origin custom
```

Не переносите коммиты `custom` в `main`. Для экспериментов создавайте отдельные ветки от
`custom`, а не от `upstream/main`.

## Запущенное приложение

Публичный вход через BB Connect: <https://max-bl-home--41080.getbb.app>. Внешний слой BB Connect
требует авторизацию пользователя bb.

Демонстрационный tenant сопоставлен с этим HTTPS origin. Поэтому суффикс демонстрационных
аккаунтов отличается от `tenant1` в общем README:

| Роль          | Email                                           | Пароль     |
| ------------- | ----------------------------------------------- | ---------- |
| Администратор | `admin+max-bl-home--41080@example.com`          | `password` |
| Автор курсов  | `contentcreator+max-bl-home--41080@example.com` | `password` |
| Студент       | `student+max-bl-home--41080@example.com`        | `password` |

Это аккаунты только для локальной разработки. В базе три tenant, 27 демонстрационных курсов и
231 урок. Два дополнительных tenant доступны локально как `tenant2.lms.localhost:41080` и
`tenant3.lms.localhost:41080`; их аккаунты имеют обычные суффиксы `+tenant2` и `+tenant3`.

## Если страница не грузится через туннель

Vite в dev-режиме компилирует модули по требованию: первый заход после `start` — это несколько сотен
запросов и большая сборка CSS. Локально это секунды, через туннель BB Connect дольше таймаута прокси, и
браузер показывает `504` на `root.tsx` и `ERR_TIMED_OUT` на `index.css`. Лечится прогревом графа:

```bash
node scripts/warm-web.mjs --host lms.maxim.org.ru   # 3004 модуля, 21 секунда на холодном Vite
```

Скрипт идёт от `/` и дополнительно ставит в очередь все модули из `apps/web/routes.ts`: страницы за
логином подключаются динамически, обход от `/` их не видит, и именно на них браузер потом ловит
`Failed to fetch dynamically imported module` с бесконечной перезагрузкой страницы.

Раньше обход обрывался на 155–303 модулях: очередь не отсекала дубли, и когда в её голове набиралось
восемь уже обработанных путей, цикл выходил по `break`. Теперь дубли отсекаются при постановке в очередь
(`queued`), а пустая пачка означает `continue`, а не конец работы. Полный граф — около трёх тысяч модулей.

Прогрев живёт в памяти Vite, поэтому после `restart` его надо повторить.

Про `401` в консоли: `/api/settings/manifest.webmanifest` помечен `@Public()` и без сессии отвечает `200`
(проверено `curl` с заголовком tenant). Значит `401` прилетает не от Mentingo, а от слоя BB Connect на
туннеле: без сессии bb он отдаёт страницу входа на любой путь, включая ассеты. Если в консоли смешаны
`401`, `504` и `ERR_TIMED_OUT`, смотреть надо на таймауты, а не на `401`.

Если после перезагрузки `504` повторяются, следующий шаг — не dev-сервер, а сборка: `pnpm --filter web build`
и `NODE_ENV=production node apps/web/server.js` за тем же Caddy. Статика отдаётся мгновенно и через туннель
не спотыкается.

### Если страница изредка падает с «Что-то пошло не так»

Симптом: в консоли `Failed to fetch dynamically imported module`, в `/var/log/nginx/access.log`
на Selectel1 — `502` с нулём байт на запрос модуля, а в `caddy.log` — `HTTP/1.x transport connection
broken: write tcp ...->41733: write: broken pipe`. Это гонка keep-alive: Caddy держал idle-соединение
к Vite, а Node закрыл его через свои 5 секунд, и запрос ушёл в уже закрытый сокет.

Лечится с двух сторон: Caddy в `transport http` держит соединения `keepalive 30s`, а Vite поднимает
`httpServer.keepAliveTimeout` до 120 с (плагин `mentingo:upstream-keep-alive` в `apps/web/vite.config.ts`).
Условие: таймаут Vite должен быть больше, чем у прокси. Проверено 10 перезагрузками страницы курса подряд —
10 успешных, 0 падений (до правки страница падала через раз).

## Управление сервисами

```bash
scripts/bl-home-dev.sh start
scripts/bl-home-dev.sh status
scripts/bl-home-dev.sh stop
scripts/bl-home-dev.sh restart
```

Скрипт управляет уже установленным окружением и не выполняет миграции или seed автоматически.
После `start` дождитесь компиляции API и проверьте `status`. Логи находятся в
`~/.local/share/mentingo/logs/`.

После обновления зависимостей или схемы:

```bash
export PATH="$HOME/.nvm/versions/node/v24.22.3/bin:$PATH"
pnpm install --frozen-lockfile
pnpm -w packages:build
pnpm db:migrate
```

**Не запускайте `pnpm db:seed` на базе с нужными данными:** upstream seed сначала очищает таблицы.
Также на BL-Home не используйте `pnpm setup:unix`: он перезаписывает `.env`, требует Docker и
стандартные порты.

Дополнительные сиды поверх уже засеянной базы безопасны: они только добавляют данные и
пропускают тенант, где данные уже есть.

```bash
pnpm db:seed:coaching   # курс «Коучинговая практика» с тремя roleplay-уроками (ИИ-тренажёр по коучингу)
```

Проверка e2e-тестов требует отдельной базы и работает с переменными окружения, потому что
`global-setup` не читает `.env`:

```bash
cd apps/api
DATABASE_URL="postgres://postgres:guidebook@127.0.0.1:41432/guidebook" \
DATABASE_TEST_URL="postgresql://postgres:guidebook@127.0.0.1:41432/guidebook_test" \
REDIS_TEST_URL="redis://127.0.0.1:41679/1" \
node --experimental-vm-modules node_modules/jest/bin/jest.js --config ./test/jest-e2e.json \
  src/ai/__tests__/coaching-state.e2e-spec.ts
```

## Порты и файлы

Все listeners, кроме внешнего HTTPS BB Connect, привязаны к loopback.

| Назначение                 |    Порт |
| -------------------------- | ------: |
| Caddy, единый web/API вход | `41080` |
| NestJS API                 | `41300` |
| Vite web                   | `41733` |
| PostgreSQL                 | `41432` |
| Redis                      | `41679` |
| MailHog SMTP               | `41025` |
| MailHog UI/API             | `41825` |
| RustFS S3                  | `41900` |
| RustFS console             | `41901` |

- Бинарники и библиотеки: `~/.local/opt/mentingo/`.
- Данные PostgreSQL, Redis и RustFS: `~/.local/share/mentingo/`.
- PID-файлы: `~/.local/share/mentingo/run/`.
- Caddyfile: `~/.local/share/mentingo/Caddyfile`, рендерится из
  `scripts/bl-home/Caddyfile.template`. Для хоста BB Connect он принудительно выставляет
  `X-Forwarded-Proto: https`: TLS завершается на стороне BB Connect, а API определяет tenant по
  схеме и `Host`, поэтому без этого заголовка запросы без `Origin`/`Referer` получали бы
  `tenant.error.notFound`.
- Секретные локальные настройки: `apps/api/.env` и `apps/web/.env`; они игнорируются Git и не
  должны попадать в коммиты.

PostgreSQL 16.15 использует pgvector 0.8.1: версия из штатного репозитория Ubuntu слишком старая,
а миграции Mentingo требуют pgvector >= 0.8.0. S3 bucket `my-local-bucket` уже создан.

## Воспроизведение локального окружения

Эти три изменения состояния сделаны вручную поверх upstream и не выводятся из кода. Повторите их,
если окружение пересоздаётся или публичный URL меняется.

1. Caddyfile из шаблона репозитория:

   ```bash
   sed 's/__PUBLIC_HOST__/max-bl-home--41080.getbb.app/' \
     scripts/bl-home/Caddyfile.template > ~/.local/share/mentingo/Caddyfile
   scripts/bl-home-dev.sh restart
   ```

2. Хост демонстрационного tenant должен совпадать с публичным origin, включая схему:

   ```bash
   psql "postgres://postgres:guidebook@127.0.0.1:41432/guidebook" \
     -c "UPDATE tenants SET host = 'https://<новый-origin>' WHERE host = 'https://<старый-origin>';"
   ```

   При смене публичного URL обновите одним значением сразу три места: `tenants.host` для этого
   tenant, `CORS_ORIGIN`/первый элемент `DEV_TENANT_ORIGINS` в `apps/api/.env` и matcher
   `__PUBLIC_HOST__` в Caddyfile. Суффиксы демонстрационных email тоже задаются этим origin, поэтому
   после смены хоста нужен seed на чистой базе (он очищает таблицы).

3. Upstream seed создаёт роль `lms_app_user` с паролем из кода и не берёт его из `LMS_DATABASE_URL`.
   Если в `.env` пароль другой, синхронизируйте роль:

   ```bash
   LMS_PASSWORD=$(grep '^LMS_DATABASE_URL=' apps/api/.env \
     | cut -d= -f2- | sed -E 's#^"postgresql://lms_app_user:([^@]+)@.*#\1#')
   printf "ALTER ROLE lms_app_user PASSWORD :'runtime_password';\n" \
     | psql "postgres://postgres:guidebook@127.0.0.1:41432/guidebook" \
         -v runtime_password="$LMS_PASSWORD"
   ```

   Иначе API падает с `password authentication failed for user "lms_app_user"`.

PostgreSQL запускается без `pg_hba.conf`-правок: `initdb` выполнен с `scram-sha-256` для TCP и
`trust` для локального сокета.

При старте API в режиме development заново экспортирует
`apps/api/src/swagger/api-schema.json`. В v4.38.0 закоммиченная копия отстаёт от исходников,
поэтому файл будет выглядеть изменённым: это не наша правка, его не нужно коммитить в `custom`.
Перед merge из upstream восстанавливайте его через `git restore`.

## Домен на Selectel (lms.maxim.org.ru)

Туннель BB Connect зависит от Cloudflare и периодически отваливается, поэтому приложение дополнительно
прокинуто через живой домен на Selectel1.

Схема:

```
браузер → https://lms.maxim.org.ru → nginx на Selectel1 (443)
        → 127.0.0.1:44981 (reverse SSH-туннель)
        → BL-Home Caddy 127.0.0.1:41080
        → Vite 41733 / API 41300
```

Что где лежит:

| Что        | Где                                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| Туннель    | BL-Home, `systemctl --user status mentingo-reverse-tunnel.service`                                    |
| Сайт nginx | Selectel1, `/etc/nginx/sites-available/lms.maxim.org.ru`                                              |
| DNS        | Selectel DNS: `lms.maxim.org.ru` A → `135.106.176.118` (ставится в панели, API-токена на машинах нет) |
| Сертификат | Selectel1, `certbot --webroot -w /var/www/letsencrypt -d lms.maxim.org.ru`                            |

Состояние на 22.12.2026: сертификат выпущен, сайт работает по HTTPS, демо-тенант переведён на
`https://lms.maxim.org.ru` — вход проверен (`POST /api/auth/login` → 201, `/api/auth/session` →
`authenticated`). Прежний адрес `max-bl-home--41080.getbb.app` для демо-тенанта больше не резолвится в
тенант: у тенанта один origin, и теперь это домен на Selectel.

Порядок такой, и перепрыгивать шаги нельзя:

1. В Selectel DNS добавить `lms.maxim.org.ru` A → `135.106.176.118`. Пока записи нет, сайт на 80 отдаёт
   `503` на всё, кроме `/.well-known/acme-challenge/` — приложение по HTTP не открывается специально.
2. `certbot certonly --webroot -w /var/www/letsencrypt -d lms.maxim.org.ru`. У Selectel DNS запись
   расходится по четырём NS не сразу: `certbot` может минуту-две отвечать `NXDOMAIN`, пока не обновятся
   `c.ns.selectel.ru` и `d.ns.selectel.ru`. Продление потом идёт тем же webroot, отдельно ничего не нужно.
3. nginx: `server { listen 443 ssl http2; ... }` с проксированием на `http://menthigo_lms`
   (`127.0.0.1:44981`), `Host $host`, `X-Forwarded-Proto https`, `Upgrade`/`Connection $lms_connection_upgrade`;
   на 80 — ACME и `return 301 https://$host$request_uri`. **Обязательно** буферы:
   `proxy_buffer_size 32k; proxy_buffers 8 32k; proxy_busy_buffers_size 64k;` — логин отдаёт большие cookie,
   и с дефолтными 4k nginx отвечает `502 upstream sent too big header`.
4. Caddy на BL-Home: в `~/.local/share/mentingo/Caddyfile` (и в шаблоне `scripts/bl-home/Caddyfile.template`)
   есть маршрут `@lms_domain host lms.maxim.org.ru` с `header_up X-Forwarded-Proto https`. Без него API
   считает origin `http://` и отвечает `404 tenant.error.notFound`.
5. Тенанту прописать новый origin (тенант ищется по точному совпадению `tenants.host`):

   ```sql
   UPDATE tenants SET host = 'https://lms.maxim.org.ru', name = 'lms.maxim.org.ru'
   WHERE host = 'https://max-bl-home--41080.getbb.app';
   ```

   После этого старый адрес `getbb.app` даёт 404 от приложения: у тенанта ровно один origin. Чтобы чистый
   `pnpm db:seed` сразу создал тенанта с новым origin, в `apps/api/.env` должны стоять
   `CORS_ORIGIN="https://lms.maxim.org.ru"` и `DEV_TENANT_ORIGINS` с тем же адресом — сид берёт origin
   оттуда. И суффикс демо-аккаунтов зависит от имени тенанта: с новым origin это будут
   `admin+lms.maxim.org.ru@example.com`, а не `admin+max-bl-home--41080@example.com`.

Проверка без DNS:

```bash
ssh selectel 'curl -s -o /dev/null -w "%{http_code}\n" -H "Host: lms.maxim.org.ru" http://127.0.0.1/.well-known/acme-challenge/probe'
```

## Язык интерфейса и контента

Язык интерфейса студент/админ выбирает в «Настройки → Язык»; он же определяет язык контента курса
(запрос урока уходит с `language=<язык интерфейса>`), и именно его роль-клиент слышит в разговоре.
Для развёртывания: `DEFAULT_USER_LANGUAGE=ru` в `apps/api/.env` (язык новых пользователей) и
`VITE_DEFAULT_LANGUAGE=ru` в `apps/web/.env` (язык до входа). Русский должен быть и в `languageOptions`
(`apps/web/app/components/LanguageSelector/languageOptions.ts`) — иначе его нет в списках выбора языка
курса, сертификатов и анонсов, даже если API его поддерживает.

## Публичный доступ и вход

Приложение имеет собственную аутентификацию (email/пароль, MFA, SSO) и с bb не связано.
Публичный URL `https://max-bl-home--41080.getbb.app` публикует порт через `bb connect expose`:
это туннель getbb.app, и он требует **вход в аккаунт bb** — иначе отдаёт `401` ещё до Caddy.
То есть проверка bb стоит на входе в туннель, а не в приложении.

Варианты, если нужен доступ без bb:

- `bb connect expose` — удобно для быстрой проверки, но действует только на владельца аккаунта bb.
- Tailscale: `100.88.148.51` уже на машине, слушатель Caddy можно опубликовать в tailnet и заходить
  по обычному логину Mentingo (только в пределах tailnet, без TLS — по желанию добавить
  `tls internal`).
- Обычный домен + Caddy/nginx с TLS: приложение за собственным логином, bb не участвует.

`HELPDESK_ENABLED`, `HELPDESK_API_URL` и `HELPDESK_APP_VERSION` относятся к справке, не к доступу.

## Справка (Helpdesk)

В upstream `HELPDESK_API_URL` по умолчанию указывает на `https://help.mentingo.com`, то есть на
сервис разработчика. В нашем форке этого значения по умолчанию нет: пока `HELPDESK_API_URL` пуст,
справка выключена, и `/api/helpdesk/*` отвечает `503 helpdesk.errors.disabled`. Явное
`HELPDESK_ENABLED=true` без указанного origin считается ошибкой конфигурации.

Чтобы включить справку, поднимите свой сервис и укажите его origin в `apps/api/.env`:

```bash
HELPDESK_ENABLED="true"
HELPDESK_API_URL="https://helpdesk.<наш-домен>"
```

Публичный контракт, который использует `@mentingo/guide-sdk` (только чтение):

| Метод  | Путь                                                                    |
| ------ | ----------------------------------------------------------------------- |
| `GET`  | `/api/v1/domains?language=<lang>`                                       |
| `POST` | `/api/v1/search`                                                        |
| `GET`  | `/api/v1/tutorials/<key>?language=<lang>&appVersion=<v>&features=<csv>` |
| `GET`  | `/health/live`, `/health/ready`                                         |

Схемы запросов и ответов уже описаны в Core
(`apps/api/src/self-onboarding/schemas/self-onboarding.schema.ts`), а Core проверяет ответы по ним.
Публикация (`/api/v1/admin/*`) для чтения не нужна: видео и главы готовятся отдельно, Core только
читает опубликованные ревизии. Поэтому достаточно собственного сервиса на эти четыре маршрута и
любого CDN для медиа.

## Что работает из коробки

Mentingo — MIT-licensed многотенантная LMS для корпоративного обучения. Основа: NestJS API,
Remix/React SPA, PostgreSQL Row-Level Security, Drizzle, Redis/BullMQ, Socket.IO и S3-совместимое
хранилище. В репозитории есть конструктор курсов и learning paths, тесты и открытые ответы,
SCORM 1.2 import/export, группы и роли, отчёты, сертификаты, геймификация, календарь и live
training, база знаний, новости и форумы, white-label и SSO. Бизнес-спецификации модулей находятся
в `docs/specs/`.

AI Mentor, генерация курсов, embeddings, voice, Bunny Stream, Stripe, внешний SSO и Langfuse
требуют отдельных ключей/сервисов. В текущем локальном окружении они не настроены. Фоновая
семантическая индексация отключена до настройки AI provider. Локальная почта перехватывается
MailHog.
