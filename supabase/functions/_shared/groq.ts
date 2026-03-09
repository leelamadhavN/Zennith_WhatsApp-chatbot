// supabase/functions/_shared/groq.ts
// Groq LLM integration for industry-specific chat

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface GroqResponse {
  choices: Array<{
    message: {
      role: string;
      content: string;
    };
  }>;
}

/**
 * Call Groq LLM with conversation history and system prompt
 */
export async function callGroq(
  systemPrompt: string,
  conversationHistory: ChatMessage[],
  userMessage: string
): Promise<string> {
  const groqApiKey = Deno.env.get("GROQ_API_KEY");
  if (!groqApiKey) {
    console.error("GROQ_API_KEY not set");
    return "I'm sorry, I'm having trouble connecting to my brain right now. Please try again later.";
  }

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...conversationHistory.slice(-20), // Keep last 20 messages for context
    { role: "user", content: userMessage },
  ];

  try {
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages,
        temperature: 0.7,
        max_tokens: 1024,
        top_p: 1,
        stream: false,
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error("Groq API error:", response.status, errorData);
      return "I'm sorry, I encountered an error processing your request. Please try again.";
    }

    const data: GroqResponse = await response.json();
    return (
      data.choices?.[0]?.message?.content ??
      "I'm sorry, I couldn't generate a response. Please try again."
    );
  } catch (error) {
    console.error("Groq fetch error:", error);
    return "I'm sorry, something went wrong. Please try again later.";
  }
}
