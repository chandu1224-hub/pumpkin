create or replace function public.get_explore_public_rooms()
returns table (
  room_id uuid,
  room_name text,
  room_code text,
  country_code text,
  region_name text,
  host_name text,
  participant_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  return query
  select r.id, r.name, r.code, r.explore_country_code, r.explore_region_name,
         coalesce(h.display_name, 'Pumpkin host'), count(distinct p.user_id)
  from public.rooms r
  left join public.room_participants h on h.room_id = r.id and h.role = 'host'
  left join public.room_participants p on p.room_id = r.id
    and p.last_seen_at >= now() - interval '5 minutes'
  where r.is_public = true and r.is_active = true
    and r.explore_country_code is not null
  group by r.id, r.name, r.code, r.explore_country_code, r.explore_region_name, h.display_name
  order by count(distinct p.user_id) desc, r.created_at desc;
end;
$$;
revoke all on function public.get_explore_public_rooms() from public, anon;
grant execute on function public.get_explore_public_rooms() to authenticated;
