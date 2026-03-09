export default function Home() {
  return (
    <main
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        padding: "2rem",
        textAlign: "center",
      }}
    >
      <h1 style={{ fontSize: "2.5rem", marginBottom: "1rem" }}>
        🤖 Zennith WhatsApp Chatbot
      </h1>
      <p style={{ fontSize: "1.2rem", color: "#888", maxWidth: "600px" }}>
        Industry-specific AI assistant powered by Groq LLM. Send a message to
        our WhatsApp number to get started!
      </p>
      <div
        style={{
          marginTop: "2rem",
          padding: "1.5rem",
          background: "#111",
          borderRadius: "12px",
          border: "1px solid #333",
          maxWidth: "500px",
          width: "100%",
        }}
      >
        <h2 style={{ fontSize: "1.3rem", marginBottom: "0.5rem" }}>
          How it works
        </h2>
        <ol
          style={{
            textAlign: "left",
            lineHeight: "2",
            paddingLeft: "1.5rem",
            color: "#aaa",
          }}
        >
          <li>Send a message to our WhatsApp number</li>
          <li>Select your industry from the menu</li>
          <li>Start chatting with your AI industry expert!</li>
        </ol>
      </div>
      <p style={{ marginTop: "2rem", color: "#555", fontSize: "0.9rem" }}>
        Powered by Meta WhatsApp Business API &amp; Groq
      </p>
    </main>
  );
}
