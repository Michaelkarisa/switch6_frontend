/**
 * One list of positions for the whole app.
 *
 * Two different things use it, and they are NOT the same value for a player:
 *   • the CLUB position   – the player's own position in the club's squad (players table), set on the club page
 *   • the LINEUP position – where the broadcaster puts him on the pitch for one match (lineups table)
 * A club's SS can be fielded at LB for a match; neither value overrides the other.
 */

export type PosGroup = 'GK' | 'DEF' | 'MID' | 'FWD';

/** The positions a person can pick (club page, player edit, and the slots of every formation). */
export const POSITION_OPTIONS: { code: string; label: string; group: PosGroup }[] = [
  { code: 'GK',  label: 'Goalkeeper',         group: 'GK'  },
  { code: 'SW',  label: 'Sweeper',            group: 'DEF' },
  { code: 'LCB', label: 'Left Centre Back',   group: 'DEF' },
  { code: 'CB',  label: 'Centre Back',        group: 'DEF' },
  { code: 'RCB', label: 'Right Centre Back',  group: 'DEF' },
  { code: 'LB',  label: 'Left Back',          group: 'DEF' },
  { code: 'RB',  label: 'Right Back',         group: 'DEF' },
  { code: 'LWB', label: 'Left Wing-Back',     group: 'DEF' },
  { code: 'RWB', label: 'Right Wing-Back',    group: 'DEF' },
  { code: 'CDM', label: 'Central Def Mid',    group: 'MID' },
  { code: 'LCM', label: 'Left Central Mid',   group: 'MID' },
  { code: 'CM',  label: 'Central Mid',        group: 'MID' },
  { code: 'RCM', label: 'Right Central Mid',  group: 'MID' },
  { code: 'CAM', label: 'Central Att Mid',    group: 'MID' },
  { code: 'LM',  label: 'Left Mid',           group: 'MID' },
  { code: 'RM',  label: 'Right Mid',          group: 'MID' },
  { code: 'LW',  label: 'Left Winger',        group: 'FWD' },
  { code: 'RW',  label: 'Right Winger',       group: 'FWD' },
  { code: 'SS',  label: 'Second Striker',     group: 'FWD' },
  { code: 'CF',  label: 'Centre Forward',     group: 'FWD' },
  { code: 'ST',  label: 'Striker',            group: 'FWD' },
];

export const POS_GROUPS: PosGroup[] = ['GK', 'DEF', 'MID', 'FWD'];
export const POS_GROUP_LABELS: Record<PosGroup, string> = { GK: 'Goalkeeper', DEF: 'Defence', MID: 'Midfield', FWD: 'Forward' };
export const POS_GROUP_COLORS: Record<PosGroup, string> = { GK: 'var(--gold)', DEF: 'var(--blue)', MID: 'var(--green)', FWD: 'var(--red)' };

/** Every code we recognise (picker codes plus the looser aliases people and imports use) → its group. */
export const POSITION_GROUP: Record<string, PosGroup> = {
  GK: 'GK',
  // Defenders
  RB: 'DEF', LB: 'DEF', CB: 'DEF', RWB: 'DEF', LWB: 'DEF',
  DF: 'DEF', RCB: 'DEF', LCB: 'DEF', SW: 'DEF', WB: 'DEF',
  FB: 'DEF', DEF: 'DEF',
  // Midfielders
  DM: 'MID', CM: 'MID', RM: 'MID', LM: 'MID', CAM: 'MID',
  AM: 'MID', MF: 'MID', CDM: 'MID', RCM: 'MID', LCM: 'MID',
  MID: 'MID',
  // Forwards
  RW: 'FWD', LW: 'FWD', CF: 'FWD', ST: 'FWD', FW: 'FWD',
  LF: 'FWD', RF: 'FWD', SS: 'FWD', FWD: 'FWD', W: 'FWD',
  AT: 'FWD', F9: 'FWD',
};

/** Players saved before the picker existed carry a plain word instead of a code. */
const WORDS: Record<string, string> = {
  GOALKEEPER: 'GK', KEEPER: 'GK', GOALIE: 'GK',
  DEFENDER: 'DEF', DEFENCE: 'DEF', DEFENSE: 'DEF',
  MIDFIELDER: 'MID', MIDFIELD: 'MID',
  FORWARD: 'FWD', STRIKER: 'ST', ATTACKER: 'FWD', ATT: 'FWD',
};

/** Loose code → the nearest specific position a slot can actually be. */
const NEAREST: Record<string, string> = {
  DF: 'CB', DEF: 'CB', FB: 'RB', WB: 'RWB',
  DM: 'CDM', AM: 'CAM', MF: 'CM', MID: 'CM', MD: 'CM', FLD: 'CM',
  FW: 'ST', FWD: 'ST', ATT: 'ST', AT: 'ST', F9: 'CF', LF: 'LW', RF: 'RW', W: 'RW',
};

const SPECIFIC = new Set(POSITION_OPTIONS.map(p => p.code));

/** Any stored position → a specific code from the picker (empty string when there is nothing). */
export function normalisePosition(raw?: string | null): string {
  if (!raw) return '';
  const up = raw.toUpperCase().trim();
  const code = WORDS[up] ?? up;
  if (SPECIFIC.has(code)) return code;
  return NEAREST[code] ?? code;
}

export function positionGroup(raw?: string | null): PosGroup | null {
  if (!raw) return null;
  const up = raw.toUpperCase().trim();
  return POSITION_GROUP[WORDS[up] ?? up] ?? null;
}

export const positionLabel = (code?: string | null): string =>
  POSITION_OPTIONS.find(p => p.code === normalisePosition(code))?.label ?? (code ?? '');
