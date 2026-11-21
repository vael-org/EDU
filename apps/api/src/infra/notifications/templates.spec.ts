import { otpMessage } from './templates';

describe('otpMessage', () => {
  it('writes Dutch for a Dutch user', () => {
    const m = otpMessage('NL', 'LOGIN', '123456', 10);
    expect(m.subject).toBe('Je EDU-code: 123456');
    expect(m.text).toContain('je code om in te loggen is 123456');
    expect(m.text).toContain('10 minuten');
  });

  it('writes English for an English user', () => {
    expect(otpMessage('EN', 'LOGIN', '123456', 10).subject).toBe('Your EDU code: 123456');
  });

  it('falls back to English for a legacy Burmese setting', () => {
    expect(otpMessage('MY', 'REGISTER', '123456', 10).subject).toBe('Your EDU code: 123456');
  });
});
