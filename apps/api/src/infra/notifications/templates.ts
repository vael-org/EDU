import type { Locale, OtpPurpose } from '@prisma/client';

const PURPOSE: Record<Locale, Record<OtpPurpose, string>> = {
  EN: {
    REGISTER: 'verify your account',
    LOGIN: 'sign in',
    RESET_PASSWORD: 'reset your password',
    CHANGE_CONTACT: 'confirm your new email/phone',
  },
  MY: {
    REGISTER: 'အကောင့်အတည်ပြုရန်',
    LOGIN: 'ဝင်ရောက်ရန်',
    RESET_PASSWORD: 'စကားဝှက်ပြန်လည်သတ်မှတ်ရန်',
    CHANGE_CONTACT: 'အီးမေးလ်/ဖုန်းအသစ် အတည်ပြုရန်',
  },
};

export function otpMessage(locale: Locale, purpose: OtpPurpose, code: string, ttlMinutes: number) {
  if (locale === 'MY') {
    const text = `EDU: ${PURPOSE.MY[purpose]} ကုဒ်မှာ ${code} ဖြစ်ပါသည်။ ${ttlMinutes} မိနစ်အတွင်း သက်တမ်းကုန်ပါမည်။ ဤကုဒ်ကို မည်သူ့ကိုမျှ မပေးပါနှင့်။`;
    return { subject: `EDU အတည်ပြုကုဒ် ${code}`, text, html: wrapHtml(text, code) };
  }
  const text = `EDU: your code to ${PURPOSE.EN[purpose]} is ${code}. It expires in ${ttlMinutes} minutes. Never share this code.`;
  return { subject: `Your EDU code: ${code}`, text, html: wrapHtml(text, code) };
}

function wrapHtml(text: string, code: string) {
  return `<!doctype html><html><body style="font-family:'Noto Sans Myanmar',Arial,sans-serif;padding:24px">
<p style="font-size:28px;letter-spacing:6px;font-weight:700">${code}</p><p>${text}</p></body></html>`;
}
