/** @typedef {string|number|boolean|null|undefined} TextValue */
/** @typedef {{fileName?: string, fileType: string, altText: string}} Illustration */
/** @typedef {{fileType: string}} Audio */
/** @typedef {{id: string, timestamp?: number, title?: string}} Video */
/** @typedef {{type?: string, url?: string, title?: string, author?: string, source?: string, quote?: string}} RelatedLink */
/** @typedef {{type: 'manual', id?: string, title?: string, src?: string, markdown?: string, content?: string|string[]}} ManualEntry */
/** @typedef {{type: 'text', content: TextValue}|{type: 'quote', content: string|string[]}|ManualEntry} TextEntry */
/** @typedef {{type: 'illustration', content: Illustration}|{type: 'audio', content: Audio}|{type: 'video', content: Video}} MediaEntry */
/** @typedef {{type: 'links', content: RelatedLink[]}} LinksEntry */
/** @typedef {{type: 'table', source: string, columns: string[], collapsed?: boolean}} TableEntry */
/** @typedef {TextEntry|MediaEntry|LinksEntry|TableEntry|{type: 'toy'}} BodyEntry */
/** @typedef {BodyEntry|TextValue} ContentInput */
/** @typedef {{modulePath?: string, functionName?: string, defaultInputMethod?: string, defaultOutputMethod?: string}} Toy */
/** @typedef {{key: string, title: string, publicationDate: string, release?: string, tags?: string[], content?: ContentInput[], illustration?: Illustration, audio?: Audio, youtube?: Video, relatedLinks?: RelatedLink[], toy?: Toy}} Post */
/** @typedef {{posts: Post[]}} Blog */

export {};
