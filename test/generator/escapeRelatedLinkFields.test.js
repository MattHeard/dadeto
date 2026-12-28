import { describe, test, expect } from '@jest/globals';
import { escapeRelatedLinkFields } from '../../src/logic/boundary/build/postMetadata.js';

describe('escapeRelatedLinkFields', () => {
  test('fills in empty strings for missing fields', () => {
    const result = escapeRelatedLinkFields({
      url: 'https://example.com',
      type: 'article',
    });
    expect(result).toEqual({
      type: 'article',
      url: 'https://example.com',
      title: '',
      author: '',
      source: '',
      quote: '',
    });
  });
});
