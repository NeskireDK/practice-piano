import type { LucideProps } from '@/icons'

export default function Logo({ width = 32, height = 32, className, style }: LucideProps) {
  return (
    <svg width={width} height={height} className={className} style={style} viewBox="0 0 32 32">
      <path
        fillRule="evenodd"
        d="M4 3h24a3 3 0 0 1 3 3v20a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm0 2a1 1 0 0 0-1 1v20a1 1 0 0 0 1 1h5.2V18H7.5V5H4Zm7.2 22h9.6v-9h-1.7V5h-6.2v13h-1.7v9Zm11.6 0H28a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3.5v13h-1.7v9Z"
        fill="white"
      />
    </svg>
  )
}
