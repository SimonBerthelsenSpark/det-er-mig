/** Original illustration: to mennesker, der kommunikerer via deres telefoner. */
export function TwoPeopleIllustration({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 380" className={className} role="img" aria-label="To personer, der skriver sammen på hver deres telefon">
      <ellipse cx="240" cy="345" rx="210" ry="18" fill="#F3EDE3" />
      {/* Baggrundscirkler */}
      <circle cx="130" cy="170" r="110" fill="#D7EFEC" />
      <circle cx="355" cy="185" r="100" fill="#DDF0E4" />

      {/* Person venstre – Inge */}
      <g>
        <path d="M60 345c4-70 34-110 80-110s76 40 80 110z" fill="#14284B" />
        <path d="M118 238h44l-6 26h-32z" fill="#F2C9A9" />
        <circle cx="140" cy="190" r="40" fill="#F2C9A9" />
        <path d="M100 192c-4-34 18-56 42-56 26 0 44 18 40 50-6-14-18-24-34-26-14 10-32 16-48 32z" fill="#C9CED8" />
        <circle cx="127" cy="196" r="3.4" fill="#14284B" />
        <circle cx="153" cy="196" r="3.4" fill="#14284B" />
        <path d="M130 211c6 5 14 5 20 0" stroke="#14284B" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="118" cy="206" r="5" fill="#F0A98F" opacity=".5" />
        <circle cx="162" cy="206" r="5" fill="#F0A98F" opacity=".5" />
        {/* arm + telefon */}
        <path d="M150 300c20-6 40-22 52-44" stroke="#14284B" strokeWidth="26" strokeLinecap="round" fill="none" />
        <rect x="190" y="218" width="34" height="58" rx="7" fill="#FBF8F3" stroke="#14284B" strokeWidth="4" />
        <circle cx="207" cy="262" r="8" fill="#F2C9A9" />
      </g>

      {/* Person højre – Peter */}
      <g>
        <path d="M262 345c4-66 32-104 76-104s72 38 76 104z" fill="#137F7B" />
        <path d="M318 244h40l-6 24h-28z" fill="#C98E68" />
        <circle cx="338" cy="198" r="38" fill="#C98E68" />
        <path d="M300 190c2-28 18-44 40-44 22 0 38 14 38 40-10-10-24-16-40-16-14 0-28 6-38 20z" fill="#3B2A22" />
        <circle cx="326" cy="204" r="3.4" fill="#14284B" />
        <circle cx="350" cy="204" r="3.4" fill="#14284B" />
        <path d="M328 218c6 5 14 5 20 0" stroke="#14284B" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M330 306c-20-6-36-22-46-42" stroke="#137F7B" strokeWidth="26" strokeLinecap="round" fill="none" />
        <rect x="258" y="226" width="34" height="58" rx="7" fill="#FBF8F3" stroke="#14284B" strokeWidth="4" />
        <circle cx="275" cy="270" r="8" fill="#C98E68" />
      </g>

      {/* Talebobler */}
      <g>
        <rect x="40" y="40" width="150" height="58" rx="18" fill="#fff" />
        <path d="M110 98l-6 16 22-16z" fill="#fff" />
        <text x="115" y="76" textAnchor="middle" fontSize="19" fontWeight="700" fill="#14284B" fontFamily="system-ui, sans-serif">
          Er det dig?
        </text>
      </g>
      <g>
        <rect x="290" y="54" width="160" height="58" rx="18" fill="#fff" />
        <path d="M370 112l6 16-22-16z" fill="#fff" />
        <circle cx="318" cy="83" r="14" fill="#2A7D52" />
        <path d="M311 83.5l5 5 9-9.5" stroke="#fff" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <text x="388" y="90" textAnchor="middle" fontSize="19" fontWeight="700" fill="#14284B" fontFamily="system-ui, sans-serif">
          Det er mig
        </text>
      </g>
      {/* forbindelse */}
      <path d="M226 236c12-14 22-14 32-2" stroke="#2A7D52" strokeWidth="3.5" strokeDasharray="2 8" strokeLinecap="round" fill="none" />
    </svg>
  );
}
