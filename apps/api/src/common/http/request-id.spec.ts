import { createRequestId } from './request-id.middleware';

describe('request ID input boundary', () => {
  it.each([undefined, null, ['two', 'headers'], 'a\n', 'a\r', 'a'.repeat(65)])(
    'replaces unsafe header %j',
    (input) => {
      expect(createRequestId(input)).toMatch(/^[a-f0-9-]{36}$/);
    },
  );

  it('accepts only bounded plain header characters', () => {
    expect(createRequestId('client_1.2-3')).toBe('client_1.2-3');
  });
});
