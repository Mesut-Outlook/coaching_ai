import { foldTr } from './turkishSearch'

export type AvatarCategory =
  | 'saglik'
  | 'muhendislik'
  | 'havacilik'
  | 'hukuk_sosyal'
  | 'egitim_sanat'

export type AvatarId =
  | 'doctor'
  | 'dentist'
  | 'dietitian'
  | 'pharmacy'
  | 'veterinary'
  | 'nursing'
  | 'software'
  | 'mechanical'
  | 'automotive'
  | 'electrical'
  | 'industrial'
  | 'civil'
  | 'architecture'
  | 'aerospace'
  | 'pilot'
  | 'maritime'
  | 'law'
  | 'psychology'
  | 'business'
  | 'international'
  | 'teaching'
  | 'science'
  | 'art'
  | 'student'

export interface AvatarDefinition {
  id: AvatarId
  label: string
  category: AvatarCategory
  /** Gradient start & end for circular badge background */
  bgFrom: string
  bgTo: string
  /** Primary foreground color for crisp contrast */
  accent: string
  /** Secondary highlight color */
  accentSoft: string
}

export const AVATAR_PREFIX = 'avatar:'
export const AVATAR_NONE_VALUE = 'avatar:none'

export const AVATAR_CATEGORIES: { id: 'all' | AvatarCategory; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'saglik', label: 'Sağlık' },
  { id: 'muhendislik', label: 'Mühendislik' },
  { id: 'havacilik', label: 'Havacılık & Deniz' },
  { id: 'hukuk_sosyal', label: 'Hukuk & Sosyal' },
  { id: 'egitim_sanat', label: 'Eğitim, Bilim & Sanat' },
]

export const AVATAR_CATALOG: AvatarDefinition[] = [
  // Sağlık
  {
    id: 'doctor',
    label: 'Tıp / Doktor',
    category: 'saglik',
    bgFrom: '#FEE2E2',
    bgTo: '#FECDD3',
    accent: '#BE123C',
    accentSoft: '#FB7185',
  },
  {
    id: 'dentist',
    label: 'Diş Hekimliği',
    category: 'saglik',
    bgFrom: '#E0F2FE',
    bgTo: '#BAE6FD',
    accent: '#0369A1',
    accentSoft: '#38BDF8',
  },
  {
    id: 'dietitian',
    label: 'Diyetisyenlik',
    category: 'saglik',
    bgFrom: '#DCFCE7',
    bgTo: '#BBF7D0',
    accent: '#15803D',
    accentSoft: '#4ADE80',
  },
  {
    id: 'pharmacy',
    label: 'Eczacılık',
    category: 'saglik',
    bgFrom: '#D1FAE5',
    bgTo: '#A7F3D0',
    accent: '#047857',
    accentSoft: '#34D399',
  },
  {
    id: 'veterinary',
    label: 'Veterinerlik',
    category: 'saglik',
    bgFrom: '#FFEDD5',
    bgTo: '#FED7AA',
    accent: '#C2410C',
    accentSoft: '#FB923C',
  },
  {
    id: 'nursing',
    label: 'Hemşirelik / FTR',
    category: 'saglik',
    bgFrom: '#FCE7F3',
    bgTo: '#FBCFE8',
    accent: '#BE185D',
    accentSoft: '#F472B6',
  },

  // Mühendislik & Teknoloji
  {
    id: 'software',
    label: 'Bilgisayar / Yazılım',
    category: 'muhendislik',
    bgFrom: '#E0E7FF',
    bgTo: '#C7D2FE',
    accent: '#3730A3',
    accentSoft: '#6366F1',
  },
  {
    id: 'mechanical',
    label: 'Makina Müh.',
    category: 'muhendislik',
    bgFrom: '#E2E8F0',
    bgTo: '#CBD5E1',
    accent: '#334155',
    accentSoft: '#64748B',
  },
  {
    id: 'automotive',
    label: 'Otomotiv Müh.',
    category: 'muhendislik',
    bgFrom: '#FEF3C7',
    bgTo: '#FDE68A',
    accent: '#B45309',
    accentSoft: '#F59E0B',
  },
  {
    id: 'electrical',
    label: 'Elektrik-Elektronik',
    category: 'muhendislik',
    bgFrom: '#FEF9C3',
    bgTo: '#FEF08A',
    accent: '#A16207',
    accentSoft: '#EAB308',
  },
  {
    id: 'industrial',
    label: 'Endüstri Müh.',
    category: 'muhendislik',
    bgFrom: '#CFFAFE',
    bgTo: '#A5F3FC',
    accent: '#0E7490',
    accentSoft: '#06B6D4',
  },
  {
    id: 'civil',
    label: 'İnşaat Müh.',
    category: 'muhendislik',
    bgFrom: '#FFEDD5',
    bgTo: '#FDBA74',
    accent: '#9A3412',
    accentSoft: '#EA580C',
  },
  {
    id: 'architecture',
    label: 'Mimarlık',
    category: 'muhendislik',
    bgFrom: '#EDE9FE',
    bgTo: '#DDD6FE',
    accent: '#5B21B6',
    accentSoft: '#8B5CF6',
  },
  {
    id: 'aerospace',
    label: 'Uzay & Havacılık',
    category: 'muhendislik',
    bgFrom: '#DBEAFE',
    bgTo: '#BFDBFE',
    accent: '#1E40AF',
    accentSoft: '#3B82F6',
  },

  // Havacılık & Denizcilik
  {
    id: 'pilot',
    label: 'Pilotaj',
    category: 'havacilik',
    bgFrom: '#E0F2FE',
    bgTo: '#93C5FD',
    accent: '#1D4ED8',
    accentSoft: '#2563EB',
  },
  {
    id: 'maritime',
    label: 'Denizcilik',
    category: 'havacilik',
    bgFrom: '#DBEAFE',
    bgTo: '#93C5FD',
    accent: '#1E3A8A',
    accentSoft: '#3B82F6',
  },

  // Hukuk, Ekonomi & Sosyal
  {
    id: 'law',
    label: 'Hukuk',
    category: 'hukuk_sosyal',
    bgFrom: '#FEF3C7',
    bgTo: '#FCD34D',
    accent: '#78350F',
    accentSoft: '#B45309',
  },
  {
    id: 'psychology',
    label: 'Psikoloji / PDR',
    category: 'hukuk_sosyal',
    bgFrom: '#F3E8FF',
    bgTo: '#E9D5FF',
    accent: '#7E22CE',
    accentSoft: '#A855F7',
  },
  {
    id: 'business',
    label: 'İşletme / Ekonomi',
    category: 'hukuk_sosyal',
    bgFrom: '#DCFCE7',
    bgTo: '#86EFAC',
    accent: '#166534',
    accentSoft: '#22C55E',
  },
  {
    id: 'international',
    label: 'Uluslararası İlişkiler',
    category: 'hukuk_sosyal',
    bgFrom: '#E0F2FE',
    bgTo: '#A5F3FC',
    accent: '#0F766E',
    accentSoft: '#14B8A6',
  },

  // Eğitim, Bilim & Sanat
  {
    id: 'teaching',
    label: 'Öğretmenlik / Eğitim',
    category: 'egitim_sanat',
    bgFrom: '#FEF3C7',
    bgTo: '#FDE68A',
    accent: '#92400E',
    accentSoft: '#D97706',
  },
  {
    id: 'science',
    label: 'Temel Bilimler',
    category: 'egitim_sanat',
    bgFrom: '#CCFBF1',
    bgTo: '#99F6E4',
    accent: '#115E59',
    accentSoft: '#14B8A6',
  },
  {
    id: 'art',
    label: 'Sanat & Tasarım',
    category: 'egitim_sanat',
    bgFrom: '#FCE7F3',
    bgTo: '#F5D0FE',
    accent: '#A21CAF',
    accentSoft: '#D946EF',
  },
  {
    id: 'student',
    label: 'Öğrenci / Genel',
    category: 'egitim_sanat',
    bgFrom: '#E2F2F4',
    bgTo: '#C5E4E8',
    accent: '#0E7486',
    accentSoft: '#2A93A6',
  },
]

const AVATAR_MAP = new Map<AvatarId, AvatarDefinition>(
  AVATAR_CATALOG.map((item) => [item.id, item])
)

export function getAvatarDefinition(id: AvatarId): AvatarDefinition {
  return AVATAR_MAP.get(id) ?? AVATAR_CATALOG[AVATAR_CATALOG.length - 1]
}

export function isAvatarId(value: string): value is AvatarId {
  return AVATAR_MAP.has(value as AvatarId)
}

export function toAvatarPhotoUrl(id: AvatarId): string {
  return `${AVATAR_PREFIX}${id}`
}

export function parseAvatarId(photoUrl: string | null | undefined): AvatarId | null {
  if (!photoUrl || !photoUrl.startsWith(AVATAR_PREFIX)) return null
  const raw = photoUrl.slice(AVATAR_PREFIX.length)
  return isAvatarId(raw) ? raw : null
}

export function isExplicitNoAvatar(photoUrl: string | null | undefined): boolean {
  return photoUrl === AVATAR_NONE_VALUE
}

export function isUploadedPhotoUrl(photoUrl: string | null | undefined): boolean {
  if (!photoUrl) return false
  return !photoUrl.startsWith(AVATAR_PREFIX)
}

interface ProgramRule {
  avatarId: AvatarId
  patterns: RegExp[]
}

// Öncelik sırası önemli: özgül meslekler genel olanlardan önce gelir.
const PROGRAM_RULES: ProgramRule[] = [
  {
    avatarId: 'dentist',
    patterns: [/\bdis(\s+hekim|\b)/, /\bortodonti/, /\bstomatoloji/],
  },
  {
    avatarId: 'veterinary',
    patterns: [/\bveteriner/],
  },
  {
    avatarId: 'pharmacy',
    patterns: [/\beczaci/],
  },
  {
    avatarId: 'dietitian',
    patterns: [/\bdiyetisyen/, /\bbeslenme/],
  },
  {
    avatarId: 'nursing',
    patterns: [
      /\bhemsire/,
      /\bebelik/,
      /\bfizyoterapi/,
      /\bfizik\s+tedavi/,
      /\bodyoloji/,
      /\bergoterapi/,
      /\bparamedik/,
      /\bacil\s+yardim/,
      /\bsaglik\s+yonetim/,
      /\bftr\b/,
    ],
  },
  {
    avatarId: 'doctor',
    patterns: [/\btip\b/, /\bdoktor/, /\bhekim/, /\bcerrah/, /\bmedikal/],
  },
  {
    avatarId: 'pilot',
    patterns: [/\bpilotaj/, /\bpilot\b/, /\bucus\b/],
  },
  {
    avatarId: 'aerospace',
    patterns: [/\buzay/, /\bhavacilik/, /\bucak\s+muh/, /\bastronomi/],
  },
  {
    avatarId: 'automotive',
    patterns: [/\botomotiv/],
  },
  {
    avatarId: 'software',
    patterns: [
      /\bbilgisayar/,
      /\byazilim/,
      /\byapay\s+zeka/,
      /\bveri\s+bilim/,
      /\bsiber/,
      /\bbilisim/,
      /\bcomputer/,
      /\bsoftware/,
    ],
  },
  {
    avatarId: 'electrical',
    patterns: [
      /\belektrik/,
      /\belektronik/,
      /\bhaberlesme/,
      /\bmekatronik/,
      /\bbiyomedikal/,
      /\bkontrol\s+ve\s+otomasyon/,
    ],
  },
  {
    avatarId: 'mechanical',
    patterns: [
      /\bmakin[ae]/,
      /\benerji\s+sistem/,
      /\bimalat/,
      /\bmetalurji/,
      /\bmalzeme/,
    ],
  },
  {
    avatarId: 'industrial',
    patterns: [/\bendustri/, /\bisletme\s+muh/, /\bsistem\s+muh/],
  },
  {
    avatarId: 'civil',
    patterns: [
      /\binsaat/,
      /\bharita/,
      /\bgeomatik/,
      /\bjeoloji/,
      /\bjeofizik/,
      /\bcevre\s+muh/,
      /\bmaden/,
      /\bpetrol/,
    ],
  },
  {
    avatarId: 'architecture',
    patterns: [/\bmimar/, /\bpeyzaj/, /\bsehir\s+ve\s+bolge/, /\bkentsel/],
  },
  {
    avatarId: 'maritime',
    patterns: [/\bdeniz/, /\bgemi/, /\bkaptan/, /\bsu\s+urun/],
  },
  {
    avatarId: 'law',
    patterns: [/\bhukuk/, /\bavukat/, /\badalet/, /\bhakim/, /\bsavci/],
  },
  {
    avatarId: 'psychology',
    patterns: [
      /\bpsikoloji/,
      /\bpdr\b/,
      /\brehberlik/,
      /\bsosyal\s+hizmet/,
      /\bsosyoloji/,
      /\bfelsefe/,
    ],
  },
  {
    avatarId: 'business',
    patterns: [
      /\bisletme/,
      /\biktisat/,
      /\bekonomi/,
      /\bfinans/,
      /\bmaliye/,
      /\bbankacilik/,
      /\byonetim\s+bilisim/,
      /\bticaret/,
      /\blojistik/,
      /\bmuhasebe/,
      /\baktuer/,
      /\bturizm/,
    ],
  },
  {
    avatarId: 'international',
    patterns: [
      /\buluslararasi/,
      /\bsiyaset/,
      /\bkamu\s+yonetim/,
      /\bdiplomasi/,
      /\btarih\b/,
      /\bcografya/,
    ],
  },
  {
    avatarId: 'teaching',
    patterns: [
      /\bogretmen/,
      /\begitim/,
      /\bokul\s+oncesi/,
      /\bilahiyat/,
      /\bedebiyat/,
      /\bturk\s+dili/,
      /\bmutercim/,
      /\btercuman/,
      /\bingiliz\s+dili/,
      /\bdilbilim/,
    ],
  },
  {
    avatarId: 'science',
    patterns: [
      /\bmolekuler/,
      /\bgenetik/,
      /\bbiyoloji/,
      /\bkimya/,
      /\bfizik\b/,
      /\bmatematik/,
      /\bistatistik/,
      /\bbiyokimya/,
      /\bgida\s+muh/,
      /\bziraat/,
      /\borman/,
    ],
  },
  {
    avatarId: 'art',
    patterns: [
      /\btasarim/,
      /\bgrafik/,
      /\bgorsel/,
      /\bsinema/,
      /\btelevizyon/,
      /\bmedya/,
      /\biletisim/,
      /\bgazeteci/,
      /\breklam/,
      /\bmuzik/,
      /\bkonservatuar/,
      /\bresim/,
      /\bheykel/,
      /\bmoda/,
      /\btekstil/,
      /\bgastronomi/,
      /\bmutfak/,
      /\btiyatro/,
      /\banimasyon/,
      /\bdijital\s+oyun/,
    ],
  },
  {
    avatarId: 'student',
    patterns: [/\bfen\s+lisesi/, /\banadolu\s+lisesi/, /\blgs\b/],
  },
]

/**
 * Öğrencinin hedef program metninden en uygun meslek avatarını çıkarır.
 * Türkçe büyük/küçük harf ve aksanlara duyarsızdır ("TIP", "DİŞ", "çü otomotiv"…).
 */
export function inferAvatarIdFromProgram(targetProgram: string | null | undefined): AvatarId | null {
  if (!targetProgram || !targetProgram.trim()) return null
  const folded = foldTr(targetProgram.trim())
  for (const rule of PROGRAM_RULES) {
    if (rule.patterns.some((re) => re.test(folded))) {
      return rule.avatarId
    }
  }
  return null
}

export type ResolvedAvatar =
  | { kind: 'photo'; url: string }
  | { kind: 'avatar'; avatar: AvatarDefinition; inferred: boolean }
  | { kind: 'initials' }

/**
 * Bir öğrencinin gösterilecek görselini çözer:
 * 1) Yüklenmiş fotoğraf varsa onu gösterir.
 * 2) Katalogdan seçilmiş avatar (`avatar:<id>`) varsa onu gösterir.
 * 3) Özellikle `avatar:none` seçildiyse baş harfleri gösterir.
 * 4) Hiçbiri yoksa ve hedef program bir meslekle eşleşiyorsa otomatik o avatarı gösterir.
 * 5) Aksi halde baş harfleri gösterir.
 */
export function resolveStudentAvatar(
  photoUrl: string | null | undefined,
  targetProgram: string | null | undefined
): ResolvedAvatar {
  if (isExplicitNoAvatar(photoUrl)) {
    return { kind: 'initials' }
  }
  const explicitId = parseAvatarId(photoUrl)
  if (explicitId) {
    return { kind: 'avatar', avatar: getAvatarDefinition(explicitId), inferred: false }
  }
  if (isUploadedPhotoUrl(photoUrl) && photoUrl) {
    return { kind: 'photo', url: photoUrl }
  }
  const inferredId = inferAvatarIdFromProgram(targetProgram)
  if (inferredId) {
    return { kind: 'avatar', avatar: getAvatarDefinition(inferredId), inferred: true }
  }
  return { kind: 'initials' }
}

export function getStudentInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr')
  return (parts[0][0] + parts[parts.length - 1][0]).toLocaleUpperCase('tr')
}
