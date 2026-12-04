# Alternate Worlds

A virtual aviation hangar for desktop and Meta Quest 3. Explore the Boeing 787-9 and 737-800, select aircraft features, listen to a guided tour, and ask Atlas questions about what you are viewing.

Built with TypeScript, Three.js, WebXR, Vite, and an Express backend. This first version runs in the Quest browser; it is not a native Quest APK.

## Run locally

Use Node.js 22 or newer:

```sh
npm install
cp .env.example .env
npm run dev
```

Open **http://127.0.0.1:3005**. The exhibit, tour notes, and device narration work without an API key (device speech availability varies by browser).

For AI descriptions, Q&A, voice questions, and generated narration, add your OpenAI project API key to `.env`:

```dotenv
OPENAI_API_KEY=your-key-here
```

Restart the server after changing `.env`. The key stays on the server and is ignored by Git. Never put it in `src/`, a `VITE_` variable, or the browser console. API usage is billed to the project associated with the key. Configure usage limits in your OpenAI project.

Model defaults are configurable in `.env`:

| Task                            | Integration                             | Default model           |
| ------------------------------- | --------------------------------------- | ----------------------- |
| Contextual descriptions and Q&A | Responses API, `store: false`           | `gpt-5.4-mini`          |
| Narration                       | Realtime WebSocket; PCM buffered as WAV | `gpt-realtime-2.1-mini` |
| Recorded questions              | Audio transcriptions                    | `gpt-transcribe`        |

The server sends the selected aircraft, current stop, curated reference notes, and up to eight recent chat messages to the guide. It does not browse the web. Returned source links identify the exhibit reference, not a verified citation for every generated statement. Conversations stay in browser memory and reset when changing aircraft or reloading. Audio is held in memory and not written to disk. OpenAI processes submitted text and recordings under your API account's data settings; `store: false` is not a promise of zero provider retention.

## Explore

- **Desktop:** drag to orbit, scroll to zoom, select glowing points or a tour-stop button. Use the two aircraft buttons to switch exhibits.
- **Tour:** choose Overview, Wings, Engines, or Tail. Select **Listen to guide** to narrate the latest note or answer. Select it again to stop. **Explain this stop** requests a new AI description when configured.
- **Questions:** type a question, choose a suggestion, or select **Ask with your voice**. Recording starts only after you select the microphone and grant browser permission. Select it again to submit; it stops automatically after 30 seconds. Changing aircraft, stops, or VR sessions cancels pending work.
- **Without a key:** the UI explicitly says _Scripted preview_. Open-ended questions do not pretend to be AI answers. If cloud narration fails, the app attempts device speech and always keeps text captions.

## Use your Meta Quest 3

WebXR needs a secure context. `http://<your-laptop-LAN-IP>:3005` is **not** sufficient for immersive VR. Use a trusted HTTPS origin that forwards the app and `/api/*` to the same Node server.

For a first headset test, run the production build behind an HTTPS reverse proxy or a private HTTPS development tunnel:

```sh
npm run build
# Set APP_ORIGIN in .env to your tunnel/proxy's exact HTTPS origin first.
npm start
```

1. Configure your chosen tunnel/proxy to forward to `http://127.0.0.1:3005`. Keep it private or behind an access gate if using a paid API key. The proxy should preserve the original browser Origin header.
2. Set `APP_ORIGIN=https://your-actual-hostname` in `.env` and restart the Node server. Do not include a trailing slash or path.
3. Open that HTTPS URL in the browser on your Quest 3. No APK sideloading is required.
4. Select **Enter VR**. Point either Touch controller at a glowing point or a guide-panel button and press the trigger.
5. **Previous / Next stop** instantly repositions your viewpoint; **Switch aircraft** changes the exhibit. There is no smooth movement or automatic camera animation in VR.
6. **Listen / stop** controls narration. **Ask / finish mic** starts and submits a recorded question. If the headset asks for microphone permission, allow it in the browser; if that permission prompt is unavailable inside VR, grant it using the microphone button before entering VR. Captions and controls are rendered inside the world.
7. **Leave VR** returns to the browser. You can also exit using the headset's system controls.

No tunnel, deployment, or public hosting is created by this repository. A production multiuser launch needs authentication, per-user quotas, shared rate-limit storage, and a deployment-specific proxy configuration before exposing paid endpoints. Current limits are 20 API requests per minute per connection IP; a reverse proxy may cause visitors to share that limit. The server intentionally does not blindly trust `X-Forwarded-For`.

## Checks

```sh
npm test
npm run build
npm start
```

Tests cover server validation, no-key behavior, origin protection, narration formatting, provider errors, and request construction using a mocked OpenAI client. They do not make paid calls.

Before calling this headset-ready, test on the actual Quest 3:

- Enter and exit VR repeatedly; check camera restoration and world scale.
- Select all four stops with each controller; check the guide panel remains readable while seated and standing.
- Switch aircraft and inspect both models from the side, wings, and tail.
- Verify narration, microphone permissions, recorded questions, and interruption when switching stops.
- Check performance during a sustained session. Desktop checks cannot establish headset frame rate or comfort.

## Project layout

```text
shared/aircraft.ts   Aircraft references, tour scripts, validation and guide context
src/airplane.ts      Original procedural exterior models
src/world.ts         Hangar, lighting, orbit controls and WebXR interactions
src/main.ts          Exhibit UI, conversation state and controller actions
src/audio.ts         Narration playback, fallback speech and bounded recording
server/app.ts       Same-origin API routes, limits and OpenAI integration
server/voice.ts     Realtime narration and PCM-to-WAV conversion
server/index.ts     Development and production server
tests/api.test.ts   API integration tests without paid calls
```

## References and limitations

Aircraft dimensions and seating come from [Boeing's 787 specifications](https://www.boeing.com/commercial/787) and [737 Next Generation specifications](https://www.boeing.com/commercial/737ng), checked December 4, 2026. Aerodynamic descriptions are introductory explanations. Aircraft models are original procedural approximations with nominal fuselage length and wingspan; not manufacturer CAD, certified dimensions, flight dynamics, or cockpit interiors. This project is independent and unaffiliated with Boeing.

The first version is a single-user exhibit. It does not include shared multiplayer worlds, user accounts, persistent conversations, hand tracking, a native Quest package, or licensed detailed aircraft assets.

Implementation references: [Meta WebXR overview](https://developers.meta.com/vr/documentation/web/webxr-overview/), [Meta HTTPS hosting](https://developers.meta.com/vr/documentation/web/web-hosting/), [OpenAI quickstart](https://developers.openai.com/api/docs/quickstart), [Realtime conversations](https://developers.openai.com/api/docs/guides/realtime-conversations), and [audio transcription](https://developers.openai.com/api/docs/guides/speech-to-text). Current Realtime audio avoids starting a new integration on the deprecated Speech API models.
