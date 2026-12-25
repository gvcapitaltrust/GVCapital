import nodemailer, { type Transporter } from 'nodemailer';

// Fallback is the live domain — emails go to real users, never to localhost
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://gvcapital.asia').replace(/\/$/, '');
const link = (path: string) => `${APP_URL}${path.startsWith('/') ? path : `/${path}`}`;

/** Names and reasons are typed by people: never let them become HTML. */
export const esc = (text: string) =>
    text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = Number(process.env.SMTP_PORT || 465);
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;
const SMTP_FROM = process.env.SMTP_FROM || 'GV Capital Trust <noreply@gvcapital.asia>';
const REPLY_TO = process.env.SMTP_REPLY_TO || 'support@gvcapital.asia';
const UNSUBSCRIBE_EMAIL = process.env.SMTP_UNSUBSCRIBE_EMAIL || 'support@gvcapital.asia';

let cachedTransporter: Transporter | null = null;
function getTransporter(): Transporter {
    if (cachedTransporter) return cachedTransporter;
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
        throw new Error('SMTP credentials not configured (SMTP_HOST / SMTP_USER / SMTP_PASS)');
    }
    cachedTransporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: SMTP_PORT === 465, // true for 465, false for 587/STARTTLS
        auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    return cachedTransporter;
}

const BRAND_COLOR = '#9A7D2E'; // GV Gold
const BG_COLOR = '#FAFAF8';
const TEXT_COLOR = '#1a1a1a';
const SECONDARY_TEXT = '#4b5563';

const getBaseTemplate = (content: string, previewText: string = "Update from GV Capital Trust") => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>GV Capital Trust</title>
  <style>
    body {
      font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
      line-height: 1.6;
      color: ${TEXT_COLOR};
      background-color: ${BG_COLOR};
      margin: 0;
      padding: 0;
    }
    .container {
      max-width: 600px;
      margin: 20px auto;
      background: white;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      overflow: hidden;
    }
    .header {
      padding: 40px 20px;
      text-align: center;
      background: white;
      border-bottom: 2px solid ${BRAND_COLOR};
    }
    .logo {
      font-size: 24px;
      font-weight: 700;
      color: ${TEXT_COLOR};
      letter-spacing: 2px;
      margin: 0;
    }
    .content {
      padding: 40px;
    }
    .footer {
      padding: 30px;
      text-align: center;
      font-size: 12px;
      color: ${SECONDARY_TEXT};
      background: #f9fafb;
      border-top: 1px solid #e5e7eb;
    }
    .button {
      display: inline-block;
      padding: 12px 24px;
      background-color: ${BRAND_COLOR};
      color: white !important;
      text-decoration: none;
      border-radius: 4px;
      font-weight: 600;
      margin-top: 20px;
    }
    .highlight {
      color: ${BRAND_COLOR};
      font-weight: 700;
    }
    .divider {
      height: 1px;
      background-color: #e5e7eb;
      margin: 30px 0;
    }
    .disclaimer {
      font-style: italic;
      margin-top: 20px;
      line-height: 1.4;
    }
  </style>
</head>
<body>
  <div style="display: none; max-height: 0px; overflow: hidden;">
    ${esc(previewText)}
  </div>
  <div class="container">
    <div class="header">
      <h1 class="logo">GV CAPITAL <span style="color: ${BRAND_COLOR};">TRUST</span></h1>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      <p>&copy; ${new Date().getFullYear()} GV Capital Trust. All rights reserved.</p>
      <p class="disclaimer">
        This email is meant only for the person it is addressed to. Our staff will never ask for your password or 6-digit PIN.
        GV Capital Trust is not a licensed bank. We operate as a private investment vehicle. Investing involves risk of loss, and past performance does not guarantee future results.
      </p>
    </div>
  </div>
</body>
</html>
`;

/**
 * Send Email utility
 */
export async function sendEmail({ to, subject, content, previewText }: { to: string | string[], subject: string, content: string, previewText?: string }) {
  try {
    const unsubscribeUrl = `${APP_URL}/dashboard/profile`;
    const info = await getTransporter().sendMail({
      from: SMTP_FROM,
      to: Array.isArray(to) ? to.join(', ') : to,
      replyTo: REPLY_TO,
      subject,
      html: getBaseTemplate(content, previewText || subject),
      headers: {
        // RFC 2369 / 8058 — gives Gmail/Outlook a real unsubscribe target,
        // which both inboxes weight heavily when ranking deliverability.
        'List-Unsubscribe': `<mailto:${UNSUBSCRIBE_EMAIL}?subject=unsubscribe>, <${unsubscribeUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    });
    return { success: true, data: { messageId: info.messageId } };
  } catch (err) {
    console.error('EMAIL_SEND_FAILURE:', err);
    return { success: false, error: err };
  }
}

// Scenarios

/**
 * 1. New user registration
 */
export async function sendRegistrationEmails(adminEmail: string, userEmail: string, referralEmail: string | null, userName: string, referralName: string | null, userUsername: string = '') {
  // To Admin
  await sendEmail({
    to: adminEmail,
    subject: `New client registered: ${userName}`,
    content: `
      <h2>New client registered</h2>
      <p><strong>Name:</strong> ${esc(userName)}</p>
      ${userUsername ? `<p><strong>Username:</strong> ${esc(userUsername)}</p>` : ''}
      <p><strong>Email:</strong> ${esc(userEmail)}</p>
      ${referralName ? `<p><strong>Referred by:</strong> ${esc(referralName)}</p>` : ''}
      <a href="${link('/admin/users')}" class="button">View Client</a>
    `
  });

  // To User
  await sendEmail({
    to: userEmail,
    subject: `Welcome to GV Capital Trust, ${userName}`,
    content: `
      <h2>Your account is open</h2>
      <p>Dear ${esc(userName)},</p>
      <p>Thank you for registering with <span class="highlight">GV Capital Trust</span>. Your account has been opened.</p>
      <div class="divider"></div>
      <p><strong>Next step:</strong> Verify your identity (KYC) before you make a deposit.</p>
      <a href="${link('/dashboard')}" class="button">Log In</a>
    `
  });

  // To Referral
  if (referralEmail && referralName) {
    await sendEmail({
      to: referralEmail,
      subject: `${userName} registered with your referral code`,
      content: `
        <h2>Your friend has registered</h2>
        <p>Dear ${esc(referralName)},</p>
        <p><span class="highlight">${esc(userName)}</span> has registered with your referral code.</p>
        <a href="${link('/dashboard/referrals')}" class="button">View My Referrals</a>
      `
    });
  }
}

/**
 * 2. KYC Submission — sends to admin AND confirms to user
 */
export async function sendKYCSubmissionEmail(adminEmail: string, userName: string, userEmail: string, userUsername: string = '') {
  // To Admin
  await sendEmail({
    to: adminEmail,
    subject: `KYC to review: ${userName}`,
    content: `
      <h2>KYC documents received</h2>
      <p><strong>Name:</strong> ${esc(userName)}</p>
      ${userUsername ? `<p><strong>Username:</strong> ${esc(userUsername)}</p>` : ''}
      <p><strong>Email:</strong> ${esc(userEmail)}</p>
      <p>Please check the documents and approve or reject the application.</p>
      <a href="${link('/admin/kyc')}" class="button">Review KYC</a>
    `
  });

  // To User — confirmation
  await sendEmail({
    to: userEmail,
    subject: `We have received your KYC documents`,
    content: `
      <h2>Documents received</h2>
      <p>Dear ${esc(userName)},</p>
      <p>We have received your identity verification (KYC) documents. We usually finish checking within 1 to 2 days and will email you the result.</p>
      <p>You do not need to do anything now.</p>
    `
  });
}

/**
 * 2b. KYC Rejection — to user only
 */
export async function sendKYCRejectionEmail(userEmail: string, userName: string, reason: string) {
  await sendEmail({
    to: userEmail,
    subject: `Please submit your KYC documents again`,
    content: `
      <h2>We could not verify your identity</h2>
      <p>Dear ${esc(userName)},</p>
      <p>We have checked your documents and could not verify your identity.</p>
      <p><strong>Reason:</strong> ${esc(reason || 'Documents could not be verified.')}</p>
      <p>Please log in and submit your documents again. If you think this is a mistake, please contact us.</p>
      <a href="${link('/verify')}" class="button">Submit Again</a>
    `
  });
}

/**
 * 3. KYC Verification Success
 */
export async function sendKYCVerificationEmails(userEmail: string, referralEmail: string | null, userName: string, referralName: string | null) {
  // To User
  await sendEmail({
    to: userEmail,
    subject: `Your identity is verified`,
    content: `
      <h2>Identity verified</h2>
      <p>Dear ${esc(userName)},</p>
      <p>Your identity verification (KYC) has been approved. You can now make a deposit.</p>
      <a href="${link('/dashboard/deposit')}" class="button">Make a Deposit</a>
    `
  });

  // To Referral
  if (referralEmail && referralName) {
    await sendEmail({
      to: referralEmail,
      subject: `${userName} has been verified`,
      content: `
        <h2>Your friend has been verified</h2>
        <p>Dear ${esc(referralName)},</p>
        <p><span class="highlight">${esc(userName)}</span> has completed identity verification (KYC).</p>
      `
    });
  }
}

/**
 * 4. Deposit
 */
export async function sendDepositEmails(adminEmail: string, userEmail: string, userName: string, amount: string, currency: string = "USD", userUsername: string = "") {
  const formattedAmount = `${currency} ${amount}`;

  // To Admin
  await sendEmail({
    to: adminEmail,
    subject: `Deposit to review: ${formattedAmount}`,
    content: `
      <h2>New deposit request</h2>
      <p><strong>Name:</strong> ${esc(userName)}</p>
      ${userUsername ? `<p><strong>Username:</strong> ${esc(userUsername)}</p>` : ''}
      <p><strong>Email:</strong> ${esc(userEmail)}</p>
      <p><strong>Amount:</strong> <span class="highlight">${formattedAmount}</span></p>
      <p>Please check the receipt against the bank or wallet record before you approve.</p>
      <a href="${link('/admin/deposits')}" class="button">View Deposits</a>
    `
  });

  // To User
  await sendEmail({
    to: userEmail,
    subject: `We have received your deposit request`,
    content: `
      <h2>Deposit request received</h2>
      <p>Dear ${esc(userName)},</p>
      <p>We have received your deposit request of <span class="highlight">${formattedAmount}</span>.</p>
      <p>We are checking the transfer. Your account is usually credited within 24 hours.</p>
    `
  });
}

/**
 * 4b. Deposit Approved — funds credited
 */
export async function sendDepositApprovedEmail(userEmail: string, userName: string, amount: string, currency: string = "USD") {
  const formattedAmount = `${currency} ${amount}`;
  await sendEmail({
    to: userEmail,
    subject: `Deposit credited: ${formattedAmount}`,
    content: `
      <h2>Deposit credited</h2>
      <p>Dear ${esc(userName)},</p>
      <p>Your deposit of <span class="highlight">${formattedAmount}</span> has been credited to your account.</p>
      <p>The lock-in period for all your principal is now counted from this deposit.</p>
      <a href="${link('/dashboard')}" class="button">View My Account</a>
    `
  });
}

/**
 * 4c. Deposit Rejected
 */
export async function sendDepositRejectedEmail(userEmail: string, userName: string, amount: string, currency: string, reason: string) {
  const formattedAmount = `${currency} ${amount}`;
  await sendEmail({
    to: userEmail,
    subject: `Deposit not approved: ${formattedAmount}`,
    content: `
      <h2>Deposit not approved</h2>
      <p>Dear ${esc(userName)},</p>
      <p>We could not verify your deposit request of <span class="highlight">${formattedAmount}</span>.</p>
      <p><strong>Reason:</strong> ${esc(reason || 'The transfer was not found in our bank or wallet record.')}</p>
      <p>If you have made the transfer, please contact us with the transfer reference number. Otherwise, you can submit a new deposit request.</p>
      <a href="${link('/dashboard/deposit')}" class="button">Make a Deposit</a>
    `
  });
}

/**
 * Reusable withdrawal breakdown table — renders Gross / Penalty / Net rows
 * when a penalty applies, or a single amount row when it doesn't.
 */
export type WithdrawalBreakdown = {
  grossAmount: string | number;
  penaltyAmount: string | number;
  netPayout: string | number;
} | null | undefined;

const renderWithdrawalBreakdown = (currency: string, fallbackAmount: string, breakdown: WithdrawalBreakdown): string => {
  if (!breakdown) {
    return `<p><strong>Amount:</strong> <span class="highlight">${currency} ${fallbackAmount}</span></p>`;
  }
  const fmt = (v: string | number) => Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `
    <table cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:16px 0;border-collapse:collapse;font-size:14px;">
      <tr>
        <td style="padding:10px 12px;color:#4b5563;background:#f9fafb;border-radius:6px 0 0 0;">Withdrawal amount</td>
        <td style="padding:10px 12px;text-align:right;font-weight:700;color:#1a1a1a;background:#f9fafb;border-radius:0 6px 0 0;">${currency} ${fmt(breakdown.grossAmount)}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px;color:#dc2626;background:#fef2f2;font-style:italic;">Early withdrawal penalty (40%)</td>
        <td style="padding:10px 12px;text-align:right;font-weight:700;color:#dc2626;background:#fef2f2;">– ${currency} ${fmt(breakdown.penaltyAmount)}</td>
      </tr>
      <tr>
        <td style="padding:14px 12px;color:#059669;background:#ecfdf5;border-top:2px solid #d1fae5;border-radius:0 0 0 6px;font-weight:700;">Amount you receive</td>
        <td style="padding:14px 12px;text-align:right;font-weight:800;color:#059669;background:#ecfdf5;border-top:2px solid #d1fae5;border-radius:0 0 6px 0;font-size:16px;">${currency} ${fmt(breakdown.netPayout)}</td>
      </tr>
    </table>
    <p style="font-size:12px;color:#6b7280;font-style:italic;">The 40% penalty applies because the principal is still in the lock-in period.</p>
  `;
};

/**
 * 5. Withdrawal — submission
 */
export async function sendWithdrawalEmails(
  adminEmail: string,
  userEmail: string,
  userName: string,
  amount: string,
  currency: string = "USD",
  userUsername: string = "",
  breakdown: WithdrawalBreakdown = null
) {
  const formattedAmount = `${currency} ${amount}`;
  const breakdownHtml = renderWithdrawalBreakdown(currency, amount, breakdown);
  const subjectAmount = breakdown ? `Net ${currency} ${Number(breakdown.netPayout).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : formattedAmount;

  // To Admin
  await sendEmail({
    to: adminEmail,
    subject: `Withdrawal to review: ${subjectAmount}${breakdown ? ' (with penalty)' : ''}`,
    content: `
      <h2>New withdrawal request</h2>
      <p><strong>Name:</strong> ${esc(userName)}</p>
      ${userUsername ? `<p><strong>Username:</strong> ${esc(userUsername)}</p>` : ''}
      <p><strong>Email:</strong> ${esc(userEmail)}</p>
      ${breakdownHtml}
      <p>Please check the request before you approve and pay it.</p>
      <a href="${link('/admin/withdrawals')}" class="button">Manage Withdrawals</a>
    `
  });

  // To User
  await sendEmail({
    to: userEmail,
    subject: `We have received your withdrawal request: ${subjectAmount}`,
    content: `
      <h2>Withdrawal request received</h2>
      <p>Dear ${esc(userName)},</p>
      <p>We have received your withdrawal request and will process it within 3 working days. We will email you once it is paid.</p>
      ${breakdownHtml}
      <div class="divider"></div>
      <p style="font-size:12px;color:#6b7280;">If you did not make this request, please contact us immediately at support@gvcapital.asia.</p>
    `
  });
}

/**
 * 5b. Withdrawal Completed — funds released
 */
export async function sendWithdrawalCompletedEmail(
  userEmail: string,
  userName: string,
  amount: string,
  currency: string = "USD",
  breakdown: WithdrawalBreakdown = null
) {
  const formattedAmount = `${currency} ${amount}`;
  const breakdownHtml = renderWithdrawalBreakdown(currency, amount, breakdown);
  const subjectAmount = breakdown ? `Net ${currency} ${Number(breakdown.netPayout).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : formattedAmount;

  await sendEmail({
    to: userEmail,
    subject: `Withdrawal paid: ${subjectAmount}`,
    content: `
      <h2>Withdrawal paid</h2>
      <p>Dear ${esc(userName)},</p>
      <p>We have paid your withdrawal to your account.</p>
      ${breakdownHtml}
      <p>Bank transfers may take 1 to 3 working days to appear. USDT transfers usually arrive within 30 minutes.</p>
      <a href="${link('/dashboard/transactions')}" class="button">View Transactions</a>
    `
  });
}

/**
 * 5c. Withdrawal Rejected
 */
export async function sendWithdrawalRejectedEmail(
  userEmail: string,
  userName: string,
  amount: string,
  currency: string,
  reason: string,
  breakdown: WithdrawalBreakdown = null
) {
  const formattedAmount = `${currency} ${amount}`;
  const breakdownHtml = renderWithdrawalBreakdown(currency, amount, breakdown);

  await sendEmail({
    to: userEmail,
    subject: `Withdrawal not approved: ${formattedAmount}`,
    content: `
      <h2>Withdrawal not approved</h2>
      <p>Dear ${esc(userName)},</p>
      <p>We did not approve your withdrawal request.</p>
      ${breakdownHtml}
      <p><strong>Reason:</strong> ${esc(reason || 'Withdrawal could not be processed at this time.')}</p>
      <p>The amount has been returned to your account. You can submit a new request.</p>
      <a href="${link('/dashboard/withdraw')}" class="button">Manage Withdrawals</a>
    `
  });
}

/**
 * 7. Account status change (deactivated / reactivated)
 */
export async function sendAccountStatusEmail(userEmail: string, userName: string, isDeactivated: boolean) {
  if (isDeactivated) {
    await sendEmail({
      to: userEmail,
      subject: `Your account has been suspended`,
      content: `
        <h2>Account suspended</h2>
        <p>Dear ${esc(userName)},</p>
        <p>Your GV Capital Trust account has been <span class="highlight">suspended</span>. You cannot log in, make deposits or make withdrawals.</p>
        <p>If you think this is a mistake, please contact us.</p>
        <a href="mailto:support@gvcapital.asia" class="button">Contact Us</a>
      `
    });
  } else {
    await sendEmail({
      to: userEmail,
      subject: `Your account has been reactivated`,
      content: `
        <h2>Account reactivated</h2>
        <p>Dear ${esc(userName)},</p>
        <p>Your GV Capital Trust account has been <span class="highlight">reactivated</span>. You can now log in.</p>
        <a href="${link('/login')}" class="button">Log In</a>
      `
    });
  }
}

/**
 * 9. Fund account assignment
 */
export async function sendFundAccountAssignmentEmail(userEmail: string, userName: string, fundName: string, allocatedAmountUsd: number) {
  await sendEmail({
    to: userEmail,
    subject: `Your money has been placed in ${fundName}`,
    content: `
      <h2>Fund allocation</h2>
      <p>Dear ${esc(userName)},</p>
      <p>Part of your balance has been placed in the <span class="highlight">${esc(fundName)}</span> fund.</p>
      <p><strong>Amount:</strong> USD ${allocatedAmountUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
      <p>You can view the results of the fund after you log in.</p>
      <a href="${link('/dashboard/fund-accounts')}" class="button">View Fund Performance</a>
    `
  });
}

/**
 * 10. Fund account removal
 */
export async function sendFundAccountRemovalEmail(userEmail: string, userName: string, fundName: string) {
  await sendEmail({
    to: userEmail,
    subject: `Your money has been withdrawn from ${fundName}`,
    content: `
      <h2>Removed from fund</h2>
      <p>Dear ${esc(userName)},</p>
      <p>Your money is no longer placed in the <span class="highlight">${esc(fundName)}</span> fund. The amount remains in your account balance.</p>
      <a href="${link('/dashboard')}" class="button">View My Account</a>
    `
  });
}

/**
 * 6. Dividend
 */
export async function sendDividendEmail(userEmail: string, userName: string, amount: string, currency: string = "USD") {
  const formattedAmount = `${currency} ${amount}`;

  await sendEmail({
    to: userEmail,
    subject: `Dividend credited: ${formattedAmount}`,
    content: `
      <h2>Dividend credited</h2>
      <p>Dear ${esc(userName)},</p>
      <p>A dividend of <span class="highlight">${formattedAmount}</span> has been credited to your account.</p>
      <p>You can withdraw it at any time.</p>
      <a href="${link('/dashboard')}" class="button">View My Account</a>
    `
  });
}
