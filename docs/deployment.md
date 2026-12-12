# Внедряване

## Supabase PostgreSQL 17

API изисква PostgreSQL 17 и проверява версията при стартиране на миграциите. За миграции използвайте директна връзка или пул от сесийни връзки (session pooler), който запазва връзката по време на advisory lock; не използвайте пул от транзакционни връзки (transaction pooler).

При директно стартиране задайте `DATABASE_URL`, `GUEST_PIN_HASH`, `ADMIN_PIN_HASH` (scrypt), `SESSION_TOKEN_SECRET` (поне 32 байта) и `ALLOWED_ORIGIN`. API зарежда `.env.test` преди `.env`, а системните променливи имат предимство. За локалния Vite адрес `ALLOWED_ORIGIN` обикновено е `http://localhost:5173`. Съобразете SSL режима с връзката и сертификата, предоставени за проекта; не записвайте реални връзки или тайни в документацията.

Приложете миграциите:

```bash
npm run db:migrate
```

Проверете целевата база преди импорта или cutover:

```sql
SHOW server_version;

SELECT name, checksum, applied_at
FROM public.schema_migrations
ORDER BY name;

SELECT rolname, rolsuper, rolbypassrls
FROM pg_roles
WHERE rolname IN ('diecut_guest', 'diecut_admin');
```

Версията трябва да е 17.x; списъкът на миграциите трябва да съвпада с файловете в `db/migrations`. Ролите `diecut_guest` и `diecut_admin` са `NOLOGIN`, `NOINHERIT` и `NOBYPASSRLS`. Проведете проверките с администраторска връзка, без да публикувате резултати, съдържащи имена на сървъри или други чувствителни стойности.

## Фирмен Docker сървър

Копирайте `.env.example` в `.env` и сменете всеки примерен PIN, `SESSION_SECRET`, паролата за локалната база и `ALLOWED_ORIGIN`. `DATABASE_URL` по подразбиране сочи към услугата `db`; може да бъде зададен към външен PostgreSQL 17. `DATABASE_SSL_CA_PATH` е незадължителен път до CA файл, достъпен вътре в API контейнера. `TRUST_PROXY=true` е предназначен за вътрешния Nginx прокси; не публикувайте API порта директно.

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 api web
```

Услугите са `db`, `api` и `web`. Базата се изчаква да стане готова, API изпълнява `db:migrate` преди стартиране, а Nginx обслужва `dist/` и препраща `/api/` със заглавките `X-Forwarded-*`. Единственият постоянен том е `postgres_data`; портът на базата не се публикува към хоста. За достъп през фирмено име задайте `ALLOWED_ORIGIN` към точния външен адрес и осигурете HTTPS на входния прокси.

При превключване към Supabase проверете отново `DATABASE_URL`, SSL настройките, разрешенията за миграции и версията на сървъра. Не приемайте, че успешният старт на Compose доказва правилните права в отдалечена база.
