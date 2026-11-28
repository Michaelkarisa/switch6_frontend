import type { EditField } from '@/components/club-modals';

const isYear = (v: string) => (/^\d{4}$/.test(v) ? undefined : 'Enter a 4-digit year, for example 1968.');

/** Every detail of a club, in one list: the club's own page, Clubs & Leagues and the admin lists all edit with these. */
export const CLUB_FIELDS: EditField[] = [
  { key: 'name', label: 'Club name', required: true, maxLength: 100 },
  { key: 'display_name', label: 'Short name', hint: 'up to 10 characters', required: true, maxLength: 10 },
  { key: 'city', label: 'City' },
  { key: 'stadium', label: 'Stadium' },
  { key: 'founded_year', label: 'Founded', inputMode: 'numeric', maxLength: 4, placeholder: 'YYYY', validate: isYear },
  { key: 'jersey_color', label: 'Player shirt colour', type: 'color', hint: 'outfield players' },
  { key: 'gk_jersey_color', label: 'Goalkeeper shirt colour', type: 'color', hint: 'shown on the lineup' },
  { key: 'logo', label: 'Club logo', type: 'image', current: 'logo_url' },
];

export const COLOR_KEYS = ['jersey_color', 'gk_jersey_color'];

/** Shirt colours are integers (0xRRGGBB) in the API and "#rrggbb" in the colour picker. */
export const colorToHex = (n?: number | null): string =>
  typeof n === 'number' ? `#${(n & 0xffffff).toString(16).padStart(6, '0')}` : '';
export const hexToColor = (hex: string): number | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  return m ? parseInt(m[1], 16) : null;
};

/** What the edit form starts from: the club with its colours as hex strings. */
export const clubInitial = <T extends Record<string, any>>(club: T): Record<string, any> => ({
  ...club,
  jersey_color: colorToHex(club.jersey_color),
  gk_jersey_color: colorToHex(club.gk_jersey_color),
});

/** Form values → API body: empty optional fields become null, numbers become numbers, colours become integers. */
export const cleanClubValues = (values: Record<string, string>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => {
    const t = v.trim();
    if (t === '') return [k, null];
    if (COLOR_KEYS.includes(k)) return [k, hexToColor(t)];
    return [k, k === 'founded_year' ? Number(t) : t];
  }));
