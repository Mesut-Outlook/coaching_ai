import { useState, useMemo } from 'react'
import { X, Upload, Loader2, Sparkles, Check, Type } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import type { Student } from '../../types/database'
import {
  AVATAR_CATALOG,
  AVATAR_CATEGORIES,
  AVATAR_NONE_VALUE,
  getAvatarDefinition,
  inferAvatarIdFromProgram,
  isExplicitNoAvatar,
  parseAvatarId,
  toAvatarPhotoUrl,
  type AvatarCategory,
  type AvatarId,
} from '../../lib/studentAvatars'
import StudentAvatar, { ProfessionAvatarSvg } from './StudentAvatar'

export interface AvatarPickerModalProps {
  /** Öğrenci doğrudan kaydedilecekse verilir (Liste kartı / Profil sayfası). */
  student?: Student
  /** Yeni öğrenci veya düzenleme formundan açıldığında kullanılır. */
  fullName?: string
  targetProgram?: string | null
  initialPhotoUrl?: string | null
  onClose: () => void
  /** `student` verildiğinde DB güncellemesi sonrası çağrılır. */
  onSaved?: (updated: Student) => void
  /** Form modunda seçilen photo_url değerini döndürür. */
  onSelect?: (photoUrl: string | null) => void
}

export default function AvatarPickerModal({
  student,
  fullName: propFullName,
  targetProgram: propTargetProgram,
  initialPhotoUrl,
  onClose,
  onSaved,
  onSelect,
}: AvatarPickerModalProps) {
  const displayName = student?.full_name ?? propFullName ?? 'Öğrenci'
  const targetProgram = student ? student.target_program : (propTargetProgram ?? null)
  const startUrl = student ? student.photo_url : (initialPhotoUrl ?? null)

  const [draftUrl, setDraftUrl] = useState<string | null>(startUrl)
  const [activeCategory, setActiveCategory] = useState<'all' | AvatarCategory>('all')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const suggestedId = useMemo(() => inferAvatarIdFromProgram(targetProgram), [targetProgram])
  const suggestedDef = suggestedId ? getAvatarDefinition(suggestedId) : null

  const selectedAvatarId: AvatarId | null = useMemo(() => {
    const explicit = parseAvatarId(draftUrl)
    if (explicit) return explicit
    if (!draftUrl && suggestedId) return suggestedId
    return null
  }, [draftUrl, suggestedId])

  const filteredAvatars = useMemo(() => {
    if (activeCategory === 'all') return AVATAR_CATALOG
    return AVATAR_CATALOG.filter((a) => a.category === activeCategory)
  }, [activeCategory])

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)
    setError(null)
    try {
      const fileExt = file.name.split('.').pop() || 'jpg'
      const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`
      const filePath = `avatars/${fileName}`

      const { error: uploadError } = await supabase.storage
        .from('student-photos')
        .upload(filePath, file)

      if (uploadError) throw uploadError

      const { data } = supabase.storage.from('student-photos').getPublicUrl(filePath)
      setDraftUrl(data.publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fotoğraf yüklenemedi.')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function handleConfirm() {
    if (student && onSaved) {
      setSaving(true)
      setError(null)
      try {
        const { data, error: updateError } = await supabase
          .from('students')
          .update({ photo_url: draftUrl })
          .eq('id', student.id)
          .select()
          .single()

        if (updateError) throw updateError
        onSaved(data as Student)
        onClose()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Avatar kaydedilemedi.')
      } finally {
        setSaving(false)
      }
      return
    }

    if (onSelect) {
      onSelect(draftUrl)
    }
    onClose()
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-panel av-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Avatar veya Fotoğraf Seç"
      >
        <div className="modal-header">
          <h2>Avatar veya Fotoğraf Seç</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Kapat">
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="alert alert-error" style={{ margin: '12px 20px 0' }}>
            {error}
          </div>
        )}

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Önizleme ve Hızlı İşlemler */}
          <div className="av-preview-bar">
            <StudentAvatar
              fullName={displayName}
              photoUrl={draftUrl}
              targetProgram={targetProgram}
              size={64}
              borderWidth={2}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {displayName}
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginTop: 2 }}>
                {targetProgram ? `Hedef: ${targetProgram}` : 'Hedef program belirtilmemiş'}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
                  {uploading ? (
                    <>
                      <Loader2 size={13} className="animate-spin" /> Yükleniyor…
                    </>
                  ) : (
                    <>
                      <Upload size={13} /> Kendi Fotoğrafını Yükle
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    style={{ display: 'none' }}
                    disabled={uploading}
                  />
                </label>

                <button
                  type="button"
                  className={`btn btn-sm ${isExplicitNoAvatar(draftUrl) ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setDraftUrl(AVATAR_NONE_VALUE)}
                  title="Avatar veya fotoğraf olmadan sadece baş harfleri göster"
                >
                  <Type size={13} /> Baş Harf
                </button>
              </div>
            </div>
          </div>

          {/* Hedef programa uygun öneri */}
          {suggestedDef && parseAvatarId(draftUrl) !== suggestedDef.id && (
            <button
              type="button"
              className="av-suggestion-btn"
              onClick={() => setDraftUrl(toAvatarPhotoUrl(suggestedDef.id))}
            >
              <Sparkles size={14} />
              <span>
                Hedefe uygun öneri: <strong>{suggestedDef.label}</strong>
              </span>
              <span className="av-suggestion-cta">Seç</span>
            </button>
          )}

          {/* Kategori Sekmeleri */}
          <div className="av-cats" role="tablist" aria-label="Meslek kategorileri">
            {AVATAR_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat.id}
                className={`av-cat-pill ${activeCategory === cat.id ? 'is-active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Meslek Avatar Kataloğu */}
          <div className="av-grid">
            {filteredAvatars.map((item) => {
              const isSelected = selectedAvatarId === item.id && !isExplicitNoAvatar(draftUrl)
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`av-item ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setDraftUrl(toAvatarPhotoUrl(item.id))}
                >
                  <div className="av-item-circle">
                    <ProfessionAvatarSvg avatarId={item.id} size={48} title={item.label} />
                    {isSelected && (
                      <span className="av-item-check" aria-hidden="true">
                        <Check size={11} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <span className="av-item-label">{item.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
            Vazgeç
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleConfirm}
            disabled={saving || uploading}
          >
            {saving ? 'Kaydediliyor…' : student ? 'Kaydet' : 'Uygula'}
          </button>
        </div>
      </div>
    </div>
  )
}
