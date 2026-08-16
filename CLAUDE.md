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

### Паттерн "API + fallback через один шаблон карточки" (пример: `featured-products`)
Используется, когда секция должна показывать товары из внешнего/асинхронного источника (напр. Shopify Product Recommendations API), но обязана иметь server-rendered запасной вариант — без дублирования разметки карточки:
- **Один snippet карточки** (`snippets/card-product-featured.liquid`) поддерживает три ветки рендера:
  1. `product` передан → полноценная SSR-карточка с реальными данными (Liquid-условия для необязательных блоков: описание, рейтинг, sale-бейдж).
  2. `is_template: true` → «скелет» карточки со всеми опциональными блоками, помеченными `hidden`, и хуками `data-role="..."` — используется только как источник для клонирования в JS, сам никогда не показывается напрямую.
  3. Ни `product`, ни `is_template` → onboarding-заглушка (только в редакторе темы, когда мерчант ещё не выбрал fallback-товары).
- **Секция** (`sections/featured-products.liquid`) рендерит fallback-товары через snippet (ветка 1) сразу в `<ul>`, плюс скрытый `<template>` через snippet (ветка 2) — это единственное место, где описан HTML карточки.
- **JS** (`src/js/section-featured-products.js`) — веб-компонент (`customElements.define`, с проверкой `customElements.get` перед повторным define, т.к. Shopify Theme Editor может пере-рендерить секцию), который:
  - идёт в Product Recommendations API (`routes.product_recommendations_url + '.json'`) только если есть `product_id`;
  - при пустом ответе/ошибке сети (`try/catch`, без необработанных rejection) — ничего не делает, оставляя server-rendered fallback;
  - при успехе клонирует `<template>` для каждого товара и заполняет по `data-role`, удаляя (не просто скрывая) узлы, для которых у товара нет данных (нет описания/скидки/рейтинга) — Recommendations JSON не отдаёт review-метаполя, поэтому блок рейтинга для API-карточек всегда удаляется;
  - управляет слайдером через нативный `scroll-snap` + `scrollBy` (без сторонних библиотек) и видимостью стрелок (показывать только когда карточек больше 4).
- Если у новой секции похожая задача (внешний источник данных + обязательный fallback), переиспользовать этот паттерн вместо дублирования вёрстки карточки в JS.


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
