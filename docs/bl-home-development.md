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
