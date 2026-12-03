# LeadsBuySell

Маркетплейс объявлений **«Куплю»** / **«Продам»** лидов с регистрацией, JWT-авторизацией, выбором стран для объявлений и геофильтрами каталога, встречными запросами спроса, реакциями с премодерацией и админ-панелью.

## Стек

- **Next.js** (App Router) + TypeScript + Tailwind CSS
- **MySQL 8** + **Prisma ORM**
- **JWT** в httpOnly cookie, пароли через **bcrypt**
- **Docker Compose** для локальной БД

## Быстрый старт

### 1. Зависимости

```bash
npm install
```

### 2. Переменные окружения

Скопируйте пример и при необходимости поправьте значения:

```bash
copy .env.example .env
```

Ключевые переменные: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DATABASE_URL`, `JWT_SECRET`.

### 3. База данных (Docker)

```bash
npm run db:up
```

Дождитесь готовности MySQL (healthcheck), затем:

```bash
npx prisma migrate dev --name init
npm run db:seed
```

Если миграции ещё не созданы, можно один раз применить схему так:

```bash
npx prisma db push
npm run db:seed
```

### 4. Запуск приложения

```bash
npm run dev
```

Откройте [http://localhost:3000](http://localhost:3000).

## Тестовые аккаунты (после seed)

| Роль  | Email               | Пароль   |
|-------|---------------------|----------|
| Админ | admin@example.com   | admin123 |
| Юзер  | user1@example.com   | user123  |
| Юзер  | user2@example.com   | user123  |
| Юзер  | user3@example.com   | user123  |

## Основные маршруты

- `/` — публичный каталог с фильтрами, рекламным блоком и infinite scroll; администратор может управлять публикацией объявления прямо из карточки
- `/listings/[id]` — карточка объявления + похожие «Куплю» для «Продам»
- `/register`, `/login` — регистрация и вход
- `/dashboard` — кабинет объявлений: управление объявлениями, подсказки спроса и история реакций
- `/profile` — данные регистрации и смена пароля
- `/admin` — категории, модерация объявлений и реакций, управление рекламным блоком

## Полезные команды

```bash
npm run db:up        # поднять MySQL
npm run db:down      # остановить MySQL
npm run db:seed      # заполнить тестовыми данными
npx prisma studio    # GUI для БД
```
