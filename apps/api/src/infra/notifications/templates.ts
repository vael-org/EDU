import type { Locale, OtpPurpose } from '@prisma/client';

type Lang = 'EN' | 'NL';

const PURPOSE: Record<Lang, Record<OtpPurpose, string>> = {
  EN: {
    REGISTER: 'verify your account',
    LOGIN: 'sign in',
    RESET_PASSWORD: 'reset your password',
    CHANGE_CONTACT: 'confirm your new email/phone',
  },
  NL: {
    REGISTER: 'je account te bevestigen',
    LOGIN: 'in te loggen',
    RESET_PASSWORD: 'je wachtwoord opnieuw in te stellen',
    CHANGE_CONTACT: 'je nieuwe e-mailadres of telefoonnummer te bevestigen',
  },
};

/** Dutch for NL; English for everything else, including the legacy MY setting. */
export function otpMessage(locale: Locale, purpose: OtpPurpose, code: string, ttlMinutes: number) {
  if (locale === 'NL') {
    const text = `EDU: je code om ${PURPOSE.NL[purpose]} is ${code}. De code verloopt over ${ttlMinutes} minuten. Deel deze code met niemand.`;
    return { subject: `Je EDU-code: ${code}`, text, html: wrapHtml(text, code, 'nl') };
  }
  const text = `EDU: your code to ${PURPOSE.EN[purpose]} is ${code}. It expires in ${ttlMinutes} minutes. Never share this code.`;
  return { subject: `Your EDU code: ${code}`, text, html: wrapHtml(text, code, 'en') };
}

function wrapHtml(text: string, code: string, lang: 'en' | 'nl') {
  return `<!doctype html><html lang="${lang}"><body style="font-family:Arial,sans-serif;padding:24px">
<p style="font-size:28px;letter-spacing:6px;font-weight:700">${code}</p><p>${text}</p></body></html>`;
}
