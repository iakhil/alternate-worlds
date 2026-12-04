export class Narrator {
  private audio?: HTMLAudioElement;
  private url?: string;
  private request?: AbortController;
  private generation = 0;
  active = false;
  onStatus: (status: string) => void = () => {};

  stop() {
    this.generation++;
    this.request?.abort();
    this.request = undefined;
    this.audio?.pause();
    this.audio = undefined;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = undefined;
    window.speechSynthesis?.cancel();
    this.active = false;
  }

  async speak(text: string, aiVoice: boolean) {
    this.stop();
    this.active = true;
    const generation = this.generation;
    if (aiVoice) {
      this.onStatus("Preparing AI narration…");
      this.request = new AbortController();
      try {
        const response = await fetch("/api/narrate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
          signal: this.request.signal,
        });
        if (!response.ok) throw new Error("AI voice unavailable");
        const blob = await response.blob();
        if (generation !== this.generation) return;
        this.url = URL.createObjectURL(blob);
        this.audio = new Audio(this.url);
        this.audio.onended = () => {
          this.stop();
          this.onStatus("Narration complete. Explore at your own pace.");
        };
        await this.audio.play();
        this.onStatus("Playing AI-generated narration");
        return;
      } catch {
        if (generation !== this.generation) return;
        this.onStatus("AI voice unavailable. Trying device narration.");
      }
    }
    if ("speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.94;
      utterance.onend = () => {
        if (generation === this.generation) {
          this.active = false;
          this.onStatus("Narration complete.");
        }
      };
      utterance.onerror = () => {
        if (generation === this.generation) {
          this.active = false;
          this.onStatus("Device speech unavailable. Read the captions below.");
        }
      };
      window.speechSynthesis.speak(utterance);
      this.onStatus("Playing device-generated narration");
    } else {
      this.active = false;
      this.onStatus(
        "Audio is unavailable in this browser. Captions are shown below.",
      );
    }
  }
}

export class Microphone {
  private recorder?: MediaRecorder;
  private stream?: MediaStream;
  private timer?: ReturnType<typeof setTimeout>;
  private generation = 0;
  recording = false;
  pending = false;
  onStatus: (status: string) => void = () => {};
  onTranscript: (text: string) => void = () => {};
  private request?: AbortController;

  cancel() {
    this.generation++;
    clearTimeout(this.timer);
    if (this.recorder?.state === "recording") this.recorder.stop();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
    this.recording = false;
    this.pending = false;
    this.request?.abort();
  }

  async toggle() {
    if (this.recording) {
      this.recorder?.stop();
      return;
    }
    if (this.pending) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      this.onStatus(
        "Microphone recording needs a supported browser and HTTPS. You can type a question instead.",
      );
      return;
    }
    this.pending = true;
    const generation = ++this.generation;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      const mime = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mime) throw new Error("Unsupported recording format");
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      this.recorder = recorder;
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => {
        this.cancel();
        this.onStatus("Recording failed. You can type your question instead.");
      };
      recorder.onstop = async () => {
        clearTimeout(this.timer);
        stream.getTracks().forEach((track) => track.stop());
        if (generation !== this.generation) return;
        this.recording = false;
        this.onStatus("Transcribing your question…");
        this.request = new AbortController();
        try {
          const response = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": mime },
            body: new Blob(chunks, { type: mime }),
            signal: this.request.signal,
          });
          const data = await response.json();
          if (generation !== this.generation) return;
          if (!response.ok) throw new Error(data.error);
          if (!data.text?.trim())
            throw new Error("No speech detected. Please try again.");
          this.onTranscript(data.text.trim());
        } catch (error) {
          if (generation === this.generation)
            this.onStatus((error as Error).message);
        } finally {
          if (generation === this.generation) this.pending = false;
        }
      };
      recorder.start();
      this.recording = true;
      this.onStatus(
        "Listening… select the microphone again to finish (30-second limit).",
      );
      this.timer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 30000);
    } catch {
      this.cancel();
      this.onStatus(
        "Microphone access unavailable. Allow it in browser settings, or type a question.",
      );
    }
  }
}
