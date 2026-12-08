import { shortDateCz } from '../dates';

const MAX_MSG = 60;

/** Bez diakritiky, velká písmena, bez `*`, max. 60 znaků. */
export function sanitizeSpdText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_MSG)
    .trim();
}

/** Šablona s `{datum}` (D.M.) a `{jmeno}`. */
export function buildMessage(template: string, date: string, name: string): string {
  const filled = template.replaceAll('{datum}', shortDateCz(date)).replaceAll('{jmeno}', name);
  return sanitizeSpdText(filled);
}

/** SPD*1.0*ACC:{IBAN}*AM:{0.00}*CC:CZK*MSG:{zpráva} */
export function buildSpd(iban: string, amount: number, message: string): string {
  const parts = ['SPD', '1.0', `ACC:${iban}`, `AM:${amount.toFixed(2)}`, 'CC:CZK'];
  const msg = sanitizeSpdText(message);
  if (msg) parts.push(`MSG:${msg}`);
  return parts.join('*');
}
