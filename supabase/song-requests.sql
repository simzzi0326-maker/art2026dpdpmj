-- 수업 신청곡(song.html)용 Supabase 설정
-- Supabase 대시보드 > SQL Editor > New query 에 이 파일 전체를 붙여 넣고 Run 을 누르세요.
-- 여러 번 실행해도 괜찮습니다. 실시간 퀴즈(live-quiz.sql)를 먼저 실행해 두어야 합니다(선생님 PIN을 함께 씀).
--
-- 학생은 학번·이름·가수·제목을 적어 신청합니다. 학번은 선생님만 볼 수 있고,
-- 다른 학생에게는 이름과 곡만 보입니다. 표는 아무도 직접 읽거나 쓸 수 없고, 아래 함수로만 다룹니다.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.song_requests (
  id           bigint generated always as identity primary key,
  student_no   text not null check (student_no ~ '^[0-9]{4,6}$'),
  student_name text not null check (char_length(student_name) between 2 and 10),
  artist       text not null check (char_length(artist) between 1 and 60),
  title        text not null check (char_length(title) between 1 and 80),
  status       text not null default 'wait' check (status in ('wait','played')),
  created_at   timestamptz not null default now(),
  played_at    timestamptz
);
alter table public.song_requests enable row level security;
-- 정책을 만들지 않으므로 학생이 표를 직접 읽거나 바꿀 수 없습니다.

-- 학생: 신청하기
create or replace function public.song_add(p_no text, p_name text, p_artist text, p_title text)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare
  v_no text := btrim(coalesce(p_no,''));
  v_name text := btrim(coalesce(p_name,''));
  v_artist text := regexp_replace(btrim(coalesce(p_artist,'')), '\s+', ' ', 'g');
  v_title text := regexp_replace(btrim(coalesce(p_title,'')), '\s+', ' ', 'g');
  v_id bigint;
begin
  if v_no !~ '^[0-9]{4,6}$' then raise exception '학번은 숫자 4~6자리로 적어 주세요 (예: 20315)'; end if;
  if char_length(v_name) not between 2 and 10 then raise exception '이름을 2~10글자로 적어 주세요'; end if;
  if char_length(v_artist) not between 1 and 60 then raise exception '가수 이름을 적어 주세요'; end if;
  if char_length(v_title) not between 1 and 80 then raise exception '노래 제목을 적어 주세요'; end if;
  -- 오래된 신청은 이때 함께 지웁니다
  delete from song_requests where created_at < now() - interval '30 days';
  if (select count(*) from song_requests where student_no = v_no and status = 'wait') >= 2 then
    raise exception '아직 재생되지 않은 신청곡이 2곡 있어요. 재생된 뒤에 다시 신청해 주세요';
  end if;
  if exists (select 1 from song_requests
             where status = 'wait'
               and lower(replace(artist,' ','')) = lower(replace(v_artist,' ',''))
               and lower(replace(title,' ',''))  = lower(replace(v_title,' ',''))) then
    raise exception '이미 신청 목록에 있는 곡이에요';
  end if;
  insert into song_requests(student_no, student_name, artist, title)
  values (v_no, v_name, v_artist, v_title) returning id into v_id;
  return v_id;
end $$;

-- 학생: 신청 목록 보기 (학번은 빼고 보여 줌). 기다리는 곡 + 오늘 재생한 곡
create or replace function public.song_queue()
returns table(id bigint, student_name text, artist text, title text, status text, created_at timestamptz)
language sql security definer set search_path = public as $$
  select id, student_name, artist, title, status, created_at
    from song_requests
   where status = 'wait' or played_at > now() - interval '12 hours'
   order by (status = 'played'), case when status = 'wait' then created_at end asc, played_at desc
   limit 200;
$$;

-- 선생님 PIN 확인 (live-quiz.sql 의 quiz_settings 를 함께 씀)
create or replace function public.song_teacher_ok(p_pin text)
returns boolean language sql security definer set search_path = public, extensions as $$
  select p_pin is not null and exists (select 1 from quiz_settings s where s.teacher_pin_hash = crypt(p_pin, s.teacher_pin_hash));
$$;

-- 선생님: 전체 목록(학번 포함)
create or replace function public.song_teacher_list(p_pin text)
returns setof public.song_requests
language plpgsql security definer set search_path = public as $$
begin
  if not song_teacher_ok(p_pin) then raise exception '선생님 PIN이 맞지 않아요'; end if;
  return query
    select * from song_requests
     where status = 'wait' or played_at > now() - interval '7 days'
     order by (status = 'played'), case when status = 'wait' then created_at end asc, played_at desc
     limit 500;
end $$;

-- 선생님: 재생함 / 다시 대기로
create or replace function public.song_set_status(p_pin text, p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not song_teacher_ok(p_pin) then raise exception '선생님 PIN이 맞지 않아요'; end if;
  if p_status not in ('wait','played') then raise exception '잘못된 상태예요'; end if;
  update song_requests
     set status = p_status, played_at = case when p_status = 'played' then now() else null end
   where id = p_id;
end $$;

-- 선생님: 지우기
create or replace function public.song_delete(p_pin text, p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not song_teacher_ok(p_pin) then raise exception '선생님 PIN이 맞지 않아요'; end if;
  delete from song_requests where id = p_id;
end $$;

-- 선생님: 재생한 곡 모두 지우기
create or replace function public.song_clear_played(p_pin text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not song_teacher_ok(p_pin) then raise exception '선생님 PIN이 맞지 않아요'; end if;
  delete from song_requests where status = 'played';
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.song_teacher_ok(text) from public;
grant execute on function public.song_add(text, text, text, text) to anon, authenticated;
grant execute on function public.song_queue() to anon, authenticated;
grant execute on function public.song_teacher_ok(text) to anon, authenticated;
grant execute on function public.song_teacher_list(text) to anon, authenticated;
grant execute on function public.song_set_status(text, bigint, text) to anon, authenticated;
grant execute on function public.song_delete(text, bigint) to anon, authenticated;
grant execute on function public.song_clear_played(text) to anon, authenticated;
