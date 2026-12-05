import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Lumen Build',
  description: 'AI website builder for Minecraft server owners, by Lumen Studios.',
  icons: {
    icon: [{ url: '/icon.png', sizes: '32x32', type: 'image/png' }, { url: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
    apple: '/apple-icon.png',
  },
  openGraph: { images: ['/icon-512.png'] },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  )
}
