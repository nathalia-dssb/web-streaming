import type { Metadata, Viewport } from 'next';
import { Poppins } from 'next/font/google';
import './globals.css';

const poppins = Poppins({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-poppins', display: 'swap' });

export const metadata: Metadata = {
  title: 'Watch Party',
  description: 'Un navegador compartido, para dos.',
  applicationName: 'Watch Party',
  appleWebApp: { capable: true, title: 'Watch Party', statusBarStyle: 'black' },
  icons: { icon: 'data:,', apple: '/icon-192.png' },
};

export const viewport: Viewport = {
  themeColor: '#0c0c0e',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-visual',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={poppins.variable}>
      <body>{children}</body>
    </html>
  );
}
