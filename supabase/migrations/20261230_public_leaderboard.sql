-- ============================================================================
-- WITTOPIA Migration: Public Leaderboard toggle per exam + Max Streak column
-- Chạy đoạn SQL này trong Supabase Dashboard -> SQL Editor -> New Query
-- (An toàn khi chạy lại nhiều lần, không làm mất dữ liệu cũ)
-- ============================================================================

alter table public.exams
  add column if not exists public_leaderboard boolean not null default false;

alter table public.submissions
  add column if not exists max_streak int not null default 0;

-- Làm mới cache schema của PostgREST ngay lập tức
notify pgrst, 'reload schema';
