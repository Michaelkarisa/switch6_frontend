import type { BannerKind } from '@/lib/api';

/** Donation banner helpers: validation (mirrors the server) and the canvas drawing of the card itself. */

export const BANNER_W = 800;           // passport-size landscape card, 4:3 (wider than tall)
export const BANNER_H = 600;

export const BANNER_KINDS: { id: BannerKind; label: string; short: string; numberLabel: string; placeholder: string; help: string }[] = [
  { id: 'till',       label: 'Till number',   short: 'Buy Goods',  numberLabel: 'Till number',        placeholder: '123456',       help: 'Donors use Lipa na M-Pesa → Buy Goods.' },
  { id: 'paybill',    label: 'Paybill',       short: 'Paybill',    numberLabel: 'Business number',    placeholder: '247247',       help: 'Donors use Lipa na M-Pesa → Paybill, with your account number.' },
  { id: 'send_money', label: 'Phone number',  short: 'Send Money', numberLabel: 'Phone number',       placeholder: '0712 345 678', help: 'Donors use Send Money to this number.' },
];

export const bannerKindLabel = (k?: BannerKind | null) => BANNER_KINDS.find(x => x.id === k)?.short ?? 'M-Pesa';

/** "0712 345 678" for a phone number, plain digits for a till or paybill. */
export function displayBannerNumber(kind: BannerKind, number: string): string {
  const d = number.replace(/\D/g, '');
  return kind === 'send_money' && d.length === 10 ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : d;
}

export type BannerCheck =
  | { ok: true;  number: string; account: string | null }
  | { ok: false; field: 'number' | 'account'; message: string };

/** Same rules as the server (BannerDetails::normalise). Stray characters are rejected, never silently dropped. */
export function checkBannerDetails(kind: BannerKind, rawNumber: string, rawAccount: string): BannerCheck {
  if (/[^\d\s\-+]/.test(rawNumber)) return { ok: false, field: 'number', message: 'Use digits only (spaces and dashes are fine).' };
  const digits = rawNumber.replace(/\D/g, '');

  if (kind === 'send_money') {
    if (!/^(254[17]\d{8}|0[17]\d{8})$/.test(digits)) return { ok: false, field: 'number', message: 'Enter a valid Safaricom number, like 0712 345 678.' };
    return { ok: true, number: digits.startsWith('254') ? `0${digits.slice(3)}` : digits, account: null };
  }

  if (!/^\d{5,7}$/.test(digits)) {
    return { ok: false, field: 'number', message: `${kind === 'till' ? 'A till' : 'A paybill'} number is 5 to 7 digits.` };
  }
  if (kind === 'paybill') {
    const account = rawAccount.trim();
    if (!/^[A-Za-z0-9 _.#-]{1,20}$/.test(account)) {
      return { ok: false, field: 'account', message: 'Enter the account number donors should use (up to 20 letters or digits).' };
    }
    return { ok: true, number: digits, account };
  }
  return { ok: true, number: digits, account: null };
}

export interface BannerCardData {
  title:       string;
  kind:        BannerKind;
  number:      string;        // already normalised
  account:     string | null;
  accountName: string;
  tagline:     string;
}

const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(test).width > maxWidth) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

/** Shrinks the font until the text fits, so a 7-digit number or a long account never overflows the card. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: string, start: number, maxWidth: number): number {
  let size = start;
  ctx.font = `${weight} ${size}px ${FONT}`;
  while (size > 18 && ctx.measureText(text).width > maxWidth) { size -= 2; ctx.font = `${weight} ${size}px ${FONT}`; }
  return size;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Draws the banner. The same function paints the live preview and the PNG that is uploaded, so what the broadcaster
 * sees is exactly what their audience will see. Transparent outside the rounded corners.
 */
export function drawBannerCard(ctx: CanvasRenderingContext2D, d: BannerCardData, W = BANNER_W, H = BANNER_H): void {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  roundRect(ctx, 0, 0, W, H, 32);
  ctx.clip();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Header band: "PAY WITH M-PESA · TILL"
  const HEADER = 96;
  const g = ctx.createLinearGradient(0, 0, 0, HEADER);
  g.addColorStop(0, '#12a150'); g.addColorStop(1, '#0a7a38');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, HEADER);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 40px ${FONT}`;
  const kindShort = (BANNER_KINDS.find(k => k.id === d.kind)?.short ?? '').toUpperCase();
  ctx.fillText(`PAY WITH M-PESA · ${kindShort}`, W / 2, 62);

  // Title (up to two short lines)
  ctx.fillStyle = '#111827';
  ctx.font = `800 36px ${FONT}`;
  const titleLines = wrapLines(ctx, d.title || 'Support us', W - 80, 2);
  let y = 148 - (titleLines.length - 1) * 2;
  for (const l of titleLines) { ctx.fillText(l, W / 2, y); y += 42; }

  // Number block
  const paybill = d.kind === 'paybill';
  const blockTop = 184;
  const blockH = paybill ? 214 : 150;
  ctx.fillStyle = '#ecfdf3';
  roundRect(ctx, 36, blockTop, W - 72, blockH, 24);
  ctx.fill();
  ctx.strokeStyle = '#b7ebc9';
  ctx.lineWidth = 3;
  ctx.stroke();

  const numLabel = d.kind === 'till' ? 'TILL NUMBER' : paybill ? 'BUSINESS NUMBER' : 'SEND MONEY TO';
  ctx.fillStyle = '#4b5563';
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(numLabel, W / 2, blockTop + 36);

  const shownNumber = displayBannerNumber(d.kind, d.number);
  ctx.fillStyle = '#065f2c';
  const numSize = fitFont(ctx, shownNumber, '800', paybill ? 74 : 88, W - 120);
  ctx.fillText(shownNumber, W / 2, blockTop + 36 + 18 + numSize * 0.82);

  if (paybill && d.account) {
    ctx.fillStyle = '#4b5563';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('ACCOUNT NUMBER', W / 2, blockTop + 144);
    ctx.fillStyle = '#065f2c';
    const aSize = fitFont(ctx, d.account, '800', 50, W - 120);
    ctx.fillText(d.account, W / 2, blockTop + 144 + 14 + aSize * 0.82);
  }

  // Name donors will see on their M-Pesa confirmation
  const nameTop = blockTop + blockH + 40;
  ctx.fillStyle = '#6b7280';
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText('NAME SHOWN ON M-PESA', W / 2, nameTop);
  ctx.fillStyle = '#111827';
  const nSize = fitFont(ctx, d.accountName.toUpperCase(), '800', 36, W - 80);
  ctx.fillText(d.accountName.toUpperCase(), W / 2, nameTop + 10 + nSize);

  // Tagline (single line, pinned to the bottom)
  if (d.tagline.trim()) {
    ctx.fillStyle = '#374151';
    ctx.font = `italic 500 24px ${FONT}`;
    const lines = wrapLines(ctx, d.tagline, W - 90, 1);
    for (const l of lines) ctx.fillText(l, W / 2, H - 30);
  }

  // Edge
  ctx.restore();
  ctx.strokeStyle = '#0a7a38';
  ctx.lineWidth = 6;
  roundRect(ctx, 3, 3, W - 6, H - 6, 30);
  ctx.stroke();
}

/** Renders the card to a PNG at full size, ready to upload. */
export function bannerToBlob(d: BannerCardData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = BANNER_W;
  canvas.height = BANNER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Your browser could not draw the banner.'));
  drawBannerCard(ctx, d);

  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not create the banner image.'))), 'image/png');
  });
}
