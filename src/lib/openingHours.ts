/**
 * Europe/Helsinki opening-hours evaluator.
 * Mirrors shared/reference/opening_hours.py 1:1.
 * Missing or unsupported OSM syntax always returns null (unknown), never false (closed).
 */

const DAY_CODES = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;
const DAY_INDEX: Readonly<Record<string, number>> = {
  Mo: 0,
  Tu: 1,
  We: 2,
  Th: 3,
  Fr: 4,
  Sa: 5,
  Su: 6,
};

const DAY_PATTERN = '(?:Mo|Tu|We|Th|Fr|Sa|Su)';
const SELECTOR_PATTERN =
  `(?:PH\\s+${DAY_PATTERN}(?:\\s*[-,]\\s*${DAY_PATTERN})*` +
  `|${DAY_PATTERN}\\s+PH` +
  `|PH` +
  `|${DAY_PATTERN}(?:\\s*[-,]\\s*(?:${DAY_PATTERN}|PH))*)`;

const RULE_RE = new RegExp(
  `^\\s*(?<days>${SELECTOR_PATTERN})?\\s*` +
    `(?<body>off|closed|24/7|\\d{1,2}:\\d{2}\\s*-\\s*\\d{1,2}:\\d{2}` +
    `(?:\\s*,\\s*\\d{1,2}:\\d{2}\\s*-\\s*\\d{1,2}:\\d{2})*)` +
    `(?:\\s*"[^"]*")?\\s*$`,
);

type PhMode = 'ignore' | 'only' | 'or' | 'and';
interface Selector {
  days: Set<number> | null;
  phMode: PhMode;
}
interface TimeRange {
  startMin: number;
  endMin: number;
  endsAt24: boolean;
}
interface ParsedRule {
  selector: Selector;
  ranges: TimeRange[];
}

const helsinkiFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Helsinki',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const holidayCache = new Map<number, Set<string>>();

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addDays(year: number, month: number, day: number, delta: number): Date {
  return new Date(Date.UTC(year, month - 1, day + delta));
}

function keyFromUtcDate(d: Date): string {
  return dateKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** ISO weekday converted to Monday=0 .. Sunday=6 */
function mondayIndex(d: Date): number {
  return (d.getUTCDay() + 6) % 7;
}

function easterSundayUtc(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function saturdayBetweenUtc(year: number, month: number, first: number, last: number): Date {
  for (let day = first; day <= last; day += 1) {
    const candidate = new Date(Date.UTC(year, month - 1, day));
    if (mondayIndex(candidate) === 5) return candidate;
  }
  throw new Error('No Saturday found in range');
}

export function finnishPublicHolidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const easter = easterSundayUtc(year);
  const shiftEaster = (days: number) =>
    addDays(easter.getUTCFullYear(), easter.getUTCMonth() + 1, easter.getUTCDate(), days);
  const midsummerDay = saturdayBetweenUtc(year, 6, 20, 26);
  const midsummerEve = addDays(year, 6, midsummerDay.getUTCDate(), -1);

  let allSaints = new Date(Date.UTC(year, 9, 31));
  for (let n = 0; n < 7; n += 1) {
    const candidate = addDays(year, 10, 31, n);
    if (mondayIndex(candidate) === 5) {
      allSaints = candidate;
      break;
    }
  }

  // Includes Midsummer Eve and Christmas Eve per ADR-004.
  const holidays = new Set<string>([
    dateKey(year, 1, 1),
    dateKey(year, 1, 6),
    keyFromUtcDate(shiftEaster(-2)),
    keyFromUtcDate(easter),
    keyFromUtcDate(shiftEaster(1)),
    dateKey(year, 5, 1),
    keyFromUtcDate(shiftEaster(39)),
    keyFromUtcDate(shiftEaster(49)),
    keyFromUtcDate(midsummerEve),
    keyFromUtcDate(midsummerDay),
    keyFromUtcDate(allSaints),
    dateKey(year, 12, 6),
    dateKey(year, 12, 24),
    dateKey(year, 12, 25),
    dateKey(year, 12, 26),
  ]);

  holidayCache.set(year, holidays);
  return holidays;
}

function parseWeekdays(selector: string): Set<number> | null {
  const days = new Set<number>();
  for (const rawPart of selector.split(',')) {
    const part = rawPart.trim();
    if (part.includes('-')) {
      const [startCode, endCode] = part.split('-', 2).map((p) => p.trim());
      if (!(startCode in DAY_INDEX) || !(endCode in DAY_INDEX)) return null;
      const start = DAY_INDEX[startCode];
      const end = DAY_INDEX[endCode];
      let current = start;
      for (let guard = 0; guard < 7; guard += 1) {
        days.add(current);
        if (current === end) break;
        current = (current + 1) % 7;
      }
    } else if (part in DAY_INDEX) {
      days.add(DAY_INDEX[part]);
    } else {
      return null;
    }
  }
  return days;
}

function parseSelector(raw?: string): Selector | null {
  if (!raw) return { days: null, phMode: 'ignore' };
  const text = raw.trim();
  if (text === 'PH') return { days: new Set(), phMode: 'only' };

  const parts = text.split(/\s+/);
  if (parts.length === 2 && parts.includes('PH')) {
    const weekdayPart = parts[1] === 'PH' ? parts[0] : parts[1];
    const days = parseWeekdays(weekdayPart);
    return days ? { days, phMode: 'and' } : null;
  }
  if (parts.length !== 1) return null;

  const pieces = text.split(',').map((p) => p.trim());
  const phIndex = pieces.indexOf('PH');
  if (phIndex !== -1) {
    pieces.splice(phIndex, 1);
    if (pieces.length === 0) return { days: new Set(), phMode: 'only' };
    const days = parseWeekdays(pieces.join(','));
    return days ? { days, phMode: 'or' } : null;
  }

  const days = parseWeekdays(text);
  return days ? { days, phMode: 'ignore' } : null;
}

function selectorMatches(selector: Selector, utcDate: Date): boolean {
  const weekdayMatches = selector.days === null || selector.days.has(mondayIndex(utcDate));
  if (selector.phMode === 'ignore') return weekdayMatches;
  const isHoliday = finnishPublicHolidays(utcDate.getUTCFullYear()).has(keyFromUtcDate(utcDate));
  if (selector.phMode === 'only') return isHoliday;
  if (selector.phMode === 'or') return weekdayMatches || isHoliday;
  return weekdayMatches && isHoliday;
}

function parseMinutes(text: string, allow24: boolean): number | null {
  const [hourText, minuteText] = text.trim().split(':');
  const hour = Number.parseInt(hourText, 10);
  const minute = Number.parseInt(minuteText, 10);
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute > 59) return null;
  if (hour === 24 && minute === 0 && allow24) return 0;
  if (hour > 23) return null;
  return hour * 60 + minute;
}

function parseRules(value: string): ParsedRule[] | null {
  const rules: ParsedRule[] = [];
  for (const rawRule of value.split(';')) {
    if (!rawRule.trim()) continue;
    const match = RULE_RE.exec(rawRule);
    if (!match?.groups) return null;
    const selector = parseSelector(match.groups.days);
    if (!selector) return null;
    const body = match.groups.body.trim();
    if (body === 'off' || body === 'closed') {
      rules.push({ selector, ranges: [] });
      continue;
    }
    if (body === '24/7') {
      rules.push({ selector, ranges: [{ startMin: 0, endMin: 0, endsAt24: true }] });
      continue;
    }
    const ranges: TimeRange[] = [];
    for (const rawRange of body.split(',')) {
      const [startText, endText] = rawRange.split('-', 2);
      const startMin = parseMinutes(startText, false);
      const endsAt24 = endText.trim() === '24:00';
      const endMin = parseMinutes(endText, true);
      if (startMin === null || endMin === null) return null;
      if (startMin === endMin && !endsAt24) return null;
      ranges.push({ startMin, endMin, endsAt24 });
    }
    rules.push({ selector, ranges });
  }
  return rules.length > 0 ? rules : null;
}

function effectiveRanges(rules: ParsedRule[], utcDate: Date): TimeRange[] {
  let effective: TimeRange[] = [];
  for (const rule of rules) {
    if (selectorMatches(rule.selector, utcDate)) {
      effective = rule.ranges;
    }
  }
  return effective;
}

function toHelsinkiParts(instant: Date): { utcDate: Date; minuteOfDay: number } {
  const parts = helsinkiFormatter.formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number.parseInt(parts.find((p) => p.type === type)?.value ?? '0', 10);
  const year = read('year');
  const month = read('month');
  const day = read('day');
  const hour = read('hour') % 24;
  const minute = read('minute');
  return {
    utcDate: new Date(Date.UTC(year, month - 1, day)),
    minuteOfDay: hour * 60 + minute,
  };
}

export function isOpenAtInstant(
  openingHours: string | null | undefined,
  instant: Date | string,
): boolean | null {
  if (!openingHours || !openingHours.trim()) return null;
  const value = openingHours.trim();
  if (value === '24/7') return true;

  const rules = parseRules(value);
  if (!rules) return null;

  const dateObj = typeof instant === 'string' ? new Date(instant) : instant;
  if (Number.isNaN(dateObj.getTime())) return null;

  const { utcDate: today, minuteOfDay: now } = toHelsinkiParts(dateObj);
  const yesterday = addDays(
    today.getUTCFullYear(),
    today.getUTCMonth() + 1,
    today.getUTCDate(),
    -1,
  );

  for (const r of effectiveRanges(rules, yesterday)) {
    if (!r.endsAt24 && r.endMin < r.startMin && now < r.endMin) {
      return true;
    }
  }

  for (const r of effectiveRanges(rules, today)) {
    if (r.endsAt24) {
      if (now >= r.startMin) return true;
    } else if (r.endMin > r.startMin) {
      if (now >= r.startMin && now < r.endMin) return true;
    } else if (now >= r.startMin) {
      return true;
    }
  }

  return false;
}

export type OpenStatus = 'open' | 'closed' | 'unknown';
export type DisplayLocale = 'en' | 'fi' | 'sv';

export function getOpenStatus(
  openingHours: string | null | undefined,
  instant: Date,
): OpenStatus {
  const result = isOpenAtInstant(openingHours, instant);
  if (result === true) return 'open';
  if (result === false) return 'closed';
  return 'unknown';
}

const HOURS_TOKENS: Readonly<Record<DisplayLocale, Readonly<Record<string, string>>>> = {
  en: {
    Mo: 'Mon',
    Tu: 'Tue',
    We: 'Wed',
    Th: 'Thu',
    Fr: 'Fri',
    Sa: 'Sat',
    Su: 'Sun',
    PH: 'Public holidays',
    off: 'Closed',
    closed: 'Closed',
  },
  fi: {
    Mo: 'ma',
    Tu: 'ti',
    We: 'ke',
    Th: 'to',
    Fr: 'pe',
    Sa: 'la',
    Su: 'su',
    PH: 'pyhäpäivinä',
    off: 'suljettu',
    closed: 'suljettu',
  },
  sv: {
    Mo: 'mån',
    Tu: 'tis',
    We: 'ons',
    Th: 'tor',
    Fr: 'fre',
    Sa: 'lör',
    Su: 'sön',
    PH: 'helgdagar',
    off: 'stängt',
    closed: 'stängt',
  },
};

const OPEN_24_7_LABEL: Readonly<Record<DisplayLocale, string>> = {
  en: 'Open 24/7',
  fi: 'Avoinna 24/7',
  sv: 'Öppet 24/7',
};

const TOKEN_RE = /\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|off|closed)\b/g;

function splitRulesOutsideQuotes(value: string): string[] {
  const parts: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (ch === ';' && !inQuotes) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/**
 * Render-time formatter for canonical OSM opening_hours strings.
 * Keeps shared/data/pharmacies.json canonical while displaying clean,
 * localized weekday & status lines in EN, FI, and SV.
 * Quoted comments (e.g. "kesäisin") are preserved verbatim.
 */
export function formatOpeningHours(
  openingHours: string | null | undefined,
  locale: DisplayLocale,
): string[] {
  if (!openingHours) return [];
  const trimmed = openingHours.trim();
  if (!trimmed) return [];
  if (trimmed === '24/7') return [OPEN_24_7_LABEL[locale]];

  const tokenMap = HOURS_TOKENS[locale];
  const rules = splitRulesOutsideQuotes(trimmed);

  return rules.map((rule) => {
    if (rule === '24/7') return OPEN_24_7_LABEL[locale];
    // Split on double-quoted segments so odd indexes are quoted comments preserved verbatim.
    const segments = rule.split(/("[^"]*")/);
    return segments
      .map((segment, index) => {
        if (index % 2 === 1) return segment;
        return segment
          .replace(/,(?=\S)/g, ', ')
          .replace(TOKEN_RE, (match) => tokenMap[match] ?? match)
          .replace(/\s+/g, ' ');
      })
      .join('')
      .trim();
  });
}

export { DAY_CODES };
