import { describe, expect, it } from 'vitest';
import { customerTier, whatsappLink } from './contact';

describe('whatsappLink', () => {
  it('turns a local Pakistani number into an international link', () => {
    expect(whatsappLink('0300 1234567')).toBe('https://wa.me/923001234567');
    expect(whatsappLink('+92 300 1234567', 'Hi')).toBe('https://wa.me/923001234567?text=Hi');
    expect(whatsappLink('0044 7700 900123')).toBe('https://wa.me/447700900123');
  });
  it('returns nothing for a missing or short number', () => {
    expect(whatsappLink(null)).toBeNull();
    expect(whatsappLink('12345')).toBeNull();
  });
});

describe('customerTier', () => {
  it('groups customers by how often they buy', () => {
    expect(customerTier(0, 0).key).toBe('none');
    expect(customerTier(1, 900).key).toBe('new');
    expect(customerTier(3, 9000).key).toBe('repeat');
    expect(customerTier(5, 9000).key).toBe('vip');
    expect(customerTier(1, 60000).key).toBe('vip');
  });
});
