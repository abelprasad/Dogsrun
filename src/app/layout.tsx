import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ToastProvider } from "@/components/toaster";
import "./globals.css";
import { SITE_URL } from '@/lib/constants'

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// Emits <meta name="color-scheme" content="only light">: browsers must not auto-darken the cream pages.
export const viewport: Viewport = { colorScheme: "only light" };

export const metadata: Metadata = {
  title: 'DOGSRUN',
  description: 'The fastest way for animal shelters to find specialized rescues for their most urgent dogs.',
  icons: { icon: '/favicon.svg' },
  openGraph: {
    title: 'DOGSRUN — Every dog deserves a run to safety.',
    description: 'Real-time matching between shelters and rescue organizations. Instant alerts, seamless communication.',
    url: SITE_URL,
    siteName: 'DOGSRUN',
    images: [{ url: `${SITE_URL}/dogsrun_og_image.png`, width: 1200, height: 630 }],
    type: 'website',
  },
  twitter: { card: 'summary_large_image', title: 'DOGSRUN', description: 'Real-time dog matching between shelters and rescues.' }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-white">
        <div aria-hidden className="grain-veil" />
        <ToastProvider>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
