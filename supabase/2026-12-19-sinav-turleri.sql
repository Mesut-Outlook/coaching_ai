-- ===========================================================================
-- Yeni Sınav Türleri: 9 GİS, 10 GİS, 11 GİS, 12 GİS, 7 LGS, 8 LGS (2026-12-19)
-- İdempotenttir — Supabase SQL Editor'de güvenle tekrar çalıştırılabilir.
-- ===========================================================================

alter table mock_exams drop constraint if exists mock_exams_exam_type_check;
alter table mock_exams add constraint mock_exams_exam_type_check
  check (exam_type in ('TYT', 'AYT', '9 GİS', '10 GİS', '11 GİS', '12 GİS', 'LGS', '7 LGS', '8 LGS'));

alter table exam_subjects drop constraint if exists exam_subjects_exam_type_check;
alter table exam_subjects add constraint exam_subjects_exam_type_check
  check (exam_type in ('TYT', 'AYT', '9 GİS', '10 GİS', '11 GİS', '12 GİS', 'LGS', '7 LGS', '8 LGS'));

alter table topic_weights drop constraint if exists topic_weights_exam_type_check;
alter table topic_weights add constraint topic_weights_exam_type_check
  check (exam_type in ('TYT', 'AYT', '9 GİS', '10 GİS', '11 GİS', '12 GİS', 'LGS', '7 LGS', '8 LGS'));

alter table institution_exams drop constraint if exists institution_exams_exam_type_check;
alter table institution_exams add constraint institution_exams_exam_type_check
  check (exam_type in ('TYT', 'AYT', '9 GİS', '10 GİS', '11 GİS', '12 GİS', 'LGS', '7 LGS', '8 LGS'));

alter table coach_plans drop constraint if exists coach_plans_exam_type_check;
alter table coach_plans add constraint coach_plans_exam_type_check
  check (exam_type in ('TYT', 'AYT', '9 GİS', '10 GİS', '11 GİS', '12 GİS', 'LGS', '7 LGS', '8 LGS'));


create or replace function portal_dashboard(p_code text)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $fn$
declare
  v_student_id uuid;
  v_role text;
  v_week date;
  v_result json;
begin
  select r.student_id, r.portal_role into v_student_id, v_role
  from portal_resolve_code(p_code) r;

  if v_student_id is null then
    return json_build_object('ok', false, 'error', 'Geçersiz erişim kodu.');
  end if;

  select coalesce(
    (select wt.week_start from weekly_tasks wt
      where wt.student_id = v_student_id
        and wt.week_start = date_trunc('week', current_date)::date
      limit 1),
    (select max(wt.week_start) from weekly_tasks wt where wt.student_id = v_student_id)
  ) into v_week;

  select json_build_object(
    'ok', true,
    'role', v_role,
    'week_start', v_week,
    'is_current_week', (v_week = date_trunc('week', current_date)::date),
    'student', (
      select json_build_object(
        'id', s.id, 'full_name', s.full_name, 'grade', s.grade, 'track', s.track,
        'target_program', s.target_program, 'target_ranking', s.target_ranking,
        'photo_url', s.photo_url,
        'institution_name', (select i.name from institutions i where i.id = s.institution_id)
      ) from students s where s.id = v_student_id
    ),
    'my_week', (
      select json_build_object(
        'total_tasks', coalesce((select count(*) from weekly_tasks wt where wt.student_id = v_student_id and wt.week_start = v_week and wt.block_kind = 'ders'), 0),
        'completed_tasks', coalesce((select count(*) from weekly_tasks wt where wt.student_id = v_student_id and wt.week_start = v_week and wt.completed = true and wt.block_kind = 'ders'), 0),
        'target_net', case
          when s.grade in ('7. Sınıf', '8. Sınıf') then s.target_net_lgs
          else coalesce(s.target_net_tyt, s.target_net_ayt)
        end,
        'latest_net', (
          select case
            when me.exam_type in ('LGS', '7 LGS', '8 LGS') then (
              select round(coalesce(sum(
                case
                  when ms.section_name in ('Türkçe', 'Matematik', 'Fen Bilimleri') then ms.net * 4
                  else ms.net * 1
                end
              ), 0), 2)
              from mock_exam_sections ms
              where ms.mock_exam_id = me.id
            )
            else (
              select round(coalesce(sum(ms.net), 0), 2)
              from mock_exam_sections ms
              where ms.mock_exam_id = me.id
            )
          end
          from mock_exams me
          where me.student_id = v_student_id
          order by me.exam_date desc, me.created_at desc
          limit 1
        ),
        'latest_exam_type', (
          select me.exam_type
          from mock_exams me
          where me.student_id = v_student_id
          order by me.exam_date desc, me.created_at desc
          limit 1
        ),
        'days_to_exam', (
          select (ec.exam_date - current_date)
          from exam_calendar ec
          where ec.exam = case when s.grade in ('7. Sınıf', '8. Sınıf') then 'LGS' else 'YKS' end
          limit 1
        ),
        'coach_latest_note', (
          select cd.note
          from coach_decisions cd
          where cd.student_id = v_student_id
            and coalesce(btrim(cd.note), '') <> ''
          order by cd.decided_at desc
          limit 1
        ),
        'focus_topics', coalesce((
          select json_agg(distinct coalesce(wt.custom_label, tp.name, 'Görev'))
          from weekly_tasks wt
          left join topics tp on tp.id = wt.topic_id
          where wt.student_id = v_student_id and wt.week_start = v_week and wt.block_kind = 'ders'
        ), '[]'::json),
        'improved_topics', coalesce((
          select json_agg(distinct jsonb_build_object('topic_name', tp.name, 'subject_name', sb.name))
          from weekly_tasks wt
          join topics tp on tp.id = wt.topic_id
          left join subjects sb on sb.id = tp.subject_id
          where wt.student_id = v_student_id
            and wt.week_start = v_week
            and wt.completed = true
            and wt.block_kind = 'ders'
            and wt.correct_count is not null
            and wt.question_count > 0
            and (wt.correct_count::numeric / wt.question_count) >= 0.7
        ), '[]'::json)
      ) from students s where s.id = v_student_id
    ),
    'tasks', coalesce((
      select json_agg(t order by t.day_index, t.start_time nulls last, t.created_at) from (
        select wt.id, wt.day_index, wt.week_start, wt.question_count,
               wt.is_exam, wt.completed, wt.created_at,
               wt.start_time, wt.duration_min, wt.block_kind,
               coalesce(wt.custom_label, tp.name, 'Görev') as label,
               coalesce(sb_direct.name, sb_tp.name) as subject_name
        from weekly_tasks wt
        left join topics tp on tp.id = wt.topic_id
        left join subjects sb_tp on sb_tp.id = tp.subject_id
        left join subjects sb_direct on sb_direct.id = wt.subject_id
        where wt.student_id = v_student_id and wt.week_start = v_week
      ) t
    ), '[]'::json),
    'exams', coalesce((
      select json_agg(e order by e.exam_date desc, e.created_at desc) from (
        select me.id, me.name, me.publisher, me.exam_type, me.exam_date, me.created_at,
          coalesce((select sum(ms.net) from mock_exam_sections ms where ms.mock_exam_id = me.id), 0) as total_net,
          coalesce((
            select json_agg(json_build_object(
              'section_name', ms.section_name, 'max_questions', ms.max_questions,
              'correct_count', ms.correct_count, 'wrong_count', ms.wrong_count,
              'blank_count', ms.blank_count, 'net', ms.net
            ) order by ms.section_name)
            from mock_exam_sections ms where ms.mock_exam_id = me.id
          ), '[]'::json) as sections
        from mock_exams me
        where me.student_id = v_student_id
        order by me.exam_date desc, me.created_at desc
        limit 20
      ) e
    ), '[]'::json),
    'attendance', coalesce((
      select json_agg(a order by a.absence_date desc) from (
        select ar.id, ar.absence_date, ar.session_type, ar.status,
               ar.excuse_type, ar.excuse_note
        from attendance_records ar
        where ar.student_id = v_student_id
        order by ar.absence_date desc
        limit 50
      ) a
    ), '[]'::json)
  ) into v_result;

  return v_result;
end;
$fn$;
grant execute on function portal_dashboard(text) to anon, authenticated;

create or replace function portal_add_exam(
  p_code text,
  p_name text,
  p_publisher text,
  p_exam_type text,
  p_exam_date date,
  p_sections jsonb
)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_student_id uuid;
  v_role text;
  v_exam_id uuid;
  v_bad int;
  -- Yanlış cezası istemciden alınmaz (güvenilmez girdi olur) — sınav türünden
  -- sunucuda türetilir: LGS'te 3 yanlış, YKS'de (TYT/AYT) 4 yanlış 1 doğruyu götürür.
  v_penalty numeric;
begin
  select r.student_id, r.portal_role into v_student_id, v_role
  from portal_resolve_code(p_code) r;

  if v_student_id is null then
    return json_build_object('ok', false, 'error', 'Geçersiz erişim kodu.');
  end if;
  if v_role <> 'ogrenci' then
    return json_build_object('ok', false, 'error', 'Veli deneme sonucu giremez.');
  end if;

  -- Bkz. portal_set_task_completed: aktör damgası olmadan öğrencinin girdiği
  -- deneme logda 'sistem' görünür.
  perform set_config('app.actor', 'ogrenci:' || v_student_id, true);
  if coalesce(btrim(p_name), '') = '' then
    return json_build_object('ok', false, 'error', 'Sınav adı gerekli.');
  end if;
  if p_exam_type not in ('TYT', 'AYT', '9 GİS', '10 GİS', '11 GİS', '12 GİS', 'LGS', '7 LGS', '8 LGS') then
    return json_build_object('ok', false, 'error', 'Geçersiz sınav türü.');
  end if;
  if p_exam_date is null or p_exam_date > current_date then
    return json_build_object('ok', false, 'error', 'Sınav tarihi bugünden ileri olamaz.');
  end if;
  v_penalty := case when p_exam_type in ('LGS', '7 LGS', '8 LGS') then 3 else 4 end;

  select count(*) into v_bad
  from jsonb_to_recordset(coalesce(p_sections, '[]'::jsonb))
    as x(section_name text, max_questions int, correct_count int, wrong_count int, blank_count int)
  where coalesce(x.correct_count,0) < 0 or coalesce(x.wrong_count,0) < 0 or coalesce(x.blank_count,0) < 0
     or coalesce(x.correct_count,0) + coalesce(x.wrong_count,0) + coalesce(x.blank_count,0)
        > coalesce(x.max_questions, 0);
  if v_bad > 0 then
    return json_build_object('ok', false, 'error', 'Doğru + yanlış + boş, soru sayısını aşamaz.');
  end if;

  insert into mock_exams (student_id, name, publisher, exam_type, exam_date)
  values (v_student_id, btrim(p_name), nullif(btrim(coalesce(p_publisher, '')), ''), p_exam_type, p_exam_date)
  returning id into v_exam_id;

  insert into mock_exam_sections (mock_exam_id, section_name, max_questions, correct_count, wrong_count, blank_count, wrong_penalty)
  select v_exam_id, x.section_name, x.max_questions,
         coalesce(x.correct_count,0), coalesce(x.wrong_count,0), coalesce(x.blank_count,0), v_penalty
  from jsonb_to_recordset(coalesce(p_sections, '[]'::jsonb))
    as x(section_name text, max_questions int, correct_count int, wrong_count int, blank_count int);

  return json_build_object('ok', true, 'exam_id', v_exam_id);
end;
$$;
grant execute on function portal_add_exam(text, text, text, text, date, jsonb) to anon, authenticated;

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
  if v_exam_type not in ('TYT', 'AYT', '9 GİS', '10 GİS', '11 GİS', '12 GİS', 'LGS', '7 LGS', '8 LGS') then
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
  v_wrong_penalty := case when v_exam_type in ('LGS', '7 LGS', '8 LGS') then 3 else 4 end;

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
