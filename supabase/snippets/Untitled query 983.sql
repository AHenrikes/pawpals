-- Add group information and member controls for the conversation aside.
alter table social.message_group_members
  add column if not exists notifications_muted boolean not null default false;

create function social.message_group_info(p_actor uuid, p_group uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
declare v_result jsonb;
begin
  if not core.owns_fursona(p_actor) or not exists (
    select 1 from social.message_group_members where group_id = p_group and fursona_id = p_actor
  ) then raise exception 'not allowed' using errcode = '42501'; end if;

  select jsonb_build_object(
    'id', g.id,
    'name', g.name,
    'createdAt', g.created_at,
    'createdBy', g.created_by,
    'owner', (select jsonb_build_object(
      'id', owner_f.id, 'username', owner_f.username, 'displayName', owner_f.display_name,
      'avatarUrl', owner_f.avatar_url, 'isCurrentUser', owner_f.id = p_actor
    ) from core.fursonas owner_f where owner_f.id = g.created_by),
    'muted', current_member.notifications_muted,
    'members', coalesce((select jsonb_agg(jsonb_build_object(
      'id', member_f.id, 'username', member_f.username, 'displayName', member_f.display_name,
      'avatarUrl', member_f.avatar_url, 'isOwner', member_f.id = g.created_by
    ) order by member_f.id)
    from social.message_group_members group_member
    join core.fursonas member_f on member_f.id = group_member.fursona_id
    where group_member.group_id = g.id), '[]'::jsonb)
  ) into v_result
  from social.message_groups g
  join social.message_group_members current_member
    on current_member.group_id = g.id and current_member.fursona_id = p_actor
  where g.id = p_group;

  return v_result;
end;
$$;

create function social.update_message_group(p_actor uuid, p_group uuid, p_name text)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
begin
  if not core.owns_fursona(p_actor) or p_name is null or char_length(btrim(p_name)) not between 1 and 80
    or not exists (select 1 from social.message_groups where id = p_group and created_by = p_actor)
  then raise exception 'not allowed' using errcode = '42501'; end if;
  update social.message_groups set name = btrim(p_name) where id = p_group;
end;
$$;

create function social.set_message_group_muted(p_actor uuid, p_group uuid, p_muted boolean)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  update social.message_group_members
  set notifications_muted = coalesce(p_muted, false)
  where group_id = p_group and fursona_id = p_actor;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end;
$$;

create function social.leave_message_group(p_actor uuid, p_group uuid)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
declare v_next_owner uuid;
begin
  if not core.owns_fursona(p_actor) or not exists (
    select 1 from social.message_group_members where group_id = p_group and fursona_id = p_actor
  ) then raise exception 'not allowed' using errcode = '42501'; end if;

  if exists (select 1 from social.message_groups where id = p_group and created_by = p_actor) then
    select fursona_id into v_next_owner from social.message_group_members
    where group_id = p_group and fursona_id <> p_actor order by fursona_id limit 1;
    if v_next_owner is null then
      delete from social.message_groups where id = p_group;
      return;
    end if;
    update social.message_groups set created_by = v_next_owner where id = p_group;
  end if;

  delete from social.message_group_members where group_id = p_group and fursona_id = p_actor;
end;
$$;

revoke all on function social.message_group_info(uuid, uuid),
  social.update_message_group(uuid, uuid, text),
  social.set_message_group_muted(uuid, uuid, boolean),
  social.leave_message_group(uuid, uuid) from public, anon;
grant execute on function social.message_group_info(uuid, uuid),
  social.update_message_group(uuid, uuid, text),
  social.set_message_group_muted(uuid, uuid, boolean),
  social.leave_message_group(uuid, uuid) to authenticated;
