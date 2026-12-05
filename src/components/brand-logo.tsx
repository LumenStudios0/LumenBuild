// The Lumen Build mark. Used in the sidebar, the builder header and the sign-in card.
export function BrandLogo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/lumenbuild-512.png" alt="" width={size} height={size} className={className} aria-hidden="true" />
  )
}
