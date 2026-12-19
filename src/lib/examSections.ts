import type { ExamType, Grade, Track } from '../types/database'

/**
 * Deneme bölüm şablonları — koç ekranı (DenemelerPage / ExamReportForm) ve mobil
 * öğrenci portalı aynı bölüm adlarını/soru sayılarını kullansın diye tek kaynak burası.
 *
 * `katsayi` yalnız LGS bölümlerinde dolu — YKS/GİS'te ağırlıklı net kavramı yok.
 * ⚠️ Gerçek LGS puanı (500'lük) hesaplanamaz: merkezî sınavın istatistiklerini
 * (ortalama/standart sapma) gerektirir, elimizde yok. Bunun yerine `weightedNet`
 * yalnızca ders katsayılarıyla tartılmış bir NET üretir — asla "puan" denmesin.
 */
export const SECTIONS_CONFIG = {
  TYT: [
    { name: 'Türkçe', max: 40 },
    { name: 'Matematik', max: 40 },
    { name: 'Sosyal Bilimler', max: 20 },
    { name: 'Fen Bilimleri', max: 20 },
  ],
  AYT: {
    SAY: [
      { name: 'Matematik', max: 40 },
      { name: 'Fen Bilimleri', max: 40 },
    ],
    EA: [
      { name: 'Matematik', max: 40 },
      { name: 'Edebiyat-Sosyal1', max: 40 },
    ],
    SÖZ: [
      { name: 'Edebiyat-Sosyal1', max: 40 },
      { name: 'Sosyal Bilimler-2', max: 40 },
    ],
  },
  '9 GİS': [
    { name: 'Türk Dili ve Edebiyatı (Türkçe)', max: 30 },
    { name: 'Matematik (Matematik - Geometri)', max: 30 },
    { name: 'Tarih', max: 12 },
    { name: 'Coğrafya', max: 10 },
    { name: 'Din Kültürü ve Ahlak Bilgisi', max: 4 },
    { name: 'Fizik', max: 10 },
    { name: 'Kimya', max: 10 },
    { name: 'Biyoloji', max: 10 },
  ],
  '10 GİS': [
    { name: 'Türk Dili ve Edebiyatı (Türkçe)', max: 30 },
    { name: 'Matematik (Matematik - Geometri)', max: 30 },
    { name: 'Tarih', max: 12 },
    { name: 'Coğrafya', max: 10 },
    { name: 'Din Kültürü ve Ahlak Bilgisi', max: 4 },
    { name: 'Felsefe', max: 4 },
    { name: 'Fizik', max: 10 },
    { name: 'Kimya', max: 10 },
    { name: 'Biyoloji', max: 10 },
  ],
  LGS: [
    { name: 'Türkçe', max: 20, katsayi: 4 },
    { name: 'Matematik', max: 20, katsayi: 4 },
    { name: 'Fen Bilimleri', max: 20, katsayi: 4 },
    { name: 'T.C. İnkılap Tarihi ve Atatürkçülük', max: 10, katsayi: 1 },
    { name: 'Din Kültürü ve Ahlak Bilgisi', max: 10, katsayi: 1 },
    { name: 'Yabancı Dil (İngilizce)', max: 10, katsayi: 1 },
  ],
} as const

export type ExamSectionTemplate = { name: string; max: number; katsayi?: number }

/** Arayüzde filtre/seçici için sıralı sınav türleri */
export const ALL_EXAM_TYPES: readonly ExamType[] = [
  'TYT',
  'AYT',
  '9 GİS',
  '10 GİS',
  '11 GİS',
  '12 GİS',
  '7 LGS',
  '8 LGS',
] as const

/** YKS / lise öğrencilerinin seçebileceği sınav türleri */
export const YKS_EXAM_TYPES: readonly ExamType[] = [
  'TYT',
  'AYT',
  '9 GİS',
  '10 GİS',
  '11 GİS',
  '12 GİS',
] as const

export function isLgsExamType(examType: string | null | undefined): boolean {
  return examType === 'LGS' || examType === '7 LGS' || examType === '8 LGS'
}

export function isGisExamType(examType: string | null | undefined): boolean {
  return (
    examType === '9 GİS' ||
    examType === '10 GİS' ||
    examType === '11 GİS' ||
    examType === '12 GİS'
  )
}

/** Öğrencinin sınıfına göre seçilebilecek sınav türlerini döndürür. */
export function allowedExamTypesForGrade(grade: Grade | string | null | undefined): readonly ExamType[] {
  if (grade === '7. Sınıf') return ['7 LGS']
  if (grade === '8. Sınıf') return ['8 LGS']
  return YKS_EXAM_TYPES
}

/** Öğrencinin sınıfına göre varsayılan sınav türünü döndürür. */
export function defaultExamTypeForGrade(grade: Grade | string | null | undefined): ExamType {
  if (grade === '7. Sınıf') return '7 LGS'
  if (grade === '8. Sınıf') return '8 LGS'
  return 'TYT'
}

/** LGS'te (LGS / 7 LGS / 8 LGS) 3 yanlış, YKS/GİS'te 4 yanlış 1 doğruyu götürür — tek kaynak burası. */
export function wrongPenaltyFor(examType: ExamType): number {
  return isLgsExamType(examType) ? 3 : 4
}

/** Sınav türü + öğrencinin alanına göre girilecek bölümleri döndürür. LGS/GİS'te alan (track) kullanılmaz. */
export function getExamSections(examType: ExamType, track: Track | null): readonly ExamSectionTemplate[] {
  if (isLgsExamType(examType)) return SECTIONS_CONFIG.LGS
  if (examType === '9 GİS') return SECTIONS_CONFIG['9 GİS']
  if (examType === '10 GİS') return SECTIONS_CONFIG['10 GİS']
  if (examType === 'TYT' || examType === '11 GİS' || examType === '12 GİS') return SECTIONS_CONFIG.TYT
  return SECTIONS_CONFIG.AYT[track ?? 'SAY'] ?? SECTIONS_CONFIG.AYT.SAY
}

/**
 * Katalog (`exam_subjects`) eşlemesi: `7 LGS` / `8 LGS` için özel katalog satırı yoksa
 * mevcut `LGS` kataloğuna düşülür. `9 GİS` ve `10 GİS` kendi 8–9 derslik yapısını kullanır.
 */
export function catalogExamTypeFor(examType: ExamType): ExamType {
  if (examType === '7 LGS' || examType === '8 LGS') return 'LGS'
  return examType
}

/** Bir bölümün netini anlık önizleme için hesaplar — DB'deki generated `net` ile aynı formül. */
export function sectionNet(correct: number, wrong: number, examType: ExamType): number {
  return correct - wrong / wrongPenaltyFor(examType)
}

/**
 * LGS için ders katsayılarıyla TARTILMIŞ NET (gerçek LGS puanı DEĞİL — bkz. yukarıdaki
 * uyarı). YKS/GİS denemelerinde kavram yok; bu fonksiyon yalnız LGS bölümleri için anlamlı.
 */
export function weightedNet(sections: readonly { section_name: string; net: number }[]): number {
  return sections.reduce((sum, s) => {
    const template = SECTIONS_CONFIG.LGS.find((t) => t.name === s.section_name)
    const katsayi = template?.katsayi ?? 1
    return sum + Number(s.net) * katsayi
  }, 0)
}
