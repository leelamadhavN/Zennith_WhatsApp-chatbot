# Zennith WhatsApp Chatbot

Industry-specific WhatsApp AI assistant powered by Meta Business APIs, Supabase Edge Functions, and Groq LLM.

## Architecture

```
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   └── 001_initial_schema.sql      # Run in Supabase SQL Editor
│   └── functions/
│       ├── import_map.json
│       ├── _shared/
│       │   ├── types.ts                 # Shared TypeScript types
│       │   ├── supabase-client.ts       # Supabase client singleton
│       │   ├── whatsapp.ts              # WhatsApp Cloud API helpers
│       │   ├── groq.ts                  # Groq LLM integration
│       │   └── conversation-handler.ts  # Core business logic
│       └── whatsapp-webhook/
│           └── index.ts                 # Main webhook endpoint
├── src/                                 # Next.js frontend
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   └── page.tsx
│   └── lib/
│       └── supabase.ts
├── package.json
└── tsconfig.json
```

## Features

- **Industry Selection**: Users choose from Restaurant, Real Estate, Healthcare, Automotive, Education, E-Commerce, or create a custom industry
- **Permanent Binding**: Once a user selects an industry, it's permanently linked to their phone number
- **Groq LLM**: Industry-focused AI responses via Groq's Llama 3.3 70B model
- **Message Reactions**: Bot acknowledges and stores emoji reactions
- **Read Receipts**: Messages are automatically marked as read
- **Conversation History**: Full message history stored in Supabase with delivery status tracking

## Setup

### 1. Database Setup

Copy the contents of `supabase/migrations/001_initial_schema.sql` and run it in your **Supabase SQL Editor**.

### 2. Edge Function Secrets

Set the following secrets in your Supabase project (Dashboard → Edge Functions → Secrets):

```
WHATSAPP_ACCESS_TOKEN=<your_meta_access_token>
WHATSAPP_PHONE_NUMBER_ID=<your_phone_number_id>
WHATSAPP_VERIFY_TOKEN=<your_verify_token>
GROQ_API_KEY=<your_groq_api_key>
```

> Note: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are automatically available in Edge Functions.

### 3. Deploy Edge Functions

```bash
npm install
npx supabase login
npx supabase link --project-ref tinwstzzoadrwdusigey
npx supabase functions deploy whatsapp-webhook --no-verify-jwt
```

### 4. Configure Meta Webhook

Set your webhook URL in Meta Developer Console:
```
https://tinwstzzoadrwdusigey.supabase.co/functions/v1/whatsapp-webhook
```

Verify token: Use the value you set for `WHATSAPP_VERIFY_TOKEN`.

Subscribe to: `messages` field.

## How It Works

1. **New user sends a message** → Bot creates user record and shows industry selection list
2. **User selects an industry** → Industry is permanently linked to that phone number
3. **User sends messages** → Groq LLM responds in the context of the selected industry
4. **User reacts to a message** → Bot acknowledges with 👍 and stores the reaction
5. **Status updates** → Message delivery statuses (sent/delivered/read) are tracked
