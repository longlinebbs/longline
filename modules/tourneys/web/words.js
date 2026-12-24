// Days, in words, for both screens.
const day = n => new Date(n * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
export const span = c => c.from === c.to ? day(c.from) : `${day(c.from)} to ${day(c.to)}`, when = c => c.begins > 0 ? c.begins === 1 ? 'Begins tomorrow' : `Begins in ${c.begins} days` : c.left > 0 ? `${c.left} more ${c.left === 1 ? 'day' : 'days'}` : 'The last day';
