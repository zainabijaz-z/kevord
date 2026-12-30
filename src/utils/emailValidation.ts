export const GMAIL_ADDRESS_REGEX =
  /^[a-z0-9](?:[a-z0-9.+_-]*[a-z0-9])?@gmail\.com$/i;

export const GMAIL_VALIDATION_MESSAGE =
  'Email address must follow the @gmail.com format (e.g. name@gmail.com).';

export function isValidGmailAddress(email: string): boolean {
  return GMAIL_ADDRESS_REGEX.test(email.trim());
}
