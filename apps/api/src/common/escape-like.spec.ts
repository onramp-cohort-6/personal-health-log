import { escapeLike } from './escape-like';

describe('escapeLike', () => {
  it('treats %, _ and \\ as plain text', () => {
    expect(escapeLike('h%')).toBe('h\\%');
    expect(escapeLike('a_b')).toBe('a\\_b');
    expect(escapeLike('a\\b')).toBe('a\\\\b');
  });
});
