import { useId } from 'react'
import {
  getAvatarDefinition,
  getStudentInitials,
  resolveStudentAvatar,
  type AvatarId,
} from '../../lib/studentAvatars'

interface ProfessionAvatarSvgProps {
  avatarId: AvatarId
  size: number
  title?: string
}

/**
 * Her meslek için 64x64 viewBox üzerinde temiz, iki-tonlu özel SVG illüstrasyonu.
 * Kart boyutu (40–56px) ve profil başlığı (88px) boyutlarında net görünür.
 */
export function ProfessionAvatarSvg({ avatarId, size, title }: ProfessionAvatarSvgProps) {
  const def = getAvatarDefinition(avatarId)
  const uid = useId().replace(/:/g, '')
  const gradId = `av-grad-${avatarId}-${uid}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title ?? def.label}
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={gradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={def.bgFrom} />
          <stop offset="100%" stopColor={def.bgTo} />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="32" fill={`url(#${gradId})`} />
      <circle cx="32" cy="32" r="26" fill="#FFFFFF" fillOpacity="0.32" />
      {renderArtwork(avatarId, def.accent, def.accentSoft)}
    </svg>
  )
}

function renderArtwork(id: AvatarId, accent: string, soft: string) {
  switch (id) {
    case 'doctor':
      // Stetoskop + tıbbi artı rozeti
      return (
        <g>
          <path
            d="M20 18v10a10 10 0 0 0 20 0V18"
            stroke={accent}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M17 18h5M38 18h5" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
          <path
            d="M30 38v4a7 7 0 0 0 14 0v-4"
            stroke={accent}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="44" cy="35" r="5" fill="#FFFFFF" stroke={accent} strokeWidth="2.8" />
          <circle cx="44" cy="35" r="1.8" fill={soft} />
          <rect x="27" y="13" width="6" height="14" rx="1.6" fill={soft} />
          <rect x="23" y="17" width="14" height="6" rx="1.6" fill={soft} />
        </g>
      )

    case 'dentist':
      // Parlak diş + ışıltı
      return (
        <g>
          <path
            d="M22 17c-4.5 0-7.5 3.6-7.5 8.5 0 4.2 1.6 7.4 2.7 11.3 1.2 4.4 2.4 10.2 5.4 10.2 2.4 0 3.3-3.5 4.8-7.4.9-2.2 2.2-3.1 4.6-3.1s3.7.9 4.6 3.1c1.5 3.9 2.4 7.4 4.8 7.4 3 0 4.2-5.8 5.4-10.2 1.1-3.9 2.7-7.1 2.7-11.3 0-4.9-3-8.5-7.5-8.5-3.2 0-5.4 1.6-10 1.6S25.2 17 22 17Z"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path d="M22 23c-1.8 1.5-2.2 4.2-1.8 6.5" stroke={soft} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M48 13l1.3 3.2L52.5 17.5l-3.2 1.3L48 22l-1.3-3.2-3.2-1.3 3.2-1.3L48 13Z" fill={accent} />
        </g>
      )

    case 'dietitian':
      // Taze elma + yaprak + ölçü çizgisi
      return (
        <g>
          <path
            d="M32 23c-3.5-3-10.5-2.2-13.2 2.6-3 5.4-1.5 14.2 2.5 19 2.2 2.7 5.2 4 8 2.8 1.6-.7 3.8-.7 5.4 0 2.8 1.2 5.8-.1 8-2.8 4-4.8 5.5-13.6 2.5-19C42.5 20.8 35.5 20 32 23Z"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path d="M32 22c0-4 1.8-7 5-8" stroke={accent} strokeWidth="2.8" strokeLinecap="round" />
          <path
            d="M33 17c3.5-4.5 9.5-4.2 11-1.5-2.2 3.2-7.2 4.2-11 1.5Z"
            fill={soft}
            stroke={accent}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M23 30c-1 3-.5 6.5 1.2 9" stroke={soft} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )

    case 'pharmacy':
      // Kapsül + eczane artısı
      return (
        <g>
          <g transform="rotate(-35 32 32)">
            <rect x="22" y="14" width="20" height="36" rx="10" fill="#FFFFFF" stroke={accent} strokeWidth="2.8" />
            <path d="M22 32h20v8a10 10 0 0 1-20 0v-8Z" fill={soft} stroke={accent} strokeWidth="2.8" />
          </g>
          <circle cx="46" cy="18" r="7" fill={accent} />
          <path d="M46 14.5v7M42.5 18h7" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )

    case 'veterinary':
      // Pati izi + küçük kalp
      return (
        <g>
          <ellipse cx="20" cy="26" rx="4.2" ry="5.5" transform="rotate(-18 20 26)" fill={accent} />
          <ellipse cx="28" cy="19" rx="4.2" ry="5.5" transform="rotate(-6 28 19)" fill={accent} />
          <ellipse cx="37" cy="19" rx="4.2" ry="5.5" transform="rotate(6 37 19)" fill={accent} />
          <ellipse cx="45" cy="26" rx="4.2" ry="5.5" transform="rotate(18 45 26)" fill={accent} />
          <path
            d="M32 28c-6.5 0-12 5.2-12 10.6 0 4.4 3.4 7.4 7.3 7.4 2 0 3.4-.8 4.7-.8s2.7.8 4.7.8c3.9 0 7.3-3 7.3-7.4 0-5.4-5.5-10.6-12-10.6Z"
            fill={accent}
          />
          <path
            d="M32 41.5s-4.5-2.8-4.5-5.4a2.6 2.6 0 0 1 4.5-1.7 2.6 2.6 0 0 1 4.5 1.7c0 2.6-4.5 5.4-4.5 5.4Z"
            fill="#FFFFFF"
          />
        </g>
      )

    case 'nursing':
      // Kalp + nabız çizgisi
      return (
        <g>
          <path
            d="M32 48S15 37.5 15 25.8C15 19.8 19.6 16 24.8 16c3.2 0 5.7 1.6 7.2 4 1.5-2.4 4-4 7.2-4C44.4 16 49 19.8 49 25.8 49 37.5 32 48 32 48Z"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M19 31h7l3-6 4 11 3-5h9"
            stroke={soft}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )

    case 'software':
      // Kod penceresi </>
      return (
        <g>
          <rect x="13" y="17" width="38" height="30" rx="5" fill="#FFFFFF" stroke={accent} strokeWidth="2.8" />
          <path d="M13 24h38" stroke={accent} strokeWidth="2.4" />
          <circle cx="18" cy="20.5" r="1.4" fill={soft} />
          <circle cx="22.5" cy="20.5" r="1.4" fill={soft} />
          <circle cx="27" cy="20.5" r="1.4" fill={soft} />
          <path d="M25 31l-5 4.5 5 4.5" stroke={accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M39 31l5 4.5-5 4.5" stroke={accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M34.5 29.5l-5 12" stroke={soft} strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )

    case 'mechanical':
      // Çift dişli çark
      return (
        <g>
          <circle cx="28" cy="34" r="11" fill="#FFFFFF" stroke={accent} strokeWidth="3" />
          <circle cx="28" cy="34" r="4.5" fill={soft} />
          <path
            d="M28 19v4M28 45v4M13 34h4M39 34h4M17.5 23.5l2.8 2.8M35.7 41.7l2.8 2.8M38.5 23.5l-2.8 2.8M20.3 41.7l-2.8 2.8"
            stroke={accent}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="44" cy="21" r="6" fill="#FFFFFF" stroke={soft} strokeWidth="2.6" />
          <circle cx="44" cy="21" r="2.2" fill={accent} />
        </g>
      )

    case 'automotive':
      // Stilize otomobil önden görünüm
      return (
        <g>
          <path
            d="M17 31l4-9.5A4 4 0 0 1 24.7 19h14.6a4 4 0 0 1 3.7 2.5L47 31"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <rect x="13" y="30" width="38" height="13" rx="4.5" fill={soft} stroke={accent} strokeWidth="2.8" />
          <rect x="16" y="42" width="7" height="6" rx="2" fill={accent} />
          <rect x="41" y="42" width="7" height="6" rx="2" fill={accent} />
          <circle cx="20" cy="36.5" r="2.6" fill="#FFFFFF" />
          <circle cx="44" cy="36.5" r="2.6" fill="#FFFFFF" />
          <rect x="26" y="34.8" width="12" height="3.4" rx="1.7" fill="#FFFFFF" />
        </g>
      )

    case 'electrical':
      // Şimşek + devre uçları
      return (
        <g>
          <path
            d="M35 13L19 35h12l-3 16 17-22H33l2-16Z"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="22" r="2.5" fill={soft} />
          <circle cx="49" cy="42" r="2.5" fill={soft} />
          <path d="M18.5 22H23M42 42h4.5" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )

    case 'industrial':
      // Yükselen süreç grafiği + çark/düğüm
      return (
        <g>
          <rect x="15" y="35" width="7" height="13" rx="2" fill={soft} stroke={accent} strokeWidth="2.2" />
          <rect x="26.5" y="28" width="7" height="20" rx="2" fill="#FFFFFF" stroke={accent} strokeWidth="2.2" />
          <rect x="38" y="21" width="7" height="27" rx="2" fill={accent} />
          <path d="M16 26l11-7 8 4 12-9" stroke={accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M42 14h5v5" stroke={accent} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )

    case 'civil':
      // Mühendis bareti
      return (
        <g>
          <path
            d="M15 37c0-10.5 7.6-18 17-18s17 7.5 17 18H15Z"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path d="M29 19v18M35 19v18" stroke={soft} strokeWidth="2.8" />
          <rect x="11" y="36" width="42" height="6" rx="3" fill={soft} stroke={accent} strokeWidth="2.6" />
          <rect x="28" y="16" width="8" height="5" rx="2" fill={accent} />
        </g>
      )

    case 'architecture':
      // Bina silüeti + gönye
      return (
        <g>
          <rect x="16" y="18" width="18" height="30" rx="2" fill="#FFFFFF" stroke={accent} strokeWidth="2.6" />
          <rect x="34" y="26" width="14" height="22" rx="2" fill={soft} stroke={accent} strokeWidth="2.6" />
          <path d="M21 24h3M27 24h3M21 30h3M27 30h3M21 36h3M27 36h3" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M39 32h4M39 38h4" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M13 48h38" stroke={accent} strokeWidth="2.8" strokeLinecap="round" />
        </g>
      )

    case 'aerospace':
      // Roket
      return (
        <g>
          <path
            d="M32 12c7 5 10 13 10 22l-4 5H26l-4-5c0-9 3-17 10-22Z"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="27" r="4" fill={soft} stroke={accent} strokeWidth="2.2" />
          <path d="M22 33l-6 6 6 2M42 33l6 6-6 2" fill={soft} stroke={accent} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M28 43l4 8 4-8" fill={soft} stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
        </g>
      )

    case 'pilot':
      // Uçak silüeti (pilotaj)
      return (
        <g>
          <path
            d="M32 13c2.2 0 3.6 2 3.6 4.5v9l14 8.5v4.2l-14-4.2v8.2l5.2 3.8v3.2L32 48l-8.8 2.2V47l5.2-3.8V35l-14 4.2V35l14-8.5v-9c0-2.5 1.4-4.5 3.6-4.5Z"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M32 18v12" stroke={soft} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )

    case 'maritime':
      // Denizci çapası
      return (
        <g>
          <circle cx="32" cy="18" r="4" fill="#FFFFFF" stroke={accent} strokeWidth="2.8" />
          <path d="M32 22v25M24 27h16" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <path
            d="M17 36c0 7.5 6.7 12 15 12s15-4.5 15-12"
            stroke={accent}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path d="M14 38l3-3 3 3M44 38l3-3 3 3" stroke={soft} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )

    case 'law':
      // Adalet terazisi
      return (
        <g>
          <path d="M32 15v32M22 47h20M17 22h30" stroke={accent} strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="32" cy="16" r="2.6" fill={soft} stroke={accent} strokeWidth="2" />
          <path d="M19 22l-5 12h10l-5-12Z" fill="#FFFFFF" stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M45 22l-5 12h10l-5-12Z" fill="#FFFFFF" stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M13 34a6 5 0 0 0 12 0H13ZM39 34a6 5 0 0 0 12 0H39Z" fill={soft} stroke={accent} strokeWidth="2.2" />
        </g>
      )

    case 'psychology':
      // Psi sembolü (Ψ) + zarif halka
      return (
        <g>
          <circle cx="32" cy="32" r="18" fill="#FFFFFF" stroke={accent} strokeWidth="2.6" />
          <path d="M32 19v26M27 45h10" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <path
            d="M22 23c0 7 4 11.5 10 11.5S42 30 42 23"
            stroke={soft}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </g>
      )

    case 'business':
      // Evrak çantası + yükseliş oku
      return (
        <g>
          <path d="M25 23v-4a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4" stroke={accent} strokeWidth="2.8" strokeLinecap="round" />
          <rect x="14" y="23" width="36" height="24" rx="4.5" fill="#FFFFFF" stroke={accent} strokeWidth="2.8" />
          <path d="M14 33h36" stroke={soft} strokeWidth="2.6" />
          <rect x="28" y="30" width="8" height="6" rx="1.8" fill={accent} />
        </g>
      )

    case 'international':
      // Dünya küresi
      return (
        <g>
          <circle cx="32" cy="32" r="17" fill="#FFFFFF" stroke={accent} strokeWidth="2.8" />
          <ellipse cx="32" cy="32" rx="8.5" ry="17" stroke={soft} strokeWidth="2.4" />
          <path d="M15.5 27h33M15.5 37h33M32 15v34" stroke={accent} strokeWidth="2.2" />
        </g>
      )

    case 'teaching':
      // Açık kitap + kalem
      return (
        <g>
          <path
            d="M32 22c-4.5-3-11-3.5-16-2v23c5-1.5 11.5-1 16 2 4.5-3 11-3.5 16-2V20c-5-1.5-11.5-1-16 2Z"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M32 22v23" stroke={accent} strokeWidth="2.4" />
          <path d="M21 27h6M21 33h6M37 27h6M37 33h6" stroke={soft} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )

    case 'science':
      // Atom yörüngeleri
      return (
        <g>
          <ellipse cx="32" cy="32" rx="19" ry="7.5" transform="rotate(30 32 32)" stroke={accent} strokeWidth="2.4" />
          <ellipse cx="32" cy="32" rx="19" ry="7.5" transform="rotate(-30 32 32)" stroke={accent} strokeWidth="2.4" />
          <ellipse cx="32" cy="32" rx="19" ry="7.5" transform="rotate(90 32 32)" stroke={soft} strokeWidth="2.4" />
          <circle cx="32" cy="32" r="4.5" fill={accent} />
          <circle cx="32" cy="32" r="1.8" fill="#FFFFFF" />
        </g>
      )

    case 'art':
      // Ressam paleti + boya noktaları
      return (
        <g>
          <path
            d="M32 15c-10 0-17 7.2-17 16.5S22 48 31 48c3.2 0 5.5-1.6 5.5-4 0-1.6-.9-2.8-.9-4.1 0-1.6 1.3-2.9 3-2.9h3.9c4.2 0 6.5-3 6.5-7C49 21.5 41.6 15 32 15Z"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="26" r="2.6" fill="#EF4444" />
          <circle cx="32" cy="22" r="2.6" fill="#F59E0B" />
          <circle cx="40" cy="26" r="2.6" fill="#3B82F6" />
          <circle cx="23" cy="35" r="2.6" fill="#10B981" />
          <circle cx="31" cy="40" r="2.6" fill={soft} />
        </g>
      )

    case 'student':
    default:
      // Mezuniyet kepi
      return (
        <g>
          <path
            d="M32 18L13 27l19 9 19-9-19-9Z"
            fill="#FFFFFF"
            stroke={accent}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d="M21 31.5V41c0 2.5 5 5 11 5s11-2.5 11-5v-9.5"
            fill={soft}
            stroke={accent}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M48 28.5v11" stroke={accent} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="48" cy="41" r="2.3" fill={accent} />
        </g>
      )
  }
}

export interface StudentAvatarProps {
  fullName: string
  photoUrl?: string | null
  targetProgram?: string | null
  size?: number
  borderWidth?: number
  className?: string
}

/**
 * Öğrenci profil görseli: yüklenmiş fotoğraf, katalog meslek avatarı,
 * hedef programdan otomatik çıkarılan avatar veya baş harfler.
 */
export default function StudentAvatar({
  fullName,
  photoUrl,
  targetProgram,
  size = 56,
  borderWidth = 1,
  className,
}: StudentAvatarProps) {
  const resolved = resolveStudentAvatar(photoUrl, targetProgram)
  const fontSize = Math.max(12, Math.round(size * 0.31))

  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: 'var(--measured-bg)',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize,
        color: 'var(--ink-soft)',
        border: `${borderWidth}px solid var(--border-soft)`,
        flexShrink: 0,
        position: 'relative',
      }}
      title={resolved.kind === 'avatar' ? resolved.avatar.label : fullName}
    >
      {resolved.kind === 'photo' ? (
        <img
          src={resolved.url}
          alt={fullName}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : resolved.kind === 'avatar' ? (
        <ProfessionAvatarSvg
          avatarId={resolved.avatar.id}
          size={size}
          title={`${fullName} — ${resolved.avatar.label}`}
        />
      ) : (
        getStudentInitials(fullName)
      )}
    </div>
  )
}
