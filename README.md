# English Coach – Alltags-Englisch PWA

Eine komplett kostenlose (0 €) Progressive Web App zum aktiven Englischsprechen auf B1/B2-Niveau – mit realistischen Alltagssituationen, großer Push-to-Talk-Bedienung und wertschätzendem Feedback auf Deutsch.

**Live-App (nach Aktivierung von GitHub Pages):**
`https://Zashun.github.io/english-coach-pwa/`

---

## Einmalige Einrichtung (kostenlose API-Keys)

Die App speichert alle Schlüssel **ausschließlich lokal auf dem jeweiligen Gerät** (`localStorage`). Es werden keine Schlüssel ins Repository hochgeladen.

1. **Google Gemini API-Key (erforderlich, 0 € Free Tier):**
   - Öffne [Google AI Studio](https://aistudio.google.com/apikey) und melde dich mit einem Google-Konto an.
   - Klicke auf **„API-Schlüssel erstellen“** und kopiere den Key (`AIza...`).
   - Füge ihn in der App unter **Einstellungen → Google Gemini API-Key** ein und tippe auf **„Verbindung testen“**.
2. **Groq API-Key (optional, aber sehr empfehlenswert, 0 € Free Tier):**
   - Ohne Groq-Key nutzt die App automatisch die eingebaute Spracherkennung des Browsers.
   - Für noch bessere Erkennung (Whisper `whisper-large-v3-turbo`): Öffne die [Groq Console](https://console.groq.com/keys), erstelle einen Key (`gsk_...`) und füge ihn unter **Einstellungen → Groq API-Key** ein.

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

---

## Technologie-Stack (100 % Free Tier)

- **Frontend:** React, Vite, TypeScript, Tailwind CSS v4, `vite-plugin-pwa`
- **Speech-to-Text (STT):** Groq Whisper (`whisper-large-v3-turbo`), Fallback: Browser Web Speech API
- **Gespräch & Feedback (LLM):** Google Gemini (`gemini-2.5-flash` / Flash Lite)
- **Text-to-Speech (TTS):** Browser `speechSynthesis` (bevorzugt `en-GB` / `en-US`, Tempo einstellbar)
- **Speicher:** `localStorage` (API-Keys, Merkliste, Gesprächsverlauf, Einstellungen)
