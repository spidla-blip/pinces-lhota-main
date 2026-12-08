export function Mark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="41" y="35" width="10" height="24" rx="4" fill="#7B5433" transform="rotate(-45 46 47)" />
      <circle cx="26" cy="26" r="20" fill="#2E5E3B" />
      <circle cx="53" cy="11" r="5" fill="#7B5433" />
    </svg>
  );
}
