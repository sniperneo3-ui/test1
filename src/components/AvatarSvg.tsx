import { AVATAR_CATALOG, type AvatarLoadout } from '../engine/mockBackend';

interface AvatarSvgProps {
  loadout: AvatarLoadout;
  size?: number;
}

function getValue(id: string, fallback: string): string {
  return AVATAR_CATALOG.find((i) => i.id === id)?.value ?? fallback;
}

export function AvatarSvg({ loadout, size = 148 }: AvatarSvgProps) {
  const frameBg = getValue(loadout.frame, '#1d4ed8');
  const hairStyle = getValue(loadout.hairStyle, 'short');
  const hairColor = getValue(loadout.hairColor, '#1e293b');
  const eyeColor = getValue(loadout.eyeColor, '#451a03');
  const mouth = getValue(loadout.mouth, 'smile');
  const hat = getValue(loadout.hat, 'none');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className="shrink-0 rounded-2xl"
      role="img"
      aria-label="Avatar preview"
    >
      {/* Frame & Backdrop */}
      <rect x="0" y="0" width="120" height="120" rx="22" fill={frameBg} />
      <rect
        x="6"
        y="6"
        width="108"
        height="108"
        rx="17"
        fill="none"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="2"
      />
      <circle cx="60" cy="64" r="42" fill="rgba(255,255,255,0.12)" />

      {/* Shoulders */}
      <path d="M26 114 C28 92, 92 92, 94 114 Z" fill="#0f172a" fillOpacity="0.88" />
      <path d="M47 94 L60 107 L73 94" fill="#ffffff" fillOpacity="0.9" />

      {/* Neck */}
      <rect x="52" y="79" width="16" height="18" rx="6" fill="#eab696" />

      {/* Ears */}
      <circle cx="33" cy="62" r="6.5" fill="#eab696" />
      <circle cx="87" cy="62" r="6.5" fill="#eab696" />

      {/* Head */}
      <rect x="35" y="34" width="50" height="50" rx="22" fill="#f3c6a5" />

      {/* Hair Styles */}
      {hairStyle === 'short' && (
        <path
          d="M34 54 C33 31, 87 31, 86 54 C81 42, 39 42, 34 54 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 'wavy' && (
        <path
          d="M31 58 C29 29, 91 29, 89 58 C84 44, 72 48, 60 41 C48 48, 36 44, 31 58 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 'top' && (
        <path
          d="M33 54 C32 24, 52 17, 68 23 C81 28, 88 38, 87 54 C80 41, 41 41, 33 54 Z"
          fill={hairColor}
        />
      )}

      {/* Eyes */}
      <circle cx="49" cy="60" r="4.2" fill="#ffffff" />
      <circle cx="71" cy="60" r="4.2" fill="#ffffff" />
      <circle cx="49" cy="60" r="2.5" fill={eyeColor} />
      <circle cx="71" cy="60" r="2.5" fill={eyeColor} />
      <circle cx="49.8" cy="59.2" r="0.9" fill="#ffffff" />
      <circle cx="71.8" cy="59.2" r="0.9" fill="#ffffff" />

      {/* Eyebrows */}
      <path d="M43 52 Q49 49 55 52" stroke={hairColor} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M65 52 Q71 49 77 52" stroke={hairColor} strokeWidth="2.4" fill="none" strokeLinecap="round" />

      {/* Mouth */}
      {mouth === 'smile' && (
        <path d="M51 72 Q60 80 69 72" stroke="#7c2d12" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      )}
      {mouth === 'calm' && (
        <line x1="53" y1="74" x2="67" y2="74" stroke="#7c2d12" strokeWidth="2.4" strokeLinecap="round" />
      )}
      {mouth === 'excited' && (
        <path d="M50 70 Q60 84 70 70 Z" fill="#991b1b" />
      )}

      {/* Hat Layer */}
      {hat === 'cap' && (
        <g>
          <path d="M33 44 C34 25, 86 25, 87 44 Z" fill="#0f172a" />
          <path d="M31 44 L94 46 C91 50, 34 50, 31 44 Z" fill="#f59e0b" />
        </g>
      )}
      {hat === 'turban' && (
        <g>
          <ellipse cx="60" cy="34" rx="28" ry="15" fill="#e2e8f0" />
          <path d="M35 37 Q60 22 85 37" stroke="#1d4ed8" strokeWidth="4" fill="none" />
          <circle cx="60" cy="29" r="4" fill="#f59e0b" />
        </g>
      )}
      {hat === 'crown' && (
        <g>
          <path
            d="M36 39 L34 20 L48 30 L60 14 L72 30 L86 20 L84 39 Z"
            fill="#f59e0b"
            stroke="#b45309"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="28" r="2.6" fill="#dc2626" />
        </g>
      )}
    </svg>
  );
}
