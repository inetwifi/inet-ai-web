const statusEl = document.querySelector("#status");
const chat = document.querySelector("#chat");
const mic = document.querySelector("#mic");
const form = document.querySelector("#ask-form");
const input = document.querySelector("#ask");

let recognition = null;
let continuousMode = false;
let isSpeaking = false;
let recognitionActive = false;
let restartTimer = null;
const API_URL = "https://inet-ai-api-f7js.onrender.com/api/chat";
const conversationHistory = [];

const APP_TARGETS = {
  youtube: { label: "YouTube", url: "https://www.youtube.com/", package: "com.google.android.youtube" },
  facebook: { label: "Facebook", url: "https://www.facebook.com/", package: "com.facebook.katana" },
  messenger: { label: "Messenger", url: "https://www.messenger.com/", package: "com.facebook.orca" },
  chrome: { label: "Chrome", url: "https://www.google.com/", package: "com.android.chrome" },
  gmail: { label: "Gmail", url: "https://mail.google.com/", package: "com.google.android.gm" },
  maps: { label: "Google Maps", url: "https://maps.google.com/", package: "com.google.android.apps.maps" }
};

function launchAndroidApp(appId) {
  const target = APP_TARGETS[appId];
  if (!target) return false;
  statusEl.textContent = "Sinusubukang buksan ang " + target.label + "...";
  const fallback = encodeURIComponent(target.url);
  const intentUrl = "intent://" + target.url.replace(/^https?:\\/\\//, "") +
    "#Intent;scheme=https;package=" + target.package +
    ";S.browser_fallback_url=" + fallback + ";end";
  window.location.href = intentUrl;
  return true;
}

function detectAppCommand(text) {
  const normalized = text.toLowerCase();
  if (!/\b(buksan|open|launch|pumunta sa|puntahan)\b/.test(normalized)) return null;
  const aliases = [
    ["youtube", ["youtube", "yu tub"]],
    ["facebook", ["facebook", "fb"]],
    ["messenger", ["messenger", "mesenger"]],
    ["chrome", ["chrome", "browser", "google chrome"]],
    ["gmail", ["gmail", "email"]],
    ["maps", ["google maps", "maps", "map"]]
  ];
  for (const [id, words] of aliases) {
    if (words.some(word => normalized.includes(word))) return id;
  }
  return null;
}

function addBubble(text, who) {
  const el = document.createElement("div");
  el.className = "bubble " + who;
  el.textContent = text;
  chat.appendChild(el);
  chat.scrollTop = chat.scrollHeight;
}

function updateMicButton() {
  mic.textContent = continuousMode ? "⏹ Stop listening" : "🎙️ Start speaking";
  mic.setAttribute("aria-pressed", String(continuousMode));
}

function scheduleListeningRestart() {
  if (!continuousMode || isSpeaking || restartTimer !== null) return;
  restartTimer = window.setTimeout(() => {
    restartTimer = null;
    startListening();
  }, 800);
}

function startListening() {
  if (!recognition || !continuousMode || isSpeaking) return;
  // Keep retrying if Android Chrome has not fired the previous session's onend yet.
  if (recognitionActive) {
    scheduleListeningRestart();
    return;
  }
  try {
    recognition.start();
  } catch (error) {
    // Android Chrome can briefly report that the previous session is still closing.
    if (error.name === "InvalidStateError") {
      scheduleListeningRestart();
    } else {
      statusEl.textContent = "Hindi masimulan ang microphone: " + error.message;
    }
  }
}

function stopContinuousMode() {
  continuousMode = false;
  isSpeaking = false;
  if (restartTimer !== null) {
    window.clearTimeout(restartTimer);
    restartTimer = null;
  }
  updateMicButton();
  if (recognition) {
    try { recognition.stop(); } catch (_) {}
  }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  statusEl.textContent = "Naka-stop ang voice mode.";
}

function speakAnswer(answer) {
  if (!("speechSynthesis" in window)) {
    statusEl.textContent = "Sagot: " + answer;
    scheduleListeningRestart();
    return;
  }

  speechSynthesis.cancel();
  isSpeaking = true;
  const utterance = new SpeechSynthesisUtterance(answer);
  utterance.lang = "fil-PH";
  utterance.onstart = () => {
    isSpeaking = true;
    statusEl.textContent = "Sumasagot ang INET AI...";
  };
  utterance.onend = () => {
    isSpeaking = false;
    if (continuousMode) {
      statusEl.textContent = "Tapos sumagot. Nakikinig ulit...";
      scheduleListeningRestart();
    }
  };
  utterance.onerror = () => {
    isSpeaking = false;
    if (continuousMode) {
      statusEl.textContent = "Hindi ma-play ang boses. Susubukang makinig ulit...";
      scheduleListeningRestart();
    }
  };
  speechSynthesis.speak(utterance);
}

async function reply(text) {
  conversationHistory.push({ role: "user", content: text });
  statusEl.textContent = "INET AI is thinking...";
  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: conversationHistory.slice(-12) })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "AI service is unavailable.");
    const answer = data.answer || "Pasensya na, wala akong natanggap na sagot.";
    conversationHistory.push({ role: "assistant", content: answer });
    addBubble(answer, "assistant");
    speakAnswer(answer);
  } catch (error) {
    const answer = "Hindi ko maabot ang AI service sa ngayon. " + error.message;
    addBubble(answer, "assistant");
    statusEl.textContent = "AI connection error. Check server setup.";
    speakAnswer(answer);
  }
}

function send(text) {
  const value = text.trim();
  if (!value) return;
  addBubble(value, "user");
  const appId = detectAppCommand(value);
  if (appId) {
    const label = APP_TARGETS[appId].label;
    addBubble("Sige, bubuksan ko ang " + label + ".", "assistant");
    launchAndroidApp(appId);
    input.value = "";
    return;
  }
  reply(value);
  input.value = "";
}

form.addEventListener("submit", event => {
  event.preventDefault();
  send(input.value);
});

document.querySelector("#clear").addEventListener("click", () => {
  chat.replaceChildren();
  statusEl.textContent = "Chat cleared.";
});

document.querySelector("#search").addEventListener("click", () => {
  const q = input.value.trim();
  window.location.href = "https://www.google.com/search?q=" + encodeURIComponent(q || "Google");
});

document.querySelectorAll(".app-launch").forEach(button => {
  button.addEventListener("click", event => {
    event.preventDefault();
    launchAndroidApp(button.dataset.app);
  });
});

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "fil-PH";
  recognition.interimResults = false;
  recognition.continuous = false;

  recognition.onstart = () => {
    recognitionActive = true;
    statusEl.textContent = "Nakikinig... Magsalita ka.";
    mic.disabled = false;
  };

  recognition.onresult = event => {
    const result = event.results[event.resultIndex];
    if (!result || !result.isFinal) return;
    const heard = result[0].transcript.trim();
    if (heard) {
      statusEl.textContent = "Narinig: " + heard;
      send(heard);
    }
  };

  recognition.onerror = event => {
    recognitionActive = false;
    statusEl.textContent = "Microphone: " + event.error;
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      continuousMode = false;
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
        restartTimer = null;
      }
      updateMicButton();
    } else if (continuousMode && !isSpeaking) {
      scheduleListeningRestart();
    }
  };

  recognition.onend = () => {
    recognitionActive = false;
    if (continuousMode && !isSpeaking) {
      scheduleListeningRestart();
    } else if (!continuousMode) {
      updateMicButton();
    }
  };

  mic.addEventListener("click", () => {
    if (continuousMode) {
      stopContinuousMode();
      return;
    }
    continuousMode = true;
    updateMicButton();
    statusEl.textContent = "Inihahanda ang microphone...";
    startListening();
  });
} else {
  // Fallback for mobile browsers without Web Speech recognition:
  // record a short voice clip and let the backend transcribe it with Groq.
  let mediaRecorder = null;
  let audioChunks = [];
  let micStream = null;
  let recording = false;

  mic.disabled = false;
  mic.textContent = "🎙️ Record voice message";
  statusEl.textContent = "Voice fallback ready. Pindutin para mag-record; pindutin ulit para ipadala.";

  mic.addEventListener("click", async () => {
    if (recording && mediaRecorder) {
      try { mediaRecorder.stop(); } catch (_) {}
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      statusEl.textContent = "Hindi suportado ng browser ang microphone recording. Buksan ang site sa Google Chrome at payagan ang Microphone.";
      return;
    }
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : (MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "");
      mediaRecorder = new MediaRecorder(micStream, mimeType ? { mimeType } : undefined);
      mediaRecorder.ondataavailable = event => {
        if (event.data && event.data.size) audioChunks.push(event.data);
      };
      mediaRecorder.onerror = () => {
        statusEl.textContent = "Nagkaroon ng problema sa microphone recording.";
        recording = false;
        mic.textContent = "🎙️ Record voice message";
        micStream?.getTracks().forEach(track => track.stop());
      };
      mediaRecorder.onstop = async () => {
        recording = false;
        mic.textContent = "🎙️ Record voice message";
        micStream?.getTracks().forEach(track => track.stop());
        const type = mediaRecorder.mimeType || "audio/webm";
        const audioBlob = new Blob(audioChunks, { type });
        if (!audioBlob.size) {
          statusEl.textContent = "Walang na-record na audio. Subukan ulit.";
          return;
        }
        statusEl.textContent = "Ipinapadala ang boses para maintindihan...";
        try {
          const transcriptResponse = await fetch("https://inet-ai-api-f7js.onrender.com/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": type.split(";")[0] },
            body: audioBlob
          });
          const transcriptData = await transcriptResponse.json();
          if (!transcriptResponse.ok) throw new Error(transcriptData.error || "Hindi ma-transcribe ang audio.");
          const heard = (transcriptData.text || "").trim();
          if (!heard) throw new Error("Walang malinaw na salitang narinig. Subukan ulit.");
          statusEl.textContent = "Narinig: " + heard;
          send(heard);
        } catch (error) {
          statusEl.textContent = "Voice error: " + error.message;
        }
      };
      mediaRecorder.start();
      recording = true;
      mic.textContent = "⏹ Tap to send voice";
      statusEl.textContent = "Nagre-record... Magsalita, pagkatapos pindutin ulit para ipadala.";
    } catch (error) {
      statusEl.textContent = error.name === "NotAllowedError"
        ? "Walang microphone access. I-allow ang Microphone permission sa site settings."
        : "Hindi masimulan ang microphone: " + error.message;
    }
  });
}

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
