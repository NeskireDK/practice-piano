import { APP_NAME, LICENSE_URL, SOURCE_URL, THIRD_PARTY_LICENSES_PATH, UPSTREAM_URL } from '@/brand'
import React, { PropsWithChildren } from 'react'
import Sizer from './Sizer'

function MaxWidthWrapper(props: PropsWithChildren<{ as?: any; className?: string }>) {
  const className = (props.className ?? '') + ' max-w-(--breakpoint-lg) mx-auto px-8'
  const Component = props.as ?? 'div'
  return <Component className={className}>{props.children}</Component>
}

function FooterLink(props: PropsWithChildren<{ href: string }>) {
  return (
    <a href={props.href} className="underline underline-offset-2 hover:text-gray-950">
      {props.children}
    </a>
  )
}

export function MarketingFooter() {
  return (
    <footer
      className="bg-foreground/[0.02] dark:bg-foreground/[0.01] w-full border-t border-gray-200 dark:border-gray-800"
      aria-labelledby="footer-heading"
    >
      <h2 id="footer-heading" className="sr-only">
        Footer
      </h2>
      <MaxWidthWrapper className="mx-auto w-full py-4">
        <div className="text-muted-foreground text-center text-xs sm:text-left">
          {APP_NAME} is a modified version of <FooterLink href={UPSTREAM_URL}>Sightread</FooterLink>
          , © 2025 Sightread Studio, LLC. Free software under the{' '}
          <FooterLink href={LICENSE_URL}>GPL-3.0</FooterLink>, without warranty.{' '}
          <FooterLink href={SOURCE_URL}>Source code</FooterLink> ·{' '}
          <FooterLink href={THIRD_PARTY_LICENSES_PATH}>Third-party licenses</FooterLink>
        </div>
      </MaxWidthWrapper>
    </footer>
  )
}
