import { describe, expect, it } from 'vitest';
import { maskChatContent } from './mask';

describe('maskChatContent', () => {
  it('leaves text alone when private mode is off', () => {
    expect(maskChatContent('You spent ₹700 on Food.', false)).toBe('You spent ₹700 on Food.');
  });

  it('masks currency figures when private mode is on', () => {
    expect(maskChatContent('You spent ₹700 on Food and 1,200 elsewhere.', true)).toBe(
      'You spent •••• on Food and •••• elsewhere.'
    );
  });
});
