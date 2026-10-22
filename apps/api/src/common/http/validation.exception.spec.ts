import { validationException } from './validation.exception';

describe('safe validation constraint diagnostics', () => {
  it.each([
    ['arrayMaxSize', 'Exceeds the allowed number of items.'],
    ['equals', 'Must match the required value.'],
  ])(
    'retains reviewed %s without echoing validator text or submitted values',
    (code, message) => {
      const error = validationException([
        {
          property: 'decisions',
          value: 'private-input-fixture',
          constraints: { [code]: 'private-validator-fixture' },
        },
      ]);
      expect(error.details).toEqual([
        { field: 'decisions', codes: [code], messages: [message] },
      ]);
      expect(JSON.stringify(error.details)).not.toContain('private-');
    },
  );
  it('continues to redact unknown constraint messages and unsafe property names', () => {
    const error = validationException([
      {
        property: '<unsafe>',
        children: [
          {
            property: '0',
            children: [
              {
                property: 'confirmCefr',
                constraints: { customRule: 'private-validator-fixture' },
              },
            ],
          },
        ],
      },
    ]);
    expect(error.details).toEqual([
      {
        field: '[unknown].0.confirmCefr',
        codes: ['invalid'],
        messages: ['Invalid value.'],
      },
    ]);
  });
});
