// supabase/functions/_shared/types.ts
// Shared type definitions

export interface User {
  id: string;
  phone_number: string;
  display_name: string | null;
  agent_id: string | null;
  onboarding_complete: boolean;
  created_at: string;
  updated_at: string;
}

export interface Agent {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  system_prompt: string;
  is_default: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  agent_id: string | null;
  sender: "user" | "bot";
  message_content: string;
  whatsapp_message_id: string | null;
  status: "sent" | "delivered" | "read" | "failed";
  created_at: string;
}

export interface MessageReaction {
  id: string;
  conversation_id: string | null;
  whatsapp_message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

// WhatsApp Webhook payload types
export interface WhatsAppWebhookPayload {
  object: string;
  entry: Array<{
    id: string;
    changes: Array<{
      value: {
        messaging_product: string;
        metadata: {
          display_phone_number: string;
          phone_number_id: string;
        };
        contacts?: Array<{
          profile: { name: string };
          wa_id: string;
        }>;
        messages?: Array<WhatsAppMessage>;
        statuses?: Array<WhatsAppStatus>;
      };
      field: string;
    }>;
  }>;
}

export interface WhatsAppMessage {
  from: string;
  id: string;
  timestamp: string;
  type: "text" | "interactive" | "reaction" | "image" | "audio" | "video" | "document" | "location" | "sticker";
  text?: { body: string };
  interactive?: {
    type: "button_reply" | "list_reply";
    button_reply?: { id: string; title: string };
    list_reply?: { id: string; title: string; description?: string };
  };
  reaction?: {
    message_id: string;
    emoji: string;
  };
}

export interface WhatsAppStatus {
  id: string;
  status: "sent" | "delivered" | "read" | "failed";
  timestamp: string;
  recipient_id: string;
  errors?: Array<{ code: number; title: string }>;
}
