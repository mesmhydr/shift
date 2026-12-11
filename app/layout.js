import './globals.css';
import localFont from 'next/font/local';

const sfProDisplay = localFont({
  src: [
    { path: './fonts/SF-Pro-Display-Regular.otf', weight: '400', style: 'normal' },
    { path: './fonts/SF-Pro-Display-Medium.otf', weight: '500', style: 'normal' },
    { path: './fonts/SF-Pro-Display-Semibold.otf', weight: '600', style: 'normal' },
    { path: './fonts/SF-Pro-Display-Bold.otf', weight: '700', style: 'normal' },
  ],
  variable: '--font-sf-display',
  display: 'swap',
});

const sfProText = localFont({
  src: [
    { path: './fonts/SF-Pro-Text-Regular.otf', weight: '400', style: 'normal' },
    { path: './fonts/SF-Pro-Text-Medium.otf', weight: '500', style: 'normal' },
    { path: './fonts/SF-Pro-Text-Semibold.otf', weight: '600', style: 'normal' },
    { path: './fonts/SF-Pro-Text-Bold.otf', weight: '700', style: 'normal' },
  ],
  variable: '--font-sf-text',
  display: 'swap',
});

const sfProRounded = localFont({
  src: [
    { path: './fonts/SF-Pro-Rounded-Regular.otf', weight: '400', style: 'normal' },
    { path: './fonts/SF-Pro-Rounded-Medium.otf', weight: '500', style: 'normal' },
    { path: './fonts/SF-Pro-Rounded-Semibold.otf', weight: '600', style: 'normal' },
    { path: './fonts/SF-Pro-Rounded-Bold.otf', weight: '700', style: 'normal' },
  ],
  variable: '--font-sf-rounded',
  display: 'swap',
});

export const metadata = {
  title: 'United Lobby Hub (LHR)',
  description: 'Operations management for United Airlines Lobby Hub (LHR)',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'United Lobby Hub (LHR)',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export const viewport = {
  themeColor: '#F5F5F7',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${sfProDisplay.variable} ${sfProText.variable} ${sfProRounded.variable}`}
    >
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="preload" href="/splash.png" as="image" />
        <link rel="apple-touch-startup-image" href="/splash.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="United Lobby Hub (LHR)" />
        <meta name="theme-color" content="#0103C4" />
      </head>
      <body className="antialiased" style={{ background: '#F5F5F7' }}>
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `if ('serviceWorker' in navigator) { window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(()=>{}); }); }`,
          }}
        />
      </body>
    </html>
  );
}
