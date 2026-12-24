import { explainBrevoError } from './brevo.client';

describe('explainBrevoError', () => {
  it('explains the common Brevo refusals in plain words', () => {
    expect(explainBrevoError('Brevo responded 401: {"code":"unauthorized","message":"We have detected you are using an unrecognised IP address 1.2.3.4"}')).toContain('Authorised IPs');
    expect(explainBrevoError('Brevo responded 401: {"code":"unauthorized","message":"Key not found"}')).toContain('xkeysib-');
    expect(explainBrevoError('Brevo responded 400: {"code":"invalid_parameter","message":"sender is not valid"}')).toContain('BREVO_SENDER_EMAIL');
    expect(explainBrevoError('Brevo responded 403: {"message":"api key is not authorized for resource \\"transactional.email\\"","code":"permission_denied"}')).toContain('Transactional → Email');
    expect(explainBrevoError('Network error contacting Brevo: fetch failed')).toContain('api.brevo.com');
    expect(explainBrevoError('Brevo responded 418: teapot')).toBe('Brevo refused the email.');
  });
});
