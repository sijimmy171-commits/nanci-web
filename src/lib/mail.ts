import nodemailer from 'nodemailer';
import { catalogRfqPreview } from '@/lib/catalog-preview';
import { resolveMailConfig, sanitizeMailHeader } from '@/lib/mail-config';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let cachedTransporter: ReturnType<typeof nodemailer.createTransport> | null = null;
let cachedConfigKey: string | null = null;

function getSmtpTransporter(config: Extract<import('@/lib/mail-config').MailConfig, { provider: 'smtp' }>) {
  const configKey = `${config.host}:${config.port}:${config.user}:${config.recipient}:${config.auth.type}`;
  if (!cachedTransporter || cachedConfigKey !== configKey) {
    const auth =
      config.auth.type === 'oauth2'
        ? {
            type: 'OAuth2' as const,
            user: config.user,
            clientId: config.auth.clientId,
            clientSecret: config.auth.clientSecret,
            refreshToken: config.auth.refreshToken,
            accessUrl: config.auth.accessUrl,
          }
        : { user: config.user, pass: config.auth.pass };

    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    cachedConfigKey = configKey;
  }

  return cachedTransporter;
}

type InquiryNotification = {
  name: string;
  email: string;
  phone?: string | null;
  company?: string | null;
  product: string;
  message: string;
};

async function sendEmailJsNotification(
  config: Extract<import('@/lib/mail-config').MailConfig, { provider: 'emailjs' }>,
  data: InquiryNotification,
) {
  const inquiryDetails = [
    `Email: ${data.email}`,
    `Phone: ${data.phone || 'Not provided'}`,
    `Company: ${data.company || 'Not provided'}`,
    `Product: ${data.product}`,
    '',
    'Inquiry:',
    data.message,
  ].join('\n');

  const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: config.serviceId,
      template_id: config.templateId,
      user_id: config.publicKey,
      template_params: {
        name: data.name,
        email: sanitizeMailHeader(data.email),
        title: sanitizeMailHeader(`${data.product} - ${data.name}`),
        time: new Intl.DateTimeFormat('en-GB', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Asia/Shanghai',
        }).format(new Date()),
        message: inquiryDetails,
        to_email: config.recipient,
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });

  return response.ok
    ? { success: true as const }
    : { success: false as const, error: `EmailJS delivery failed (HTTP ${response.status}).` };
}

// The admin panel stores the result. Never persist raw transport errors or request bodies.
function deliveryFailure(provider: 'emailjs' | 'smtp', error: unknown) {
  const code = error instanceof Error && 'code' in error ? String(error.code) : '';
  const suffix = /^[A-Z0-9_]{1,30}$/.test(code) ? ` (${code})` : '';
  return { success: false as const, error: `${provider} delivery failed${suffix}` };
}

export async function sendInquiryNotification(data: InquiryNotification) {
  if (catalogRfqPreview) return { success: false as const, error: 'Mail is disabled in preview.' };

  const resolved = resolveMailConfig(process.env);
  if (!resolved.configured) return { success: false as const, error: resolved.error };

  const { config } = resolved;
  if (config.provider === 'emailjs') {
    try {
      return await sendEmailJsNotification(config, data);
    } catch (error) {
      return deliveryFailure('emailjs', error);
    }
  }

  const safeName = escapeHtml(data.name);
  const safeEmail = escapeHtml(data.email);
  const safePhone = escapeHtml(data.phone || '未填写');
  const safeCompany = escapeHtml(data.company || '未填写');
  const safeProduct = escapeHtml(data.product);
  const safeMessage = escapeHtml(data.message);

  const mailOptions = {
    from: `"SUCI Website" <${config.user}>`,
    to: config.recipient,
    replyTo: sanitizeMailHeader(data.email),
    subject: sanitizeMailHeader(`新询盘通知：来自 ${data.name} (${data.company || '未填写'})`),
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #eee; padding: 20px;">
        <h2 style="color: #0066b1; border-bottom: 2px solid #0066b1; padding-bottom: 10px;">新询盘提醒 (New Inquiry)</h2>
        <p><strong>客户姓名:</strong> ${safeName}</p>
        <p><strong>联系邮箱:</strong> ${safeEmail}</p>
        <p><strong>联系电话:</strong> ${safePhone}</p>
        <p><strong>公司名称:</strong> ${safeCompany}</p>
        <p><strong>意向产品:</strong> ${safeProduct}</p>
        <div style="background: #f9f9f9; padding: 15px; border-left: 4px solid #ccc; margin-top: 20px;">
          <p><strong>详细留言:</strong></p>
          <p style="white-space: pre-wrap;">${safeMessage}</p>
        </div>
        <p style="font-size: 12px; color: #888; margin-top: 30px; border-top: 1px solid #eee; padding-top: 10px;">
          此消息由 SUCI 官网询盘系统自动发送，请及时登录后台处理。
        </p>
      </div>
    `,
  };

  try {
    await getSmtpTransporter(config).sendMail(mailOptions);
    return { success: true as const };
  } catch (error) {
    return deliveryFailure('smtp', error);
  }
}
