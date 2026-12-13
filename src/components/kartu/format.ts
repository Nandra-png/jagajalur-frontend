// Cards issued before the strip existed (or from a deployment that does not send it)
// have no trail length. Printing a dash beats taking the whole card down with a
// TypeError from toFixed.
export const km = (n: number | null | undefined) =>
  typeof n === 'number' && Number.isFinite(n) ? n.toFixed(2).replace('.', ',') : '-';

// A missing or unparseable timestamp must not take the whole card down: an empty
// value made new Date() invalid, the formatter threw, and the page showed the
// browser's "This page couldn't load" instead of the card.
const parse = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const jamWIB = (iso: string | null | undefined) => {
  const d = parse(iso);
  if (!d) return '-';
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
    .format(d).replace(':', '.');
};

export const tanggal = (iso: string | null | undefined) => {
  const d = parse(iso);
  if (!d) return '-';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
    .format(d);
};
