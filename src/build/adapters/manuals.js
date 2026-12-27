import { parseManualSource } from '../../logic/boundary/build/manuals.js';
import { manualCopyPaths } from '../../logic/core/build/manuals.js';

/**
 * Publish canonical manual sources in manifest order.
 * @param {{posts: Array<{content?: Array<string|{type?: string, src?: string}>}>}} blog Blog manifest.
 * @param {{mkdirSync: (path:string, options:{recursive:true}) => void, copyFileSync: (source:string, target:string) => void}} io Filesystem operations.
 * @returns {void}
 */
export function publishManuals(blog, io) {
  io.mkdirSync('public/manuals', { recursive: true });
  for (const post of blog.posts) {
    for (const entry of post.content ?? []) {
      const parsed = parseManualSource(entry);
      if (parsed) {
        if (!parsed.ok) {
          throw new Error(`Invalid manual source: ${parsed.source}`);
        }
        const { source, target } = manualCopyPaths(parsed.name);
        io.copyFileSync(source, target);
      }
    }
  }
}
