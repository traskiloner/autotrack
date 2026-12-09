import nodemailer, { type Transporter } from 'nodemailer';
import { logger } from '../logger';

const host = process.env.SMTP_HOST;
const port = Number(process.env.SMTP_PORT || 587);
const user = process.env.SMTP_USER;
const pass = process.env.SMTP_PASS;
const from = process.env.SMTP_FROM || `"AutoTrack" <noreply@autotrack.local>`;

const isMock = !host || !user || !pass;

let transporter: Transporter | null = null;

if (!isMock) {
  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });
  logger.info(`[EMAIL SERVICE] Configured to use SMTP: ${host}:${port} (${user})`);
} else {
  logger.info('[EMAIL SERVICE] SMTP not configured. Running in MOCK MODE (logging to console)');
}

export function escapeHtml(str: string): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendMail(to: string, subject: string, html: string) {
  if (isMock || !transporter) {
    logger.info({ to, subject }, '[EMAIL MOCK] Email simulated');
    return;
  }

  try {
    await transporter.sendMail({
      from,
      to,
      subject,
      html,
    });
  } catch (err) {
    logger.error({ err, to }, `[EMAIL SERVICE] Error sending email`);
  }
}

const themeColor = '#3b82f6';
const baseTemplate = (title: string, content: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {
      font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
      background-color: #0d0d11;
      color: #e4e4e7;
      margin: 0;
      padding: 0;
    }
    .container {
      max-width: 600px;
      margin: 20px auto;
      background-color: #16161e;
      border: 1px solid #272730;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    }
    .header {
      background: linear-gradient(135deg, ${themeColor}, #1d4ed8);
      padding: 24px;
      text-align: center;
      color: #ffffff;
    }
    .header h1 {
      margin: 0;
      font-size: 24px;
      font-weight: 700;
    }
    .content {
      padding: 30px;
      line-height: 1.6;
      color: #d1d5db;
    }
    .content p {
      margin: 0 0 16px;
    }
    .highlight-box {
      background-color: rgba(255, 255, 255, 0.02);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 6px;
      padding: 16px;
      margin: 20px 0;
    }
    .footer {
      background-color: #0f0f15;
      padding: 16px;
      text-align: center;
      font-size: 12px;
      color: #6b7280;
      border-top: 1px solid #272730;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${escapeHtml(title)}</h1>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      &copy; ${new Date().getFullYear()} AutoTrack. Todos los derechos reservados.
    </div>
  </div>
</body>
</html>
`;

export async function sendWelcomeEmail(email: string, username: string) {
  const title = '¡Bienvenido a AutoTrack!';
  const content = `
    <p>Hola <strong>${escapeHtml(username)}</strong>,</p>
    <p>Gracias por registrarte en <strong>AutoTrack</strong>, la plataforma premium de seguimiento de mantenimiento para tus vehículos.</p>
    <p>A partir de ahora podrás:</p>
    <ul>
      <li>Llevar un registro minucioso del mantenimiento de tus vehículos.</li>
      <li>Controlar los gastos de combustible y eficiencia del motor.</li>
      <li>Recibir alertas predictivas automatizadas antes de que sea tarde.</li>
      <li>Compartir de forma segura el acceso a tus coches con otros usuarios o mecánicos de confianza.</li>
    </ul>
    <p>¡Disfruta de la experiencia AutoTrack!</p>
  `;
  await sendMail(email, title, baseTemplate(title, content));
}

export async function sendCarSharedEmail(email: string, username: string, ownerName: string, carDetails: string) {
  const title = 'Vehículo Compartido Contigo';
  const content = `
    <p>Hola <strong>${escapeHtml(username)}</strong>,</p>
    <p>El usuario <strong>${escapeHtml(ownerName)}</strong> ha compartido contigo el acceso a su vehículo:</p>
    <div class="highlight-box">
      <strong>Vehículo:</strong> ${escapeHtml(carDetails)}
    </div>
    <p>Ahora puedes ver e introducir registros de repostaje, alertas y mantenimientos para este coche desde tu panel de AutoTrack.</p>
  `;
  await sendMail(email, title, baseTemplate(title, content));
}

export async function sendCarUnsharedEmail(email: string, username: string, ownerName: string, carDetails: string) {
  const title = 'Acceso a Vehículo Revocado';
  const content = `
    <p>Hola <strong>${escapeHtml(username)}</strong>,</p>
    <p>El usuario <strong>${escapeHtml(ownerName)}</strong> ha dejado de compartir contigo el acceso a su vehículo:</p>
    <div class="highlight-box">
      <strong>Vehículo:</strong> ${escapeHtml(carDetails)}
    </div>
    <p>Ya no dispondrás de acceso a las alertas, consumos ni mantenimientos de este coche.</p>
  `;
  await sendMail(email, title, baseTemplate(title, content));
}

export async function sendNewAlertEmail(email: string, username: string, carDetails: string, alertDetails: string) {
  const title = 'Nueva Alerta de Mantenimiento';
  const content = `
    <p>Hola <strong>${escapeHtml(username)}</strong>,</p>
    <p>Se ha registrado un nuevo aviso/recordatorio para tu vehículo:</p>
    <div class="highlight-box">
      <strong>Vehículo:</strong> ${escapeHtml(carDetails)}<br/>
      <strong>Alerta:</strong> ${escapeHtml(alertDetails)}
    </div>
    <p>Recibirás recordatorios automáticos de AutoTrack conforme se acerque el objetivo establecido.</p>
  `;
  await sendMail(email, title, baseTemplate(title, content));
}

export async function sendTestEmail(email: string, username: string) {
  const title = 'Correo de Prueba de AutoTrack';
  const content = `
    <p>Hola <strong>${escapeHtml(username)}</strong>,</p>
    <p>Este es un correo electrónico de prueba enviado desde tu aplicación <strong>AutoTrack</strong> para verificar la configuración de tu servidor de correos (SMTP).</p>
    <p>Si estás leyendo esto, significa que tu servidor de correo está configurado correctamente y listo para enviar notificaciones reales.</p>
    <div class="highlight-box">
      <strong>Servidor SMTP:</strong> ${escapeHtml(host || 'Modo Simulado (Logs)')}<br/>
      <strong>Puerto:</strong> ${port}<br/>
      <strong>Conexión segura:</strong> ${port === 465 ? 'SSL (Directo)' : 'STARTTLS / No seguro'}
    </div>
    <p>¡Gracias por confiar en AutoTrack!</p>
  `;
  await sendMail(email, title, baseTemplate(title, content));
}

export async function sendPasswordResetEmail(
  email: string,
  username: string,
  resetToken: string,
  resetUrl: string
) {
  const title = 'Recuperación de Contraseña - AutoTrack';
  const content = `
    <p>Hola <strong>${escapeHtml(username)}</strong>,</p>
    <p>Hemos recibido una solicitud para restablecer la contraseña de tu cuenta en <strong>AutoTrack</strong>.</p>
    <p>Puedes restablecerla haciendo clic en el siguiente enlace (válido durante 1 hora):</p>
    <div class="highlight-box" style="text-align: center;">
      <a href="${escapeHtml(resetUrl)}" style="display: inline-block; background: #8a2be2; color: #ffffff; text-decoration: none; padding: 12px 22px; border-radius: 6px; font-weight: 700;">
        Restablecer mi contraseña
      </a>
    </div>
    <p>Si estás usando la <strong>app Android</strong>, también puedes copiar y pegar directamente este código de recuperación:</p>
    <div class="highlight-box" style="font-family: monospace; word-break: break-all; font-size: 14px; color: #f3e8ff;">
      ${escapeHtml(resetToken)}
    </div>
    <p style="font-size: 13px; color: #9ca3af;">Si no has solicitado este cambio, puedes ignorar este mensaje con total tranquilidad.</p>
  `;
  await sendMail(email, title, baseTemplate(title, content));
}

export async function sendProactiveAlertReminderEmail(
  email: string,
  username: string,
  carDetails: string,
  alertDescription: string,
  severity: 'warning' | 'overdue',
  remainingDetails: string
) {
  const isOverdue = severity === 'overdue';
  const title = isOverdue
    ? `⚠️ Revisión Vencida: ${carDetails}`
    : `🔔 Próxima Revisión: ${carDetails}`;
  const content = `
    <p>Hola <strong>${escapeHtml(username)}</strong>,</p>
    <p>${
      isOverdue
        ? 'Una revisión o mantenimiento programado para tu vehículo ha alcanzado o superado su límite:'
        : 'Te recordamos que se aproxima una revisión o mantenimiento programado para tu vehículo:'
    }</p>
    <div class="highlight-box">
      <strong>Vehículo:</strong> ${escapeHtml(carDetails)}<br/>
      <strong>Revisión:</strong> ${escapeHtml(alertDescription)}<br/>
      <strong>Estado:</strong> ${escapeHtml(remainingDetails)}
    </div>
    <p>Accede a AutoTrack (web o app Android) para registrar el mantenimiento cuando lo hayas realizado.</p>
  `;
  await sendMail(email, title, baseTemplate(title, content));
}
