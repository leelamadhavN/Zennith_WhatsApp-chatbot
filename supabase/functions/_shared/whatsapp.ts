// supabase/functions/_shared/whatsapp.ts
// WhatsApp Cloud API helper functions

const WHATSAPP_API_BASE = "https://graph.facebook.com/v21.0";

function getConfig() {
  const accessToken = Deno.env.get("WHATSAPP_ACCESS_TOKEN")!;
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID")!;
  return { accessToken, phoneNumberId };
}

/** Send a text message to a WhatsApp user */
export async function sendTextMessage(
  to: string,
  text: string
): Promise<{ messageId: string | null; success: boolean }> {
  const { accessToken, phoneNumberId } = getConfig();

  const response = await fetch(
    `${WHATSAPP_API_BASE}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body: text },
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("WhatsApp send error:", JSON.stringify(data));
    return { messageId: null, success: false };
  }

  const messageId = data.messages?.[0]?.id ?? null;
  return { messageId, success: true };
}

/** Send an interactive button list message */
export async function sendButtonMessage(
  to: string,
  bodyText: string,
  buttons: Array<{ id: string; title: string }>
): Promise<{ messageId: string | null; success: boolean }> {
  const { accessToken, phoneNumberId } = getConfig();

  const response = await fetch(
    `${WHATSAPP_API_BASE}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "interactive",
        interactive: {
          type: "button",
          body: { text: bodyText },
          action: {
            buttons: buttons.map((b) => ({
              type: "reply",
              reply: { id: b.id, title: b.title },
            })),
          },
        },
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("WhatsApp button send error:", JSON.stringify(data));
    return { messageId: null, success: false };
  }

  const messageId = data.messages?.[0]?.id ?? null;
  return { messageId, success: true };
}

/** Send an interactive list message (for more than 3 options) */
export async function sendListMessage(
  to: string,
  bodyText: string,
  buttonText: string,
  sections: Array<{
    title: string;
    rows: Array<{ id: string; title: string; description?: string }>;
  }>
): Promise<{ messageId: string | null; success: boolean }> {
  const { accessToken, phoneNumberId } = getConfig();

  const response = await fetch(
    `${WHATSAPP_API_BASE}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "interactive",
        interactive: {
          type: "list",
          body: { text: bodyText },
          action: {
            button: buttonText,
            sections,
          },
        },
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("WhatsApp list send error:", JSON.stringify(data));
    return { messageId: null, success: false };
  }

  const messageId = data.messages?.[0]?.id ?? null;
  return { messageId, success: true };
}

/** Send a reaction to a message */
export async function sendReaction(
  to: string,
  messageId: string,
  emoji: string
): Promise<boolean> {
  const { accessToken, phoneNumberId } = getConfig();

  const response = await fetch(
    `${WHATSAPP_API_BASE}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "reaction",
        reaction: {
          message_id: messageId,
          emoji,
        },
      }),
    }
  );

  return response.ok;
}

/** Mark a message as read */
export async function markAsRead(messageId: string): Promise<boolean> {
  const { accessToken, phoneNumberId } = getConfig();

  const response = await fetch(
    `${WHATSAPP_API_BASE}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        status: "read",
        message_id: messageId,
      }),
    }
  );

  return response.ok;
}
