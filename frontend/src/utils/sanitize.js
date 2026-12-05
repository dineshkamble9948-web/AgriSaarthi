export function sanitizeText(value, maxLength = 500) {
  if (value === null || value === undefined) return "";
  let cleaned = "";
  const str = String(value);
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if ((code < 32 || code === 127) || str[i] === "<" || str[i] === ">") {
      continue;
    }
    cleaned += str[i];
  }
  cleaned = cleaned.trim();
  if (Number.isFinite(maxLength) && maxLength > 0 && cleaned.length > maxLength) {
    return cleaned.slice(0, maxLength);
  }
  return cleaned;
}

export function sanitizeUrl(url) {
  if (!url) return "";
  const trimmed = String(url).trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return "";
}
