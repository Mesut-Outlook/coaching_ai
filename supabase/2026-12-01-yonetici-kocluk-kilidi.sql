-- Kurum yöneticisi (members.manage) kendi kurumundaki öğrencide koçluk kilidini aşar.
-- İdempotent; Supabase SQL Editor'de çalıştırın.
create or replace function can_access_coaching(p_student uuid, p_key text)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select case
    when is_system_admin() then true
    -- Kurum yöneticisi (members.manage) kendi kurumundaki öğrencide koçluk kilidini aşar.
    when student_permission(p_student, 'members.manage') then student_permission(p_student, p_key)
    when (select s.coaching_coach_id from students s where s.id = p_student) is not null
      then (select s.coaching_coach_id from students s where s.id = p_student) = auth.uid()
    else student_permission(p_student, p_key)
  end;
$$;
revoke all on function can_access_coaching(uuid, text) from public, anon;
grant execute on function can_access_coaching(uuid, text) to authenticated;
