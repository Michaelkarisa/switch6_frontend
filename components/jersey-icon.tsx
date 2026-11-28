import React from 'react';

export type CardType = 'None' | 'Yellow' | 'Red';
export interface KitColors { shirt: string; number: string; }

export const AppColors = {
  ink: '#1A1A1A',        // goalkeeper shirt
  yellowCard: '#FFD700',
  home: '#0055A4',       // fallback when a club has no jersey colour
  awayFill: '#FF8C00',
  textPrimary: '#111111',
  redCard: '#E63946',
};

/** jersey_color is an integer in the DB (0xRRGGBB, alpha ignored) → CSS hex. */
export const intToHex = (n?: number | string | null): string | undefined => {
  if (typeof n === 'string') return /^#[0-9a-f]{6}$/i.test(n) ? n : intToHex(Number(n));
  return typeof n === 'number' && Number.isFinite(n) ? `#${(n & 0xffffff).toString(16).padStart(6, '0')}` : undefined;
};

/** Pick black or white for the number so it stays readable on any club colour. */
const readableOn = (hex: string): string => {
  const v = parseInt(hex.slice(1), 16);
  const r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? AppColors.textPrimary : '#FFFFFF';
};

/**
 * Kit for a player: the club's outfield shirt, or its goalkeeper shirt (the club's own GK colour, else dark with a yellow number).
 * Colours are the club's integers; `side` only matters as a fallback when a club has set none.
 */
export const getKitColors = (
  clubColor: number | string | null | undefined,
  goalkeeper: boolean,
  side: 'Home' | 'Away' = 'Home',
  gkColor?: number | string | null,
): KitColors => {
  if (goalkeeper) {
    const gk = intToHex(gkColor);
    return gk ? { shirt: gk, number: readableOn(gk) } : { shirt: AppColors.ink, number: AppColors.yellowCard };
  }
  const shirt = intToHex(clubColor) ?? (side === 'Home' ? AppColors.home : AppColors.awayFill);
  return { shirt, number: readableOn(shirt) };
};

export interface JerseyIconProps {
  kit: KitColors;
  number?: number;
  size?: number;
  card?: CardType;
  captain?: boolean;
  className?: string;
}

export const JerseyIcon: React.FC<JerseyIconProps> = ({ kit, number, size = 52, card = 'None', captain = false, className }) => {
  const height = size * (44 / 48);
  return (
    <div className={className} style={{ position: 'relative', width: size, height, flexShrink: 0 }}>
      <svg
        width="100%" height="100%" viewBox="0 0 48 44" aria-hidden="true"
        style={{ filter: 'drop-shadow(0px 2px 2px rgba(0,0,0,0.54))', overflow: 'visible' }}
      >
        <path
          d="M 14 2 L 4 8 L 1 18 L 9 21 L 11 19 L 11 42 L 37 42 L 37 19 L 39 21 L 47 18 L 44 8 L 34 2 Q 30 8 24 8 Q 18 8 14 2 Z"
          fill={kit.shirt} stroke="#FFFFFF" strokeWidth="2.2" strokeLinejoin="round"
        />
      </svg>

      {number !== undefined && (
        <div style={{ position: 'absolute', top: '18%', left: 0, right: 0, textAlign: 'center', fontSize: size * 0.42, color: kit.number, fontWeight: 800, lineHeight: 1 }}>
          {number}
        </div>
      )}

      {card !== 'None' && (
        <div style={{
          position: 'absolute', right: -size * 0.04, top: -size * 0.04, width: size * 0.2, height: size * 0.28,
          backgroundColor: card === 'Red' ? AppColors.redCard : AppColors.yellowCard,
          borderRadius: 2, border: `1px solid ${AppColors.textPrimary}`,
        }} />
      )}

      {captain && (
        <div style={{
          position: 'absolute', left: -size * 0.04, bottom: height * 0.06, width: size * 0.26, height: size * 0.26,
          backgroundColor: '#FFFFFF', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: size * 0.17, fontWeight: 900, color: AppColors.textPrimary,
        }}>C</div>
      )}
    </div>
  );
};
