-- ============================================================================
-- PitchMind FM — Supabase PostgreSQL Permanent Free Storage Schema
-- Chạy 1 lần duy nhất trong Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

-- 1. Bảng Tài khoản HLV (mật khẩu đã băm PBKDF2-SHA512 120.000 vòng từ Backend)
create table if not exists public.pm_users (
  user_id text primary key,
  username text not null,
  username_lower text not null unique,
  password_hash text not null,
  created_at bigint not null
);

-- 2. Bảng 5 Ô Lưu Tiến Trình Theo Tài Khoản (kèm chữ ký toàn vẹn SHA-256)
create table if not exists public.pm_saves (
  user_id text not null references public.pm_users(user_id) on delete cascade,
  slot_id text not null check (slot_id in ('slot_1', 'slot_2', 'slot_3', 'slot_4', 'slot_5')),
  hash text not null,
  summary jsonb not null,
  payload jsonb not null,
  updated_at bigint not null,
  primary key (user_id, slot_id)
);

create index if not exists idx_pm_saves_user_updated
  on public.pm_saves (user_id, updated_at desc);

-- 3. Bảng Vàng HLV Toàn Cầu (đã lọc chống gian lận từ Backend)
create table if not exists public.pm_leaderboard (
  user_id text primary key references public.pm_users(user_id) on delete cascade,
  username text not null,
  manager_name text not null,
  club_name text not null,
  season_year integer not null,
  trophies_count integer not null,
  manager_reputation integer not null,
  score integer not null,
  updated_at bigint not null
);

create index if not exists idx_pm_leaderboard_score
  on public.pm_leaderboard (score desc);

-- 4. Bảng Đấu trường PvP Chiến thuật Trực tuyến (ELO + Đội hình 4 lớp)
create table if not exists public.pm_pvp_squads (
  user_id text primary key references public.pm_users(user_id) on delete cascade,
  username text not null,
  manager_name text not null,
  club_id text not null,
  club_name text not null,
  formation_id text not null,
  style_id text not null,
  avg_ovr integer not null default 75,
  elo integer not null default 1000,
  wins integer not null default 0,
  draws integer not null default 0,
  losses integer not null default 0,
  tactics jsonb not null,
  updated_at bigint not null
);

create index if not exists idx_pm_pvp_elo
  on public.pm_pvp_squads (elo desc);

-- ============================================================================
-- BẢO MẬT TỐI ĐA: Bật Row Level Security (RLS) & KHÓA 100% truy cập công khai
-- Chỉ Backend Node.js (dùng service_role key bí mật) mới được đọc/ghi bảng!
-- ============================================================================
alter table public.pm_users enable row level security;
alter table public.pm_saves enable row level security;
alter table public.pm_leaderboard enable row level security;
alter table public.pm_pvp_squads enable row level security;
