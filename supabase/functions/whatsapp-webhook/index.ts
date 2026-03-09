// supabase/functions/whatsapp-webhook/index.ts
// Main WhatsApp webhook edge function
// Handles both GET (verification) and POST (incoming messages/statuses)

import {
  handleIncomingMessage,
  handleStatusUpdate,
} from "../_shared/conversation-handler.ts";
import type { WhatsAppWebhookPayload } from "../_shared/types.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    // ─── GET: Webhook Verification ───
    if (req.method === "GET") {
      return handleVerification(req);
    }

    // ─── POST: Incoming Webhook Events ───
    if (req.method === "POST") {
      return await handleWebhookPost(req);
    }

    return new Response("Method not allowed", {
      status: 405,
      headers: CORS_HEADERS,
    });
  } catch (error) {
    console.error("Webhook error:", error);
    // Always return 200 to WhatsApp so it doesn't retry endlessly
    return new Response(JSON.stringify({ status: "error" }), {
      status: 200,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});

/**
 * Handle GET request for webhook verification from Meta
 */
function handleVerification(req: Request): Response {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  const verifyToken = Deno.env.get("WHATSAPP_VERIFY_TOKEN");

  if (mode === "subscribe" && token === verifyToken) {
    console.log("Webhook verified successfully");
    return new Response(challenge, {
      status: 200,
      headers: { ...CORS_HEADERS, "Content-Type": "text/plain" },
    });
  }

  console.warn("Webhook verification failed - token mismatch");
  return new Response("Forbidden", {
    status: 403,
    headers: CORS_HEADERS,
  });
}

/**
 * Handle POST request for incoming webhook events
 */
async function handleWebhookPost(req: Request): Promise<Response> {
  const body: WhatsAppWebhookPayload = await req.json();

  // Validate it's a WhatsApp webhook
  if (body.object !== "whatsapp_business_account") {
    return new Response(JSON.stringify({ status: "not_whatsapp" }), {
      status: 200,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  // Process each entry
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;

      const value = change.value;

      // Handle incoming messages
      if (value.messages && value.messages.length > 0) {
        for (const message of value.messages) {
          const contactName =
            value.contacts?.[0]?.profile?.name ?? null;

          // Process message asynchronously (don't block the webhook response)
          handleIncomingMessage(message, contactName).catch((err) =>
            console.error("Error handling message:", err)
          );
        }
      }

      // Handle status updates (sent, delivered, read)
      if (value.statuses && value.statuses.length > 0) {
        for (const status of value.statuses) {
          handleStatusUpdate(status).catch((err) =>
            console.error("Error handling status:", err)
          );
        }
      }
    }
  }

  // Always return 200 to acknowledge receipt
  return new Response(JSON.stringify({ status: "ok" }), {
    status: 200,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}
