import { renderMediaEntry } from './postMedia.js';
import { createContentSectionItem } from './postText.js';
import { renderLinksEntry } from './relatedLinks.js';
import {
  generateToyUISection,
  generateToyScriptSection,
  getDefaultInputMethod,
  getDefaultOutputMethod,
  getSelectedMethod,
} from './toyControls.js';
export { getDefaultInputMethod, getDefaultOutputMethod, getSelectedMethod };
import { fullWidthElement } from './full-width.js';
import { createTag, createAttrPair, wrapHtml, join, attrName } from './html.js';
import {
  CLASS,
  createDiv,
  createLabeledSection,
  createPair,
  joinClasses,
  formatDate,
  createPageHeader,
  createPageFooter,
  defaultKeyExtraClasses,
} from './pageLayout.js';
export { defaultKeyExtraClasses };
/** @typedef {(entry: import('./staticJsonlTable.js').Definition, options?: {dataRoot?:string}) => string} TableRenderer */
/** @typedef {import('./postTypes.js').TextValue} TextValue */
/** @typedef {import('./postTypes.js').Illustration} Illustration */
/** @typedef {import('./postTypes.js').Audio} Audio */
/** @typedef {import('./postTypes.js').Video} Video */
/** @typedef {import('./postTypes.js').RelatedLink} RelatedLink */
/** @typedef {import('./postTypes.js').ManualEntry} ManualEntry */
/** @typedef {import('./postTypes.js').TextEntry} TextEntry */
/** @typedef {import('./postTypes.js').MediaEntry} MediaEntry */
/** @typedef {import('./postTypes.js').LinksEntry} LinksEntry */
/** @typedef {import('./postTypes.js').TableEntry} TableEntry */
/** @typedef {import('./postTypes.js').BodyEntry} BodyEntry */
/** @typedef {import('./postTypes.js').ContentInput} ContentInput */
/** @typedef {import('./postTypes.js').Toy} Toy */
/** @typedef {import('./postTypes.js').Post} Post */
/** @typedef {import('./postTypes.js').Blog} Blog */

/**
 * Bind post input handling and legacy error reporting once for all renderers.
 * @param {{body:(post:Post)=>BodyEntry[], text:(entry:TextEntry)=>import('./postText.js').DisplayText, tags:(post:Post)=>string[], links:(entry:LinksEntry)=>LinksEntry}} read Post readers.
 * @param {{html:(text:string)=>string, link:(link:RelatedLink)=>import('./relatedLinks.js').EscapedLink}} escape HTML encoders.
 * @param {(type:string)=>never} unsupported Report unknown entry types.
 * @returns {{createGeneratorHandle:typeof createGeneratorHandle, generateBlogOuter:typeof generateBlogOuter, getBlogGenerationArgs:typeof getBlogGenerationArgs,createIdAttributeIfNeeded:typeof createIdAttributeIfNeeded}} Generator operations.
 */
export function bindGenerator(read, escape, unsupported) {
  const ARTICLE_TAG_NAME = 'article';

  /**
   * Convert a blog post object to an article HTML string.
   * @param {Post} post - Blog post data.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string} HTML article.
   */
  function convertPostToArticleHTML(post, renderTable) {
    return generateArticle(post, renderTable);
  }

  /**
   * Optionally format article HTML. Currently a passthrough.
   * @param {string} articleHTML - Raw article HTML.
   * @returns {string} Formatted article HTML.
   */
  function formatArticleHTML(articleHTML) {
    return articleHTML;
  }

  /**
   * Convert an array of posts to concatenated article HTML.
   * @param {Post[]} posts - Array of post objects.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string} Combined HTML for all posts.
   */
  function processPostsToHTML(posts, renderTable) {
    return posts
      .map(post => convertPostToArticleHTML(post, renderTable))
      .map(formatArticleHTML)
      .join('');
  }

  /**
   *
   * @param posts
   */
  /**
   * Sort posts with the newest publication date first.
   * @param {Post[]} posts - Array of blog post objects.
   * @returns {Post[]} New array sorted by `publicationDate` descending.
   */
  function sortPostsByPublicationDateDescending(posts) {
    return [...posts].sort(
      (left, right) =>
        new Date(right.publicationDate).getTime() -
        new Date(left.publicationDate).getTime()
    );
  }

  /**
   * Generate HTML for all articles in the blog.
   * @param {Post[]} posts - Array of post objects.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string} Combined article HTML.
   */
  function generateArticles(posts, renderTable) {
    return processPostsToHTML(
      sortPostsByPublicationDateDescending(posts),
      renderTable
    );
  }

  /**
   * Create an id attribute if the post has a key.
   * @param {Pick<Post, 'key'>} post - Blog post data.
   * @returns {string} id attribute string including leading space.
   */
  function createIdAttributeIfNeeded(post) {
    return ` ${createAttrPair(attrName().ID, post.key)}`;
  }

  /**
   * Derive tag class names for a post.
   * @param {Post} post - Blog post data.
   * @returns {string[]} Array of tag class names.
   */
  function getTagClassList(post) {
    return read.tags(post).map(tag => `tag-${tag}`);
  }

  /**
   * Build the class attribute for an article element.
   * @param {Post} post - Blog post data.
   * @returns {string} class attribute pair.
   */
  function createArticleClassAttr(post) {
    const classes = [CLASS.ENTRY, ...getTagClassList(post)];
    if (post.release === 'beta') {
      classes.push('release-beta');
    }
    const classValue = joinClasses(classes);
    return createAttrPair(attrName().CLASS, classValue);
  }

  /**
   * Compose the attributes string for an article element.
   * @param {Post} post - Blog post data.
   * @returns {string} Combined class and id attributes.
   */
  function createArticleAttributes(post) {
    const classAttr = createArticleClassAttr(post);
    const idAttr = createIdAttributeIfNeeded(post);
    return `${classAttr}${idAttr}`;
  }

  /**
   * Prefix article content with a full-width layout element.
   * @param {string} content - Article content HTML.
   * @returns {string} Formatted content HTML.
   */
  function formatArticleContent(content) {
    return `${fullWidthElement()}${content}`;
  }

  /**
   * Create an <article> element string from a blog post object.
   * @param {Post} post - Blog post data.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string} Article HTML.
   */
  function generateArticle(post, renderTable) {
    const content = generateArticleContent(post, renderTable);
    const formattedContent = formatArticleContent(content);
    const attributes = createArticleAttributes(post);
    return createTag(ARTICLE_TAG_NAME, attributes, formattedContent);
  }

  /**
   * Render one normalized ordered body entry.
   * @param {BodyEntry} entry - Normalized body entry.
   * @param {boolean} isFirstText - Whether this is the first text-like entry.
   * @param {Post} post - Blog post.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string} Rendered HTML.
   */
  function renderBodyEntry(entry, isFirstText, post, renderTable) {
    const entryType = entry.type;
    if (
      entry.type === 'text' ||
      entry.type === 'quote' ||
      entry.type === 'manual'
    ) {
      return createContentSectionItem(read.text(entry), isFirstText);
    }
    if (entry.type === 'toy') return generateToyUISection(post);
    if (
      entry.type === 'illustration' ||
      entry.type === 'audio' ||
      entry.type === 'video'
    ) {
      return renderMediaEntry(entry, post, escape.html);
    }
    if (entry.type === 'links') {
      return renderLinksEntry(read.links(entry), escape.link);
    }
    if (entry.type === 'table') return renderTable(entry);
    return unsupported(entryType);
  }

  /**
   * Generate the HTML sections for all content items in a post.
   * @param {Post} post - The blog post.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string} HTML for the content sections.
   */
  function generateContentSections(post, renderTable) {
    let hasContent = false;
    const contentItems = read.body(post).map(entry => {
      const isContentEntry =
        entry.type === 'text' ||
        entry.type === 'quote' ||
        entry.type === 'manual';
      const isFirstContent = isContentEntry && !hasContent;
      if (isContentEntry) hasContent = true;
      return renderBodyEntry(entry, isFirstContent, post, renderTable);
    });
    return join(contentItems);
  }

  /** @type {{condition: (post: Post) => unknown, generator: (post: Post) => string}[]} */
  const HEADER_SECTIONS_CONFIG = [
    {
      condition: () => true,
      generator: post => {
        const titleClasses = joinClasses([CLASS.KEY, CLASS.ARTICLE_TITLE]);
        const titleKey = createDiv(titleClasses, post.key);
        const titleLink = `<a href="#${post.key}">${post.title}</a>`;
        const titleHeader = `<h2>${titleLink}</h2>`;
        const titleValue = `<div class="${CLASS.VALUE}">${titleHeader}</div>`;
        return createPair(titleKey, titleValue);
      },
    },
    {
      condition: post => post.publicationDate,
      generator: post =>
        metadataSection('pubAt', formatDate(post.publicationDate)),
    },
    {
      condition: () => true,
      generator: generateTagSection,
    },
  ];

  /**
   * Render tag metadata only when tags are present.
   * @param {Post} post Blog post.
   * @returns {string} Tag section or empty HTML.
   */
  function generateTagSection(post) {
    const tags = read.tags(post);
    if (!tags.length) return '';
    const tagLinks = tags
      .map(tag => {
        const escapedTag = escape.html(tag);
        return `<a class="tag-${escapedTag}">${escapedTag}</a>`;
      })
      .join(', ');
    return metadataSection('tags', tagLinks);
  }

  /**
   * Render a labeled metadata row.
   * @param {string} label Metadata key.
   * @param {string} content Formatted value.
   * @returns {string} Row markup.
   */
  function metadataSection(label, content) {
    const valueHTML = `<p class="${CLASS.VALUE} ${CLASS.METADATA}">${content}</p>`;
    return createLabeledSection({
      label,
      valueHTML,
      wrapValueDiv: false,
    });
  }

  /**
   * Build the header section for a blog post.
   * @param {Post} post - The blog post.
   * @returns {string} HTML for the header section.
   */
  function generateHeaderSection(post) {
    return HEADER_SECTIONS_CONFIG.filter(section => section.condition(post))
      .map(section => section.generator(post))
      .join('');
  }

  /**
   * Get all sections for a blog post article.
   * @param {Post} post - The blog post.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string[]} - An array of HTML sections.
   */
  function getArticleSections(post, renderTable) {
    const headerSection = generateHeaderSection(post);
    const contentSection = generateContentSections(post, renderTable);
    const toyScriptSection = generateToyScriptSection(post);
    return [headerSection, contentSection, toyScriptSection];
  }

  /**
   * Generate the HTML content for a single blog post.
   * @param {Post} post - The blog post.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string} HTML for the article.
   */
  function generateArticleContent(post, renderTable) {
    return join(getArticleSections(post, renderTable));
  }

  /**
   * Create blog HTML content array
   */
  /**
   * Build the complete HTML content for the blog from header, articles, and footer.
   * @param {string} header - The header HTML.
   * @param {string} articles - The articles HTML.
   * @param {string} footer - The footer HTML.
   * @returns {string} - Combined HTML content.
   */
  function getBlogHtmlContent(header, articles, footer) {
    return join([header, articles, footer]);
  }

  /**
   * Retrieve the HTML for all articles from the blog.
   * @param {Blog} blog - The blog object.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string} - Combined HTML for all articles.
   */
  function getArticles(blog, renderTable) {
    return generateArticles(blog.posts, renderTable);
  }

  /**
   * Assemble the blog HTML content by combining header, articles, and footer.
   * @param {string} header - The header HTML.
   * @param {Blog} blog - The blog object.
   * @param {string} footer - The footer HTML.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string} - The combined HTML content.
   */
  function assembleBlogHTML(header, blog, footer, renderTable) {
    const articles = getArticles(blog, renderTable);
    return getBlogHtmlContent(header, articles, footer);
  }

  /**
   * Bind the table renderer before generating complete blog HTML.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {(parts: {blog: Blog, header: string, footer: string}, wrapHtml: (content: string) => string) => string} Blog renderer.
   */
  function createBlogRenderer(renderTable) {
    return (parts, wrapHtml) => {
      const { blog, header, footer } = parts;
      const htmlContents = assembleBlogHTML(header, blog, footer, renderTable);
      return wrapHtml(htmlContents);
    };
  }

  const createBlogComponents = () => ({
    header: createPageHeader(),
    footer: createPageFooter(),
    wrapFunc: wrapHtml,
  });

  /**
   * Extracts the blog generation arguments from the blog components.
   * @returns {{header: string, footer: string, wrapFunc: typeof wrapHtml}} - Header, footer, and wrapper.
   */
  function getBlogGenerationArgs() {
    const components = createBlogComponents();
    const { header, footer, wrapFunc } = components;
    return { header, footer, wrapFunc };
  }

  /**
   * Convenience wrapper to generate a blog from a blog object.
   * @param {Blog} blog - Blog data object.
   * @param {TableRenderer} renderTable Injected static table renderer.
   * @returns {string} Complete blog HTML.
   */
  const generateBlogOuter = (blog, renderTable) => {
    const { header, footer, wrapFunc } = getBlogGenerationArgs();
    return createBlogRenderer(renderTable)({ blog, header, footer }, wrapFunc);
  };

  /**
   * Create the generator wrapper handle.
   * @param {{renderStaticJsonlTable: TableRenderer}} dependencies Static table renderer.
   * @returns {{
   *   defaultKeyExtraClasses: typeof defaultKeyExtraClasses,
   *   createIdAttributeIfNeeded: typeof createIdAttributeIfNeeded,
   *   getSelectedMethod: typeof getSelectedMethod,
   *   getDefaultInputMethod: typeof getDefaultInputMethod,
   *   getDefaultOutputMethod: typeof getDefaultOutputMethod,
   *   generateBlog: ReturnType<typeof createBlogRenderer>,
   *   getBlogGenerationArgs: typeof getBlogGenerationArgs,
   *   generateBlogOuter: (blog: Blog) => string
   * }} Generator exports.
   */
  function createGeneratorHandle({ renderStaticJsonlTable }) {
    return {
      defaultKeyExtraClasses,
      createIdAttributeIfNeeded,
      getSelectedMethod,
      getDefaultInputMethod,
      getDefaultOutputMethod,
      generateBlog: createBlogRenderer(renderStaticJsonlTable),
      getBlogGenerationArgs,
      generateBlogOuter: blog =>
        generateBlogOuter(blog, renderStaticJsonlTable),
    };
  }
  return {
    createGeneratorHandle,
    generateBlogOuter,
    getBlogGenerationArgs,
    createIdAttributeIfNeeded,
  };
}
