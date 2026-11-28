-- 2026-11-28 · Koç Analiz Raporu: kurum denemesi, içe aktarma alias'ları, koç planı.
-- Supabase SQL Editor'de BİR KEZ çalıştırın (tekrar çalıştırmak da güvenli).
-- İçerik supabase/schema.sql'deki bölüm 17 ve save_exam_report ile birebir aynı.
--  1) institution_exams, coach_plans tabloları + RLS
--  2) mock_exams.institution_exam_id, students.import_aliases kolonları
--  3) save_exam_report: institution_exam_id okur (anahtar yoksa update'te korunur)

-- ⚠️ mock_exams ve students mevcut tablolar: kolonlar yalnız alter ile doğar,
-- onlara dokunan indeks alter'ın ALTINDA durur.

create table if not exists institution_exams (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references institutions(id) on delete cascade,
  exam_type text not null check (exam_type in ('TYT', 'AYT', 'LGS')),
  name text not null,
  publisher text,
  exam_date date not null,
  aliases text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (institution_id, exam_type, exam_date, name)
);

alter table mock_exams add column if not exists institution_exam_id uuid references institution_exams(id) on delete set null;
create unique index if not exists mock_exams_student_inst_exam_uq
  on mock_exams(student_id, institution_exam_id) where institution_exam_id is not null;

alter table students add column if not exists import_aliases text[] not null default '{}';

create table if not exists coach_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  exam_type text not null check (exam_type in ('TYT', 'AYT', 'LGS')),
  period_from date not null,
  period_to date not null,
  focus jsonb not null default '[]',
  student_commitment text,
  review jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table coach_plans drop constraint if exists coach_plans_period_check;
alter table coach_plans add constraint coach_plans_period_check check (period_to >= period_from);
create index if not exists coach_plans_student_idx on coach_plans(student_id, created_at desc);

alter table institution_exams enable row level security;
alter table coach_plans enable row level security;

drop policy if exists "institution_exams: okuma yetkisi" on institution_exams;
create policy "institution_exams: okuma yetkisi" on institution_exams for select using (
  (select has_permission(institution_id, 'exams.view'))
);
drop policy if exists "institution_exams: yönetim yetkisi" on institution_exams;
create policy "institution_exams: yönetim yetkisi" on institution_exams for all using (
  (select has_permission(institution_id, 'exams.manage'))
) with check (
  (select has_permission(institution_id, 'exams.manage'))
);

drop policy if exists "coach_plans: okuma yetkisi" on coach_plans;
create policy "coach_plans: okuma yetkisi" on coach_plans for select using (
  (select can_access_coaching(student_id, 'reports.view'))
);
drop policy if exists "coach_plans: yönetim yetkisi" on coach_plans;
create policy "coach_plans: yönetim yetkisi" on coach_plans for all using (
  (select can_access_coaching(student_id, 'exams.manage'))
) with check (
  (select can_access_coaching(student_id, 'exams.manage'))
);

create or replace function save_exam_report(p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $fn$
declare
  v_exam_obj jsonb;
  v_exam_id uuid;
  v_student_id uuid;
  v_name text;
  v_publisher text;
  v_exam_type text;
  v_exam_date date;
  v_score numeric;
  v_percentile numeric;
  v_ranks jsonb;
  v_coach_note text;
  v_wrong_penalty numeric;
  v_inst_exam uuid;
  v_has_inst boolean;
begin
  if p_payload is null then
    raise exception 'Payload boş olamaz.';
  end if;

  -- Kök nesne veya iç içe 'exam' nesnesi desteği
  v_exam_obj := case
    when jsonb_typeof(p_payload->'exam') = 'object' then p_payload->'exam'
    else p_payload
  end;

  v_exam_id := nullif(btrim(coalesce(v_exam_obj->>'id', '')), '')::uuid;
  v_student_id := nullif(btrim(coalesce(v_exam_obj->>'student_id', '')), '')::uuid;
  v_name := btrim(coalesce(v_exam_obj->>'name', ''));
  v_publisher := nullif(btrim(coalesce(v_exam_obj->>'publisher', '')), '');
  v_exam_type := btrim(coalesce(v_exam_obj->>'exam_type', ''));
  v_exam_date := nullif(btrim(coalesce(v_exam_obj->>'exam_date', '')), '')::date;

  if v_exam_obj->>'score' is not null and btrim(v_exam_obj->>'score') <> '' then
    v_score := (v_exam_obj->>'score')::numeric;
  else
    v_score := null;
  end if;

  if v_exam_obj->>'percentile' is not null and btrim(v_exam_obj->>'percentile') <> '' then
    v_percentile := (v_exam_obj->>'percentile')::numeric;
  else
    v_percentile := null;
  end if;

  v_ranks := case
    when jsonb_typeof(v_exam_obj->'ranks') = 'object' then v_exam_obj->'ranks'
    else null
  end;

  v_coach_note := nullif(btrim(coalesce(v_exam_obj->>'coach_note', '')), '');
  -- Kurum denemesi bağı: anahtar payload'da yoksa mevcut değer korunur (update'te ezilmez).
  v_has_inst := v_exam_obj ? 'institution_exam_id';
  v_inst_exam := nullif(btrim(coalesce(v_exam_obj->>'institution_exam_id', '')), '')::uuid;

  -- Doğrulamalar
  if v_student_id is null then
    raise exception 'Öğrenci kimliği (student_id) zorunludur.';
  end if;
  if v_name = '' then
    raise exception 'Deneme adı zorunludur.';
  end if;
  if v_exam_type not in ('TYT', 'AYT', 'LGS') then
    raise exception 'Geçersiz sınav türü: %', coalesce(v_exam_type, 'null');
  end if;
  if v_exam_date is null then
    raise exception 'Sınav tarihi zorunludur.';
  end if;

  if v_inst_exam is not null and not exists (
    select 1 from institution_exams ie
    join students s on s.institution_id = ie.institution_id
    where ie.id = v_inst_exam and s.id = v_student_id and ie.exam_type = v_exam_type
  ) then
    raise exception 'Kurum denemesi bu öğrencinin kurumuna veya sınav türüne ait değil.';
  end if;

  -- Ceza katsayısı sunucuda belirlenir
  v_wrong_penalty := case when v_exam_type = 'LGS' then 3 else 4 end;

  -- Bölüm doğrulama: D + Y <= S ve negatif olmama kontrolü
  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_payload->'sections', '[]'::jsonb))
      as x(section_name text, max_questions int, correct_count int, wrong_count int)
    where coalesce(x.correct_count, 0) < 0
       or coalesce(x.wrong_count, 0) < 0
       or coalesce(x.max_questions, 0) <= 0
       or (coalesce(x.correct_count, 0) + coalesce(x.wrong_count, 0)) > x.max_questions
  ) then
    raise exception 'Bölüm sonuçlarında geçersiz soru sayısı veya D+Y > S ihlali.';
  end if;

  -- Alt ders doğrulama: D + Y <= S kontrolü
  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_payload->'subject_results', '[]'::jsonb))
      as x(exam_subject_id int, question_count int, correct_count int, wrong_count int)
    where coalesce(x.correct_count, 0) < 0
       or coalesce(x.wrong_count, 0) < 0
       or coalesce(x.question_count, 0) <= 0
       or (coalesce(x.correct_count, 0) + coalesce(x.wrong_count, 0)) > x.question_count
  ) then
    raise exception 'Alt ders sonuçlarında geçersiz soru sayısı veya D+Y > S ihlali.';
  end if;

  -- Konu doğrulama: D + Y <= S kontrolü
  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_payload->'topic_results', '[]'::jsonb))
      as x(exam_topic_id int, question_count int, correct_count int, wrong_count int)
    where coalesce(x.correct_count, 0) < 0
       or coalesce(x.wrong_count, 0) < 0
       or coalesce(x.question_count, 0) <= 0
       or (coalesce(x.correct_count, 0) + coalesce(x.wrong_count, 0)) > x.question_count
  ) then
    raise exception 'Konu sonuçlarında geçersiz soru sayısı veya D+Y > S ihlali.';
  end if;

  -- 1. mock_exams upsert
  if v_exam_id is null then
    insert into mock_exams (
      student_id, name, publisher, exam_type, exam_date,
      score, percentile, ranks, coach_note, institution_exam_id
    ) values (
      v_student_id, v_name, v_publisher, v_exam_type, v_exam_date,
      v_score, v_percentile, v_ranks, v_coach_note, v_inst_exam
    ) returning id into v_exam_id;
  else
    update mock_exams set
      student_id = v_student_id,
      name = v_name,
      publisher = v_publisher,
      exam_type = v_exam_type,
      exam_date = v_exam_date,
      score = v_score,
      percentile = v_percentile,
      ranks = v_ranks,
      coach_note = v_coach_note,
      institution_exam_id = case when v_has_inst then v_inst_exam else institution_exam_id end
    where id = v_exam_id;

    if not found then
      insert into mock_exams (
        id, student_id, name, publisher, exam_type, exam_date,
        score, percentile, ranks, coach_note, institution_exam_id
      ) values (
        v_exam_id, v_student_id, v_name, v_publisher, v_exam_type, v_exam_date,
        v_score, v_percentile, v_ranks, v_coach_note, v_inst_exam
      );
    end if;
  end if;

  -- 2. mock_exam_sections upsert + silinenleri temizleme
  insert into mock_exam_sections (
    mock_exam_id, section_name, max_questions,
    correct_count, wrong_count, blank_count, wrong_penalty
  )
  select
    v_exam_id,
    x.section_name,
    x.max_questions,
    coalesce(x.correct_count, 0),
    coalesce(x.wrong_count, 0),
    (x.max_questions - coalesce(x.correct_count, 0) - coalesce(x.wrong_count, 0)),
    v_wrong_penalty
  from jsonb_to_recordset(coalesce(p_payload->'sections', '[]'::jsonb))
    as x(section_name text, max_questions int, correct_count int, wrong_count int)
  on conflict (mock_exam_id, section_name) do update set
    max_questions = excluded.max_questions,
    correct_count = excluded.correct_count,
    wrong_count = excluded.wrong_count,
    blank_count = excluded.blank_count,
    wrong_penalty = excluded.wrong_penalty;

  delete from mock_exam_sections
  where mock_exam_id = v_exam_id
    and not exists (
      select 1
      from jsonb_to_recordset(coalesce(p_payload->'sections', '[]'::jsonb)) as x(section_name text)
      where x.section_name = mock_exam_sections.section_name
    );

  -- 3. mock_exam_subject_results upsert + silinenleri temizleme
  insert into mock_exam_subject_results (
    mock_exam_id, exam_subject_id, question_count,
    correct_count, wrong_count, wrong_penalty
  )
  select
    v_exam_id,
    x.exam_subject_id,
    x.question_count,
    coalesce(x.correct_count, 0),
    coalesce(x.wrong_count, 0),
    v_wrong_penalty
  from jsonb_to_recordset(coalesce(p_payload->'subject_results', '[]'::jsonb))
    as x(exam_subject_id int, question_count int, correct_count int, wrong_count int)
  on conflict (mock_exam_id, exam_subject_id) do update set
    question_count = excluded.question_count,
    correct_count = excluded.correct_count,
    wrong_count = excluded.wrong_count,
    wrong_penalty = excluded.wrong_penalty;

  delete from mock_exam_subject_results
  where mock_exam_id = v_exam_id
    and not exists (
      select 1
      from jsonb_to_recordset(coalesce(p_payload->'subject_results', '[]'::jsonb)) as x(exam_subject_id int)
      where x.exam_subject_id = mock_exam_subject_results.exam_subject_id
    );

  -- 4. mock_exam_topic_results upsert + silinenleri temizleme
  insert into mock_exam_topic_results (
    mock_exam_id, exam_topic_id, question_count,
    correct_count, wrong_count
  )
  select
    v_exam_id,
    x.exam_topic_id,
    x.question_count,
    coalesce(x.correct_count, 0),
    coalesce(x.wrong_count, 0)
  from jsonb_to_recordset(coalesce(p_payload->'topic_results', '[]'::jsonb))
    as x(exam_topic_id int, question_count int, correct_count int, wrong_count int)
  on conflict (mock_exam_id, exam_topic_id) do update set
    question_count = excluded.question_count,
    correct_count = excluded.correct_count,
    wrong_count = excluded.wrong_count;

  delete from mock_exam_topic_results
  where mock_exam_id = v_exam_id
    and not exists (
      select 1
      from jsonb_to_recordset(coalesce(p_payload->'topic_results', '[]'::jsonb)) as x(exam_topic_id int)
      where x.exam_topic_id = mock_exam_topic_results.exam_topic_id
    );

  return v_exam_id;
end;
$fn$;
revoke all on function save_exam_report(jsonb) from public, anon;
grant execute on function save_exam_report(jsonb) to authenticated;
