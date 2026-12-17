const MONTH_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];
const MONTH_SHORT_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const MONTH_LONG_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const MONTH_LONG_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const WEEKDAY_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const WEEKDAY_LONG_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatNumber(value, lang = 'id') {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  return Number(value).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
}

export function formatPercent(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  return `${Number(value).toFixed(digits)}%`;
}

export function formatMonthShort(month1Based, lang = 'id') {
  const arr = lang === 'id' ? MONTH_SHORT_ID : MONTH_SHORT_EN;
  return arr[month1Based - 1] || '';
}

export function formatMonthLong(month1Based, lang = 'id') {
  const arr = lang === 'id' ? MONTH_LONG_ID : MONTH_LONG_EN;
  return arr[month1Based - 1] || '';
}

export function formatWeekdayShort(weekday0Sun, lang = 'id') {
  const arr = lang === 'id' ? WEEKDAY_SHORT_ID : WEEKDAY_SHORT_EN;
  return arr[weekday0Sun] || '';
}

export function formatWeekdayLong(weekday0Sun, lang = 'id') {
  const arr = lang === 'id' ? WEEKDAY_LONG_ID : WEEKDAY_LONG_EN;
  return arr[weekday0Sun] || '';
}

export function formatIsoDate(isoDate, lang = 'id') {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return '-';
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return `${d} ${formatMonthShort(m, lang)} ${y}`;
}

export function formatIsoDateShort(isoDate, lang = 'id') {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return '-';
  const [, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return `${d} ${formatMonthShort(m, lang)}`;
}

export function formatHourRange(hour24) {
  if (hour24 === null || hour24 === undefined) return '-';
  const start = String(hour24).padStart(2, '0');
  const end = String((hour24 + 1) % 24).padStart(2, '0');
  return `${start}:00 - ${end}:00`;
}

export function formatTzLabel(offsetMinutes) {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

export function getInitials(nameOrLogin) {
  const parts = String(nameOrLogin || 'GH')
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean);
  if (parts.length === 0) return 'GH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
