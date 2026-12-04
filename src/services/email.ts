import nodemailer from 'nodemailer';
import { db } from '../db/index.ts';
import { emailLogs } from '../db/schema.ts';

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  template: 'welcome' | 'payment_receipt' | 'referral_earned' | 'trainer_status' | 'payout_update';
  text: string;
}) {
  let deliveryMode = 'recorded';

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT || 587) === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
      await transporter.sendMail({
        from: process.env.SMTP_FROM || 'PrivateTuitions <noreply@privatetuitions.app>',
        to: params.to,
        subject: params.subject,
        text: params.text,
      });
      deliveryMode = 'smtp';
    } catch (err) {
      console.error('SMTP delivery failed, recording email log:', err);
    }
  }

  try {
    await db.insert(emailLogs).values({
      recipientEmail: params.to,
      subject: params.subject,
      template: params.template,
      bodySummary: params.text.slice(0, 500),
      deliveryMode,
    });
  } catch (err) {
    console.error('Failed to record email log:', err);
  }
}
