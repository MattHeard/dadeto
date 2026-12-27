import { bindGenerator } from '../../logic/core/build/generator.js';
import {
  parsePostBody,
  parseLinks,
} from '../../logic/boundary/build/postBody.js';
import { parsePostText } from '../../logic/boundary/build/postText.js';
import {
  readTags,
  escapeRelatedLinkFields,
} from '../../logic/boundary/build/postMetadata.js';
import { escapeHtml } from '../../logic/boundary/build/html.js';

export {
  defaultKeyExtraClasses,
  getDefaultInputMethod,
  getDefaultOutputMethod,
  getSelectedMethod,
} from '../../logic/core/build/generator.js';
/** @typedef {import('../../logic/core/build/postTypes.js').Blog} Blog */
/** @typedef {import('../../logic/core/build/postTypes.js').BodyEntry} BodyEntry */

export const {
  createGeneratorHandle,
  generateBlogOuter,
  getBlogGenerationArgs,
  createIdAttributeIfNeeded,
} = bindGenerator(
  {
    tags: readTags,
    text: parsePostText,
    body(post) {
      const body = parsePostBody(post);
      if (body.ok) return body.value;
      if (body.error.kind === 'type') throw new TypeError(body.error.message);
      throw new Error(body.error.message);
    },
    links(entry) {
      const links = parseLinks(entry.content);
      if (!links.ok) throw new TypeError(links.error.message);
      return entry;
    },
  },
  { html: escapeHtml, link: escapeRelatedLinkFields },
  type => {
    throw new Error(
      `Unknown post body entry type: ${type}; renderer is not a function`
    );
  }
);
