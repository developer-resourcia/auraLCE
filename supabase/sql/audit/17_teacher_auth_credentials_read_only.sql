-- Read-only diagnostic for Robert Quansah's Aura_Teachers credentials being
-- rejected by Supabase Auth.
--
-- Run this whole file in the intended project's Supabase SQL editor. The
-- report never returns either the plaintext default password or the Auth
-- password hash.

begin transaction isolation level repeatable read read only;

set local statement_timeout = '15s';
set local lock_timeout = '3s';

with target as (
  select lower(trim('robert.quansah@tut.auraed.edu')) as login_email
),
teacher_rows as (
  select
    teacher.id,
    lower(trim(teacher.login_email)) as login_email,
    teacher.status,
    teacher.must_change_password,
    teacher.default_password
  from public."Aura_Teachers" teacher
  cross join target
  where lower(trim(teacher.login_email)) = target.login_email
),
teacher_summary as (
  select
    count(*) as row_count,
    min(id::text)::uuid as teacher_id,
    min(login_email) as login_email,
    min(status::text) as status,
    bool_or(coalesce(must_change_password, false)) as must_change_password
  from teacher_rows
),
auth_by_email as (
  select auth_user.*
  from auth.users auth_user
  cross join target
  where lower(trim(auth_user.email)) = target.login_email
),
auth_email_summary as (
  select
    count(*) as row_count,
    min(id::text)::uuid as auth_user_id,
    min(lower(trim(email))) as auth_email,
    min(email_confirmed_at) as email_confirmed_at,
    min(last_sign_in_at) as last_sign_in_at,
    bool_or(deleted_at is not null) as is_deleted,
    bool_or(banned_until is not null and banned_until > now()) as is_banned
  from auth_by_email
),
auth_by_teacher_id as (
  select auth_user.id, lower(trim(auth_user.email)) as email
  from auth.users auth_user
  join teacher_rows teacher on teacher.id = auth_user.id
),
password_check as (
  select
    case
      when count(*) = 0 then null
      when count(*) > 1 then false
      else bool_and(
        auth_user.encrypted_password is not null
        and teacher.default_password is not null
        and extensions.crypt(teacher.default_password, auth_user.encrypted_password)
          = auth_user.encrypted_password
      )
    end as matches_default_password
  from teacher_rows teacher
  join auth_by_email auth_user on true
)
select jsonb_build_object(
  'report_version', 1,
  'collected_at', transaction_timestamp(),
  'read_only', current_setting('transaction_read_only'),
  'diagnosis', case
    when teacher.row_count = 0 then 'TEACHER_ROW_NOT_FOUND'
    when teacher.row_count > 1 then 'DUPLICATE_TEACHER_EMAIL'
    when auth_email.row_count = 0 then 'AUTH_USER_NOT_FOUND'
    when auth_email.row_count > 1 then 'DUPLICATE_AUTH_EMAIL'
    when auth_email.is_deleted then 'AUTH_USER_DELETED'
    when auth_email.is_banned then 'AUTH_USER_BANNED'
    when auth_email.email_confirmed_at is null then 'AUTH_EMAIL_NOT_CONFIRMED'
    when auth_email.auth_user_id is distinct from teacher.teacher_id then 'AUTH_USER_ID_MISMATCH'
    when password.matches_default_password is not true then 'AUTH_PASSWORD_MISMATCH'
    when teacher.status is distinct from 'Active' then 'TEACHER_NOT_ACTIVE'
    else 'AUTH_RECORDS_ALIGNED'
  end,
  'teacher', jsonb_build_object(
    'row_count', teacher.row_count,
    'id', teacher.teacher_id,
    'login_email', teacher.login_email,
    'status', teacher.status,
    'must_change_password', teacher.must_change_password
  ),
  'auth_by_email', jsonb_build_object(
    'row_count', auth_email.row_count,
    'id', auth_email.auth_user_id,
    'email', auth_email.auth_email,
    'email_confirmed', auth_email.email_confirmed_at is not null,
    'last_sign_in_at', auth_email.last_sign_in_at,
    'is_deleted', coalesce(auth_email.is_deleted, false),
    'is_banned', coalesce(auth_email.is_banned, false)
  ),
  'checks', jsonb_build_object(
    'auth_user_exists_for_teacher_id', exists (select 1 from auth_by_teacher_id),
    'auth_email_matches_teacher_email', exists (
      select 1
      from auth_by_teacher_id auth_id
      where auth_id.email = teacher.login_email
    ),
    'auth_password_matches_teacher_default', password.matches_default_password
  )
) as teacher_auth_diagnostic
from teacher_summary teacher
cross join auth_email_summary auth_email
cross join password_check password;

rollback;
