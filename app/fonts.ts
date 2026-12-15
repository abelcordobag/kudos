import { DM_Sans, Michroma, Silkscreen } from 'next/font/google'

// Downloaded at build time and served by the app itself: no request to Google
// at runtime. Each font falls back to a system font (see globals.css).
export const dmSans = DM_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-dm-sans', display: 'swap' })
export const michroma = Michroma({ subsets: ['latin'], weight: '400', variable: '--font-michroma', display: 'swap' })
export const silkscreen = Silkscreen({ subsets: ['latin'], weight: '400', variable: '--font-silkscreen', display: 'swap' })
