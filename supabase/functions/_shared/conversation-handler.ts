// supabase/functions/_shared/conversation-handler.ts
// Core business logic for handling WhatsApp conversations

import { getSupabaseClient } from "./supabase-client.ts";
import {
  sendTextMessage,
  sendListMessage,
  sendReaction,
  markAsRead,
} from "./whatsapp.ts";
import { callGroq } from "./groq.ts";
import type {
  User,
  Agent,
  Conversation,
  WhatsAppMessage,
  WhatsAppStatus,
} from "./types.ts";

// ─────────────────────────────────────────────
// Database helpers
// ─────────────────────────────────────────────

async function getOrCreateUser(
  phoneNumber: string,
  displayName: string | null
): Promise<User> {
  const sb = getSupabaseClient();

  // Try to find existing user
  const { data: existingUser } = await sb
    .from("users")
    .select("*")
    .eq("phone_number", phoneNumber)
    .single();

  if (existingUser) return existingUser as User;

  // Create new user
  const { data: newUser, error } = await sb
    .from("users")
    .insert({
      phone_number: phoneNumber,
      display_name: displayName,
      onboarding_complete: false,
    })
    .select("*")
    .single();

  if (error) {
    console.error("Error creating user:", error);
    throw new Error("Failed to create user");
  }

  return newUser as User;
}

async function getDefaultAgents(): Promise<Agent[]> {
  const sb = getSupabaseClient();
  const { data, error } = await sb
    .from("agents")
    .select("*")
    .eq("is_default", true)
    .order("name");

  if (error) {
    console.error("Error fetching agents:", error);
    return [];
  }
  return (data ?? []) as Agent[];
}

async function getAgentsByCreator(phoneNumber: string): Promise<Agent[]> {
  const sb = getSupabaseClient();
  const { data, error } = await sb
    .from("agents")
    .select("*")
    .eq("created_by", phoneNumber)
    .order("name");

  if (error) {
    console.error("Error fetching custom agents:", error);
    return [];
  }
  return (data ?? []) as Agent[];
}

async function getAgentById(agentId: string): Promise<Agent | null> {
  const sb = getSupabaseClient();
  const { data } = await sb
    .from("agents")
    .select("*")
    .eq("id", agentId)
    .single();

  return data as Agent | null;
}

async function getAgentBySlug(slug: string): Promise<Agent | null> {
  const sb = getSupabaseClient();
  const { data } = await sb
    .from("agents")
    .select("*")
    .eq("slug", slug)
    .single();

  return data as Agent | null;
}

async function setUserAgent(userId: string, agentId: string): Promise<void> {
  const sb = getSupabaseClient();
  const { error } = await sb
    .from("users")
    .update({ agent_id: agentId, onboarding_complete: true })
    .eq("id", userId);

  if (error) {
    console.error("Error updating user agent:", error);
    throw new Error("Failed to set user agent");
  }
}

async function saveMessage(
  userId: string,
  agentId: string | null,
  sender: "user" | "bot",
  messageContent: string,
  whatsappMessageId: string | null,
  status: "sent" | "delivered" | "read" | "failed" = "sent"
): Promise<Conversation> {
  const sb = getSupabaseClient();
  const { data, error } = await sb
    .from("conversations")
    .insert({
      user_id: userId,
      agent_id: agentId,
      sender,
      message_content: messageContent,
      whatsapp_message_id: whatsappMessageId,
      status,
    })
    .select("*")
    .single();

  if (error) {
    console.error("Error saving message:", error);
    throw new Error("Failed to save message");
  }

  return data as Conversation;
}

async function getConversationHistory(
  userId: string,
  limit = 20
): Promise<Conversation[]> {
  const sb = getSupabaseClient();
  const { data, error } = await sb
    .from("conversations")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Error fetching conversation history:", error);
    return [];
  }

  // Return in chronological order
  return ((data ?? []) as Conversation[]).reverse();
}

async function saveReaction(
  userId: string,
  whatsappMessageId: string,
  emoji: string
): Promise<void> {
  const sb = getSupabaseClient();

  // Find the conversation entry for this message
  const { data: conv } = await sb
    .from("conversations")
    .select("id")
    .eq("whatsapp_message_id", whatsappMessageId)
    .single();

  await sb.from("message_reactions").insert({
    conversation_id: conv?.id ?? null,
    whatsapp_message_id: whatsappMessageId,
    user_id: userId,
    emoji,
  });
}

async function updateMessageStatus(
  whatsappMessageId: string,
  status: "sent" | "delivered" | "read" | "failed"
): Promise<void> {
  const sb = getSupabaseClient();
  await sb
    .from("conversations")
    .update({ status })
    .eq("whatsapp_message_id", whatsappMessageId);
}

async function createCustomAgent(
  phoneNumber: string,
  industryName: string
): Promise<Agent> {
  const sb = getSupabaseClient();
  const slug = industryName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const uniqueSlug = `${slug}-${Date.now()}`;

  const systemPrompt = `You are a helpful ${industryName} industry assistant. You help users with everything related to the ${industryName} industry including management, operations, trends, best practices, technology, regulations, and all related topics. Stay focused only on ${industryName} industry topics. If the user asks about unrelated topics, politely redirect them to ${industryName}-related discussions.`;

  const { data, error } = await sb
    .from("agents")
    .insert({
      name: industryName,
      slug: uniqueSlug,
      description: `Custom ${industryName} industry assistant`,
      system_prompt: systemPrompt,
      is_default: false,
      created_by: phoneNumber,
    })
    .select("*")
    .single();

  if (error) {
    console.error("Error creating custom agent:", error);
    throw new Error("Failed to create custom industry");
  }

  return data as Agent;
}

// ─────────────────────────────────────────────
// Onboarding flow
// ─────────────────────────────────────────────

async function sendIndustrySelection(
  phoneNumber: string,
  user: User
): Promise<void> {
  // Get default + user's custom agents
  const [defaultAgents, customAgents] = await Promise.all([
    getDefaultAgents(),
    getAgentsByCreator(phoneNumber),
  ]);

  const allAgents = [...defaultAgents, ...customAgents];

  const rows = allAgents.map((agent) => ({
    id: `select_agent_${agent.slug}`,
    title: agent.name.substring(0, 24),
    description: (agent.description ?? "").substring(0, 72),
  }));

  // Add "Create your own" option
  rows.push({
    id: "select_agent_custom",
    title: "Create Your Own",
    description: "Create a custom industry tailored to your needs",
  });

  await sendListMessage(
    phoneNumber,
    "👋 Welcome to Zennith AI Assistant!\n\nPlease select your industry to get started. I'll become your dedicated assistant for that industry.\n\n⚠️ Note: This selection is permanent for your number.",
    "Choose Industry",
    [
      {
        title: "Available Industries",
        rows,
      },
    ]
  );
}

// ─────────────────────────────────────────────
// Main message handler
// ─────────────────────────────────────────────

export async function handleIncomingMessage(
  message: WhatsAppMessage,
  contactName: string | null
): Promise<void> {
  const phoneNumber = message.from;
  const messageId = message.id;

  // Mark as read immediately
  await markAsRead(messageId);

  // Get or create user
  const user = await getOrCreateUser(phoneNumber, contactName);

  // Handle reactions
  if (message.type === "reaction" && message.reaction) {
    await handleReaction(user, message);
    return;
  }

  // If user hasn't completed onboarding, handle onboarding flow
  if (!user.onboarding_complete || !user.agent_id) {
    await handleOnboarding(user, message);
    return;
  }

  // User is onboarded — handle regular conversation
  await handleConversation(user, message);
}

// ─────────────────────────────────────────────
// Reaction handler
// ─────────────────────────────────────────────

async function handleReaction(
  user: User,
  message: WhatsAppMessage
): Promise<void> {
  if (!message.reaction) return;

  const { message_id: reactedMessageId, emoji } = message.reaction;

  // Save reaction to DB
  await saveReaction(user.id, reactedMessageId, emoji);

  // If it's a non-empty emoji (not a removal), react back with a thumbs up
  if (emoji && emoji.trim() !== "") {
    // Send a friendly acknowledgment
    await sendReaction(user.phone_number, reactedMessageId, "👍");
  }
}

// ─────────────────────────────────────────────
// Onboarding handler
// ─────────────────────────────────────────────

async function handleOnboarding(
  user: User,
  message: WhatsAppMessage
): Promise<void> {
  const phoneNumber = user.phone_number;

  // Check for interactive reply (button/list selection)
  if (message.type === "interactive" && message.interactive) {
    const replyId =
      message.interactive.button_reply?.id ??
      message.interactive.list_reply?.id ??
      "";

    // Handle "Create Your Own" selection
    if (replyId === "select_agent_custom") {
      await sendTextMessage(
        phoneNumber,
        "Great choice! 🎨\n\nPlease type the name of your custom industry.\n\nFor example: *Fitness*, *Photography*, *Legal Services*, *Agriculture*, etc."
      );
      // Save a marker so we know user is in "custom input" mode
      await saveMessage(
        user.id,
        null,
        "bot",
        "__AWAITING_CUSTOM_INDUSTRY__",
        null,
        "sent"
      );
      return;
    }

    // Handle agent selection from list
    if (replyId.startsWith("select_agent_")) {
      const slug = replyId.replace("select_agent_", "");
      const agent = await getAgentBySlug(slug);

      if (agent) {
        await setUserAgent(user.id, agent.id);
        await sendTextMessage(
          phoneNumber,
          `✅ You've selected *${agent.name}* as your industry!\n\nI'm now your dedicated ${agent.name} assistant. Ask me anything about ${agent.name} and I'll be happy to help! 🚀`
        );

        // Save the selection as a conversation entry
        await saveMessage(
          user.id,
          agent.id,
          "user",
          `Selected industry: ${agent.name}`,
          message.id,
          "read"
        );
        return;
      }
    }
  }

  // Check if user is in "awaiting custom industry" mode
  const history = await getConversationHistory(user.id, 5);
  const lastBotMsg = history.filter((m) => m.sender === "bot").pop();
  const isAwaitingCustom =
    lastBotMsg?.message_content === "__AWAITING_CUSTOM_INDUSTRY__";

  if (isAwaitingCustom && message.type === "text" && message.text?.body) {
    const industryName = message.text.body.trim();

    if (industryName.length < 2 || industryName.length > 50) {
      await sendTextMessage(
        phoneNumber,
        "Please provide an industry name between 2 and 50 characters."
      );
      return;
    }

    // Create custom agent
    const agent = await createCustomAgent(phoneNumber, industryName);
    await setUserAgent(user.id, agent.id);
    await sendTextMessage(
      phoneNumber,
      `✅ Your custom industry *${industryName}* has been created!\n\nI'm now your dedicated ${industryName} assistant. Ask me anything about ${industryName} and I'll be happy to help! 🚀`
    );

    // Save the selection
    await saveMessage(
      user.id,
      agent.id,
      "user",
      `Created and selected custom industry: ${industryName}`,
      message.id,
      "read"
    );
    return;
  }

  // Default: show industry selection menu
  await sendIndustrySelection(phoneNumber, user);
}

// ─────────────────────────────────────────────
// Conversation handler (post-onboarding)
// ─────────────────────────────────────────────

async function handleConversation(
  user: User,
  message: WhatsAppMessage
): Promise<void> {
  const phoneNumber = user.phone_number;

  // Extract message text
  let userText = "";
  if (message.type === "text" && message.text?.body) {
    userText = message.text.body;
  } else if (message.type === "interactive" && message.interactive) {
    userText =
      message.interactive.button_reply?.title ??
      message.interactive.list_reply?.title ??
      "";
  } else {
    // Unsupported message type
    await sendTextMessage(
      phoneNumber,
      "I can only process text messages at the moment. Please send me a text message! 📝"
    );
    return;
  }

  if (!userText.trim()) {
    await sendTextMessage(phoneNumber, "I didn't catch that. Please try again.");
    return;
  }

  // Get agent for this user
  const agent = await getAgentById(user.agent_id!);
  if (!agent) {
    await sendTextMessage(
      phoneNumber,
      "Something went wrong with your industry setup. Please contact support."
    );
    return;
  }

  // Get conversation history for context BEFORE saving new message
  const history = await getConversationHistory(user.id, 20);

  // Save user message
  await saveMessage(user.id, agent.id, "user", userText, message.id, "read");

  // Build LLM conversation history (exclude internal markers)
  const llmHistory = history
    .filter(
      (m) =>
        m.message_content !== "__AWAITING_CUSTOM_INDUSTRY__" &&
        !m.message_content.startsWith("Selected industry:") &&
        !m.message_content.startsWith("Created and selected custom industry:")
    )
    .map((m) => ({
      role: (m.sender === "user" ? "user" : "assistant") as
        | "user"
        | "assistant",
      content: m.message_content,
    }));

  // Call Groq LLM (userText is passed separately, not included in llmHistory)
  const aiResponse = await callGroq(agent.system_prompt, llmHistory, userText);

  // Send response - handle long messages by splitting
  const chunks = splitMessage(aiResponse, 4000);
  for (const chunk of chunks) {
    const { messageId } = await sendTextMessage(phoneNumber, chunk);

    // Save bot message
    await saveMessage(
      user.id,
      agent.id,
      "bot",
      chunk,
      messageId,
      "sent"
    );
  }
}

// ─────────────────────────────────────────────
// Status update handler 
// ─────────────────────────────────────────────

export async function handleStatusUpdate(
  status: WhatsAppStatus
): Promise<void> {
  await updateMessageStatus(status.id, status.status as "sent" | "delivered" | "read" | "failed");
}

// ─────────────────────────────────────────────
// Utility
// ─────────────────────────────────────────────

function splitMessage(text: string, maxLength: number): string[] {
  if (text.length <= maxLength) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > 0) {
    if (remaining.length <= maxLength) {
      chunks.push(remaining);
      break;
    }

    // Try to split at a newline or space
    let splitIndex = remaining.lastIndexOf("\n", maxLength);
    if (splitIndex === -1 || splitIndex < maxLength * 0.5) {
      splitIndex = remaining.lastIndexOf(" ", maxLength);
    }
    if (splitIndex === -1 || splitIndex < maxLength * 0.5) {
      splitIndex = maxLength;
    }

    chunks.push(remaining.substring(0, splitIndex));
    remaining = remaining.substring(splitIndex).trim();
  }

  return chunks;
}
