-- Existing explicit profile choices are retained. The retired app setting uses
-- the same dark default as a new profile.
update core.fursonas set profile_theme = 'dark' where profile_theme = 'app';

alter table core.fursonas drop constraint fursonas_profile_theme_check;
alter table core.fursonas add constraint fursonas_profile_theme_check
  check (profile_theme in ('light', 'dark'));

-- All web callers now use the paginated, clear-aware inbox and history RPCs.
drop function social.list_conversations(uuid);
drop function social.list_message_groups(uuid);
drop function social.list_direct_messages(uuid, uuid);
drop function social.list_message_group_messages(uuid, uuid);
