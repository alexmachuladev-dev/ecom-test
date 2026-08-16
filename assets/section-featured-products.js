/******/ (() => { // webpackBootstrap
/******/ 	// The require scope
/******/ 	const __webpack_require__ = {};
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	(() => {
/******/ 		// define __esModule on exports
/******/ 		__webpack_require__.r = (exports) => {
/******/ 			if(Symbol.toStringTag) {
/******/ 				Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 			}
/******/ 			Object.defineProperty(exports, '__esModule', { value: true });
/******/ 		};
/******/ 	})();
/******/ 	
/************************************************************************/
let __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be in strict mode.
(() => {
"use strict";
let __webpack_exports__ = {};
/*!**********************************************************!*\
  !*** ./src/scss/sections/section-featured-products.scss ***!
  \**********************************************************/
__webpack_require__.r(__webpack_exports__);
// extracted by mini-css-extract-plugin

})();

// This entry needs to be wrapped in an IIFE because it needs to be isolated against other entry modules.
(() => {
/*!*********************************************!*\
  !*** ./src/js/section-featured-products.js ***!
  \*********************************************/
/**
 * Featured products section.
 *
 * Data source priority:
 *   1. Shopify Product Recommendations API (JSON) for the current product.
 *   2. Server-rendered fallback products (already in the DOM, see
 *      sections/featured-products.liquid) when the API returns no
 *      recommendations, or the request fails for any reason.
 *
 * Both paths render through the exact same markup: fallback cards are
 * rendered server-side by snippets/card-product-featured.liquid, and API
 * cards are built client-side by cloning the hidden <template> produced by
 * the same snippet (rendered with `is_template: true`). No card markup is
 * duplicated in this file.
 */

/**
 * Classic Shopify money formatter (handles the `{{ amount }}` /
 * `{{ amount_no_decimals }}` / `{{ amount_with_comma_separator }}` /
 * `{{ amount_no_decimals_with_comma_separator }}` placeholder tokens used in
 * `shop.money_format`).
 * @param {number} cents
 * @param {string} format
 * @returns {string}
 */
const formatMoney = function (cents, format) {
  const amount = Number(cents) || 0;
  const formatString = format || '${{amount}}';
  const placeholderRegex = /\{\{\s*(\w+)\s*\}\}/;
  const formatWithDelimiters = function (number, precision, thousands, decimalSeparator) {
    const safePrecision = precision == null ? 2 : precision;
    const safeThousands = thousands == null ? ',' : thousands;
    const safeDecimal = decimalSeparator == null ? '.' : decimalSeparator;
    if (Number.isNaN(number)) return '0';
    const value = (number / 100).toFixed(safePrecision);
    const parts = value.split('.');
    const dollars = parts[0].replace(/(\d)(?=(\d{3})+(?!\d))/g, `$1${safeThousands}`);
    const decimals = parts[1] ? safeDecimal + parts[1] : '';
    return dollars + decimals;
  };
  const match = formatString.match(placeholderRegex);
  const token = match ? match[1] : 'amount';
  let value;
  switch (token) {
    case 'amount_no_decimals':
      value = formatWithDelimiters(amount, 0);
      break;
    case 'amount_with_comma_separator':
      value = formatWithDelimiters(amount, 2, '.', ',');
      break;
    case 'amount_no_decimals_with_comma_separator':
      value = formatWithDelimiters(amount, 0, '.', ',');
      break;
    case 'amount':
    default:
      value = formatWithDelimiters(amount, 2);
      break;
  }
  return match ? formatString.replace(placeholderRegex, value) : `${formatString}${value}`;
};

/**
 * Appends/overwrites a `width` query param on a Shopify CDN image URL.
 * @param {string} url
 * @param {number} width
 * @returns {string}
 */
const getSizedImageUrl = function (url, width) {
  if (!url) return '';
  try {
    const parsed = new URL(url, window.location.origin);
    parsed.searchParams.set('width', String(width));
    return parsed.toString();
  } catch (error) {
    return url;
  }
};

/**
 * Strips HTML and returns the first sentence of the text, matching the
 * server-side excerpt logic in snippets/card-product-featured.liquid.
 * @param {string} html
 * @returns {string}
 */
const getDescriptionExcerpt = function (html) {
  if (!html) return '';
  const container = document.createElement('div');
  container.innerHTML = html;
  const text = (container.textContent || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const firstSentence = text.split('.')[0].trim();
  return firstSentence.length < text.length ? `${firstSentence}…` : firstSentence;
};
const debounce = function (callback, wait) {
  let timeoutId;
  return (...args) => {
    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => callback(...args), wait);
  };
};

/**
 * Clones the card template and fills it in with data from a Product
 * Recommendations API product object. Optional blocks (badge, description,
 * rating, compare-at price) are removed from the DOM entirely when the
 * product has no matching data, instead of being left as empty/hidden nodes.
 * @param {HTMLTemplateElement} template
 * @param {object} product
 * @param {{ moneyFormat: string, saveAmountLabel: string, savePercentageLabel: string, saveBadgeStyle: string }} options
 * @returns {HTMLElement|null}
 */
const buildCardFromTemplate = function (template, product, options) {
  const source = template.content.firstElementChild;
  if (!source) return null;
  const item = source.cloneNode(true);
  const url = product.url || '#';
  const link = item.querySelector('[data-role="link"]');
  const titleLink = item.querySelector('[data-role="title-link"]');
  const image = item.querySelector('[data-role="image"]');
  const badge = item.querySelector('[data-role="badge"]');
  const description = item.querySelector('[data-role="description"]');
  const rating = item.querySelector('[data-role="rating"]');
  const priceCompare = item.querySelector('[data-role="price-compare"]');
  const priceCurrent = item.querySelector('[data-role="price-current"]');
  if (link) link.href = url;
  if (titleLink) {
    titleLink.href = url;
    titleLink.textContent = product.title || '';
  }
  const featuredImage = product.featured_image || (Array.isArray(product.images) && product.images.length ? {
    src: product.images[0]
  } : null);
  const imageSrc = featuredImage ? featuredImage.src || featuredImage.url : '';
  if (image) {
    if (imageSrc) {
      image.src = getSizedImageUrl(imageSrc, 600);
      image.srcset = [300, 450, 600, 900].map(width => `${getSizedImageUrl(imageSrc, width)} ${width}w`).join(', ');
      image.alt = featuredImage && featuredImage.alt || product.title || '';
    } else {
      // Edge case: product has no image at all.
      image.remove();
    }
  }
  const price = Number(product.price) || 0;
  const compareAtPrice = Number(product.compare_at_price) || 0;
  const onSale = compareAtPrice > price;
  if (badge) {
    if (onSale) {
      const text = options.saveBadgeStyle === 'percentage' ? options.savePercentageLabel.replace('__PERCENTAGE__', String(Math.round((compareAtPrice - price) / compareAtPrice * 100))) : options.saveAmountLabel.replace('__AMOUNT__', formatMoney(compareAtPrice - price, options.moneyFormat));
      badge.textContent = text;
      badge.hidden = false;
    } else {
      badge.remove();
    }
  }
  if (priceCurrent) priceCurrent.textContent = formatMoney(price, options.moneyFormat);
  if (priceCompare) {
    if (onSale) {
      priceCompare.textContent = formatMoney(compareAtPrice, options.moneyFormat);
      priceCompare.hidden = false;
    } else {
      priceCompare.remove();
    }
  }
  if (description) {
    const excerpt = getDescriptionExcerpt(product.description);
    if (excerpt) {
      description.textContent = excerpt;
      description.hidden = false;
    } else {
      // Edge case: product has no description.
      description.remove();
    }
  }

  // The Product Recommendations JSON endpoint does not expose review
  // metafields, so a rating block can't be rendered for API-sourced cards.
  // Always remove it rather than leaving an empty/hidden node.
  if (rating) rating.remove();
  return item;
};
const FEATURED_PRODUCTS_DESKTOP_COLUMNS = 4;
class FeaturedProductsSlider extends HTMLElement {
  connectedCallback() {
    this.list = this.querySelector('[data-featured-products-list]');
    this.template = this.querySelector('[data-featured-products-card-template]');
    this.section = this.closest('.featured-products');
    this.nav = this.section ? this.section.querySelector('[data-featured-products-nav]') : null;
    this.prevButton = this.section ? this.section.querySelector('[data-featured-products-prev]') : null;
    this.nextButton = this.section ? this.section.querySelector('[data-featured-products-next]') : null;
    this.updateNavVisibility();
    this.bindSliderControls();
    this.loadRecommendations();
  }
  disconnectedCallback() {
    if (this.list && this._onScroll) {
      this.list.removeEventListener('scroll', this._onScroll);
    }
    if (this._onResize) {
      window.removeEventListener('resize', this._onResize);
    }
  }
  bindSliderControls() {
    if (this.prevButton) {
      this.prevButton.addEventListener('click', () => this.scrollByPage(-1));
    }
    if (this.nextButton) {
      this.nextButton.addEventListener('click', () => this.scrollByPage(1));
    }
    if (this.list) {
      this._onScroll = debounce(() => this.updateNavDisabledState(), 100);
      this.list.addEventListener('scroll', this._onScroll, {
        passive: true
      });
      this._onResize = debounce(() => this.updateNavVisibility(), 150);
      window.addEventListener('resize', this._onResize);
    }
  }
  scrollByPage(direction) {
    if (!this.list) return;
    this.list.scrollBy({
      left: this.list.clientWidth * direction,
      behavior: 'smooth'
    });
  }
  updateNavVisibility() {
    if (!this.nav) return;
    const count = this.list ? this.list.children.length : 0;
    this.nav.hidden = count <= FEATURED_PRODUCTS_DESKTOP_COLUMNS;
    this.updateNavDisabledState();
  }
  updateNavDisabledState() {
    if (!this.list || !this.prevButton || !this.nextButton) return;
    const {
      scrollLeft,
      scrollWidth,
      clientWidth
    } = this.list;
    const maxScrollLeft = scrollWidth - clientWidth;
    this.prevButton.disabled = scrollLeft <= 1;
    this.nextButton.disabled = scrollLeft >= maxScrollLeft - 1;
  }
  async loadRecommendations() {
    const productId = this.dataset.productId;
    const recommendationsUrl = this.dataset.recommendationsUrl;
    const limit = Number(this.dataset.recommendationsLimit) || 8;

    // No product in context (e.g. section placed on a non-product page):
    // skip the request entirely and keep the server-rendered fallback.
    if (!productId || !recommendationsUrl) return;
    try {
      const url = `${recommendationsUrl}.json?limit=${encodeURIComponent(limit)}&product_id=${encodeURIComponent(productId)}`;
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json'
        }
      });
      if (!response.ok) return;
      const data = await response.json();
      const products = Array.isArray(data.products) ? data.products : [];

      // Empty recommendations: keep the fallback markup already in the DOM.
      if (products.length === 0) return;
      this.renderProducts(products.slice(0, limit));
    } catch (error) {
      // Request failed (offline, aborted, invalid JSON, ...): keep the
      // fallback markup already rendered server-side. Nothing thrown here
      // reaches the console.
    }
  }
  renderProducts(products) {
    if (!this.list || !this.template) return;
    const options = {
      moneyFormat: this.dataset.moneyFormat,
      saveBadgeStyle: this.dataset.saveBadgeStyle,
      saveAmountLabel: this.dataset.saveAmountLabel || 'Save __AMOUNT__',
      savePercentageLabel: this.dataset.savePercentageLabel || 'Save __PERCENTAGE__%'
    };
    const fragment = document.createDocumentFragment();
    products.forEach(product => {
      const card = buildCardFromTemplate(this.template, product, options);
      if (card) fragment.appendChild(card);
    });
    if (!fragment.childNodes.length) return;
    this.list.innerHTML = '';
    this.list.appendChild(fragment);
    this.updateNavVisibility();
  }
}
if (!customElements.get('featured-products-slider')) {
  customElements.define('featured-products-slider', FeaturedProductsSlider);
}
})();

/******/ })()
;
//# sourceMappingURL=section-featured-products.js.map