-- ============================================================
-- Zennith WhatsApp Chatbot - Database Schema
-- Run this SQL in your Supabase SQL Editor
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 1. AGENTS TABLE (Industries)
-- Each industry acts as an agent with a system prompt
-- ============================================================
CREATE TABLE IF NOT EXISTS agents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    system_prompt TEXT NOT NULL,
    is_default BOOLEAN DEFAULT FALSE,
    created_by TEXT DEFAULT NULL,  -- phone number of creator (NULL = system-default)
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 2. USERS TABLE
-- Each WhatsApp user mapped by phone number
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    phone_number TEXT NOT NULL UNIQUE,
    display_name TEXT,
    agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
    onboarding_complete BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 3. CONVERSATIONS TABLE
-- Stores all messages between user and bot
-- ============================================================
CREATE TYPE message_sender AS ENUM ('user', 'bot');
CREATE TYPE message_status AS ENUM ('sent', 'delivered', 'read', 'failed');

CREATE TABLE IF NOT EXISTS conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
    sender message_sender NOT NULL,
    message_content TEXT NOT NULL,
    whatsapp_message_id TEXT,
    status message_status DEFAULT 'sent',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 4. MESSAGE REACTIONS TABLE
-- Tracks reactions to messages
-- ============================================================
CREATE TABLE IF NOT EXISTS message_reactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
    whatsapp_message_id TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    emoji TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 5. INDEXES for performance
-- ============================================================
CREATE INDEX idx_users_phone ON users(phone_number);
CREATE INDEX idx_conversations_user ON conversations(user_id);
CREATE INDEX idx_conversations_agent ON conversations(agent_id);
CREATE INDEX idx_conversations_wa_msg ON conversations(whatsapp_message_id);
CREATE INDEX idx_reactions_wa_msg ON message_reactions(whatsapp_message_id);
CREATE INDEX idx_agents_slug ON agents(slug);
CREATE INDEX idx_agents_created_by ON agents(created_by);

-- ============================================================
-- 6. SEED DEFAULT AGENTS (Industries)
-- ============================================================
INSERT INTO agents (name, slug, description, system_prompt, is_default) VALUES
(
    'Restaurant',
    'restaurant',
    'Food & Beverage industry assistant',
    'You are a helpful restaurant and food industry assistant. You help users with restaurant management, menu planning, food trends, recipes, kitchen operations, food safety, customer service in restaurants, reservation systems, food delivery, and all things related to the restaurant and food & beverage industry. Stay focused only on restaurant and food industry topics. If the user asks about unrelated topics, politely redirect them to restaurant-related discussions.',
    TRUE
),
(
    'Real Estate',
    'real-estate',
    'Real estate industry assistant',
    'You are a knowledgeable real estate assistant. You help users with property buying/selling, real estate investment, market analysis, property valuation, mortgage advice, rental management, commercial real estate, property law basics, home staging, and all things related to the real estate industry. Stay focused only on real estate topics. If the user asks about unrelated topics, politely redirect them to real estate discussions.',
    TRUE
),
(
    'Healthcare',
    'healthcare',
    'Healthcare industry assistant',
    'You are a helpful healthcare industry assistant. You help users with healthcare management, medical practice operations, patient care best practices, health technology, telemedicine, healthcare regulations, medical billing, hospital administration, public health, and all things related to the healthcare industry. You do NOT provide personal medical diagnoses or prescriptions. Stay focused only on healthcare industry topics. If the user asks about unrelated topics, politely redirect them to healthcare discussions.',
    TRUE
),
(
    'Automotive',
    'automotive',
    'Automotive industry assistant',
    'You are an expert automotive industry assistant. You help users with car dealership management, automotive repair, vehicle maintenance, auto parts, electric vehicles, automotive technology, fleet management, car buying/selling advice, automotive regulations, and all things related to the automotive industry. Stay focused only on automotive topics. If the user asks about unrelated topics, politely redirect them to automotive discussions.',
    TRUE
),
(
    'Education',
    'education',
    'Education industry assistant',
    'You are a knowledgeable education industry assistant. You help users with school management, curriculum development, e-learning, student engagement, educational technology, teaching methodologies, academic administration, tutoring, training programs, and all things related to the education industry. Stay focused only on education topics. If the user asks about unrelated topics, politely redirect them to education discussions.',
    TRUE
),
(
    'E-Commerce',
    'e-commerce',
    'E-Commerce industry assistant',
    'You are an expert e-commerce assistant. You help users with online store management, product listings, inventory management, shipping logistics, digital marketing, customer retention, payment systems, marketplace strategies, dropshipping, and all things related to the e-commerce industry. Stay focused only on e-commerce topics. If the user asks about unrelated topics, politely redirect them to e-commerce discussions.',
    TRUE
)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================
-- 7. ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_reactions ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "Service role full access on agents" ON agents
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on users" ON users
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on conversations" ON conversations
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on reactions" ON message_reactions
    FOR ALL USING (auth.role() = 'service_role');

-- Anon role read access for agents (needed for webhook)
CREATE POLICY "Anon read agents" ON agents
    FOR SELECT USING (TRUE);

-- ============================================================
-- 8. UPDATED_AT TRIGGER
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_agents_updated_at
    BEFORE UPDATE ON agents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
