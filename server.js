import express from "express";

const app = express();
const PORT = process.env.PORT || 3000;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.OPENAI_MODEL || "gpt-6.3-astra";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "https://inetwifi.github.io";

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || origin === ALLOWED_ORIGIN) {
    res.setHeader("Access-Control-Allow-Origin", origin || ALLOWED_ORIGIN);
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: "32kb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "INET AI API", configured: Boolean(OPENAI_API_KEY) });
});

app.post("/api/chat", async (req, res) => {
  if (!OPENAI_API_KEY) return res.status(503).json({ error: "AI service is not configured yet. Add OPENAI_API_KEY in the server environment." });
  const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
  if (!messages.length || messages.some(m => !["user", "assistant"].includes(m.role) || typeof m.content !== "string")) {
    return res.status(400).json({ error: "Please send a valid conversation." });
  }
  const input = messages.map(m => ({ role: m.role, content: m.content.slice(0, 4000) }));
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        instructions: "You are INET AI, a helpful Filipino-English voice assistant. Speak naturally and clearly. Prefer Filipino/Tagalog when the user uses Filipino. Keep spoken answers concise unless asked for detail. Never claim to have performed actions you did not perform.",
        input,
        tools: [{ type: "web_search" }],
        max_output_tokens: 700
      })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("OpenAI API error", response.status, data?.error?.code || data?.error?.type || "unknown");
      return res.status(502).json({ error: "AI provider request failed. Check API billing, key, and model access." });
    }
    const answer = data.output_text || "Pasensya na, wala akong nabuong sagot. Pakisubukan ulit.";
    res.json({ answer });
  } catch (error) {
    console.error("INET AI request failed", error.message);
    res.status(502).json({ error: "Hindi maabot ang AI service. Pakisubukan ulit." });
  }
});

app.listen(PORT, () => console.log(`INET AI API listening on ${PORT}`));
