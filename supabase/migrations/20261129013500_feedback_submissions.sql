-- Feedback submissions for the UMBC Stormwater GIS application.
-- Only authenticated UMBC users can submit feedback.
-- Feedback is private and will be available to administrators
-- once administrative review functionality is implemented.

-- 1. Create the feedback table.
create table public.feedback_submissions (
  id uuid primary key default gen_random_uuid(),

  submitter_id uuid not null
    references auth.users(id) on delete restrict,

  submitted_at timestamptz not null default now(),

  category text not null
    constraint feedback_category_check check (
      category in (
        'Suggestion',
        'Bug report',
        'Usability issue',
        'Feature request',
        'Other'
      )
    ),

  message text not null
    constraint feedback_message_check check (
      char_length(message) between 1 and 4000
      and message = btrim(message, E' \t\r\n')
    )
);

-- 2. Make it efficient to look up a user's feedback.
create index feedback_submitter_idx
  on public.feedback_submissions (
    submitter_id,
    submitted_at desc
  );

-- 3. Enable database security.
alter table public.feedback_submissions
  enable row level security;

-- No direct access to feedback records.
-- Submissions must go through the controlled function below.
revoke all on table public.feedback_submissions
  from public, anon, authenticated;

-- 4. Create a secure feedback submission function.
create or replace function public.submit_feedback(
  p_category text,
  p_message text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_category text;
  v_message text;
  v_feedback_id uuid;
begin

  -- Require authentication.
  if v_user_id is null then
    raise exception using
      errcode = '42501',
      message = 'not_authenticated';
  end if;

  -- Require a verified UMBC account.
  if not private.is_umbc_user() then
    raise exception using
      errcode = '42501',
      message = 'forbidden_domain';
  end if;

  -- Clean up submitted values.
  v_category := btrim(
    coalesce(p_category, ''),
    E' \t\r\n'
  );

  v_message := btrim(
    coalesce(p_message, ''),
    E' \t\r\n'
  );

  -- Validate feedback category.
  if v_category not in (
    'Suggestion',
    'Bug report',
    'Usability issue',
    'Feature request',
    'Other'
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'invalid_input:category';
  end if;

  -- Validate message length.
  if char_length(v_message) not between 1 and 4000 then
    raise exception using
      errcode = 'P0001',
      message = 'invalid_input:message';
  end if;

  -- Save the feedback.
  insert into public.feedback_submissions (
    submitter_id,
    category,
    message
  )
  values (
    v_user_id,
    v_category,
    v_message
  )
  returning id into v_feedback_id;

  return v_feedback_id;
end;
$$;

-- 5. Only authenticated users can call this function.
revoke all on function public.submit_feedback(text, text)
  from public, anon;

grant execute on function public.submit_feedback(text, text)
  to authenticated;