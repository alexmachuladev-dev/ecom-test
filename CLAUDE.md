# CLAUDE.md

Этот файл дает инструкции для Claude Code при работе с кодом этого репозитория.

## Обзор проекта

**ecom_test** — Shopify-тема для магазина `https://alex-machula.myshopify.com/`

## Команды

- `make pull` или `shopify theme pull --store=https://alex-machula.myshopify.com/` — скачивание темы с Shopify
- `make push` или `shopify theme push --store=https://alex-machula.myshopify.com/` — загрузка темы на Shopify
- `make dev` или `shopify theme dev --store=https://alex-machula.myshopify.com/` — локальный сервер разработки
- `make watch` или `npm run start` — Webpack watch (отслеживание изменений и сборка)
- `npm run build-dev` — Webpack сборка в режиме разработки
- `npm run build-prod` — Webpack сборка для production

## Технологический стек

- **Темплейты:** Shopify Liquid (шаблонный язык Shopify)
- **Сборщик:** Webpack 5 с Babel
- **Стили:** SASS/SCSS (компилируются через Webpack)
- **JavaScript:** Vanilla JavaScript (без фреймворка), обработка через Babel и Webpack
- **CSS-Loader:** для обработки CSS/SCSS
- **Mini CSS Extract Plugin:** для извлечения CSS в отдельные файлы

## Архитектура

- **`assets/`** — скомпилированные ассеты (финальные CSS и JS файлы)
  - `*.css` — скомпилированные стили из `src/scss/`
  - `*.js` — скомпилированные скрипты из `src/js/`

- **`src/`** — исходные файлы
  - `js/` — исходные JavaScript файлы
    - `*.js` — обрабатываются Webpack и Babel, выходной файл в `assets/`
  - `scss/` — исходные SASS/SCSS файлы
    - `sections/` — стили для отдельных секций (один файл = одна секция)
    - `*.scss` — обрабатываются через sass-loader и компилируются в `assets/`

- **`sections/`** — Shopify секции (Liquid шаблоны)
  - `*.liquid` — кастомные секции для editor (напр. `featured-products.liquid`, `newsletter.liquid`)
  - `*.json` — конфигурация группы секций (напр. `header-group.json`, `footer-group.json`)

- **`snippets/`** — переиспользуемые компоненты (Liquid шаблоны)
  - `*.liquid` — переиспользуемые части кода (напр. `cart-notification.liquid`, `product-card.liquid`)

- **`templates/`** — основные страницы (Liquid шаблоны)
  - `main-*.liquid` — основные шаблоны для разных типов страниц (product, collection, account и т.д.)
  - `*.liquid` — дополнительные шаблоны

- **`layout/`** — лейауты (общая структура страницы)
  - `theme.liquid` — главный лейаут
  - `*.liquid` — дополнительные лейауты

- **`config/`** — конфигурация темы Shopify
  - `settings_schema.json` — настройки темы для theme editor
  - `settings_data.json` — текущие значения настроек

- **`locales/`** — переводы и строки интерфейса
  - `*.json` — файлы переводов для разных языков

## Ключевая информация

### Shopify Liquid шаблонизация
- **Доступные объекты:** `product`, `collection`, `cart`, `customer`, `shop` и другие
- **Фильтры:** `| money_without_trailing_zeros`, `| img_url`, `| capitalize` и т.д.
- **Теги:** `{% for %}`, `{% if %}`, `{% assign %}`, `{% include %}`, `{% render %}`
- **Переводы:** используются через `{{ 'key' | t }}` (текст берется из `locales/*.json`)

### Сборка активов
- **Точки входа:**
  - `src/js/*.js` → `assets/*.js` (обработка через Babel + Webpack)
  - `src/scss/sections/*.scss` → `assets/*.css` (один файл scss = один css)
- **Постобработка:** MiniCssExtractPlugin извлекает CSS в отдельные файлы
- **Подключение в Liquid:** используется относительный путь из `assets/`
  - Пример: `<link rel="stylesheet" href="{{ 'my-section.css' | asset_url }}">`
  - Пример: `<script src="{{ 'my-script.js' | asset_url }}" defer></script>`
- **Парные JS+SCSS с одинаковым именем** (напр. `src/js/section-featured-products.js` и `src/scss/sections/section-featured-products.scss`): `webpack.config.js` мёржит `entry` по basename в массив `[scssPath, jsPath]`, поэтому один webpack-entry отдаёт сразу `assets/section-featured-products.css` и `assets/section-featured-products.js`. Файлы должны называться одинаково (без учёта расширения), иначе они попадут в разные независимые entry.

### SCSS файлы
- **`src/scss/base/_variables.scss`** — переменные для брейкпоинтов, цветов, шрифтов, отступов и радиусов
- **`src/scss/base/_mixins.scss`** — миксины для медиа-запросов и адаптивного дизайна

### Секция «Featured products»
Оба источника товаров грузятся **только через fetch**, приоритетно: сначала Shopify Product Recommendations API, и лишь если он не дал результата — товары из настроек секции (по одному запросу на товар). Ничего товарное не рендерится сервером заранее — рендер только в JS, из единого `<template>`.

- `sections/featured-products.liquid` — разметка секции + schema. Не рендерит карточки товаров, кроме двух случаев:
  - **onboarding** — ничего не настроено (нет ни товара для рекомендаций, ни fallback-списка) — это финальное состояние, не loading, фетчить нечего;
  - **`<noscript>`** — статический рендер fallback-товаров на случай отключённого JS (оба fetch тогда не выполнятся никогда).
- `snippets/card-product-featured.liquid` — **единственный** источник разметки карточки. В файле одно дерево DOM, а данные нормализуются в переменные в начале сниппета, поэтому вёрстка не зависит от источника товара. Режимы вызова:
  - `product: <product>` — только для onboarding-карточки и `<noscript>` (server-side)
  - `is_template: true` — пустая карточка внутри `<template>`; клонируется в JS для товаров из обоих fetch-источников
  - `is_skeleton: true` — та же карточка как loading-плейсхолдер (модификатор `--skeleton`)
  - без аргументов — onboarding-карточка
- `src/js/section-featured-products.js` — custom element `<featured-products>`: `loadProducts()` сначала зовёт `{{ routes.product_recommendations_url }}.json`; если пусто/упало — `fetchFallbackProducts()` берёт URL-ы из скрытого `<ul data-role="fallback-meta">` (рендерится Liquid'ом) и грузит каждый товар через `{{ product.url }}.js`, один товар не грузится — остальные всё равно рендерятся. Обе ветки клонируют один и тот же `<template>`, слайдер (scroll-snap + стрелки) не зависит от источника. Любая ошибка обрабатывается без `throw` — секция не пишет в консоль.

Секция стоит на `templates/product.json`, поэтому `source_product` всегда равен просматриваемому товару → recommendations вызываются всегда первыми. Fallback показывается только если у конкретного товара API вернул пусто. `fallback_products` в настройках секции содержит один товар для теста — при заполнении товар всё равно может не попасть на экран, если для него Recommendations что-то вернули.

Ни recommendations, ни `.js`-эндпоинт товара не отдают метаполя, поэтому рейтинг подтягивается по-разному в зависимости от источника карточки, но оба пути — чистый Liquid, без внешних API и приложений:
- **Fallback-товары** — Liquid кладёт рейтинг прямо в `data-rating`/`data-rating-max`/`data-rating-count` на элементы `fallback-meta`, JS сливает их при сборке карточки (`fillRating()`).
- **Recommendations-товары** — эндпоинт вообще не содержит метаполей и не даёт способа их дозапросить по ID без дополнительного API. Вместо Storefront API секция рендерит скрытую таблицу `id → рейтинг` по всему каталогу (`<ul data-role="rating-lookup">`, цикл по `collections.all.products limit: 250`) — JS (`buildRatingLookup()`) строит из неё `Map` один раз при подключении и синхронно смотрит рейтинг по `product.id` из ответа Recommendations. Лимит `collections.all` — 250 товаров за рендер; на сторах с бóльшим каталогом часть товаров в таблицу не попадёт. Рендерится только если у секции есть `source_product` (иначе рекомендации не запрашиваются вовсе, таблица не нужна).

Рейтинг читается из `product.metafields.custom.rating` (тип **Rating**) / `custom.rating_count` (тип **Integer**), а не из зарезервированного `reviews.rating` — на этом сторе создать стандартное `reviews.*` не вышло (см. [[reviews-metafield-namespace-reserved]] в памяти, там же история с Judge.me/Product Reviews). Мерчант заводит `custom.rating`/`custom.rating_count` сам через Settings → Metafields and metaobjects → Products → Add definition — обычные custom-поля, без подсказок каталога. Форма значения `custom.rating` должна быть та же, что у встроенного типа Rating: `{{ rating.rating }}` и `{{ rating.scale_max }}` — так это читает и `card-product-featured.liquid`.

Состояние загрузки решается на сервере: пока есть, что фетчить (товар для рекомендаций или fallback-список), Liquid рендерит скелетон-список и вешает на слайдер класс `--loading`, который скрывает пустой `data-role="list"`. JS убирает скелетон в `finally` внутри `loadProducts()` — независимо от того, откуда в итоге пришли карточки или не пришли совсем.

Сетка на десктопе фиксированная — 4 карточки в ряд (`$fp-columns` в SCSS и `DESKTOP_COLUMNS` в JS, они должны совпадать).
- `src/scss/sections/section-featured-products.scss` — стили секции и карточки


## Порядок разработки

### 1. Создание секции/snippet:
- Создать `.liquid` файл в `sections/` или `snippets/`
- Добавить схему (для секций) в JSON блоке в конце файла
- Пример структуры секции:
  ```liquid
  {% schema %}
  {
    "name": "My Section",
    "target": "section",
    "settings": [
      {
        "type": "text",
        "id": "title",
        "label": "Title"
      }
    ]
  }
  {% endschema %}
  ```

### 2. Добавление стилей:
- Если нужны стили для секции `my-section`, создать `src/scss/sections/my-section.scss`
- При сборке он будет скомпилирован в `assets/my-section.css`
- Подключить в шаблоне: `<link rel="stylesheet" href="{{ 'my-section.css' | asset_url }}">`
- Mobile first

### 3. Добавление JavaScript:
- Создать `src/js/my-script.js`
- При сборке он будет скомпилирован в `assets/my-script.js`
- Подключить в Liquid через `<script src="{{ 'my-script.js' | asset_url }}" defer></script>`

### 4. Локализация:
- Добавить ключи в `locales/*.json`
- В Liquid использовать `{{ 'key' | t }}`

## Конвенции
- Тексты интерфейса выносить в файлы локализации (`locales/*.json`), в шаблонах использовать `{{ 'key' | t }}`
- Комментарии и JSDoc писать **на английском языке**
- Используемые JavaScript классы и переменные должны иметь понятные названия на английском
- **Синтаксис JavaScript:** использовать Function Expression (например: `const myFunc = function() {}`) вместо Function Declaration
- **Отступы в коде:** использовать 4 пробела (не табуляция)
- При изменении конфигурации или архитектуры обновить этот файл

## Обновление инструкций
При внесении изменений в проект (новые модули, изменение архитектуры, новые конвенции, изменение конфигурации) необходимо обновить этот файл CLAUDE.md согласно внесенным изменениям.
