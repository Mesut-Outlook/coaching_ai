// supabase/schema.sql ile birebir eşleşir. Şema değiştiğinde burayı da güncelle.

export type Grade =
  | '7. Sınıf'
  | '8. Sınıf'
  | '9. Sınıf'
  | '10. Sınıf'
  | '11. Sınıf'
  | '12. Sınıf'
  | 'Mezun'

/** Sınıf seçimlerinde kullanılan sıralı liste (7 → 12 → Mezun). */
export const GRADES: readonly Grade[] = [
  '7. Sınıf',
  '8. Sınıf',
  '9. Sınıf',
  '10. Sınıf',
  '11. Sınıf',
  '12. Sınıf',
  'Mezun',
]
export type Track = 'SAY' | 'EA' | 'SÖZ'
export type Curriculum = 'YKS' | 'LGS'
export type MeasurementSource = 'konu_testi' | 'deneme'
export type MasteryState = 'kritik' | 'gelisiyor' | 'yeterli'
export type ExamType =
  | 'TYT'
  | 'AYT'
  | '9 GİS'
  | '10 GİS'
  | '11 GİS'
  | '12 GİS'
  | 'LGS'
  | '7 LGS'
  | '8 LGS'
export type ErrorType = 'bilgi_eksikligi' | 'islem_hatasi' | 'dikkat_hatasi' | 'sure_yetmedi'
export type InvitationStatus = 'bekliyor' | 'kabul' | 'iptal'

export type Institution = {
  id: string
  name: string
  slug: string
  /** true = bireysel koçluk pratiği (Netlik): öğrenci listesi kuruma değil koça bağlıdır */
  is_coaching_practice: boolean
  created_at: string
}

export type Profile = {
  id: string
  full_name: string
  role: string
  is_system_admin: boolean
  created_at: string
}

export type PermissionCatalogItem = {
  key: string
  label: string
  group_key: string
  group_label: string
  sort_order: number
}

export type Role = {
  id: string
  institution_id: string | null
  key: string
  name: string
  permissions: string[]
  is_system: boolean
  created_at: string
}

export type Membership = {
  id: string
  institution_id: string
  user_id: string
  role_id: string
  is_active: boolean
  created_at: string
}

export type Invitation = {
  id: string
  institution_id: string
  email: string
  role_id: string
  invited_by: string
  status: InvitationStatus
  accepted_by: string | null
  accepted_at: string | null
  /**
   * Davet bağlantısındaki gizli anahtar; /kayit bunu doğrulamadan hesap açmaz.
   * Opsiyonel çünkü DB tarafında `default gen_random_uuid()` ile üretiliyor —
   * okumada daima dolu gelir, insert'te gönderilmez.
   */
  token?: string
  created_at: string
}

/** Denetim kaydı. Trigger yazar, yalnız sistem admini okur. */
export type AuditLogEntry = {
  id: number
  occurred_at: string
  actor_id: string | null
  actor_label: string
  actor_name: string | null
  institution_id: string | null
  student_id: string | null
  table_name: string
  row_id: string
  action: 'insert' | 'update' | 'delete'
  old_row: Json | null
  new_row: Json | null
}

export type Student = {
  id: string
  coach_id: string
  institution_id?: string | null
  coaching_coach_id?: string | null
  full_name: string
  grade: Grade
  /** LGS öğrencisinde Alan kavramı yok → null. */
  track: Track | null
  target_program: string | null
  target_ranking: string | null
  target_net_label: string | null
  target_net_value: number | null
  target_net_tyt?: number | null
  target_net_ayt?: number | null
  target_net_lgs?: number | null
  target_set_at?: string | null
  is_active: boolean
  phone_number: string | null
  parent_phone_number: string | null
  photo_url: string | null
  student_access_code?: string | null
  parent_access_code?: string | null
  /** İçe aktarmada karne adıyla eşleşen ek adlar. */
  import_aliases: string[]
  created_at: string
}

export type Subject = {
  id: number
  name: string
  color: string
  soru_sayisi: string
  sort_order: number
  is_active: boolean
  curriculum: Curriculum
  /** Ders bu sınıflara özel; boş dizi = ilgili müfredatın tüm sınıfları. */
  grades: Grade[]
  /** LGS puan katsayısı; YKS derslerinde null. */
  katsayi: number | null
}

export type Topic = {
  id: number
  subject_id: number
  name: string
  sort_order: number
  is_active: boolean
  /** Konu bu sınıflara özel; boş dizi = dersin uygulandığı tüm sınıflar (bkz. curriculum.ts). */
  grades: Grade[]
}

export type TopicMeasurement = {
  id: string
  student_id: string
  topic_id: number
  source: MeasurementSource
  source_label: string
  correct_count: number | null
  wrong_count: number | null
  blank_count: number | null
  accuracy_pct: number
  measured_at: string
  created_at: string
}

export type CoachDecision = {
  id: string
  student_id: string
  topic_id: number
  state: MasteryState
  note: string | null
  decided_by: string
  decided_at: string
}

export type MockExamRanks = {
  sube?: { sira?: number; katilan?: number }
  kurum?: { sira?: number; katilan?: number }
  ilce?: { sira?: number; katilan?: number }
  il?: { sira?: number; katilan?: number }
  genel?: { sira?: number; katilan?: number }
}

export type MockExam = {
  id: string
  student_id: string
  name: string
  publisher?: string | null
  exam_type: ExamType
  exam_date: string
  score?: number | null
  percentile?: number | null
  ranks?: Json | null
  coach_note?: string | null
  institution_exam_id: string | null
  created_at: string
}

export type InstitutionExam = {
  id: string
  institution_id: string
  exam_type: ExamType
  name: string
  publisher: string | null
  exam_date: string
  aliases: string[]
  created_at: string
}

export type CoachPlanFocus = {
  key: string
  label: string
  reason: string
  action: string
  metric: { kind: 'section' | 'exam_topic'; ref: string; before: number | null }
}

export type CoachPlanReview = {
  items: { key: string; outcome: 'tuttu' | 'kismen' | 'tutmadi'; after: number | null }[]
}

export type CoachPlan = {
  id: string
  student_id: string
  exam_type: ExamType
  period_from: string
  period_to: string
  focus: CoachPlanFocus[]
  student_commitment: string | null
  review: CoachPlanReview | null
  created_by: string | null
  created_at: string
}

export type MockExamSection = {
  id: string
  mock_exam_id: string
  section_name: string
  max_questions: number
  correct_count: number
  wrong_count: number
  blank_count: number
  /** Yanlışın doğruyu götürme oranı — YKS'de 4, LGS'de 3. `net` bunun üzerinden türetilir. */
  wrong_penalty: number
  net: number
}

export type ExamSubject = {
  id: number
  exam_type: ExamType
  section_name: string
  subject_id: number
  label: string
  question_count: number
  choice_group?: string | null
  sort_order: number
}

export type ExamTopic = {
  id: number
  exam_subject_id: number
  name: string
  grades: string[]
  sort_order: number
  is_active: boolean
}

export type MockExamSubjectResult = {
  id: string
  mock_exam_id: string
  exam_subject_id: number
  question_count: number
  correct_count: number
  wrong_count: number
  blank_count: number
  wrong_penalty: number
  net: number
}

export type MockExamTopicResult = {
  id: string
  mock_exam_id: string
  exam_topic_id: number
  question_count: number
  correct_count: number
  wrong_count: number
  blank_count: number
}

export type ExamTopicLink = {
  exam_topic_id: number
  topic_id: number
  is_primary: boolean
}

export type TopicExamMeasurement = {
  student_id: string
  topic_id: number
  accuracy_pct: number
  correct_count: number
  wrong_count: number
  blank_count: number
  question_count: number
  measured_at: string
  source_label: string
  exam_topic_name: string
  mock_exam_id: string
}

export type SaveExamReportPayload = {
  id?: string | null
  student_id: string
  name: string
  publisher?: string | null
  exam_type: ExamType
  exam_date: string
  institution_exam_id?: string | null
  score?: number | null
  percentile?: number | null
  ranks?: MockExamRanks | Json | null
  coach_note?: string | null
  sections?: Array<{
    section_name: string
    max_questions: number
    correct_count: number
    wrong_count: number
  }>
  subject_results?: Array<{
    exam_subject_id: number
    question_count: number
    correct_count: number
    wrong_count: number
  }>
  topic_results?: Array<{
    exam_topic_id: number
    question_count: number
    correct_count: number
    wrong_count: number
  }>
}

export type ErrorBasketItem = {
  id: string
  mock_exam_id: string
  topic_id: number | null
  error_type: ErrorType
  created_at: string
}

export type TaskType = 'konu' | 'tekrar' | 'rutin' | 'sureli_test' | 'deneme'
export type TaskOriginKind = 'elle' | 'deneme_analizi' | 'konu_haritasi' | 'gorusme' | 'oneri'
export type BlockKind = 'ders' | 'mola' | 'serbest'

export type WeeklyTask = {
  id: string
  student_id: string
  week_start: string
  day_index: number
  topic_id: number | null
  custom_label: string | null
  question_count: number
  is_exam: boolean
  completed: boolean
  created_at: string
  correct_count?: number | null
  wrong_count?: number | null
  blank_count?: number | null
  completed_at?: string | null
  task_type?: TaskType
  source?: string | null
  origin_kind?: TaskOriginKind
  origin_exam_topic_id?: number | null
  duration_min?: number | null
  start_time?: string | null
  block_kind?: BlockKind
  subject_id?: number | null
}

export type ParentSummaryLog = {
  id: string
  student_id: string
  week_start: string
  opened_at: string
  opened_by?: string | null
  channel: string
}

export type TopicWeight = {
  id: number
  exam_type: ExamType
  exam_topic_id: number
  avg_questions: number
  source: string
  year_from?: number | null
  year_to?: number | null
}

export type ExamCalendar = {
  exam: 'YKS' | 'LGS'
  exam_date: string
  updated_at: string
}

export type ScoreType = 'SAY' | 'EA' | 'SÖZ' | 'DİL' | 'TYT'

// YÖK Atlas üniversite/bölüm sıralama verisi — "Tercih Sihirbazı" ekranı.
// Ortak, salt-okunur referans (RLS: herkese açık okuma). id bigserial, program_code = ÖSYM/YÖP kodu.
export type UniversityRanking = {
  id: number
  program_code: number
  university: string
  university_type: string | null
  city: string | null
  faculty: string | null
  program: string
  degree_level: string | null
  fee_type: string | null
  education_type: string | null
  score_type: ScoreType | null
  year: number
  base_score: number | null
  base_ranking: number | null
  quota: number | null
}

// Devamsızlık takibi — yoklama listesi yok, sadece devamsızlık olayları
// kaydediliyor (bkz. supabase/schema.sql). excuse_type='yok' → mazeretsiz.
export type SessionType = 'birebir' | 'etut' | 'grup' | 'online'
export type AbsenceStatus = 'gelmedi' | 'gec_geldi' | 'erken_ayrildi'
export type ExcuseType = 'yok' | 'hastalik' | 'ailevi' | 'okul_sinav' | 'ulasim' | 'izinli' | 'diger'
export type NotifyTarget = 'ogrenci' | 'veli' | 'ikisi'

export type AttendanceRecord = {
  id: string
  student_id: string
  absence_date: string
  session_type: SessionType
  status: AbsenceStatus
  excuse_type: ExcuseType
  excuse_note: string | null
  notified_at: string | null
  notified_to: NotifyTarget | null
  created_at: string
}

// Ek Yerleştirme modülü (bkz. supabase/schema.sql). Referans tablolar yalnız service role yazar.
export type EkYerlestirmeProgrami = {
  id: number
  yil: number
  tablo: 'onlisans' | 'lisans'
  universite: string
  universite_turu: 'devlet' | 'vakif' | 'kktc' | 'yurtdisi'
  il: string | null
  fakulte: string | null
  program_kodu: number
  program_adi: string
  ogrenim_suresi: number | null
  puan_turu: 'TYT' | 'SAY' | 'EA' | 'SÖZ' | 'DİL'
  genel_ek_kont: number
  sgy_ek_kont: number
  k34_ek_kont: number
  kosul_kodlari: number[]
  en_kucuk_gk: number | null
  en_kucuk_sgy: number | null
  en_kucuk_34y: number | null
  burs_indirim: string | null
  kaynak_sayfa: number | null
  created_at: string
}

export type EkYerlestirmeKosulu = {
  yil: number
  kosul_no: number
  kisim: 1 | 2
  metin: string
}

export type VakifOgrenimUcreti = {
  id: number
  yil: number
  universite: string
  duzey: string | null
  program: string
  ucret: number | null
  aciklama: string | null
}

export type OgrenciTercihListesi = {
  id: number
  student_id: string
  yil: number
  donem: 'asil' | 'ek'
  program_kodu: number
  sira: number
  notlar: string | null
  created_at: string
}

// Supabase JS v2 generic client tipi için minimal Database şeması.
export type Json = string | number | boolean | null | { [key: string]: Json } | Json[]

type TableDef<Row> = {
  Row: Row
  Insert: Partial<Row> & Omit<Row, 'id' | 'created_at'>
  Update: Partial<Row>
  Relationships: []
}

type ViewDef<Row> = {
  Row: Row
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      institutions: TableDef<Institution>
      profiles: TableDef<Profile>
      permission_catalog: TableDef<PermissionCatalogItem>
      roles: TableDef<Role>
      memberships: TableDef<Membership>
      invitations: TableDef<Invitation>
      students: TableDef<Student>
      subjects: TableDef<Subject>
      topics: TableDef<Topic>
      topic_measurements: TableDef<TopicMeasurement>
      coach_decisions: TableDef<CoachDecision>
      mock_exams: TableDef<MockExam>
      mock_exam_sections: TableDef<MockExamSection>
      exam_subjects: TableDef<ExamSubject>
      exam_topics: TableDef<ExamTopic>
      mock_exam_subject_results: TableDef<MockExamSubjectResult>
      mock_exam_topic_results: TableDef<MockExamTopicResult>
      exam_topic_links: TableDef<ExamTopicLink>
      error_basket_items: TableDef<ErrorBasketItem>
      weekly_tasks: TableDef<WeeklyTask>
      university_rankings: TableDef<UniversityRanking>
      attendance_records: TableDef<AttendanceRecord>
      audit_log: TableDef<AuditLogEntry>
      ek_yerlestirme_programlari: TableDef<EkYerlestirmeProgrami>
      ek_yerlestirme_kosullari: TableDef<EkYerlestirmeKosulu>
      vakif_ogrenim_ucretleri: TableDef<VakifOgrenimUcreti>
      ogrenci_tercih_listeleri: TableDef<OgrenciTercihListesi>
      exam_calendar: TableDef<ExamCalendar>
      parent_summary_log: TableDef<ParentSummaryLog>
      topic_weights: TableDef<TopicWeight>
      institution_exams: TableDef<InstitutionExam>
      coach_plans: TableDef<CoachPlan>
    }
    Views: {
      topic_exam_measurements: ViewDef<TopicExamMeasurement>
    }
    Functions: {
      my_access: { Args: Record<string, never>; Returns: Json }
      invitation_by_token: { Args: { p_token: string }; Returns: Json }
      member_auth_info: {
        Args: { p_institution: string }
        Returns: { user_id: string; email: string; email_confirmed_at: string | null; last_sign_in_at: string | null }[]
      }
      remove_member: { Args: { p_membership: string }; Returns: Json }
      audit_purge: { Args: { p_before: string }; Returns: Json }
      audit_stats: { Args: Record<string, never>; Returns: Json }
      tercih_listesi_kaydet: {
        Args: { p_student_id: string; p_yil: number; p_donem: 'asil' | 'ek'; p_items: Json }
        Returns: undefined
      }
      portal_login: { Args: { p_code: string }; Returns: Json }
      portal_dashboard: { Args: { p_code: string }; Returns: Json }
      portal_set_task_completed: {
        Args: { p_code: string; p_task_id: string; p_completed: boolean }
        Returns: Json
      }
      portal_add_exam: {
        Args: {
          p_code: string
          p_name: string
          p_publisher: string | null
          p_exam_type: string
          p_exam_date: string
          p_sections: Json
        }
        Returns: Json
      }
      portal_exam_report: {
        Args: { p_code: string }
        Returns: Json
      }
      save_exam_report: {
        Args: { p_payload: Json }
        Returns: string
      }
    }
  }
}
