interface WitCraftLogoProps {
  size?: number;
  className?: string;
}

export function WitCraftLogo({ size = 34, className = '' }: WitCraftLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`.trim()}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="15" fill="#0F172A" />
      <rect x="1.5" y="1.5" width="61" height="61" rx="13.5" stroke="#1E293B" strokeWidth="1.5" />
      {/* Crown insight spark */}
      <circle cx="32" cy="14.5" r="4" fill="#F59E0B" />
      {/* Outer logic arch */}
      <path
        d="M16 44C16 31.85 23.16 23 32 23C40.84 23 48 31.85 48 44"
        stroke="#F8FAFC"
        strokeWidth="4.25"
        strokeLinecap="round"
      />
      {/* Inner cobalt & teal wit facets */}
      <path
        d="M23 44C23 35.9 27.03 30 32 30C36.97 30 41 35.9 41 44"
        stroke="#2563EB"
        strokeWidth="3.75"
        strokeLinecap="round"
      />
      <path
        d="M28 44L32 35.5L36 44"
        stroke="#2DD4BF"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Precision baseline */}
      <path d="M14 48.5H50" stroke="#94A3B8" strokeWidth="2.75" strokeLinecap="round" />
    </svg>
  );
}
