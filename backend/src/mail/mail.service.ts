import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import nodemailer, { type Transporter } from 'nodemailer';
import { env, type MailSettings } from '../config/env.js';

/** One email, in a single language: the plain text, and the same as HTML. */
export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Sends the platform's emails (phase 1, piece 6: password reset links).
 *
 * Over SMTP when SMTP_URL is set, so any provider works by changing one
 * setting (and Mailpit catches them on a developer's computer). Otherwise,
 * outside production only, each email is written as a JSON file in
 * MAIL_OUTBOX_DIR: the end-to-end tests read the links there.
 * In production without SMTP_URL, `enabled` is false and nothing is sent.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly settings: MailSettings | null = env().MAIL;
  private transporter?: Transporter;

  get enabled(): boolean {
    return this.settings !== null;
  }

  /** The website's public address, for links (never taken from the request). */
  get appUrl(): string {
    return this.required().appUrl;
  }

  /** Hands one email over; throws when it cannot be (the callers log it). */
  async send(email: Email): Promise<void> {
    const settings = this.required();
    if (settings.transport === 'smtp') {
      // Short timeouts: a mail server that does not answer must not hold
      // requests (or a background job) for minutes.
      this.transporter ??= nodemailer.createTransport({ url: settings.url, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
      await this.transporter.sendMail({ from: settings.from, ...email });
      return;
    }
    await mkdir(settings.dir, { recursive: true });
    const file = join(settings.dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}.json`);
    await writeFile(file, JSON.stringify({ from: settings.from, ...email, date: new Date().toISOString() }, null, 2));
    // The address and the content stay out of the logs (personal data, and a live link).
    this.logger.log(`Email written to ${file}`);
  }

  private required(): MailSettings {
    if (!this.settings) throw new Error('Email is not set up (SMTP_URL)');
    return this.settings;
  }
}
