import "./style.css";
import { aircraft, type StopId } from "../shared/aircraft";
import { Hangar } from "./world";
import { Microphone, Narrator } from "./audio";

const icons = {
  plane:
    '<path d="m12 3 2 7 7 5v2l-7-2v5l2 1v1l-4-1-4 1v-1l2-1v-5l-7 2v-2l7-5 2-7Z"/>',
  vr: '<path d="M5 6h14a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2h-4l-4-4-4 4H4a2 2 0 0 1-2-2V9a3 3 0 0 1 3-3Z"/><circle cx="7" cy="11" r="2"/><circle cx="17" cy="11" r="2"/>',
  audio:
    '<path d="m11 4-6 5H2v6h3l6 5V4Z"/><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',
  reset: '<path d="M4 9a8 8 0 1 1 0 6M4 3v6h6"/>',
  spark:
    '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
};
const icon = (name: keyof typeof icons) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <header class="topbar">
    <a class="brand" href="/" aria-label="Alternate Worlds home"><span class="brand-symbol">Λ<span>•</span></span><span>alternate<span class="brand-light">worlds</span></span></a>
    <div class="breadcrumb">EXPERIENCES <span>/</span> <strong>THE AVIATION HANGAR</strong></div>
    <button id="help" class="quiet help-button">How to explore <span class="help-circle">?</span></button>
  </header>
  <main class="experience">
    <section class="stage" aria-label="Aircraft exhibit">
      <div id="world"></div>
      <div class="stage-vignette"></div>
      <div class="exhibit-heading"><div class="eyebrow"><span class="mint-line"></span> YOUR NEXT WORLD AWAITS</div><h1>The aviation<br>hangar<span>.</span></h1><p>A closer look at the extraordinary.</p></div>
      <div class="scene-tools"><button id="enter-vr-stage" class="stage-vr">${icon("vr")} Enter VR</button><button id="reset" class="square" aria-label="Reset aircraft view" title="Reset view">${icon("reset")}</button></div>
      <div class="scene-footnote">Drag to orbit <span>·</span> Scroll to zoom <span>·</span> Select a glowing point</div>
      <div class="tour-card">
        <div class="tour-top"><span class="eyebrow">A GUIDED WALKAROUND</span><span id="tour-count" class="tour-count">STOP 1 OF 4</span></div>
        <div class="tour-main"><div><h2 id="stop-title"></h2><p id="stop-subtitle"></p></div><button id="listen" class="primary">${icon("audio")}<span>Listen to guide</span></button></div>
        <div id="tour-stops" class="tour-stops" role="group" aria-label="Tour stops"></div>
      </div>
      <div class="stage-brand">BOEING COLLECTION <span>ILLUSTRATIVE 3D MODELS</span></div>
    </section>
    <aside class="sidebar" aria-label="Aircraft information and guide">
      <div class="aircraft-section">
        <div class="section-label">ON THE HANGAR FLOOR <span>02 AIRCRAFT</span></div>
        <div class="aircraft-tabs" role="group" aria-label="Select aircraft">${aircraft.map((a, i) => `<button data-aircraft="${a.id}" class="aircraft-tab ${i === 0 ? "active" : ""}" aria-pressed="${i === 0}">${icon("plane")}<span>${a.id}</span></button>`).join("")}</div>
        <div id="category" class="eyebrow aircraft-category"></div>
        <h2 id="aircraft-name"></h2><p id="nickname" class="nickname"></p>
        <p id="description" class="aircraft-description"></p>
        <div class="specs"><div><span>WINGSPAN</span><strong id="span"></strong></div><div><span>LENGTH</span><strong id="length"></strong></div><div><span>SEATS · 2 CLASS</span><strong id="seats"></strong></div></div>
        <a id="source" class="source-link" target="_blank" rel="noopener noreferrer">View manufacturer specifications ↗</a>
      </div>
      <div class="guide-section">
        <div class="guide-heading"><div class="guide-avatar">${icon("spark")}</div><div><h3>Meet Atlas</h3><p>Your aviation guide</p></div><span id="ai-badge" class="badge">CONNECTING</span></div>
        <div id="conversation" class="conversation" role="log" aria-label="Guide conversation" aria-live="polite"></div>
        <div class="suggestions"><button data-question="What makes this aircraft different?">What makes it different?</button><button data-question="How do its wings create lift?">How does it fly?</button></div>
        <form id="question-form"><label class="sr-only" for="question">Ask about this aircraft</label><input id="question" name="question" placeholder="Curiosity cleared for takeoff…" autocomplete="off" maxlength="1000" required/><button id="send" type="submit" aria-label="Send question">Ask</button></form>
        <div class="guide-actions"><button id="microphone" class="quiet">${icon("mic")}<span>Ask with your voice</span></button><button id="describe" class="quiet" title="Get a fresh description of this tour stop">${icon("spark")}<span>Explain this stop</span></button></div>
        <p id="status" class="status" role="status">Loading your guide…</p>
        <p class="ai-disclosure">AI answers can be mistaken. Narration uses a generated voice.<br>Voice questions are sent to OpenAI only when you record.</p>
      </div>
      <div class="vr-section"><div class="vr-copy">${icon("vr")}<div><strong>Step inside the hangar</strong><span>Made for a different perspective.</span></div></div><button id="enter-vr" class="vr-button">Enter VR ${icon("vr")}</button><p id="vr-hint">Explore on desktop, or open on Meta Quest.</p></div>
    </aside>
  </main>
  <dialog id="help-dialog"><button class="dialog-close" aria-label="Close instructions">×</button><span class="eyebrow">WELCOME, EXPLORER</span><h2>A world worth looking around.</h2><p>On desktop, drag the aircraft to orbit and scroll to zoom. Pick a glowing point or a tour stop to get closer.</p><h3>On your Meta Quest 3</h3><p>Open this app’s HTTPS address in the Quest browser, then select <strong>Enter VR</strong>. Point either controller at the guide panel or a glowing point and press the trigger.</p><p>Tour stops move you instantly to a viewing position. There is no continuous locomotion. You can sit or stand; stay within your headset’s boundary.</p><p>The in-world panel lets you change stops and aircraft, listen, record a question, or leave VR. Select <strong>Ask / finish mic</strong> again to send a recording. Questions record for at most 30 seconds.</p><h3>About this exhibit</h3><p>Original, simplified exterior models for learning. Not Boeing CAD, a cockpit simulation, or flight instruction. This is an independent project, not affiliated with Boeing.</p><p>Without an API key, Atlas provides a scripted tour. To enable AI, follow the setup instructions in the repo’s README.</p><button class="primary dialog-done">Let’s explore</button></dialog>
  <div id="toast" role="alert" class="toast" hidden></div>
`;

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
let current = aircraft[0];
let stopId: StopId = "overview";
let aiEnabled = false,
  voiceEnabled = false;
let history: { role: "user" | "assistant"; content: string }[] = [];
let request: AbortController | undefined;
let epoch = 0;
let busy = false;
let lastText = "";
let statusText = "";
let world: Hangar | undefined;
const narrator = new Narrator();
const mic = new Microphone();
let toastTimer: ReturnType<typeof setTimeout>;

function toast(message: string) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $("toast").hidden = true;
  }, 6500);
  setStatus(message);
}
function setStatus(message: string) {
  statusText = message;
  $("status").textContent = message;
  $("listen").querySelector("span")!.textContent = narrator.active
    ? "Stop narration"
    : "Listen to guide";
  $("microphone").querySelector("span")!.textContent = mic.recording
    ? "Finish recording"
    : "Ask with your voice";
  $("microphone").classList.toggle("recording", mic.recording);
  updatePanel();
}
function updatePanel() {
  world?.updatePanel(
    `${current.name} · ${current.stops.find((s) => s.id === stopId)!.subtitle}`,
    lastText,
    statusText,
  );
}
function addMessage(text: string, role: "user" | "assistant", label?: string) {
  const message = document.createElement("div");
  message.className = `message ${role}`;
  const caption = document.createElement("span");
  caption.className = "message-label";
  caption.textContent = label || (role === "user" ? "YOU" : "ATLAS");
  const body = document.createElement("p");
  body.textContent = text;
  message.append(caption, body);
  $("conversation").append(message);
  while ($("conversation").childElementCount > 12)
    $("conversation").firstElementChild?.remove();
  $("conversation").scrollTop = message.offsetTop;
}
function cancelWork() {
  epoch++;
  request?.abort();
  request = undefined;
  busy = false;
  narrator.stop();
  mic.cancel();
  setBusy(false);
}
function setBusy(value: boolean) {
  busy = value;
  $("send").textContent = value ? "…" : "Ask";
  ($("send") as HTMLButtonElement).disabled = value;
  ($("describe") as HTMLButtonElement).disabled = value;
  document
    .querySelectorAll<HTMLButtonElement>("[data-question]")
    .forEach((button) => {
      button.disabled = value;
    });
}
function selectStop(id: StopId) {
  cancelWork();
  stopId = id;
  const index = current.stops.findIndex((s) => s.id === id),
    stop = current.stops[index];
  lastText = stop.narration;
  $("stop-title").textContent = stop.title;
  $("stop-subtitle").textContent = stop.subtitle;
  $("tour-count").textContent = `STOP ${index + 1} OF ${current.stops.length}`;
  $("tour-stops").innerHTML = current.stops
    .map(
      (s, i) =>
        `<button data-stop="${s.id}" class="${s.id === id ? "active" : ""}" aria-pressed="${s.id === id}"><span class="stop-number">${String(i + 1).padStart(2, "0")}</span><span>${["Overview", "Wings", "Engines", "Tail"][i]}</span></button>`,
    )
    .join("");
  addMessage(
    stop.narration,
    "assistant",
    `EXHIBIT NOTE · ${stop.subtitle.toUpperCase()}`,
  );
  world?.focus(id);
  setStatus(
    aiEnabled
      ? "Ask Atlas about the aircraft, or listen to this stop."
      : "Scripted preview · Add a server API key for AI questions.",
  );
}
function selectAircraft(id: string) {
  cancelWork();
  current = aircraft.find((a) => a.id === id)!;
  history = [];
  $("conversation").replaceChildren();
  document
    .querySelectorAll<HTMLButtonElement>("[data-aircraft]")
    .forEach((button) => {
      const active = button.dataset.aircraft === id;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  $("category").textContent = current.category;
  $("aircraft-name").textContent = current.name;
  $("nickname").textContent = current.nickname;
  $("description").textContent = current.description;
  $("span").textContent = `${current.span} m`;
  $("length").textContent = `${current.length} m`;
  $("seats").textContent = current.seats;
  ($("source") as HTMLAnchorElement).href = current.source;
  world?.setAircraft(current);
  selectStop("overview");
}
async function ask(
  question: string,
  mode: "question" | "describe" = "question",
) {
  if (busy || mic.recording || !question.trim()) return;
  if (question.length > 1000) {
    toast("Keep your question under 1,000 characters.");
    return;
  }
  narrator.stop();
  const myEpoch = epoch;
  request = new AbortController();
  setBusy(true);
  addMessage(
    mode === "describe" ? "Tell me more about this stop." : question,
    "user",
  );
  setStatus("Atlas is thinking…");
  try {
    const response = await fetch("/api/guide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        aircraftId: current.id,
        stopId,
        question,
        history: history.slice(-8),
        mode,
      }),
      signal: request.signal,
    });
    const data = await response.json();
    if (myEpoch !== epoch) return;
    if (!response.ok)
      throw new Error(data.error || "The guide is unavailable.");
    lastText = data.text;
    addMessage(
      data.text,
      "assistant",
      data.mode === "ai" ? "ATLAS · AI GUIDE" : "ATLAS · SCRIPTED PREVIEW",
    );
    history.push(
      { role: "user", content: question },
      { role: "assistant", content: data.text.slice(0, 2000) },
    );
    history = history.slice(-8);
    setStatus(
      data.mode === "ai"
        ? "Answer ready. Select Listen to hear it."
        : "Scripted preview · The OpenAI connection is not configured yet.",
    );
    if (world?.immersive) void narrator.speak(lastText, voiceEnabled);
  } catch (error) {
    if (myEpoch !== epoch) return;
    addMessage((error as Error).message, "assistant", "GUIDE STATUS");
    setStatus(
      "AI unavailable. You can still explore and listen to the scripted tour.",
    );
  } finally {
    if (myEpoch === epoch) setBusy(false);
  }
}
function listen() {
  if (mic.pending) {
    toast("Finish your recording before starting narration.");
    return;
  }
  if (narrator.active) {
    narrator.stop();
    setStatus("Narration stopped.");
  } else void narrator.speak(lastText, voiceEnabled);
}
function record() {
  if (!aiEnabled) {
    toast(
      "Voice questions need OPENAI_API_KEY on the server. The scripted tour is available now.",
    );
    return;
  }
  if (busy) return;
  narrator.stop();
  void mic.toggle();
}

narrator.onStatus = setStatus;
mic.onStatus = setStatus;
mic.onTranscript = (text) => {
  ($("question") as HTMLInputElement).value = "";
  void ask(text);
};
$("question-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const field = $("question") as HTMLInputElement;
  if (busy || mic.recording) return;
  const text = field.value.trim();
  if (text) {
    field.value = "";
    void ask(text);
  }
});
document.addEventListener("click", (event) => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>(
    "button",
  );
  if (target?.dataset.aircraft) selectAircraft(target.dataset.aircraft);
  if (target?.dataset.stop) selectStop(target.dataset.stop as StopId);
  if (target?.dataset.question) void ask(target.dataset.question);
});
$("listen").addEventListener("click", listen);
$("microphone").addEventListener("click", record);
$("describe").addEventListener(
  "click",
  () => void ask("Describe the current tour stop.", "describe"),
);
$("reset").addEventListener("click", () => world?.focus("overview"));
const dialog = $("help-dialog") as HTMLDialogElement;
$("help").addEventListener("click", () => dialog.showModal());
dialog
  .querySelectorAll("button")
  .forEach((button) => button.addEventListener("click", () => dialog.close()));
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      dialog.close();
  }
});

try {
  world = new Hangar($("world"), current);
  world.onStop = selectStop;
  world.onError = toast;
  world.onSession = (immersive) => {
    cancelWork();
    if (immersive) {
      setStatus(
        "AI-generated voice · Point at a button and press the trigger.",
      );
      $("enter-vr").textContent = "Leave VR";
      $("enter-vr-stage").textContent = "Leave VR";
    } else {
      $("enter-vr").innerHTML = `Enter VR ${icon("vr")}`;
      $("enter-vr-stage").innerHTML = `${icon("vr")} Enter VR`;
      setStatus("Back in the hangar.");
    }
  };
  world.onAction = (action) => {
    const index = current.stops.findIndex((s) => s.id === stopId);
    if (action === "previous") selectStop(current.stops[(index + 3) % 4].id);
    if (action === "next") selectStop(current.stops[(index + 1) % 4].id);
    if (action === "listen") listen();
    if (action === "ask") record();
    if (action === "switch")
      selectAircraft(aircraft.find((a) => a.id !== current.id)!.id);
    if (action === "exit") void world?.exitVR();
  };
} catch {
  $("world").innerHTML =
    '<div class="webgl-error"><h2>Your exhibit is ready.</h2><p>3D rendering needs WebGL 2. Try an updated browser with hardware acceleration enabled. The guide and tour notes are available here.</p></div>';
}
async function toggleVR() {
  if (!world) {
    toast("3D rendering is unavailable in this browser.");
    return;
  }
  const button = $("enter-vr") as HTMLButtonElement,
    stageButton = $("enter-vr-stage") as HTMLButtonElement;
  button.disabled = true;
  stageButton.disabled = true;
  try {
    if (world.immersive) await world.exitVR();
    else await world.enterVR();
  } catch (error) {
    toast((error as Error).message);
  } finally {
    button.disabled = false;
    stageButton.disabled = false;
  }
}
$("enter-vr").addEventListener("click", () => void toggleVR());
$("enter-vr-stage").addEventListener("click", () => void toggleVR());
selectAircraft(current.id);
void fetch("/api/status")
  .then((response) => {
    if (!response.ok) throw new Error();
    return response.json();
  })
  .then((data) => {
    aiEnabled = data.ai;
    voiceEnabled = data.voice;
    $("ai-badge").textContent = aiEnabled ? "AI CONNECTED" : "SCRIPTED PREVIEW";
    setStatus(
      aiEnabled
        ? "Atlas is ready. What would you like to discover?"
        : "Scripted preview · Add a server API key for AI questions.",
    );
  })
  .catch(() => {
    $("ai-badge").textContent = "OFFLINE GUIDE";
    setStatus("The server is unreachable. The scripted tour is available.");
  });
void navigator.xr
  ?.isSessionSupported("immersive-vr")
  .then((supported) => {
    if (supported)
      $("vr-hint").textContent = "Headset detected. Your hangar is ready.";
  })
  .catch(() => {});
window.addEventListener("pagehide", () => {
  cancelWork();
});
