import { APP_NAME } from '@/brand'
import styles from '@/styles/global.css?inline'
import { Outlet, Scripts, ScrollRestoration } from 'react-router'
import { Providers } from './providers'

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />

        <title>{APP_NAME}</title>
        <meta name="description" content="app for learning piano" />

        {/* Open Graph */}
        <meta property="og:title" content={APP_NAME} />
        <meta property="og:site_name" content={APP_NAME} />
        <meta property="og:description" content="app for learning piano" />
        <meta property="og:image" content="/images/mode_falling_notes_screenshot.png" />
        <meta property="og:image:alt" content="Falling notes visualization of a song" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content="/images/mode_falling_notes_screenshot.png" />
        <meta name="twitter:image:alt" content="Falling notes visualization of a song" />

        {/* Favicons */}
        <link rel="icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/favicon.ico" />

        {/* Manually inserted styles */}
        <style dangerouslySetInnerHTML={{ __html: styles }} />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export default function App() {
  return (
    <Providers>
      <Outlet />
    </Providers>
  )
}
