import assert from 'node:assert/strict'
import {
  AVATAR_CATALOG,
  AVATAR_NONE_VALUE,
  inferAvatarIdFromProgram,
  parseAvatarId,
  resolveStudentAvatar,
  toAvatarPhotoUrl,
  getStudentInitials,
} from '../src/lib/studentAvatars'

// 1. Katalog benzersizliği
const ids = new Set(AVATAR_CATALOG.map((a) => a.id))
assert.equal(ids.size, AVATAR_CATALOG.length, 'Avatar ID listesi benzersiz olmalı')

// 2. Hedef program → meslek eşleştirmeleri
const cases: [string, string | null][] = [
  ['PİLOTAJ', 'pilot'],
  ['TIP', 'doctor'],
  ['ANTALYA TIP', 'doctor'],
  ['NİŞANTAŞI ÜNİVERSİTESİ TIP', 'doctor'],
  ['TIP FAKÜLTESİ', 'doctor'],
  ['çü otomotiv', 'automotive'],
  ['HUKUK', 'law'],
  ['diş hekimliği', 'dentist'],
  ['DİŞ HEKİMLİĞİ', 'dentist'],
  ['DİŞ', 'dentist'],
  ['BİLGİSAYAR MÜHENDİSLİĞİ', 'software'],
  ['DİYETİSYENLİK', 'dietitian'],
  ['MAKİNA MÜHENDİSLİĞİ', 'mechanical'],
  ['Makine Mühendisliği', 'mechanical'],
  ['Psikoloji', 'psychology'],
  ['Mimarlık', 'architecture'],
  ['Eczacılık', 'pharmacy'],
  ['Veteriner Fakültesi', 'veterinary'],
  ['İnşaat Mühendisliği', 'civil'],
  ['Elektrik-Elektronik Mühendisliği', 'electrical'],
  ['Endüstri Mühendisliği', 'industrial'],
  ['Sınıf Öğretmenliği', 'teaching'],
  ['İşletme', 'business'],
  ['Gastronomi ve Mutfak Sanatları', 'art'],
  ['Fen Lisesi', 'student'],
  ['', null],
  ['   ', null],
  ['Henüz belli değil', null],
]

for (const [program, expected] of cases) {
  assert.equal(
    inferAvatarIdFromProgram(program),
    expected,
    `"${program}" için beklenen ${expected}`
  )
}

// 3. resolveStudentAvatar öncelik sırası
assert.deepEqual(
  resolveStudentAvatar('https://example.com/a.jpg', 'TIP'),
  { kind: 'photo', url: 'https://example.com/a.jpg' }
)

const explicit = resolveStudentAvatar(toAvatarPhotoUrl('pilot'), 'TIP')
assert.equal(explicit.kind, 'avatar')
if (explicit.kind === 'avatar') {
  assert.equal(explicit.avatar.id, 'pilot')
  assert.equal(explicit.inferred, false)
}

const inferred = resolveStudentAvatar(null, 'DİŞ')
assert.equal(inferred.kind, 'avatar')
if (inferred.kind === 'avatar') {
  assert.equal(inferred.avatar.id, 'dentist')
  assert.equal(inferred.inferred, true)
}

assert.deepEqual(resolveStudentAvatar(AVATAR_NONE_VALUE, 'TIP'), { kind: 'initials' })
assert.deepEqual(resolveStudentAvatar(null, null), { kind: 'initials' })
assert.equal(parseAvatarId('avatar:doctor'), 'doctor')
assert.equal(parseAvatarId('avatar:nonexistent'), null)
assert.equal(parseAvatarId('https://example.com/x.png'), null)

// 4. Baş harfler
assert.equal(getStudentInitials('Örnek Öğrenci'), 'ÖÖ')
assert.equal(getStudentInitials('Ali'), 'AL')
assert.equal(getStudentInitials(''), '?')

console.log('✅ studentAvatars.selftest: tüm testler geçti (' + cases.length + ' eşleşme + öncelik testleri)')
