import { describe, expect, it } from 'vitest';
import { checkEmail, checkName, checkPassword, friendlyAuthError, passwordStrength } from './validation';

describe('validation', () => {
  it('checks emails, typos and temporary inboxes', () => {
    expect(checkEmail('').error).toBeTruthy();
    expect(checkEmail('ayesha').error).toContain('valid');
    expect(checkEmail('a@b.c').error).toBeTruthy();
    expect(checkEmail('ayesha@gmial.com').suggestion).toBe('ayesha@gmail.com');
    expect(checkEmail('x@mailinator.com').error).toContain('permanent');
    expect(checkEmail(' Ayesha.Khan@Gmail.com ')).toEqual({});
  });

  it('enforces password rules and rates strength', () => {
    expect(checkPassword('short1')).toContain('8 to 72');
    expect(checkPassword('onlyletters')).toContain('number');
    expect(checkPassword('pakistan123')).toContain('common');
    expect(checkPassword('ayeshakhan9', 'ayeshakhan@gmail.com')).toContain('email');
    expect(checkPassword('Lawn-Kurta-2026')).toBeUndefined();
    expect(passwordStrength('abc').score).toBe(1);
    expect(passwordStrength('mango2026x').score).toBe(2);
    expect(passwordStrength('Lawn-Kurta-2026!').score).toBe(4);
  });

  it('checks names in English and Urdu', () => {
    expect(checkName('A')).toBeTruthy();
    expect(checkName('Ayesha Khan')).toBeUndefined();
    expect(checkName('عائشہ خان')).toBeUndefined();
    expect(checkName('<script>')).toBeTruthy();
  });

  it('turns provider errors into plain words', () => {
    expect(friendlyAuthError('Invalid login credentials')).toContain('do not match');
    expect(friendlyAuthError('Email rate limit exceeded')).toContain('wait');
  });
});
