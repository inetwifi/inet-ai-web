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

function reply(text) {
  const t = text.toLowerCase().trim();
  let answer;

  if (/^(hi|hello|hey|kumusta)/.test(t)) {
    answer = "Hello! Ako ang INET AI web preview. Paano kita matutulungan?";
  } else if (t.includes("oras") || t.includes("time")) {
    answer = "Ang oras sa device mo ay " + new Date().toLocaleTimeString() + ".";
  } else if (t.includes("petsa") || t.includes("date")) {
    answer = "Ang petsa ngayon ay " + new Date().toLocaleDateString() + ".";
  } else if (t.includes("google") || t.startsWith("hanap ") || t.startsWith("search ")) {
    const q = t.replace(/^(hanap|search|google)\s*/, "") || text;
    answer = "Binubuksan ko ang Google search para sa: " + q;
    window.open("https://www.google.com/search?q=" + encodeURIComponent(q), "_blank", "noopener");
  } else {
    answer = "Nakuha ko: “" + text + "”. Demo pa lamang ito: wala pang nakakabit na AI service o API, kaya limitado pa ang mga sagot ko. Maaari kitang tulungang maghanap sa Google.";
  }

  addBubble(answer, "assistant");
  speakAnswer(answer);
}

function send(text) {
  const value = text.trim();
  if (!value) return;
  addBubble(value, "user");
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
  window.open("https://www.google.com/search?q=" + encodeURIComponent(q || "Google"), "_blank", "noopener");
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
  mic.disabled = true;
  mic.textContent = "Microphone not supported";
  statusEl.textContent = "Gumamit ng browser na sumusuporta sa speech recognition, gaya ng Chrome.";
}

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
