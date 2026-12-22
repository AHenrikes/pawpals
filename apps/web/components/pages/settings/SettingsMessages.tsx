import { useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@repo/ui/button";
import { api } from "@/lib/api/api-client";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import {
  activePushFursona,
  disableBrowserMessagePush,
  enableBrowserMessagePush,
  prepareBrowserMessagePush,
  supportsMessagePush,
} from "@/lib/helpers/browserMessagePush";
import {
  useMessagePreferences,
  type MessagePreferences,
} from "@/hooks/social/messages/useMessagePreferences";

const selectStyle =
  "min-h-11 w-full rounded-lg border border-border bg-background px-3 text-text sm:max-w-64";
const sectionStyle =
  "space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5";

export default function SettingsMessages({
  actor,
  name,
  admin,
}: Readonly<{ actor?: string; name?: string; admin: boolean }>) {
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">Messages</h1>
        {name && (
          <p className="text-sm text-text-muted">
            Chat preferences for {name}.
          </p>
        )}
      </header>
      {actor ? (
        <PersonalMessageSettings key={actor} actor={actor} />
      ) : (
        <p>Create a fursona to set your chat preferences.</p>
      )}
      {admin && <MessageReports />}
    </div>
  );
}

function PersonalMessageSettings({ actor }: Readonly<{ actor: string }>) {
  const preferences = useMessagePreferences(actor);
  const client = useQueryClient();
  const label = useId();
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const data = preferences.data;
  return (
    <>
      {preferences.isLoading && (
        <output>Loading message preferences…</output>
      )}
      {preferences.isError && (
        <Button variant="outline" onClick={() => void preferences.refetch()}>
          Could not load preferences. Retry
        </Button>
      )}
      {data && (
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (
              saving ||
              (api.getActingFursona() && api.getActingFursona() !== actor)
            )
              return;
            const values = new FormData(event.currentTarget);
            setSaving(true);
            setStatus("");
            setError("");
            try {
              const saved = await api.patch<MessagePreferences>(
                "/api/social/messages/preferences",
                {
                  direct_messages: values.get("direct_messages"),
                  group_invitations: values.has("group_invitations"),
                  alerts: values.get("alerts"),
                  enter_to_send: values.has("enter_to_send"),
                  show_previews: values.has("show_previews"),
                },
              );
              client.setQueryData(["message-preferences", actor], saved);
              void client.invalidateQueries({
                queryKey: ["message-inbox", actor],
              });
              setStatus("Message preferences saved.");
            } catch (cause) {
              setError(getErrorMessage(cause));
            } finally {
              setSaving(false);
            }
          }}
        >
          <fieldset
            id="message-privacy"
            tabIndex={-1}
            disabled={saving}
            className={sectionStyle}
          >
            <legend className="px-1 font-semibold">Privacy</legend>
            <label htmlFor={`${label}-dms`} className="block">
              Who can start a direct chat with this fursona?
            </label>
            <select
              className={selectStyle}
              id={`${label}-dms`}
              name="direct_messages"
              defaultValue={data.direct_messages}
            >
              <option value="requests">Mutuals and message requests</option>
              <option value="mutuals">Mutual followers only</option>
              <option value="off">Nobody new</option>
            </select>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                name="group_invitations"
                defaultChecked={data.group_invitations}
              />{" "}
              Allow group invitations from mutuals
            </label>
          </fieldset>
          <fieldset
            id="message-alerts"
            tabIndex={-1}
            disabled={saving}
            className={sectionStyle}
          >
            <legend className="px-1 font-semibold">Notifications</legend>
            <label htmlFor={`${label}-alerts`} className="block">
              Message alerts
            </label>
            <select
              className={selectStyle}
              id={`${label}-alerts`}
              name="alerts"
              defaultValue={data.alerts}
            >
              <option value="all">All unmuted chats and requests</option>
              <option value="requests">Requests and invitations only</option>
              <option value="off">Off</option>
            </select>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                name="show_previews"
                defaultChecked={data.show_previews}
              />{" "}
              Show message previews in the inbox
            </label>
          </fieldset>
          <fieldset
            id="message-composer"
            tabIndex={-1}
            disabled={saving}
            className={sectionStyle}
          >
            <legend className="px-1 font-semibold">Composer</legend>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                name="enter_to_send"
                defaultChecked={data.enter_to_send}
              />{" "}
              Send with Enter
            </label>
          </fieldset>
          {status && <output>{status}</output>}
          {error && <p role="alert">{error}</p>}
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving…" : "Save message preferences"}
          </Button>
        </form>
      )}
      <BrowserMessageAlerts actor={actor} />
    </>
  );
}

function BrowserMessageAlerts({ actor }: Readonly<{ actor: string }>) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { data, isError, refetch } = useQuery({
    queryKey: ["browser-message-alerts", actor],
    queryFn: async () => {
      const { publicKey } = await api.get<{ publicKey: string | null }>(
        "/api/social/messages/push",
      );
      const supported = supportsMessagePush();
      if (supported && publicKey) await prepareBrowserMessagePush();
      return { supported, publicKey, active: await activePushFursona() };
    },
  });
  const enabled = data?.active === actor;
  let buttonLabel = "Enable for this fursona";
  if (busy) buttonLabel = "Updating…";
  else if (enabled) buttonLabel = "Turn off on this device";

  return (
    <section className={sectionStyle}>
      <h2 className="font-semibold">Browser notifications</h2>
      <p className="text-sm text-text-muted">
        Get alerts when Pawpals is closed. Notifications hide message contents.
      </p>
      {isError && (
        <Button variant="outline" onClick={() => void refetch()}>
          Could not check browser notifications. Retry
        </Button>
      )}
      {data && !data.supported && (
        <p>
          Push is unavailable here. On iPhone and iPad, open Pawpals from your
          Home Screen.
        </p>
      )}
      {data?.supported && !data.publicKey && (
        <p>Browser notifications are currently unavailable.</p>
      )}
      {data?.supported && (data.publicKey || enabled) && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              if (enabled) await disableBrowserMessagePush();
              else if (data.publicKey)
                await enableBrowserMessagePush(actor, data.publicKey);
              await client.invalidateQueries({
                queryKey: ["browser-message-alerts"],
              });
            } catch (cause) {
              setError(getErrorMessage(cause));
            } finally {
              setBusy(false);
            }
          }}
        >
          {buttonLabel}
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

type Report = {
  id: string;
  created_at: string;
  details: string;
  message_excerpt: string | null;
};
function MessageReports() {
  const client = useQueryClient();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState("");
  const key = ["message-reports"];
  const query = useQuery({
    queryKey: key,
    queryFn: () =>
      api.get<{ reports: Report[] }>("/api/social/messages/reports"),
  });
  return (
    <section className={sectionStyle}>
      <h2 className="font-semibold">Message reports</h2>
      {query.isLoading && <output>Loading reports…</output>}
      {query.isError && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          Could not load reports. Retry
        </Button>
      )}
      {query.data?.reports.length === 0 && <p>No pending reports.</p>}
      {error && <p role="alert">{error}</p>}
      <ul className="divide-y divide-border">
        {query.data?.reports.map((report) => (
          <li key={report.id} className="space-y-3 py-3 wrap-anywhere">
            <time
              dateTime={report.created_at}
              className="text-xs text-text-muted"
            >
              {new Date(report.created_at).toLocaleString()}
            </time>
            <p>{report.details}</p>
            {report.message_excerpt && (
              <blockquote className="border-l-2 border-border pl-3">
                {report.message_excerpt}
              </blockquote>
            )}
            <Button
              variant="outline"
              disabled={Boolean(busy)}
              onClick={async () => {
                setBusy(report.id);
                setError("");
                try {
                  client.setQueryData(
                    key,
                    await api.patch("/api/social/messages/reports", {
                      id: report.id,
                    }),
                  );
                } catch (cause) {
                  setError(getErrorMessage(cause));
                } finally {
                  setBusy(undefined);
                }
              }}
            >
              {busy === report.id ? "Saving…" : "Mark reviewed"}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
