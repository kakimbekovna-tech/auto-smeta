/**
 * Нормализация под KZ/RU к виду +7XXXXXXXXXX.
 * Иначе возвращает +<digits> (7–15 цифр), либо null.
 */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15) {
    return null;
  }

  // 8XXXXXXXXXX → 7XXXXXXXXXX (локальный набор РФ/КЗ)
  if (digits.length === 11 && digits.startsWith("8")) {
    digits = `7${digits.slice(1)}`;
  }

  // 10 цифр без кода страны → считаем местным номером KZ/RU
  if (digits.length === 10) {
    digits = `7${digits}`;
  }

  return `+${digits}`;
}

/** Цифры без + для ссылки wa.me */
export function phoneDigitsForWhatsApp(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}
