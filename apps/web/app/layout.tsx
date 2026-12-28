import type { Metadata, Viewport } from 'next';
import './globals.css';
import '../src/styles/stitch-tokens.css';
import { GameStateProvider } from '../src/state/game-state';

export const metadata: Metadata = {
  title: 'Trivia Duel',
  description: 'A turn-based trivia duel.'
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0a1c42'
};

const beforeHydration = `(()=>{try{const l=localStorage.getItem('trivia-duel-locale');const t=localStorage.getItem('trivia-duel-theme');const r=document.documentElement;r.lang=l==='fa'?'fa-IR':'en';r.dir=l==='fa'?'rtl':'ltr';const d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);r.classList.toggle('dark',d)}catch{}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500;600;700&family=Vazirmatn:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: beforeHydration }} />
      </head>
      <body><GameStateProvider>{children}</GameStateProvider></body>
    </html>
  );
}
