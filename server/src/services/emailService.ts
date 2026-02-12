/**
 * Email Service for Blood Donation Platform
 * Handles email notifications using SendGrid/Mailgun
 * Implements Requirements 10.2: Emergency email alerts
 * Implements Requirements 10.5: Daily summary emails
 */

import { config } from '../config/environment';
import { IUser } from '../models/User';
import { circuitBreakerManager } from './circuitBreakerService';

export interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

export interface EmergencyEmailData {
  requestId: string;
  bloodGroup: string;
  urgencyLevel: string;
  location: {
    hospital?: string;
    address: string;
    city: string;
  };
  unitsNeeded: number;
  description: string;
  seekerName: string;
  patientInfo?: {
    age?: number;
    gender?: string;
    condition?: string;
  };
}

export interface DailySummaryData {
  userName: string;
  date: string;
  stats: {
    newRequests: number;
    emergencyRequests: number;
    matchedDonors: number;
    completedDonations: number;
    pendingResponses: number;
  };
  recentRequests: Array<{
    bloodGroup: string;
    location: string;
    urgency: string;
    requestId: string;
  }>;
  upcomingEligibility?: {
    daysRemaining: number;
    eligibilityDate: string;
  };
}

export interface RequestUpdateEmailData {
  requestId: string;
  bloodGroup: string;
  location: string;
  seekerName: string;
  updateType:
    | 'new_match'
    | 'donor_response'
    | 'request_fulfilled'
    | 'request_cancelled';
  message: string;
}

export class EmailService {
  private readonly fromEmail: string;
  private readonly serviceType: string;

  constructor() {
    this.fromEmail = config.EMAIL_FROM;
    this.serviceType = config.EMAIL_SERVICE;
  }

  /**
   * Send emergency blood request email to compatible donors
   * Implements Requirement 10.2: immediate email alerts for emergency requests
   */
  async sendEmergencyRequestEmail(
    recipient: IUser,
    data: EmergencyEmailData
  ): Promise<void> {
    // Check if user has email notifications enabled
    if (
      !recipient.notificationPreferences.emailNotifications ||
      !recipient.notificationPreferences.emergencyAlerts
    ) {
      console.log(`Email notifications disabled for user ${recipient._id}`);
      return;
    }

    const template = this.createEmergencyRequestTemplate(data);

    await this.sendEmail({
      to: recipient.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      priority: 'high',
    });
  }

  /**
   * Send daily summary email to users
   * Implements Requirement 10.5: daily summaries of platform activity
   */
  async sendDailySummaryEmail(
    recipient: IUser,
    data: DailySummaryData
  ): Promise<void> {
    // Check if user has daily summary enabled
    if (
      !recipient.notificationPreferences.emailNotifications ||
      !recipient.notificationPreferences.dailySummary
    ) {
      console.log(`Daily summary disabled for user ${recipient._id}`);
      return;
    }

    const template = this.createDailySummaryTemplate(data);

    await this.sendEmail({
      to: recipient.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      priority: 'low',
    });
  }

  /**
   * Send request update email (donor response, fulfillment, etc.)
   */
  async sendRequestUpdateEmail(
    recipient: IUser,
    data: RequestUpdateEmailData
  ): Promise<void> {
    // Check if user has request update notifications enabled
    if (
      !recipient.notificationPreferences.emailNotifications ||
      !recipient.notificationPreferences.requestUpdates
    ) {
      console.log(
        `Request update notifications disabled for user ${recipient._id}`
      );
      return;
    }

    const template = this.createRequestUpdateTemplate(data);

    await this.sendEmail({
      to: recipient.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      priority: 'normal',
    });
  }

  /**
   * Send donation cooldown reminder email
   */
  async sendCooldownReminderEmail(
    recipient: IUser,
    eligibilityDate: Date
  ): Promise<void> {
    // Check if user has cooldown reminders enabled
    if (
      !recipient.notificationPreferences.emailNotifications ||
      !recipient.notificationPreferences.cooldownReminders
    ) {
      console.log(`Cooldown reminders disabled for user ${recipient._id}`);
      return;
    }

    const template = this.createCooldownReminderTemplate(
      recipient.firstName,
      eligibilityDate
    );

    await this.sendEmail({
      to: recipient.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      priority: 'low',
    });
  }

  /**
   * Core email sending function with circuit breaker protection
   */
  private async sendEmail(options: {
    to: string;
    subject: string;
    html: string;
    text: string;
    priority?: 'high' | 'normal' | 'low';
  }): Promise<void> {
    try {
      // In production, integrate with actual email service with circuit breaker
      if (config.NODE_ENV === 'production' && config.EMAIL_API_KEY) {
        await circuitBreakerManager.execute(
          'email-service',
          () => this.sendViaEmailService(options),
          {
            failureThreshold: 5,
            successThreshold: 2,
            timeout: 10000,
            resetTimeout: 60000,
          }
        );
      } else {
        // Development/test mode: log email instead of sending
        this.logEmail(options);
      }
    } catch (error) {
      console.error('Error sending email:', error);
      // Don't throw error for email failures - log and continue
      // This prevents email service failures from breaking the application
    }
  }

  /**
   * Send email via configured email service (SendGrid/Mailgun)
   */
  private async sendViaEmailService(options: {
    to: string;
    subject: string;
    html: string;
    text: string;
    priority?: 'high' | 'normal' | 'low';
  }): Promise<void> {
    // TODO: Integrate with actual email service
    // For SendGrid:
    // const sgMail = require('@sendgrid/mail');
    // sgMail.setApiKey(config.EMAIL_API_KEY);
    // await sgMail.send({ from: this.fromEmail, ...options });

    // For Mailgun:
    // const mailgun = require('mailgun-js')({ apiKey: config.EMAIL_API_KEY, domain: config.MAILGUN_DOMAIN });
    // await mailgun.messages().send({ from: this.fromEmail, ...options });

    console.log(`[EMAIL SERVICE] Sending email via ${this.serviceType}`);
    console.log(`To: ${options.to}`);
    console.log(`Subject: ${options.subject}`);

    // Simulate email sending delay
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  /**
   * Log email for development/testing
   */
  private logEmail(options: {
    to: string;
    subject: string;
    html: string;
    text: string;
    priority?: 'high' | 'normal' | 'low';
  }): void {
    console.log('\n========== EMAIL ==========');
    console.log(`From: ${this.fromEmail}`);
    console.log(`To: ${options.to}`);
    console.log(`Subject: ${options.subject}`);
    console.log(`Priority: ${options.priority || 'normal'}`);
    console.log('\n--- TEXT VERSION ---');
    console.log(options.text);
    console.log('\n--- HTML VERSION ---');
    console.log(options.html);
    console.log('===========================\n');
  }

  /**
   * Create emergency request email template
   */
  private createEmergencyRequestTemplate(
    data: EmergencyEmailData
  ): EmailTemplate {
    const locationStr = data.location.hospital
      ? `${data.location.hospital}, ${data.location.city}`
      : `${data.location.address}, ${data.location.city}`;

    const subject = `🚨 URGENT: ${data.bloodGroup} Blood Needed in ${data.location.city}`;

    const text = `
EMERGENCY BLOOD REQUEST

${data.seekerName} urgently needs ${data.unitsNeeded} unit(s) of ${data.bloodGroup} blood.

Location: ${locationStr}
${data.patientInfo?.condition ? `Condition: ${data.patientInfo.condition}` : ''}
${data.patientInfo?.age ? `Patient Age: ${data.patientInfo.age}` : ''}

${data.description}

Every minute counts! If you can help, please respond immediately through the Blood Donation Platform.

View Request: ${config.FRONTEND_URL}/requests/${data.requestId}

Thank you for being a life-saver!

Blood Donation Platform
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
    .header h1 { margin: 0; font-size: 24px; }
    .content { background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; }
    .emergency-badge { background: #dc2626; color: white; padding: 8px 16px; border-radius: 20px; display: inline-block; font-weight: bold; margin-bottom: 20px; }
    .info-box { background: #fef2f2; border-left: 4px solid #dc2626; padding: 15px; margin: 20px 0; }
    .info-row { margin: 10px 0; }
    .info-label { font-weight: bold; color: #991b1b; }
    .cta-button { display: inline-block; background: #dc2626; color: white; padding: 15px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
    .footer { background: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 14px; border-radius: 0 0 8px 8px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🚨 EMERGENCY BLOOD REQUEST</h1>
    </div>
    <div class="content">
      <div class="emergency-badge">URGENT - IMMEDIATE RESPONSE NEEDED</div>
      
      <p><strong>${data.seekerName}</strong> urgently needs <strong>${data.unitsNeeded} unit(s)</strong> of <strong>${data.bloodGroup}</strong> blood.</p>
      
      <div class="info-box">
        <div class="info-row">
          <span class="info-label">📍 Location:</span> ${locationStr}
        </div>
        ${
          data.patientInfo?.condition
            ? `
        <div class="info-row">
          <span class="info-label">🏥 Condition:</span> ${data.patientInfo.condition}
        </div>
        `
            : ''
        }
        ${
          data.patientInfo?.age
            ? `
        <div class="info-row">
          <span class="info-label">👤 Patient Age:</span> ${data.patientInfo.age}
        </div>
        `
            : ''
        }
        ${
          data.patientInfo?.gender
            ? `
        <div class="info-row">
          <span class="info-label">⚧ Gender:</span> ${data.patientInfo.gender}
        </div>
        `
            : ''
        }
      </div>
      
      <p>${data.description}</p>
      
      <p style="color: #dc2626; font-weight: bold;">⏰ Every minute counts! If you can help, please respond immediately.</p>
      
      <center>
        <a href="${config.FRONTEND_URL}/requests/${data.requestId}" class="cta-button">
          VIEW REQUEST & RESPOND
        </a>
      </center>
      
      <p style="margin-top: 30px; font-size: 14px; color: #6b7280;">
        You're receiving this email because you're a registered donor with compatible blood type in the area. 
        Your quick response could save a life!
      </p>
    </div>
    <div class="footer">
      <p>Blood Donation Platform - Connecting Lives</p>
      <p>
        <a href="${config.FRONTEND_URL}/settings/notifications" style="color: #6b7280;">Manage Email Preferences</a>
      </p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return { subject, html, text };
  }

  /**
   * Create daily summary email template
   */
  private createDailySummaryTemplate(data: DailySummaryData): EmailTemplate {
    const subject = `📊 Your Daily Blood Donation Summary - ${data.date}`;

    const text = `
DAILY SUMMARY - ${data.date}

Hello ${data.userName},

Here's your daily summary of Blood Donation Platform activity:

PLATFORM STATISTICS:
- New Requests: ${data.stats.newRequests}
- Emergency Requests: ${data.stats.emergencyRequests}
- Matched Donors: ${data.stats.matchedDonors}
- Completed Donations: ${data.stats.completedDonations}
- Pending Responses: ${data.stats.pendingResponses}

${
  data.recentRequests.length > 0
    ? `
RECENT REQUESTS IN YOUR AREA:
${data.recentRequests
  .map(
    req =>
      `- ${req.bloodGroup} blood needed in ${req.location} (${req.urgency.toUpperCase()})`
  )
  .join('\n')}
`
    : ''
}

${
  data.upcomingEligibility
    ? `
DONATION ELIGIBILITY:
You'll be eligible to donate again in ${data.upcomingEligibility.daysRemaining} days (${data.upcomingEligibility.eligibilityDate})
`
    : ''
}

View Dashboard: ${config.FRONTEND_URL}/dashboard

Thank you for being part of our life-saving community!

Blood Donation Platform
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
    .header h1 { margin: 0; font-size: 24px; }
    .content { background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; }
    .stats-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin: 20px 0; }
    .stat-card { background: #f9fafb; padding: 15px; border-radius: 6px; text-align: center; }
    .stat-number { font-size: 32px; font-weight: bold; color: #dc2626; }
    .stat-label { font-size: 14px; color: #6b7280; margin-top: 5px; }
    .request-item { background: #fef2f2; padding: 12px; margin: 10px 0; border-left: 4px solid #dc2626; border-radius: 4px; }
    .urgency-badge { display: inline-block; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: bold; }
    .urgency-emergency { background: #dc2626; color: white; }
    .urgency-high { background: #f59e0b; color: white; }
    .urgency-medium { background: #3b82f6; color: white; }
    .eligibility-box { background: #ecfdf5; border: 2px solid #10b981; padding: 15px; border-radius: 6px; margin: 20px 0; }
    .cta-button { display: inline-block; background: #dc2626; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
    .footer { background: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 14px; border-radius: 0 0 8px 8px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>📊 Daily Summary - ${data.date}</h1>
    </div>
    <div class="content">
      <p>Hello <strong>${data.userName}</strong>,</p>
      
      <p>Here's your daily summary of Blood Donation Platform activity:</p>
      
      <h3>Platform Statistics</h3>
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-number">${data.stats.newRequests}</div>
          <div class="stat-label">New Requests</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">${data.stats.emergencyRequests}</div>
          <div class="stat-label">Emergency Requests</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">${data.stats.matchedDonors}</div>
          <div class="stat-label">Matched Donors</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">${data.stats.completedDonations}</div>
          <div class="stat-label">Completed Donations</div>
        </div>
      </div>
      
      ${
        data.stats.pendingResponses > 0
          ? `
      <p style="background: #fef3c7; padding: 12px; border-radius: 6px; border-left: 4px solid #f59e0b;">
        ⚠️ You have <strong>${data.stats.pendingResponses}</strong> pending response(s) to blood requests.
      </p>
      `
          : ''
      }
      
      ${
        data.recentRequests.length > 0
          ? `
      <h3>Recent Requests in Your Area</h3>
      ${data.recentRequests
        .map(
          req => `
      <div class="request-item">
        <span class="urgency-badge urgency-${req.urgency}">${req.urgency.toUpperCase()}</span>
        <p style="margin: 8px 0 0 0;">
          <strong>${req.bloodGroup}</strong> blood needed in <strong>${req.location}</strong>
        </p>
      </div>
      `
        )
        .join('')}
      `
          : ''
      }
      
      ${
        data.upcomingEligibility
          ? `
      <div class="eligibility-box">
        <h3 style="margin-top: 0; color: #059669;">🩸 Donation Eligibility</h3>
        <p>You'll be eligible to donate again in <strong>${data.upcomingEligibility.daysRemaining} days</strong></p>
        <p style="margin: 0; color: #6b7280; font-size: 14px;">Eligibility Date: ${data.upcomingEligibility.eligibilityDate}</p>
      </div>
      `
          : ''
      }
      
      <center>
        <a href="${config.FRONTEND_URL}/dashboard" class="cta-button">
          VIEW DASHBOARD
        </a>
      </center>
      
      <p style="margin-top: 30px; font-size: 14px; color: #6b7280;">
        Thank you for being part of our life-saving community! Your participation makes a real difference.
      </p>
    </div>
    <div class="footer">
      <p>Blood Donation Platform - Connecting Lives</p>
      <p>
        <a href="${config.FRONTEND_URL}/settings/notifications" style="color: #6b7280;">Manage Email Preferences</a> | 
        <a href="${config.FRONTEND_URL}/settings/notifications" style="color: #6b7280;">Unsubscribe from Daily Summaries</a>
      </p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return { subject, html, text };
  }

  /**
   * Create request update email template
   */
  private createRequestUpdateTemplate(
    data: RequestUpdateEmailData
  ): EmailTemplate {
    const subjectMap = {
      new_match: `🎯 New Donor Match for Your ${data.bloodGroup} Blood Request`,
      donor_response: `📬 Donor Response to Your Blood Request`,
      request_fulfilled: `✅ Your Blood Request Has Been Fulfilled`,
      request_cancelled: `❌ Blood Request Cancelled`,
    };

    const subject = subjectMap[data.updateType];

    const text = `
BLOOD REQUEST UPDATE

${data.message}

Request Details:
- Blood Group: ${data.bloodGroup}
- Location: ${data.location}
- Seeker: ${data.seekerName}

View Request: ${config.FRONTEND_URL}/requests/${data.requestId}

Blood Donation Platform
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
    .header h1 { margin: 0; font-size: 24px; }
    .content { background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; }
    .info-box { background: #f9fafb; padding: 15px; border-radius: 6px; margin: 20px 0; }
    .cta-button { display: inline-block; background: #dc2626; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
    .footer { background: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 14px; border-radius: 0 0 8px 8px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Blood Request Update</h1>
    </div>
    <div class="content">
      <p>${data.message}</p>
      
      <div class="info-box">
        <p><strong>Blood Group:</strong> ${data.bloodGroup}</p>
        <p><strong>Location:</strong> ${data.location}</p>
        <p><strong>Seeker:</strong> ${data.seekerName}</p>
      </div>
      
      <center>
        <a href="${config.FRONTEND_URL}/requests/${data.requestId}" class="cta-button">
          VIEW REQUEST DETAILS
        </a>
      </center>
    </div>
    <div class="footer">
      <p>Blood Donation Platform - Connecting Lives</p>
      <p>
        <a href="${config.FRONTEND_URL}/settings/notifications" style="color: #6b7280;">Manage Email Preferences</a>
      </p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return { subject, html, text };
  }

  /**
   * Create cooldown reminder email template
   */
  private createCooldownReminderTemplate(
    firstName: string,
    eligibilityDate: Date
  ): EmailTemplate {
    const subject = `🩸 You're Eligible to Donate Blood Again!`;

    const formattedDate = eligibilityDate.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const text = `
DONATION ELIGIBILITY REMINDER

Hello ${firstName},

Great news! Your donation cooldown period has ended, and you're now eligible to donate blood again.

Eligibility Date: ${formattedDate}

There are people in your area who need your help. Check the platform to see if there are any active blood requests that match your blood type.

View Active Requests: ${config.FRONTEND_URL}/requests

Thank you for being a life-saver!

Blood Donation Platform
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
    .header h1 { margin: 0; font-size: 24px; }
    .content { background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; }
    .eligibility-box { background: #ecfdf5; border: 2px solid #10b981; padding: 20px; border-radius: 8px; text-align: center; margin: 20px 0; }
    .cta-button { display: inline-block; background: #10b981; color: white; padding: 15px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
    .footer { background: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 14px; border-radius: 0 0 8px 8px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🩸 You're Eligible to Donate Again!</h1>
    </div>
    <div class="content">
      <p>Hello <strong>${firstName}</strong>,</p>
      
      <p>Great news! Your donation cooldown period has ended, and you're now eligible to donate blood again.</p>
      
      <div class="eligibility-box">
        <h2 style="margin-top: 0; color: #059669;">✅ Eligible as of</h2>
        <p style="font-size: 20px; font-weight: bold; margin: 10px 0;">${formattedDate}</p>
      </div>
      
      <p>There are people in your area who need your help. Check the platform to see if there are any active blood requests that match your blood type.</p>
      
      <center>
        <a href="${config.FRONTEND_URL}/requests" class="cta-button">
          VIEW ACTIVE REQUESTS
        </a>
      </center>
      
      <p style="margin-top: 30px; font-size: 14px; color: #6b7280;">
        Thank you for being a life-saver! Your willingness to donate makes a real difference in people's lives.
      </p>
    </div>
    <div class="footer">
      <p>Blood Donation Platform - Connecting Lives</p>
      <p>
        <a href="${config.FRONTEND_URL}/settings/notifications" style="color: #6b7280;">Manage Email Preferences</a>
      </p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return { subject, html, text };
  }
}

export const emailService = new EmailService();
