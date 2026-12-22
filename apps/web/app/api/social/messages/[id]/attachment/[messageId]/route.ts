import { withUser } from "@/lib/auth/withUser";
import {
  badRequest,
  forbidden,
  notFound,
  okNoStore,
  serverError,
} from "@/lib/api/responses";
import { messageConversation } from "@/lib/api/messageRoute";
import { mediaResponse } from "@/lib/api/mediaResponse";
import { isUuid } from "@/lib/api/pagination";
import { createAdmin } from "@repo/supabase/admin";
import sharp from "sharp";
import { NextResponse, after } from "next/server";
import { dispatchMessagePush } from "@/lib/api/messagePush";
import {
  messageAttachmentLabels,
  messageAttachmentLimit,
  messageImageTypes,
} from "@/lib/uploads/messageAttachments";

type Context = { params: Promise<{ id: string; messageId: string }> };
const bucket = "conversation-media";
const maxBytes = messageAttachmentLimit;
const audioFormats = {
  "audio/webm": "webm",
  "audio/mp4": "mp4",
  "audio/ogg": "ogg",
} as const;
const videoFormats = {
  "video/webm": "video.webm",
  "video/mp4": "video.mp4",
} as const;
const contentTypes = {
  webp: "image/webp",
  webm: "audio/webm",
  mp4: "audio/mp4",
  ogg: "audio/ogg",
  "video.webm": "video/webm",
  "video.mp4": "video/mp4",
} as const;

async function readUpload(request: Request) {
  const limit = maxBytes + 24 * 1024;
  if (Number(request.headers.get("content-length")) > limit || !request.body)
    return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(new Uint8Array(value));
    }
    return await new Response(new Blob(chunks), {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export const POST = withUser(
  async ({ supabase, account }, request: Request, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const { id, messageId } = await context.params;
    const chat = messageConversation(id);
    if (!isUuid(actor) || !isUuid(messageId) || !chat)
      return badRequest("Invalid attachment.");
    const admin = createAdmin();
    if (!admin) {
      console.error(
        "Message uploads require SUPABASE_SERVICE_ROLE_KEY on the web server.",
      );
      return NextResponse.json(
        { error: "Message uploads are unavailable." },
        { status: 503, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const db = supabase.schema("social");
    const scope = { p_actor: actor, ...chat };
    const { data: existing, error: existingError } = await db.rpc(
      "message_attachment_access",
      { ...scope, p_message: messageId },
    );
    if (existingError) return serverError(existingError.message);
    // An earlier attempt may have committed even if the browser did not receive its response.
    if (existing?.path?.startsWith(`${actor}/${id}/${messageId}.`))
      return okNoStore({ message: { id: messageId } });
    const { error: quota } = await db.rpc("prepare_message_attachment", scope);
    if (quota?.code === "42501")
      return forbidden(
        "Sending attachments is unavailable in this conversation.",
      );
    if (quota?.code === "PT429")
      return NextResponse.json(
        { error: "Too many uploads. Try again in a minute." },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    if (quota) return serverError(quota.message);

    const form = await readUpload(request);
    const file = form?.get("file");
    const reply = form?.get("replyTo") ?? null;
    const body = form?.get("body") ?? "";
    const kind = form?.get("kind");
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > maxBytes ||
      (reply !== null && !isUuid(reply)) ||
      typeof body !== "string" ||
      body.trim().length > 4000
    )
      return badRequest("Choose a file up to 4 MB.");

    let bytes = Buffer.from(await file.arrayBuffer());
    let format: keyof typeof contentTypes;
    if (kind === "image" && messageImageTypes.includes(file.type)) {
      try {
        bytes = await sharp(bytes, { limitInputPixels: 16_000_000 })
          .rotate()
          .resize({
            width: 1600,
            height: 1600,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 82 })
          .toBuffer();
      } catch {
        return badRequest("Choose a supported image with up to 16 megapixels.");
      }
      format = "webp";
    } else if (
      (kind === "voice" && Object.hasOwn(audioFormats, file.type)) ||
      (kind === "video" && Object.hasOwn(videoFormats, file.type))
    ) {
      format = kind === "voice"
        ? audioFormats[file.type as keyof typeof audioFormats]
        : videoFormats[file.type as keyof typeof videoFormats];
      const signature =
        format.endsWith("webm")
          ? bytes.subarray(0, 4).toString("hex") === "1a45dfa3"
          : format.endsWith("mp4")
            ? bytes.toString("ascii", 4, 8) === "ftyp"
            : bytes.toString("ascii", 0, 4) === "OggS";
      if (!signature) return badRequest("The recording could not be read.");
    } else
      return badRequest(
        "Choose a JPEG, PNG, GIF or WebP image, or a supported recording.",
      );

    const path = `${actor}/${id}/${messageId}.${format}`;
    const { error: upload } = await admin.storage
      .from(bucket)
      .upload(path, bytes, {
        contentType: contentTypes[format],
        upsert: false,
      });
    if (
      upload &&
      !["409", "Duplicate", "ResourceAlreadyExists"].includes(
        upload.statusCode ?? "",
      )
    )
      return serverError("Conversation attachment upload failed");
    const { data, error } = await db.rpc("send_message_attachment", {
      ...scope,
      p_body: body.trim() || messageAttachmentLabels[kind],
      p_client_message_id: messageId,
      p_reply: reply,
      p_kind: kind,
      p_format: format.split(".").at(-1),
    });
    if (error?.code === "42501")
      return forbidden("This conversation or reply target is unavailable.");
    if (error?.code === "PT429")
      return NextResponse.json(
        { error: "Too many messages. Try again in a minute." },
        { status: 429 },
      );
    if (error?.code === "22023") return badRequest(error.message);
    if (error) return serverError(error.message);
    after(dispatchMessagePush);
    return okNoStore({ message: data });
  },
);

export const GET = withUser(
  async ({ supabase, account }, request: Request, context: Context) => {
    const params = new URL(request.url).searchParams;
    const actor = params.get("as") ?? account.default_fursona_id;
    const { id, messageId } = await context.params;
    const chat = messageConversation(id);
    if (!isUuid(actor) || !isUuid(messageId) || !chat) return notFound();
    const { data: attachment, error } = await supabase
      .schema("social")
      .rpc("message_attachment_access", {
        p_actor: actor,
        ...chat,
        p_message: messageId,
      });
    if (error || !attachment) return notFound();
    const format = attachment.path
      .split(".")
      .slice(1)
      .join(".") as keyof typeof contentTypes;
    if (!Object.hasOwn(contentTypes, format)) return notFound();
    const { data } = await supabase.storage
      .from(bucket)
      .download(attachment.path);
    if (!data) return notFound();
    const headers = new Headers({
      "Content-Type": contentTypes[format],
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (params.get("download") === "1")
      headers.set(
        "Content-Disposition",
        `attachment; filename="pawpals-message.${format.split(".").at(-1)}"`,
      );
    return mediaResponse(data, headers, request.headers.get("range"));
  },
);
