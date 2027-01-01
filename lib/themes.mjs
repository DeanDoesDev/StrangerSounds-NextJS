// Shared across the site. Dates are Vancouver calendar days, including DST.
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Vancouver",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const themes = [
  "Last train home",
  "Underwater arcade",
  "Friday at the skatepark",
  "A villain’s day off",
  "Sunrise on Mars",
  "Rain on the fire escape",
  "The final lap",
  "Midnight at the diner",
  "A forest made of glass",
  "Rooftop party",
  "The lights go out",
  "First day of summer",
  "Lost in the airport",
  "Ghosts at the disco",
  "The perfect getaway",
  "A postcard from the future",
  "Sunday in slow motion",
  "Neon in the fog",
  "A tiny robot falls in love",
  "Chasing a thunderstorm",
  "Snowfall at the beach",
  "The last boss",
  "An empty stadium",
  "Moonlit road trip",
  "A city waking up",
  "Backstage nerves",
  "The secret elevator",
  "Dancing in the kitchen",
  "A dive into the unknown",
  "The clock runs backwards",
  "Skyscrapers at sunset",
  "A carnival in orbit",
  "The first snowfall",
  "One more life",
  "A summer storm",
  "No gravity",
  "The long way home",
  "A message in a bottle",
  "Night shift",
  "Pirates on vacation",
  "Opening night",
  "A quiet victory",
  "The train leaves without you",
  "On top of the world",
  "The ocean after midnight",
];
export function dayKey(now) {
  const parts = Object.fromEntries(
    calendar.formatToParts(now).map((p) => [p.type, p.value]),
  );
  return [parts.year, parts.month, parts.day].join("-");
}
export function themeAt(now) {
  const day = Math.floor(Date.parse(dayKey(now) + "T00:00:00Z") / 86400000);
  return themes[((day % themes.length) + themes.length) % themes.length];
}
export function daily(now = Date.now()) {
  const date = dayKey(now);
  // Locate the first second of the next local day, even on a 23/25 hour day.
  let low = Math.floor(now / 1000),
    high = low + 26 * 3600;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (dayKey(mid * 1000) === date) low = mid;
    else high = mid;
  }
  return { date, theme: themeAt(now), now, until: high * 1000 };
}
