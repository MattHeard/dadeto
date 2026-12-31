/**
 * @template T
 * @typedef {object} BetaDomHelpers
 * @property {() => boolean} hasBetaParam Detects the beta query flag in the URL.
 * @property {(selector: string) => T[]} querySelectorAll Finds elements matching the selector.
 * @property {(element: T, className: string) => void} removeClass Removes a class from the provided element.
 * @property {(element: T) => void} reveal Makes the element visible.
 */

/**
 * Reveal beta articles if the browser URL includes a beta parameter.
 * @template T
 * @param {BetaDomHelpers<T>} dom - DOM helper with utility methods.
 */
export function revealBetaArticles(dom) {
  if (dom.hasBetaParam()) {
    const articles = dom.querySelectorAll(
      'article.release-beta, [data-beta-billing]'
    );
    Array.from(articles).forEach(article => {
      dom.removeClass(article, 'release-beta');
      dom.reveal(article);
    });
  }
}
