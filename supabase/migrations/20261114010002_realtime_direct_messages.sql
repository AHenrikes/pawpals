-- Allow Realtime to deliver inserted messages only to conversation participants.
-- Writes remain restricted to the checked RPC; reads also require participation.
create function social.can_receive_direct_message(p_conversation uuid)
returns boolean language sql stable security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
  select exists (
    select 1 from social.conversations c
    where c.id = p_conversation
      and (core.owns_fursona(c.fursona_a, false)
        or core.owns_fursona(c.fursona_b, false))
  );
$$;

revoke all on function social.can_receive_direct_message(uuid) from public, anon;
grant execute on function social.can_receive_direct_message(uuid) to authenticated;

create policy direct_messages_participant_read
on social.direct_messages for select to authenticated
using (social.can_receive_direct_message(conversation_id));

grant select on social.direct_messages to authenticated;
alter publication supabase_realtime add table social.direct_messages;
