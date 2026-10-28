export function date(value: string | Date) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(new Date(value));
}
export const number = (value: number) => new Intl.NumberFormat('en-GB').format(value);
export const kindLabel = { LINK: 'Website', IMAGE: 'Image', VIDEO: 'Video' };
