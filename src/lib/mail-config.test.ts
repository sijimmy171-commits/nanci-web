import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveMailConfig, sanitizeMailHeader } from './mail-config.ts';

test('requires the recipient even when password authentication is configured', () => {
  const result = resolveMailConfig({
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: '587',
    SMTP_USER: 'sender@example.com',
    SMTP_PASS: 'secret',
  });

  assert.equal(result.configured, false);
});

test('uses implicit TLS only for port 465', () => {
  const base = {
    SMTP_HOST: 'smtp.example.com',
    SMTP_USER: 'sender@example.com',
    SMTP_PASS: 'secret',
    ADMIN_RECEIVE_EMAIL: 'sales@example.com',
  };

  const startTls = resolveMailConfig({ ...base, SMTP_PORT: '587' });
  const implicitTls = resolveMailConfig({ ...base, SMTP_PORT: '465' });

  assert.equal(startTls.configured && startTls.config.provider === 'smtp' && startTls.config.secure, false);
  assert.equal(implicitTls.configured && implicitTls.config.provider === 'smtp' && implicitTls.config.secure, true);
});

test('prefers a complete EmailJS configuration over legacy SMTP settings', () => {
  const result = resolveMailConfig({
    EMAILJS_SERVICE_ID: 'service_test',
    EMAILJS_TEMPLATE_ID: 'template_test',
    EMAILJS_PUBLIC_KEY: 'public-key',
    ADMIN_RECEIVE_EMAIL: 'insulatorschina@outlook.com',
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: '587',
    SMTP_USER: 'legacy@example.com',
    SMTP_PASS: 'legacy-password',
  });

  assert.equal(result.configured, true);
  assert.equal(result.configured && result.config.provider, 'emailjs');
});

test('rejects incomplete EmailJS configuration instead of falling back to SMTP', () => {
  const result = resolveMailConfig({
    EMAILJS_SERVICE_ID: 'service_test',
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: '587',
    SMTP_USER: 'legacy@example.com',
    SMTP_PASS: 'legacy-password',
    ADMIN_RECEIVE_EMAIL: 'insulatorschina@outlook.com',
  });

  assert.equal(result.configured, false);
});

test('prefers Outlook OAuth2 when a client ID and refresh token are configured', () => {
  const result = resolveMailConfig({
    SMTP_HOST: 'smtp-mail.outlook.com',
    SMTP_PORT: '587',
    SMTP_USER: 'insulatorschina@outlook.com',
    SMTP_OAUTH_CLIENT_ID: 'client-id',
    SMTP_OAUTH_REFRESH_TOKEN: 'refresh-token',
    ADMIN_RECEIVE_EMAIL: 'insulatorschina@outlook.com',
  });

  assert.equal(result.configured, true);
  assert.equal(result.configured && result.config.provider === 'smtp' && result.config.auth.type, 'oauth2');
  assert.equal(
    result.configured &&
      result.config.provider === 'smtp' &&
      result.config.auth.type === 'oauth2' &&
      result.config.auth.accessUrl,
    'https://login.microsoftonline.com/consumers/oauth2/v2.0/token',
  );
});

test('rejects incomplete OAuth2 configuration instead of silently falling back', () => {
  const result = resolveMailConfig({
    SMTP_HOST: 'smtp-mail.outlook.com',
    SMTP_PORT: '587',
    SMTP_USER: 'insulatorschina@outlook.com',
    SMTP_PASS: 'legacy-password',
    SMTP_OAUTH_CLIENT_ID: 'client-id',
    ADMIN_RECEIVE_EMAIL: 'insulatorschina@outlook.com',
  });

  assert.equal(result.configured, false);
});

test('removes line breaks from mail headers', () => {
  assert.equal(sanitizeMailHeader('Customer\r\nBcc: other@example.com'), 'Customer Bcc: other@example.com');
});
