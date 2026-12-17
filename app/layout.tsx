import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider } from '@/lib/ThemeContext';
import { Toaster } from '@/components/toaster';
import { AppFrame } from '@/components/ui';
import { CookieConsent } from '@/components/cookie-consent';
import { LegalUpdateNotice } from '@/components/legal-update-notice';

export const metadata: Metadata = {
  title: 'DimbaCast',
  description: 'Live multi-camera streaming, match records and audience numbers for grassroots football clubs. Be seen, prove your audience to sponsors, and review every match.',
  keywords: ['sports broadcasting', 'match management', 'live streaming', 'football', 'advertisement','clubs'],
  authors: [{ name: 'DimbaCast' }],
  robots: 'noindex, nofollow', // internal platform — not for public indexing
  openGraph: {
    title: 'DimbaCast',
    description: 'Stream your club’s matches live with three phones, then show sponsors the audience you’ve built.',
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',   // draw under the notch / home bar; pages keep clear of them with safe-area insets
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)',  color: '#0f1117' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      {/*
        body: NO overflow-hidden here — auth pages (login/register) need to scroll.
        Each page/shell that needs overflow-hidden (dashboard etc) applies it to its
        own container, not to body.
      */}
      <body className="antialiased" style={{ margin: 0, padding: 0 }}>
        <ThemeProvider>
          <AppFrame>{children}</AppFrame>
          {/* One toaster for the whole app: optimistic updates report failures from any page. */}
          <Toaster />
          <LegalUpdateNotice />
          <CookieConsent />
        </ThemeProvider>
      </body>
    </html>
  );
}
