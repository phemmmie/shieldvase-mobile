// date-fns isn't a dependency of the app — these cover the two formats
// the admin screens need ('MMM dd, yyyy HH:mm' and 'x ago').

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatTs(value: string | number | Date, withTime = true): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const date = `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}, ${d.getFullYear()}`;
  if (!withTime) return date;
  return `${date} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Equivalent of date-fns formatDistanceToNow({ addSuffix: true }). */
export function timeAgo(value: string | number | Date): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const diffMs = Date.now() - d.getTime();
  const past = diffMs >= 0;
  const abs = Math.abs(diffMs);
  const minutes = Math.floor(abs / 60000);
  const hours = Math.floor(abs / 3600000);
  const days = Math.floor(abs / 86400000);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  let text: string;
  if (minutes < 1) text = 'less than a minute';
  else if (minutes < 60) text = `${minutes} minute${minutes === 1 ? '' : 's'}`;
  else if (hours < 24) text = `${hours} hour${hours === 1 ? '' : 's'}`;
  else if (days < 30) text = `${days} day${days === 1 ? '' : 's'}`;
  else if (months < 12) text = `${months} month${months === 1 ? '' : 's'}`;
  else text = `${years} year${years === 1 ? '' : 's'}`;

  return past ? `${text} ago` : `in ${text}`;
}
