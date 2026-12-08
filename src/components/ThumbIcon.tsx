export function ThumbIcon({ down = false, size = 20 }: { down?: boolean; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g transform={down ? "rotate(180 12 12)" : undefined}>
        <path d="M7 10v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3Z" />
        <path d="M7 19h9.2a2 2 0 0 0 1.94-1.51l1.5-6A2 2 0 0 0 17.7 9H14l.55-3.3A2.3 2.3 0 0 0 12.28 3L7 10v9Z" />
      </g>
    </svg>
  );
}
