// Dates of a blog post as shown ("1 tháng 12, 2026", Vietnam time) and as machine-readable ISO.
const DATE_FORMAT = new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

export const formatPostDate = (date: Date): string => DATE_FORMAT.format(date);
export const isoDateTime = (date: Date): string => date.toISOString();
