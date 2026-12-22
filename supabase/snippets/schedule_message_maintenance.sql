-- Run once per deployed environment after creating these two secrets in Vault.
-- pawpals_web_origin holds the HTTPS origin without a trailing slash.
-- pawpals_message_cron_secret matches the web server's CRON_SECRET.
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if not exists (
    select 1 from vault.decrypted_secrets
    where name = 'pawpals_web_origin' and decrypted_secret ~ '^https://[^/?#[:space:]]+$'
  ) or not exists (
    select 1 from vault.decrypted_secrets
    where name = 'pawpals_message_cron_secret' and length(decrypted_secret) > 0
  ) then
    raise exception 'Set the Pawpals web origin and message cron secret in Vault first';
  end if;
end;
$$;

select cron.schedule('pawpals-message-maintenance', '* * * * *', $job$
  select net.http_get(
    url := origin.decrypted_secret || '/api/internal/message-push',
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret.decrypted_secret),
    timeout_milliseconds := 20000
  )
  from vault.decrypted_secrets origin cross join vault.decrypted_secrets secret
  where origin.name = 'pawpals_web_origin' and secret.name = 'pawpals_message_cron_secret';
$job$);
