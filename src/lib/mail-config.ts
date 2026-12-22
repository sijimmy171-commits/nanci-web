export type MailEnvironment = { [key: string]: string | undefined };

export type MailConfig =
  | {
      provider: 'emailjs';
      serviceId: string;
      templateId: string;
      publicKey: string;
      recipient: string;
    }
  | {
      provider: 'smtp';
      host: string;
      port: number;
      secure: boolean;
      user: string;
      recipient: string;
      auth:
        | {
            type: 'oauth2';
            clientId: string;
            clientSecret?: string;
            refreshToken: string;
            accessUrl: string;
          }
        | {
            type: 'password';
            pass: string;
          };
    };

const OUTLOOK_CONSUMER_TOKEN_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token';

export function resolveMailConfig(env: MailEnvironment):
  | { configured: true; config: MailConfig }
  | { configured: false; error: string } {
  const recipient = env.ADMIN_RECEIVE_EMAIL?.trim();
  const emailJsServiceId = env.EMAILJS_SERVICE_ID?.trim();
  const emailJsTemplateId = env.EMAILJS_TEMPLATE_ID?.trim();
  const emailJsPublicKey = env.EMAILJS_PUBLIC_KEY?.trim();
  const hasAnyEmailJsSetting = Boolean(emailJsServiceId || emailJsTemplateId || emailJsPublicKey);

  if (hasAnyEmailJsSetting) {
    if (!emailJsServiceId || !emailJsTemplateId || !emailJsPublicKey || !recipient) {
      return {
        configured: false,
        error:
          'EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY, and ADMIN_RECEIVE_EMAIL must all be configured.',
      };
    }

    return {
      configured: true,
      config: {
        provider: 'emailjs',
        serviceId: emailJsServiceId,
        templateId: emailJsTemplateId,
        publicKey: emailJsPublicKey,
        recipient,
      },
    };
  }

  const host = env.SMTP_HOST?.trim();
  const port = Number(env.SMTP_PORT);
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  const oauthClientId = env.SMTP_OAUTH_CLIENT_ID?.trim();
  const oauthClientSecret = env.SMTP_OAUTH_CLIENT_SECRET?.trim();
  const oauthRefreshToken = env.SMTP_OAUTH_REFRESH_TOKEN?.trim();
  const oauthTokenUrl = env.SMTP_OAUTH_TOKEN_URL?.trim() || OUTLOOK_CONSUMER_TOKEN_URL;

  if (!host || !user || !recipient || !Number.isInteger(port) || port < 1 || port > 65535) {
    return {
      configured: false,
      error: 'SMTP_HOST, SMTP_PORT, SMTP_USER, and ADMIN_RECEIVE_EMAIL must all be configured.',
    };
  }

  const hasAnyOAuthSetting = Boolean(oauthClientId || oauthClientSecret || oauthRefreshToken);
  if (hasAnyOAuthSetting && (!oauthClientId || !oauthRefreshToken)) {
    return {
      configured: false,
      error: 'SMTP_OAUTH_CLIENT_ID and SMTP_OAUTH_REFRESH_TOKEN must both be configured for OAuth2.',
    };
  }

  const auth: Extract<MailConfig, { provider: 'smtp' }>['auth'] | null =
    oauthClientId && oauthRefreshToken
      ? {
          type: 'oauth2',
          clientId: oauthClientId,
          clientSecret: oauthClientSecret || undefined,
          refreshToken: oauthRefreshToken,
          accessUrl: oauthTokenUrl,
        }
      : pass
        ? { type: 'password', pass }
        : null;

  if (!auth) {
    return {
      configured: false,
      error:
        'Configure Outlook OAuth2 with SMTP_OAUTH_CLIENT_ID and SMTP_OAUTH_REFRESH_TOKEN, or provide SMTP_PASS for a compatible SMTP provider.',
    };
  }

  return {
    configured: true,
    config: {
      provider: 'smtp',
      host,
      port,
      secure: port === 465,
      user,
      recipient,
      auth,
    },
  };
}

export function sanitizeMailHeader(value: string) {
  return value.replace(/[\r\n]+/g, ' ').trim();
}
