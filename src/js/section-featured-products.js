/**
 * "Featured products" section.
 *
 * Responsibilities:
 *   1. Load products, in order, stopping at the first source that yields any:
 *      a. The Shopify Product Recommendations API
 *         (`{routes.product_recommendations_url}.json?product_id=&limit=`)
 *         for the section's base product.
 *      b. Only if that came back empty (or there was no base product):
 *         the merchant's fallback product list from the Customizer, fetched
 *         one request per product from `{product.url}.js`.
 *   2. Drive the slider: native scroll-snap swiping on mobile, prev/next
 *      arrows on desktop, plus mouse drag-to-scroll (bindDragScroll()) so the
 *      list is still swipeable with a mouse when there's no touchscreen to
 *      test the mobile layout with.
 *
 * Card markup is never written in this file. Every card is built by cloning
 * the <template> that snippets/card-product-featured.liquid emits, so both
 * data sources share one markup source. Neither JSON endpoint exposes
 * metafields, so rating data is always looked up from hidden lists Liquid
 * renders alongside the section, never fetched client-side:
 *   - Fallback products: `[data-role="fallback-meta"]`.
 *   - Recommended products: `[data-role="rating-lookup"]`, a site-wide
 *     product ID → rating table (see sections/featured-products.liquid for
 *     why, and its limits).
 *
 * Every failure path (no product in context, network error, non-2xx response,
 * malformed payload, a single fallback product failing to load) is handled
 * without throwing, so nothing ever reaches the console.
 */

const DEFAULT_MONEY_FORMAT = '${{amount}}';
const IMAGE_WIDTHS = [300, 450, 600, 900];
const LOADING_CLASS = 'featured-products__slider--loading';

// Cards per row on desktop; kept in sync with the grid in
// src/scss/sections/section-featured-products.scss.
const DESKTOP_COLUMNS = 4;

/**
 * Formats an amount in cents using a `shop.money_format` string. Supports the
 * four placeholder tokens Shopify money formats can use, and — matching the
 * `money_without_trailing_zeros` filter used server-side in
 * snippets/card-product-featured.liquid — drops the decimal part entirely
 * when it's zero (`$150`, not `$150.00`; `$150.25` stays as-is).
 *
 * @param {number} cents Amount in the shop currency's minor unit.
 * @param {string} format `shop.money_format` value.
 * @returns {string} Formatted price, e.g. `$19.99` or `$20`.
 */
const formatMoney = function (cents, format) {
    const amount = Number(cents);
    const formatString = format || DEFAULT_MONEY_FORMAT;
    const placeholder = /\{\{\s*(\w+)\s*\}\}/;

    if (!Number.isFinite(amount)) return '';

    const withDelimiters = function (precision, thousands, decimal) {
        const parts = (amount / 100).toFixed(precision).split('.');
        const units = parts[0].replace(/(\d)(?=(\d{3})+$)/g, `$1${thousands}`);
        const hasFraction = parts[1] && Number(parts[1]) > 0;

        return hasFraction ? `${units}${decimal}${parts[1]}` : units;
    };

    const match = formatString.match(placeholder);
    let value;

    switch (match ? match[1] : 'amount') {
        case 'amount_no_decimals':
            value = withDelimiters(0, ',', '.');
            break;
        case 'amount_with_comma_separator':
            value = withDelimiters(2, '.', ',');
            break;
        case 'amount_no_decimals_with_comma_separator':
            value = withDelimiters(0, '.', ',');
            break;
        default:
            value = withDelimiters(2, ',', '.');
            break;
    }

    return match ? formatString.replace(placeholder, value) : formatString + value;
};

/**
 * Rewrites the `width` query parameter of a Shopify CDN image URL.
 *
 * @param {string} url Source image URL.
 * @param {number} width Requested width in pixels.
 * @returns {string} URL sized for `width`, or the original URL if unparseable.
 */
const getSizedImageUrl = function (url, width) {
    try {
        const parsed = new URL(url, window.location.origin);
        parsed.searchParams.set('width', String(width));

        return parsed.toString();
    } catch (error) {
        return url;
    }
};

/**
 * Strips a product description down to plain text. Truncation to a single
 * line with an ellipsis is CSS-only (text-overflow: ellipsis on
 * .card-product-featured__description, see the SCSS) — not done here, so the
 * full text is returned as-is, mirroring the Liquid side in
 * snippets/card-product-featured.liquid.
 *
 * @param {string} html Raw description HTML.
 * @returns {string} Plain text, or '' if there's nothing to show.
 */
const getDescriptionExcerpt = function (html) {
    if (typeof html !== 'string' || html === '') return '';

    const holder = document.createElement('div');
    holder.innerHTML = html;

    return (holder.textContent || '').replace(/\s+/g, ' ').trim();
};

/**
 * Runs `callback` at most once per `wait` ms of silence.
 *
 * @param {Function} callback Function to defer.
 * @param {number} wait Idle time in milliseconds.
 * @returns {Function} Debounced function.
 */
const debounce = function (callback, wait) {
    let timer = 0;

    return function (...args) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => callback(...args), wait);
    };
};

/**
 * Section controller: recommendations fetch + slider behaviour.
 */
class FeaturedProducts extends HTMLElement {
    connectedCallback() {
        this.section = this.closest('.featured-products');
        this.list = this.querySelector('[data-role="list"]');
        this.skeleton = this.querySelector('[data-role="skeleton"]');
        this.template = this.querySelector('[data-role="card-template"]');
        this.fallbackMeta = Array.from(this.querySelectorAll('[data-role="fallback-meta"] li'));
        this.ratingLookup = this.buildRatingLookup();
        this.nav = this.section && this.section.querySelector('[data-role="nav"]');
        this.prevButton = this.section && this.section.querySelector('[data-role="prev"]');
        this.nextButton = this.section && this.section.querySelector('[data-role="next"]');

        this.onScroll = debounce(() => this.updateNavState(), 100);
        this.onResize = debounce(() => this.updateNav(), 150);

        if (this.prevButton) {
            this.onPrevClick = () => this.scrollByPage(-1);
            this.prevButton.addEventListener('click', this.onPrevClick);
        }

        if (this.nextButton) {
            this.onNextClick = () => this.scrollByPage(1);
            this.nextButton.addEventListener('click', this.onNextClick);
        }

        if (this.list) {
            this.list.addEventListener('scroll', this.onScroll, { passive: true });
            this.bindDragScroll();
        }

        window.addEventListener('resize', this.onResize);

        if (this.skeleton) {
            // While the skeleton is up the arrows stay hidden: how many cards
            // the eventual list will hold isn't known yet.
            if (this.nav) this.nav.hidden = true;
            this.loadProducts();
        } else {
            // Nothing for either source to fetch: whatever Liquid rendered
            // (the onboarding cards) is final, not a loading state.
            this.updateNav();
        }
    }

    disconnectedCallback() {
        if (this.list) {
            this.list.removeEventListener('scroll', this.onScroll);
            this.list.removeEventListener('pointerdown', this.onDragPointerDown);
            this.list.removeEventListener('pointermove', this.onDragPointerMove);
            this.list.removeEventListener('pointerup', this.onDragPointerEnd);
            this.list.removeEventListener('pointercancel', this.onDragPointerEnd);
            this.list.removeEventListener('click', this.onDragClick, true);
        }
        if (this.prevButton) this.prevButton.removeEventListener('click', this.onPrevClick);
        if (this.nextButton) this.nextButton.removeEventListener('click', this.onNextClick);

        window.removeEventListener('resize', this.onResize);
    }

    /**
     * Lets a mouse drag the list horizontally, the same way a finger swipes
     * it on a touchscreen — useful whenever there's no touchscreen to test
     * the mobile layout with, e.g. after resizing the browser down to mobile
     * width. Gated to `pointerType === 'mouse'` so real touch/pen input is
     * left entirely to the browser's native scroll-snap handling.
     *
     * @returns {void}
     */
    bindDragScroll() {
        this.isDragging = false;
        this.dragMoved = false;
        this.dragStartX = 0;
        this.dragStartScrollLeft = 0;

        this.onDragPointerDown = (event) => {
            if (event.pointerType !== 'mouse' || event.button !== 0) return;

            this.isDragging = true;
            this.dragMoved = false;
            this.dragStartX = event.clientX;
            this.dragStartScrollLeft = this.list.scrollLeft;

            // Stops the browser's native image drag-ghost from kicking in
            // when the pointer happens to go down on a card's <img>.
            event.preventDefault();
            this.list.setPointerCapture(event.pointerId);
            this.list.classList.add('featured-products__list--dragging');
        };

        this.onDragPointerMove = (event) => {
            if (!this.isDragging) return;

            const delta = event.clientX - this.dragStartX;

            // A couple of pixels of wobble on a plain click shouldn't count
            // as a drag (see onDragClick below).
            if (Math.abs(delta) > 3) this.dragMoved = true;

            this.list.scrollLeft = this.dragStartScrollLeft - delta;
        };

        this.onDragPointerEnd = (event) => {
            if (!this.isDragging) return;

            this.isDragging = false;
            this.list.classList.remove('featured-products__list--dragging');

            if (this.list.hasPointerCapture(event.pointerId)) {
                this.list.releasePointerCapture(event.pointerId);
            }
        };

        // A drag ends with a click event on whatever the pointer is over —
        // without this, dragging across a card would also follow its link.
        this.onDragClick = (event) => {
            if (this.dragMoved) {
                event.preventDefault();
                event.stopPropagation();
            }
        };

        this.list.addEventListener('pointerdown', this.onDragPointerDown);
        this.list.addEventListener('pointermove', this.onDragPointerMove);
        this.list.addEventListener('pointerup', this.onDragPointerEnd);
        this.list.addEventListener('pointercancel', this.onDragPointerEnd);
        this.list.addEventListener('click', this.onDragClick, true);
    }

    /**
     * Left offset of every card inside the scrollable list.
     *
     * @returns {Array<number>} Offsets in scroll coordinates.
     */
    getItemOffsets() {
        const listLeft = this.list.getBoundingClientRect().left - this.list.scrollLeft;

        return Array.from(this.list.children, (item) => item.getBoundingClientRect().left - listLeft);
    }

    /**
     * Scrolls one full page of cards, landing on a card boundary so a row is
     * never left half-cut.
     *
     * @param {number} direction `-1` for previous, `1` for next.
     * @returns {void}
     */
    scrollByPage(direction) {
        if (!this.list) return;

        const { scrollLeft, clientWidth } = this.list;
        const offsets = this.getItemOffsets();
        let target;

        if (direction > 0) {
            // First card that is not fully visible at the right edge.
            target = offsets.find((offset) => offset >= scrollLeft + clientWidth - 1);
        } else {
            // Last card that fits fully before the current viewport.
            target = offsets.filter((offset) => offset <= scrollLeft - clientWidth + 1).pop();
        }

        if (target === undefined) {
            target = direction > 0 ? this.list.scrollWidth : 0;
        }

        const position = Math.max(0, Math.min(target, this.list.scrollWidth - this.list.clientWidth));
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        this.list.scrollTo({ left: position, behavior: reduceMotion ? 'auto' : 'smooth' });

        // Update from the target rather than waiting for the (smooth, async)
        // scroll to settle, so the arrows react on click.
        this.updateNavState(position);
    }

    /**
     * Shows the arrows only when the cards overflow one desktop row, then
     * refreshes their disabled state. Mobile hides them through CSS.
     *
     * @returns {void}
     */
    updateNav() {
        if (this.nav) {
            const cardCount = this.list ? this.list.children.length : 0;
            this.nav.hidden = cardCount <= DESKTOP_COLUMNS;
        }

        this.updateNavState();
    }

    /**
     * Disables the arrow that would scroll past either end of the list.
     *
     * @param {number} [position] Scroll position to evaluate. Defaults to the
     *   list's current one; pass the target when a smooth scroll is under way.
     * @returns {void}
     */
    updateNavState(position) {
        if (!this.list || !this.prevButton || !this.nextButton) return;

        const maxScrollLeft = this.list.scrollWidth - this.list.clientWidth;
        const scrollLeft = typeof position === 'number' ? position : this.list.scrollLeft;

        this.prevButton.disabled = scrollLeft <= 1;
        this.nextButton.disabled = scrollLeft >= maxScrollLeft - 1;
    }

    /**
     * Loads the section's products, stopping at the first source that yields
     * any: recommendations first, the merchant's fallback list only if that
     * came back empty. Any problem in either source is swallowed so the other
     * still gets a chance, and the loading state always ends.
     *
     * @returns {Promise<void>}
     */
    async loadProducts() {
        try {
            const recommended = await this.fetchRecommendations();

            if (recommended.length > 0) {
                this.render(recommended);
                return;
            }

            const fallback = await this.fetchFallbackProducts();

            if (fallback.length > 0) {
                this.render(fallback);
            }
        } finally {
            // Whatever happened above — recommended cards, fallback cards, or
            // neither — the loading state is over.
            this.finishLoading();
        }
    }

    /**
     * Requests recommendations for the section's base product. Ratings are
     * merged in from the site-wide `[data-role="rating-lookup"]` table Liquid
     * rendered (see buildRatingLookup()) — no extra request needed.
     *
     * @returns {Promise<Array<{product: Object, rating: Object|null}>>} Empty
     *   when there is no base product, the request fails, or it returns none.
     */
    async fetchRecommendations() {
        const productId = this.dataset.productId;
        const baseUrl = this.dataset.recommendationsUrl;
        const limit = Number(this.dataset.recommendationsLimit) || 4;

        // No product to base recommendations on (section placed outside a
        // product page and no base product picked): nothing to request.
        if (!productId || !baseUrl) return [];

        const url = `${baseUrl}.json?product_id=${encodeURIComponent(productId)}&limit=${encodeURIComponent(limit)}`;

        try {
            const response = await fetch(url, { headers: { Accept: 'application/json' } });
            if (!response.ok) return [];

            const data = await response.json();
            const products = data && Array.isArray(data.products) ? data.products : [];

            return products
                .slice(0, limit)
                .map((product) => ({ product, rating: this.ratingLookup.get(String(product.id)) || null }));
        } catch (error) {
            // Network failure, aborted request or malformed JSON.
            return [];
        }
    }

    /**
     * Builds a product ID → rating map from the site-wide lookup table Liquid
     * renders (see the matching comment in sections/featured-products.liquid
     * for why this exists and its 250-product cap). Absent entirely when the
     * section has no base product to request recommendations for.
     *
     * @returns {Map<string, {rating: number, ratingMax: number, ratingCount: number}>}
     */
    buildRatingLookup() {
        const items = this.querySelectorAll('[data-role="rating-lookup"] li');
        const lookup = new Map();

        items.forEach((item) => {
            const id = item.dataset.id;
            const rating = this.parseRating(item);
            if (id && rating) lookup.set(id, rating);
        });

        return lookup;
    }

    /**
     * Fetches the merchant's fallback products one request per product, from
     * each product's own `.js` endpoint. A single product failing to load
     * (404, network error, ...) is dropped rather than failing the whole list.
     *
     * @returns {Promise<Array<{product: Object, rating: Object|null}>>}
     */
    async fetchFallbackProducts() {
        if (this.fallbackMeta.length === 0) return [];

        const entries = await Promise.all(
            this.fallbackMeta.map(async (item) => {
                const url = item.dataset.url;
                if (!url) return null;

                try {
                    const response = await fetch(`${url}.js`, { headers: { Accept: 'application/json' } });
                    if (!response.ok) return null;

                    const product = await response.json();
                    return { product, rating: this.parseRating(item) };
                } catch (error) {
                    return null;
                }
            })
        );

        return entries.filter(Boolean);
    }

    /**
     * Reads the rating Liquid attached to a `[data-role="fallback-meta"]` item.
     *
     * @param {HTMLElement} item One `<li>` of the fallback metadata list.
     * @returns {{rating: number, ratingMax: number, ratingCount: number}|null}
     */
    parseRating(item) {
        const rating = Number(item.dataset.rating);
        const ratingMax = Number(item.dataset.ratingMax);

        if (!Number.isFinite(rating) || !Number.isFinite(ratingMax) || ratingMax <= 0) return null;

        return {
            rating,
            ratingMax,
            ratingCount: Number(item.dataset.ratingCount) || 0,
        };
    }

    /**
     * Drops the skeleton and reveals the real list.
     *
     * @returns {void}
     */
    finishLoading() {
        if (this.skeleton) {
            this.skeleton.remove();
            this.skeleton = null;
        }

        this.classList.remove(LOADING_CLASS);
        this.updateNav();
    }

    /**
     * Replaces the list contents with cards built from the loaded products.
     *
     * @param {Array<{product: Object, rating: Object|null}>} entries
     * @returns {void}
     */
    render(entries) {
        if (!this.list || !this.template) return;

        const fragment = document.createDocumentFragment();

        entries.forEach(({ product, rating }) => {
            const card = this.buildCard(product, rating);
            if (card) fragment.appendChild(card);
        });

        if (!fragment.childNodes.length) return;

        this.list.innerHTML = '';
        this.list.appendChild(fragment);
        this.list.scrollLeft = 0;
    }

    /**
     * Clones the Liquid-rendered card template and fills it in. Blocks the
     * product has no data for are removed from the DOM rather than left empty.
     *
     * @param {Object} product Product object from either JSON source.
     * @param {{rating: number, ratingMax: number, ratingCount: number}|null} rating
     *   Rating to show, when the product came with one (fallback products only).
     * @returns {HTMLElement|null} Ready-to-insert list item.
     */
    buildCard(product, rating) {
        const source = this.template.content.firstElementChild;
        if (!source || !product) return null;

        const item = source.cloneNode(true);
        const url = product.url || '#';
        const moneyFormat = this.dataset.moneyFormat;

        const mediaLink = item.querySelector('[data-role="media-link"]');
        const titleLink = item.querySelector('[data-role="title-link"]');
        const image = item.querySelector('[data-role="image"]');
        const badge = item.querySelector('[data-role="badge"]');
        const description = item.querySelector('[data-role="description"]');
        const ratingBlock = item.querySelector('[data-role="rating"]');
        const priceCurrent = item.querySelector('[data-role="price-current"]');
        const priceCompare = item.querySelector('[data-role="price-compare"]');

        if (mediaLink) mediaLink.href = url;

        if (titleLink) {
            titleLink.href = url;
            titleLink.textContent = product.title || '';
        }

        const imageSrc = product.featured_image || (Array.isArray(product.images) ? product.images[0] : '');

        if (image) {
            if (imageSrc) {
                image.src = getSizedImageUrl(imageSrc, 600);
                image.srcset = IMAGE_WIDTHS.map((width) => `${getSizedImageUrl(imageSrc, width)} ${width}w`).join(', ');
                image.sizes = '(min-width: 1024px) 25vw, (min-width: 768px) 45vw, 75vw';
                image.alt = product.title || '';
            } else {
                image.remove();
            }
        }

        const price = Number(product.price) || 0;
        const compareAtPrice = Number(product.compare_at_price) || 0;
        const onSale = compareAtPrice > price;

        if (priceCurrent) priceCurrent.textContent = formatMoney(price, moneyFormat);

        if (priceCompare) {
            if (onSale) {
                priceCompare.textContent = formatMoney(compareAtPrice, moneyFormat);
            } else {
                priceCompare.remove();
            }
        }

        if (badge) {
            if (onSale) {
                badge.textContent = this.getBadgeText(price, compareAtPrice, moneyFormat);
            } else {
                badge.remove();
            }
        }

        if (description) {
            const excerpt = getDescriptionExcerpt(product.description);

            if (excerpt) {
                description.textContent = excerpt;
            } else {
                description.remove();
            }
        }

        if (ratingBlock) {
            if (rating) {
                this.fillRating(ratingBlock, rating);
            } else {
                ratingBlock.remove();
            }
        }

        return item;
    }

    /**
     * Fills in a card's rating block: star fill, numeric value, review count
     * and the accessible label, mirroring the server-side rendering in
     * snippets/card-product-featured.liquid.
     *
     * @param {HTMLElement} ratingBlock The `[data-role="rating"]` element.
     * @param {{rating: number, ratingMax: number, ratingCount: number}} rating
     * @returns {void}
     */
    fillRating(ratingBlock, rating) {
        const stars = ratingBlock.querySelector('[data-role="rating-stars"]');
        const value = ratingBlock.querySelector('[data-role="rating-value"]');
        const count = ratingBlock.querySelector('[data-role="rating-count"]');
        const percent = Math.round((rating.rating / rating.ratingMax) * 100);
        const label = (this.dataset.ratingLabel || '[[rating]] out of [[max]] stars')
            .replace('[[rating]]', String(rating.rating))
            .replace('[[max]]', String(rating.ratingMax));

        ratingBlock.setAttribute('aria-label', label);
        if (stars) stars.style.setProperty('--fp-rating', `${percent}%`);
        if (value) value.textContent = String(rating.rating);

        if (count) {
            if (rating.ratingCount > 0) {
                count.textContent = `(${rating.ratingCount})`;
            } else {
                count.remove();
            }
        }
    }

    /**
     * Builds the sale badge label from the localized string passed by Liquid.
     * Always the amount-saved style — there's no percentage-off variant.
     *
     * @param {number} price Current price in cents.
     * @param {number} compareAtPrice Compare-at price in cents.
     * @param {string} moneyFormat `shop.money_format` value.
     * @returns {string} Badge text, e.g. `Save $20`.
     */
    getBadgeText(price, compareAtPrice, moneyFormat) {
        return (this.dataset.saveAmountLabel || 'Save [[amount]]').replace(
            '[[amount]]',
            formatMoney(compareAtPrice - price, moneyFormat)
        );
    }
}

if (!customElements.get('featured-products')) {
    customElements.define('featured-products', FeaturedProducts);
}
