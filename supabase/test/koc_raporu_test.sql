-- Koç Analiz Raporu şeması: kurum denemesi bağı, tekil kısıt, koç planı.
-- save_exam_report plpgsql olduğundan gövdesi ancak ÇAĞRILINCA doğrulanır.

\set ON_ERROR_STOP on

do $t$
declare
  v_inst uuid;
  v_coach uuid := '33333333-3333-3333-3333-333333333333';
  v_student uuid;
  v_ie uuid;
  v_ie2 uuid;
  v_exam uuid;
  v_got uuid;
  v_payload jsonb;
begin
  insert into institutions (name, slug) values ('Koç Raporu Test', 'koc-raporu-test')
    on conflict (slug) do nothing;
  select id into v_inst from institutions where slug = 'koc-raporu-test';
  insert into auth.users (id, email) values (v_coach, 'kr@test.local') on conflict (id) do nothing;
  insert into profiles (id, full_name, role) values (v_coach, 'KR Koç', 'Koç') on conflict (id) do nothing;
  insert into students (coach_id, institution_id, full_name, grade, track)
    values (v_coach, v_inst, 'KR Denek', '12. Sınıf', 'SAY') returning id into v_student;
  insert into institution_exams (institution_id, exam_type, name, exam_date)
    values (v_inst, 'TYT', 'KR TYT-1', current_date) returning id into v_ie;

  -- (a) institution_exam_id ile yeni deneme
  v_payload := jsonb_build_object('student_id', v_student, 'name', 'KR TYT-1', 'exam_type', 'TYT',
    'exam_date', current_date, 'institution_exam_id', v_ie,
    'sections', jsonb_build_array(jsonb_build_object('section_name','Türkçe','max_questions',40,'correct_count',30,'wrong_count',4)));
  v_exam := save_exam_report(v_payload);
  select institution_exam_id into v_got from mock_exams where id = v_exam;
  assert v_got = v_ie, '(a) institution_exam_id yazılmadı';

  -- (b) anahtar olmadan update: değer korunur
  perform save_exam_report((v_payload - 'institution_exam_id') || jsonb_build_object('id', v_exam, 'name', 'KR TYT-1 (düz.)'));
  select institution_exam_id into v_got from mock_exams where id = v_exam;
  assert v_got = v_ie, '(b) update institution_exam_id ezdi';

  -- (c) aynı öğrenci + kurum denemesi ikinci kez
  begin
    insert into mock_exams (student_id, name, exam_type, exam_date, institution_exam_id)
      values (v_student, 'KR kopya', 'TYT', current_date, v_ie);
    assert false, '(c) unique_violation beklenirdi';
  exception when unique_violation then null;
  end;

  -- (e) başka kurumun denemesine bağlama reddedilir
  begin
    insert into institutions (name, slug) values ('KR Diğer', 'kr-diger') on conflict (slug) do nothing;
    insert into institution_exams (institution_id, exam_type, name, exam_date)
      select id, 'TYT', 'KR Diğer TYT', current_date from institutions where slug = 'kr-diger'
      returning id into v_ie2;
    begin
      perform save_exam_report(v_payload || jsonb_build_object('name', 'KR çapraz', 'institution_exam_id', v_ie2));
      assert false, '(e) başka kurum denemesi kabul edildi';
    exception when raise_exception then
      assert sqlerrm like 'Kurum denemesi%', '(e) beklenmeyen hata: ' || sqlerrm;
    end;
  end;

  -- (d) coach_plans yazımı
  insert into coach_plans (student_id, exam_type, period_from, period_to, focus)
    values (v_student, 'TYT', current_date, current_date + 14, '[{"key":"k"}]');
  assert (select count(*) from coach_plans where student_id = v_student) = 1, '(d) coach_plans';

  raise notice 'koc_raporu_test: tüm kontroller geçti';
end
$t$;
