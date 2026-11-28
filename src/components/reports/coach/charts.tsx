import { PROFILE_LABEL, type StudentReport } from '../../../lib/coachReportCore'
import { formatNetTr } from '../../../lib/homeSummaryCore'

const dm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : 'Tarihsiz')

type Item = { kind: 'exam'; date: string | null; label: string; total: number; relative: number | null } | { kind: 'missed'; date: string | null; label: string }

/** Net gelişim grafiği: girilmeyen denemeler kırmızı bant, eksik kayıttan sonraki çizgi kesik, altta kuruma göre ± şeridi. */
export function NetTrendChart({ exams, missed, target, mean, own, star }: {
  exams: StudentReport['exams']; missed: StudentReport['missed']; target: number; mean: number
  /** Öğrenci karnesi: yalnız kendi denemeleri; kuruma göre ± şeridi yok. */
  own?: boolean
  /** LGS: görünür toplam etiketlerine '*'. */
  star?: boolean
}) {
  const items: Item[] = [
    ...exams.map((e) => ({ kind: 'exam' as const, date: e.date, label: e.label, total: e.total, relative: e.relative })),
    ...missed.map((m) => ({ kind: 'missed' as const, date: m.date, label: m.name })),
  ].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  const W = 640, H = own ? 220 : 250, L = 34, R = 12, T = 18, B = own ? 36 : 62
  const peak = Math.max(target, ...exams.map((e) => e.total), 10)
  const ymax = Math.ceil((peak * 1.08) / 15) * 15
  const x = (i: number) => L + ((W - L - R) * (i + 0.5)) / items.length
  const y = (v: number) => T + (H - T - B) * (1 - v / ymax)
  const slot = (W - L - R) / items.length
  const ticks = [0, 1, 2, 3, 4].map((k) => (ymax * k) / 4)
  const pts = items.map((it, i) => ({ it, i })).filter((p) => p.it.kind === 'exam') as { it: Extract<Item, { kind: 'exam' }>; i: number }[]
  const lastI = pts.length ? pts[pts.length - 1].i : -1
  const peakTotal = Math.max(...exams.map((e) => e.total))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Net gelişim grafiği" style={{ display: 'block' }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#E5E7EB" strokeWidth={0.6} />
          <text x={L - 5} y={y(t) + 3} textAnchor="end" fontSize={8} fill="#6B7280">{Math.round(t)}</text>
        </g>
      ))}
      {mean < target && <rect x={L} width={W - L - R} y={y(target)} height={y(mean) - y(target)} fill="#FEF3C7" opacity={0.7} />}
      <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="#D97706" strokeDasharray="4 3" strokeWidth={1} />
      <text x={L + 4} y={y(target) - 3} fontSize={8.5} fontWeight={700} fill="#B45309">{own ? 'Kısa hedef' : 'Hedef'} {formatNetTr(target)}{star ? '*' : ''}</text>
      <line x1={L} x2={W - R} y1={y(mean)} y2={y(mean)} stroke="#9CA3AF" strokeDasharray="1.5 2" strokeWidth={0.9} />
      {items.map((it, i) => it.kind === 'missed' && (
        <g key={`m${i}`}>
          <rect x={x(i) - slot / 2 + 2} width={slot - 4} y={T} height={H - T - B} fill={own ? '#F3F4F6' : '#FEE2E2'} opacity={0.8} />
          <text x={x(i)} y={T + 10} textAnchor="middle" fontSize={8} fontWeight={700} fill={own ? '#6B7280' : '#B91C1C'}>{own ? 'Girilmedi' : 'GİRMEDİ'}</text>
        </g>
      ))}
      {pts.slice(1).map((p, k) => {
        const q = pts[k]
        const gap = p.i - q.i > 1
        return <line key={p.i} x1={x(q.i)} y1={y(q.it.total)} x2={x(p.i)} y2={y(p.it.total)} stroke="#111827" strokeWidth={1.8} strokeDasharray={gap ? '5 4' : undefined} />
      })}
      {pts.map(({ it, i }) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(it.total)} r={i === lastI ? 4.2 : 3} fill={i === lastI ? '#15803D' : '#111827'} />
          <text x={x(i)} y={y(it.total) - 8} textAnchor="middle" fontSize={9} fontWeight={700} fill={it.total === peakTotal ? '#15803D' : '#111827'}>{formatNetTr(it.total)}{star ? '*' : ''}</text>
        </g>
      ))}
      {items.map((it, i) => (
        <g key={`l${i}`}>
          <text x={x(i)} y={H - B + 12} textAnchor="middle" fontSize={8.5} fontWeight={600} fill="#374151">{dm(it.date)}</text>
          <text x={x(i)} y={H - B + 22} textAnchor="middle" fontSize={6.5} fill="#6B7280">{it.label.length > 13 ? `${it.label.slice(0, 12)}…` : it.label}</text>
        </g>
      ))}
      {!own && <text x={L - 5} y={H - 20} textAnchor="end" fontSize={6.5} fill="#6B7280">kuruma göre ±</text>}
      {!own && items.map((it, i) => it.kind === 'exam' && (
        <text key={`r${i}`} x={x(i)} y={H - 20} textAnchor="middle" fontSize={8.5} fontWeight={700}
          fill={it.relative == null ? '#9CA3AF' : it.relative >= 0 ? '#15803D' : '#B91C1C'}>
          {it.relative == null ? '–' : `${it.relative > 0 ? '+' : ''}${formatNetTr(it.relative)}`}
        </text>
      ))}
    </svg>
  )
}

/** Seviye × istikrar 2×2; nokta konumu 0..100 skorlardan. Etiketler kendi çeyreğinin içinde, nokta üstte. */
export function ProfileQuadrant({ level, stability }: { level: number | null; stability: number | null }) {
  const cell = (bg: string, txt: string, top: boolean, left: boolean) => (
    <div style={{ background: bg, fontSize: 8, fontWeight: 700, color: '#4B5563', padding: 5, lineHeight: 1.2, display: 'flex', alignItems: top ? 'flex-start' : 'flex-end', justifyContent: left ? 'flex-start' : 'flex-end', textAlign: left ? 'left' : 'right', overflow: 'hidden' }}>
      <span style={{ maxWidth: '85%' }}>{txt}</span>
    </div>
  )
  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: 300, height: 170, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 2, borderRadius: 6, overflow: 'hidden' }}>
      {cell('#FDE8E8', PROFILE_LABEL.yuksek_dalgali, true, true)}
      {cell('#DCF2E6', PROFILE_LABEL.yildiz, true, false)}
      {cell('#FDE8E8', PROFILE_LABEL.temel, false, true)}
      {cell('#E8F0F8', PROFILE_LABEL.tavan, false, false)}
      {level != null && stability != null && (
        <div style={{ position: 'absolute', zIndex: 2, left: `${stability}%`, top: `${100 - level}%`, width: 14, height: 14, margin: '-7px 0 0 -7px', borderRadius: '50%', background: '#111827', border: '2px solid #FACC15' }} />
      )}
    </div>
  )
}
