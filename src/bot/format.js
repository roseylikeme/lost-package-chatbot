/** Display formatting shared by bot copy and the UI. */

const DATE = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

export const formatDate = (date) => DATE.format(date);
export const formatTime = (date) => TIME.format(date);
export const formatDateTime = (date) => `${formatDate(date)}, ${formatTime(date)}`;

export const pluralize = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
