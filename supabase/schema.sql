-- ============================================================================
-- QUZIA v2 — Supabase Schema (3 Dạng Câu Hỏi + LaTeX + Storage + Anti-Cheat RLS)
-- Chạy toàn bộ file này trong Supabase Dashboard -> SQL Editor -> New Query
-- (Hỗ trợ chạy lại an toàn trên database cũ)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES (Phân quyền Giáo viên / Học sinh)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text,
  role text not null default 'student' check (role in ('teacher', 'student')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'teacher'
  )
  or coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'teacher', false);
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is not null then
    insert into public.profiles (id, email, full_name, role)
    values (
      new.id,
      lower(new.email),
      coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
      'student'
    )
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

drop policy if exists "profiles_read_own_or_teacher" on public.profiles;
create policy "profiles_read_own_or_teacher"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_teacher());

-- 2. EXAMS (Thông tin phòng thi - KHÔNG chứa đáp án)
create table if not exists public.exams (
  id text primary key,
  code text not null unique,
  title text not null,
  subject text not null default 'KHÁC',
  theme text not null default 'abyss' check (theme in ('abyss', 'storm', 'aurora', 'cosmos')),
  is_live boolean not null default true,
  duration_minutes int not null default 15 check (duration_minutes >= 1 and duration_minutes <= 240),
  shuffle_questions boolean not null default false,
  shuffle_options boolean not null default false,
  show_answers_after_submit boolean not null default true,
  public_leaderboard boolean not null default false,
  max_attempts int not null default 1 check (max_attempts >= 0),
  open_at timestamptz,
  close_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.exams add column if not exists shuffle_options boolean not null default false;
alter table public.exams add column if not exists public_leaderboard boolean not null default false;
alter table public.exams add column if not exists open_at timestamptz;
alter table public.exams add column if not exists close_at timestamptz;

alter table public.exams enable row level security;

drop policy if exists "exams_public_live_read" on public.exams;
create policy "exams_public_live_read"
  on public.exams for select
  to anon, authenticated
  using (is_live = true or public.is_teacher());

drop policy if exists "exams_teacher_all" on public.exams;
create policy "exams_teacher_all"
  on public.exams for all
  to authenticated
  using (public.is_teacher())
  with check (public.is_teacher());

-- 3. QUESTIONS (Nội dung câu hỏi 3 dạng MCQ / TRUE_FALSE / SHORT_ANSWER - KHÔNG CÓ ĐÁP ÁN)
create table if not exists public.questions (
  id text primary key,
  exam_id text not null references public.exams(id) on delete cascade,
  order_index int not null default 0,
  question_type text not null default 'MCQ' check (question_type in ('MCQ', 'TRUE_FALSE', 'SHORT_ANSWER')),
  text text not null,
  passage text,
  option_a text default '',
  option_b text default '',
  option_c text default '',
  option_d text default '',
  statements jsonb,
  image_url text,
  needs_image boolean not null default false
);

alter table public.questions add column if not exists question_type text not null default 'MCQ';
alter table public.questions add column if not exists passage text;
alter table public.questions add column if not exists statements jsonb;
alter table public.questions add column if not exists image_url text;
alter table public.questions add column if not exists needs_image boolean not null default false;
alter table public.questions alter column option_a drop not null;
alter table public.questions alter column option_b drop not null;
alter table public.questions alter column option_c drop not null;
alter table public.questions alter column option_d drop not null;

create index if not exists idx_questions_exam_order on public.questions(exam_id, order_index);

alter table public.questions enable row level security;

drop policy if exists "questions_read_live_or_teacher" on public.questions;
create policy "questions_read_live_or_teacher"
  on public.questions for select
  to anon, authenticated
  using (
    public.is_teacher()
    or exists (
      select 1 from public.exams e
      where e.id = questions.exam_id and e.is_live = true
    )
  );

drop policy if exists "questions_teacher_write" on public.questions;
create policy "questions_teacher_write"
  on public.questions for all
  to authenticated
  using (public.is_teacher())
  with check (public.is_teacher());

-- 4. QUESTION_ANSWERS (ĐÁP ÁN CHUẨN - KHÓA CHẶT CHỐNG SOI F12)
create table if not exists public.question_answers (
  question_id text primary key references public.questions(id) on delete cascade,
  exam_id text not null references public.exams(id) on delete cascade,
  correct_option text check (correct_option is null or correct_option in ('A', 'B', 'C', 'D')),
  true_false_answers jsonb,
  short_answers text[],
  explanation text
);

alter table public.question_answers alter column correct_option drop not null;
alter table public.question_answers add column if not exists true_false_answers jsonb;
alter table public.question_answers add column if not exists short_answers text[];
alter table public.question_answers add column if not exists explanation text;

create index if not exists idx_question_answers_exam on public.question_answers(exam_id);

alter table public.question_answers enable row level security;

drop policy if exists "question_answers_teacher_only" on public.question_answers;
create policy "question_answers_teacher_only"
  on public.question_answers for all
  to authenticated
  using (public.is_teacher())
  with check (public.is_teacher());

-- 5. SUBMISSIONS (Bài làm & Giám sát thời gian thực)
create table if not exists public.submissions (
  id text primary key,
  exam_id text not null references public.exams(id) on delete cascade,
  exam_code text not null,
  student_uid uuid not null,
  student_name text not null,
  student_class text not null default '',
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  answers jsonb not null default '{}'::jsonb,
  flagged_ids text[] not null default '{}',
  correct_count int not null default 0,
  total_questions int not null default 0,
  score numeric(5, 2) not null default 0,
  duration_seconds int not null default 0,
  tab_leaves int not null default 0,
  max_streak int not null default 0,
  started_at timestamptz not null default now(),
  submitted_at timestamptz
);

alter table public.submissions add column if not exists max_streak int not null default 0;

create index if not exists idx_submissions_exam on public.submissions(exam_id);
create index if not exists idx_submissions_student on public.submissions(student_uid, exam_id);

alter table public.submissions enable row level security;

create or replace function public.protect_submission_grading()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('service_role', 'postgres') or public.is_teacher() then
    return new;
  end if;

  if old.status = 'submitted' then
    raise exception 'Cannot modify a submitted exam';
  end if;

  new.status := 'in_progress';
  new.score := old.score;
  new.correct_count := old.correct_count;
  new.submitted_at := null;
  new.student_uid := old.student_uid;
  new.exam_id := old.exam_id;
  if new.tab_leaves < old.tab_leaves then
    new.tab_leaves := old.tab_leaves;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_submission_grading on public.submissions;
create trigger trg_protect_submission_grading
  before update on public.submissions
  for each row execute procedure public.protect_submission_grading();

drop policy if exists "submissions_read_own_or_teacher" on public.submissions;
create policy "submissions_read_own_or_teacher"
  on public.submissions for select
  to authenticated
  using (student_uid = auth.uid() or public.is_teacher());

drop policy if exists "submissions_student_insert" on public.submissions;
create policy "submissions_student_insert"
  on public.submissions for insert
  to authenticated
  with check (
    student_uid = auth.uid()
    and status = 'in_progress'
    and score = 0
    and correct_count = 0
    and exists (
      select 1 from public.exams e
      where e.id = submissions.exam_id
        and e.is_live = true
        and (
          e.max_attempts = 0
          or (
            select count(*) from public.submissions s
            where s.exam_id = e.id
              and s.student_uid = auth.uid()
              and s.status = 'submitted'
          ) < e.max_attempts
        )
    )
  );

drop policy if exists "submissions_student_update_progress" on public.submissions;
create policy "submissions_student_update_progress"
  on public.submissions for update
  to authenticated
  using (student_uid = auth.uid() and status = 'in_progress')
  with check (student_uid = auth.uid() and status = 'in_progress');

drop policy if exists "submissions_teacher_all" on public.submissions;
create policy "submissions_teacher_all"
  on public.submissions for all
  to authenticated
  using (public.is_teacher())
  with check (public.is_teacher());

-- 6. SUPABASE STORAGE BUCKET CHO ẢNH CÂU HỎI (exam-images)
insert into storage.buckets (id, name, public)
values ('exam-images', 'exam-images', true)
on conflict (id) do nothing;

drop policy if exists "exam_images_public_read" on storage.objects;
create policy "exam_images_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'exam-images');

drop policy if exists "exam_images_teacher_upload" on storage.objects;
create policy "exam_images_teacher_upload"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'exam-images' and public.is_teacher());

drop policy if exists "exam_images_teacher_delete" on storage.objects;
create policy "exam_images_teacher_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'exam-images' and public.is_teacher());

-- 7. CẤP QUYỀN BẢNG (TABLE GRANTS) CHO SERVICE_ROLE, AUTHENTICATED & ANON
-- (Bắt buộc trên các dự án Supabase mới — RLS vẫn khóa chặt ở tầng dòng!)
grant usage on schema public to anon, authenticated, service_role;

-- Service Role (Server API routes: /api/submit-exam, /api/teacher/*, /api/student/*)
grant all on table public.profiles to service_role;
grant all on table public.exams to service_role;
grant all on table public.questions to service_role;
grant all on table public.question_answers to service_role;
grant all on table public.submissions to service_role;

-- Authenticated users (Giáo viên & Học sinh Anonymous Auth — bị kiểm soát bởi RLS)
grant select on table public.profiles to authenticated;
grant select, insert, update, delete on table public.exams to authenticated;
grant select, insert, update, delete on table public.questions to authenticated;
grant select, insert, update, delete on table public.question_answers to authenticated;
grant select, insert, update, delete on table public.submissions to authenticated;

-- Anon (chỉ đọc đề mở và câu hỏi không có đáp án; TUYỆT ĐỐI không grant question_answers / submissions / profiles)
grant select on table public.exams to anon;
grant select on table public.questions to anon;

-- Quyền gọi hàm kiểm tra giáo viên
grant execute on function public.is_teacher() to anon, authenticated, service_role;

-- Làm mới cache schema của PostgREST ngay lập tức
notify pgrst, 'reload schema';

-- 8. BẬT SUPABASE REALTIME CHO SUBMISSIONS & EXAMS
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'submissions'
  ) then
    alter publication supabase_realtime add table public.submissions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'exams'
  ) then
    alter publication supabase_realtime add table public.exams;
  end if;
end $$;
