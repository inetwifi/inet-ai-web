import express from "express";

const app = express();
const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "https://inetwifi.github.io";

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || origin === ALLOWED_ORIGIN) res.setHeader("Access-Control-Allow-Origin", origin || ALLOWED_ORIGIN);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: "32kb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "INET AI API", configured: Boolean(GROQ_API_KEY), provider: "Groq Free Tier" });
});

app.post("/api/transcribe", express.raw({ type: ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav"], limit: "15mb" }), async (req, res) => {
  if (!GROQ_API_KEY) return res.status(503).json({ error: "Voice service is not configured." });
  if (!req.body || !req.body.length) return res.status(400).json({ error: "Walang natanggap na audio." });
  try {
    const mime = req.headers["content-type"] || "audio/webm";
    const extension = mime.includes("mp4") ? "mp4" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "webm";
    const form = new FormData();
    form.append("file", new Blob([req.body], { type: mime }), `voice.${extension}`);
    form.append("model", "whisper-large-v3-turbo");
    form.append("response_format", "json");
    form.append("language", "fil");
    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${GROQ_API_KEY}` },
      body: form
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("Groq transcription error", response.status, data?.error?.code || "unknown");
      return res.status(response.status === 429 ? 429 : 502).json({ error: response.status === 429 ? "Naabot ang free voice usage limit. Subukan ulit mamaya." : "Hindi na-transcribe ng voice service ang recording." });
    }
    res.json({ text: data.text || "" });
  } catch (error) {
    console.error("Voice transcription failed", error.message);
    res.status(502).json({ error: "May problema sa voice transcription service." });
  }
});

app.post("/api/chat", async (req, res) => {
  if (!GROQ_API_KEY) return res.status(503).json({ error: "AI service is not configured yet. Add GROQ_API_KEY in the private server environment." });
  const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
  if (!messages.length || messages.some(m => !["user", "assistant"].includes(m.role) || typeof m.content !== "string")) {
    return res.status(400).json({ error: "Please send a valid conversation." });
  }
  const chatMessages = [
    { role: "system", content: "You are INET AI, a helpful Filipino-English voice assistant. Prefer Filipino/Tagalog when the user uses Filipino. Speak naturally and clearly. Keep spoken answers concise unless asked for detail. Never claim to have performed actions you did not perform." },
    ...messages.map(m => ({ role: m.role, content: m.content.slice(0, 4000) }))
  ];
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, messages: chatMessages, max_tokens: 700, temperature: 0.6 })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("Groq API error", response.status, data?.error?.code || data?.error?.type || "unknown");
      return res.status(response.status === 429 ? 429 : 502).json({ error: response.status === 429 ? "Naabot ang free AI usage limit. Subukan ulit mamaya." : "AI provider request failed. Check the Groq API key and model access." });
    }
    const answer = data.choices?.[0]?.message?.content || "Pasensya na, wala akong nabuong sagot. Pakisubukan ulit.";
    res.json({ answer });
  } catch (error) {
    console.error("INET AI request failed", error.message);
    res.status(502).json({ error: "Hindi maabot ang AI service. Pakisubukan ulit." });
  }
});

app.listen(PORT, () => console.log(`INET AI API listening on ${PORT}`));
