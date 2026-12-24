# English Coach – Alltags-Englisch PWA

Eine komplett kostenlose (0 €) Progressive Web App zum aktiven Englischsprechen auf B1/B2-Niveau – mit realistischen Alltagssituationen, großer Push-to-Talk-Bedienung, natürlichen KI-Stimmen und wertschätzendem Feedback auf Deutsch.

**Live-App:**
`https://zashun.github.io/english-coach-pwa/`

---

## Einmalige Einrichtung? Nicht nötig!

Die Live-App ist über einen sicheren **Supabase Edge Function Proxy** (`coach-proxy`) angebunden. Deine API-Schlüssel für **Google Gemini** und **Groq** liegen ausschließlich geschützt auf dem Server (Supabase Edge Function Secrets) – **niemals** im öffentlichen GitHub-Repository oder im Browser-Code.

- **Für deine Mutter:** Einfach den Link öffnen, auf den Startbildschirm legen und sofort lossprechen – es müssen **keine API-Keys** eingetippt werden.
- Optional kann man unter **Einstellungen** eigene Schlüssel eintragen, um den Server-Proxy lokal zu überschreiben.

---

## Natürliche KI-Stimmen & automatischer Fallback

- **Groq Orpheus (`canopylabs/orpheus-v1-english`):** Sehr schnell, klar und natürlich (*Hannah*, *Autumn*, *Diana*, *Daniel*, *Austin*, *Troy*).
- **Google Gemini TTS (`gemini-2.5-flash-preview-tts`):** Besonders warm und ausdrucksstark (*Aoede*, *Kore*, *Leda*, *Puck*, *Charon*).
- **Automatischer Fallback:** Falls das kostenlose Tages- oder Minutenlimit eines Anbieters voll ist, wechselt die App nahtlos mit einem kurzen Hinweis auf den anderen Anbieter (und nur im Notfall auf die Browser-Stimme).

---

## Installation auf dem Handy (für Mama)

### iPhone / iPad (Safari)
1. Öffne den Link zur App in **Safari** (nicht in einem In-App-Browser wie WhatsApp).
2. Tippe unten auf das **Teilen-Symbol** (Quadrat mit Pfeil nach oben).
3. Scrolle nach unten und wähle **„Zum Home-Bildschirm“**.
4. Tippe oben rechts auf **„Hinzufügen“** – fertig! Die App liegt wie eine normale App auf dem Startbildschirm.

### Android (Chrome)
1. Öffne den Link zur App in **Chrome**.
2. Tippe oben rechts auf das **Drei-Punkte-Menü**.
3. Wähle **„App installieren“** oder **„Zum Startbildschirm hinzufügen“**.
4. Bestätigen – fertig! Updates zieht die App danach automatisch beim nächsten Öffnen.

---

## Lokal entwickeln & Änderungen veröffentlichen

### Lokal starten
```bash
npm install
npm run dev
```

*(Für lokalen Proxy-Betrieb liegt die URL in der nicht versionierten `.env.local` als `VITE_PROXY_URL=...`.)*

### Produktions-Build prüfen
```bash
npm run typecheck
npm run build
```

### App aktualisieren (automatisches Deployment)
Sobald Änderungen auf `main` gepusht werden, baut GitHub Actions die App neu und veröffentlicht sie automatisch auf GitHub Pages:

```bash
git add .
git commit -m "Beschreibung der Änderung"
git push origin main
```

Ein zusätzlicher Workflow (`.github/workflows/keepalive.yml`) pingt den Proxy alle 3 Tage an, damit das kostenlose Supabase-Projekt nicht automatisch pausiert wird.

---

## Technologie-Stack (100 % Free Tier)

- **Frontend:** React, Vite, TypeScript, Tailwind CSS v4, `vite-plugin-pwa`
- **Server-Proxy:** Supabase Edge Function (`supabase/functions/coach-proxy/index.ts`, Frankfurt `eu-central-1`)
- **Speech-to-Text (STT):** Groq Whisper (`whisper-large-v3-turbo`), Fallback: Browser Web Speech API
- **Gespräch & Feedback (LLM):** Google Gemini (`gemini-2.5-flash` / Flash Lite)
- **Text-to-Speech (TTS):** Groq Orpheus + Google Gemini TTS (mit nahtlosem Fallback & Audio-Cache), Notfall-Fallback: Browser `speechSynthesis`
- **Speicher:** `localStorage` (Merkliste, Gesprächsverlauf, Einstellungen)
