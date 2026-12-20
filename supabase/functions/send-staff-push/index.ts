import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import webpush from "npm:web-push@3.6.7";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

// Free tier koruması: kullanıcı başına dakikada en fazla 15 arka plan push çağrısı
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_CALLS = 15;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(userId: string): boolean {
  const now = Date.now();
  const list = (rateBuckets.get(userId) || []).filter(
    (ts) => now - ts < RATE_WINDOW_MS,
  );
  if (list.length >= RATE_MAX_CALLS) {
    rateBuckets.set(userId, list);
    return true;
  }
  list.push(now);
  rateBuckets.set(userId, list);
  return false;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Server configuration missing" }, 500);
  }

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return jsonResponse({ error: "Missing authorization token" }, 401);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Arayan kullanıcıyı doğrula
  const {
    data: { user },
    error: authError,
  } = await admin.auth.getUser(token);

  if (authError || !user) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  // 2. Katı staff yetki kontrolü
  const jwtRole =
    (user.app_metadata?.role as string | undefined) ||
    (user.user_metadata?.role as string | undefined) ||
    "";

  let isStaff = jwtRole === "staff";
  if (!isStaff) {
    const { data: profile } = await admin
      .from("staff_profiles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();
    isStaff = profile?.role === "staff";
  }

  if (!isStaff) {
    return jsonResponse({ error: "Forbidden: staff role required" }, 403);
  }

  const vapidPublicKey = (Deno.env.get("VAPID_PUBLIC_KEY") || "").trim();
  const vapidPrivateKey = (Deno.env.get("VAPID_PRIVATE_KEY") || "").trim();
  const vapidSubject =
    (Deno.env.get("VAPID_SUBJECT") || "mailto:staff@imumedab.com").trim();
  const pushConfigured = Boolean(vapidPublicKey && vapidPrivateKey);

  // GET: Staff istemcisine VAPID public key bilgisini döner (sıfır ekstra GitHub Secret)
  if (req.method === "GET") {
    return jsonResponse({
      configured: pushConfigured,
      publicKey: pushConfigured ? vapidPublicKey : null,
    });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  if (!pushConfigured) {
    return jsonResponse({
      ok: true,
      configured: false,
      sent: 0,
      message: "VAPID secrets are not configured yet",
    });
  }

  if (isRateLimited(user.id)) {
    return jsonResponse({ error: "Too many pings, slow down" }, 429);
  }

  let bodyData: {
    id?: string;
    title?: string;
    body?: string;
    urgency?: string;
    targetId?: string;
    excludeUserIds?: string[];
    url?: string;
  };

  try {
    bodyData = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  const targetId = String(bodyData.targetId || "all");
  const excludeSet = new Set<string>(
    Array.isArray(bodyData.excludeUserIds)
      ? bodyData.excludeUserIds.map(String)
      : [],
  );
  // Gönderenin kendisine push gönderme
  excludeSet.add(user.id);

  let query = admin
    .from("staff_push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth");

  if (targetId !== "all") {
    query = query.eq("user_id", targetId);
  }

  const { data: subs, error: subErr } = await query;
  if (subErr) {
    return jsonResponse({ error: subErr.message }, 500);
  }

  const recipients = (subs || []).filter((s) => !excludeSet.has(s.user_id));
  if (recipients.length === 0) {
    return jsonResponse({
      ok: true,
      configured: true,
      sent: 0,
      pruned: 0,
    });
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const urgency = bodyData.urgency === "urgent" ? "urgent" : "normal";
  const notificationPayload = JSON.stringify({
    id: String(bodyData.id || `ping-${Date.now()}`).slice(0, 80),
    title: String(bodyData.title || "MedAB Staff").slice(0, 120),
    body: String(bodyData.body || "").slice(0, 260),
    urgency,
    url: String(bodyData.url || "./staff").slice(0, 200),
  });

  const pushOptions = {
    TTL: urgency === "urgent" ? 300 : 120,
    urgency: urgency === "urgent" ? ("high" as const) : ("normal" as const),
  };

  const staleIds: string[] = [];
  let sent = 0;

  await Promise.allSettled(
    recipients.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          notificationPayload,
          pushOptions,
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(sub.id);
        }
      }
    }),
  );

  // Süresi dolmuş / silinmiş tarayıcı aboneliklerini temizle
  if (staleIds.length > 0) {
    await admin.from("staff_push_subscriptions").delete().in("id", staleIds);
  }

  return jsonResponse({
    ok: true,
    configured: true,
    sent,
    pruned: staleIds.length,
  });
});
