const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
  "October", "November", "December"];
const IN_NEW_YORK = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York", dateStyle: "short", timeStyle: "short",
});

const newYork = (instant: Date) => IN_NEW_YORK.format(instant).replace(" ", "T");

// "at" is already New York wall time, so it is read as written and never shifted
export function formatAt(at: string, now = new Date()): string {
  const [day = "", time] = at.split("T");
  const [year, month, date] = day.split("-").map(Number);
  const thisYear = Number(newYork(now).slice(0, 4));
  const words = `${MONTHS[month! - 1]} ${date}${year === thisYear ? "" : `, ${year}`}`;
  return time ? `${words}, ${clock(time)}` : words;
}

function clock(time: string) {
  const [hour = 0, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
}

export const formatInstant = (iso: string, now = new Date()) => formatAt(newYork(new Date(iso)), now);
