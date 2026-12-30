import { createHmac } from 'crypto';
import { isPrivateAddress, signPayload } from './developers.service';

describe('webhook safety', () => {
  it('blocks private, loopback and link-local addresses', () => {
    for (const ip of ['10.0.0.5', '127.0.0.1', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.168.1.10', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
  });

  it('allows public addresses', () => {
    for (const ip of ['8.8.8.8', '172.32.0.1', '104.18.0.1', '2606:4700::1111']) expect(isPrivateAddress(ip)).toBe(false);
  });

  it('signs the timestamp and body together so a replayed body with a new time fails', () => {
    const body = '{"event":"order.paid"}';
    const expected = createHmac('sha256', 'whsec_test').update(`1700000000.${body}`).digest('hex');
    expect(signPayload('whsec_test', '1700000000', body)).toBe(expected);
    expect(signPayload('whsec_test', '1700000001', body)).not.toBe(expected);
  });
});
