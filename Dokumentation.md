# English Coach PWA – Technische Dokumentation & Referenz

> **Zweck dieser Datei:** Vollständige Architektur-, Datei-, Funktions-, Sicherheits- und Änderungsreferenz für `english-coach-pwa`. Bei künftigen Anpassungen dient diese Datei als direkte Landkarte, um sofort die passende Datei, Funktion und Datenstruktur zu finden, ohne den gesamten Code durchsuchen zu müssen.

- **Live-App (GitHub Pages):** `https://zashun.github.io/english-coach-pwa/`
- **GitHub-Repository:** `https://github.com/Zashun/english-coach-pwa` (Branch: `main`)
- **Supabase-Projekt:** `english-coach` (Ref: `hfvteoxpaebnbfvbyxtz`, Region: `eu-central-1`, Org: `TafelVoice`)
- **Proxy-URL:** `https://hfvteoxpaebnbfvbyxtz.supabase.co/functions/v1/coach-proxy`
- **Tech-Stack:** React 18, Vite 6, TypeScript (strict), Tailwind CSS v4, `vite-plugin-pwa`, Lucide Icons, Supabase Edge Functions (Deno) & Postgres.

---

## 1. Systemarchitektur im Überblick

```text
[PWA im Browser / Handy]
  ├── UI (React + Tailwind v4 + light-dark() Theme)
  ├── Lokaler Speicher (localStorage + Cache Storage für Audio)
  ├── Voice-Input: MediaRecorder (24 kbps Opus + lokaler Stille-Filter) oder Web Speech API
  ├── Voice-Output: Groq Orpheus → Gemini TTS → Browser speechSynthesis (mit Disk-Cache & Cooldown)
  ├── Übersetzung: Browser Translator API → MyMemory (0 Key) → Gemini Flash Lite
  └── HTTPS POST ──► [Supabase Edge Function: coach-proxy (v3)]
                        ├── GEMINI_API_KEY (Secret) → Gemini 2.5 Flash → Flash Lite → 2.0 Flash + Gemini TTS
                        ├── GROQ_API_KEY   (Secret) → Whisper STT, Orpheus TTS, Llama 3.3 70B Text-Reserve
                        └── SUPABASE_SERVICE_ROLE_KEY → Postgres public.coach_profiles (RLS aktiv, SHA-256 Sync-Code)
```

---

## 2. Vollständige Dateiliste & Funktionsreferenz

### 2.1 Konfiguration, Build, Icons & CI/CD

| Dateipfad | Aufgabe & wichtige Details |
|---|---|
| `package.json` | Abhängigkeiten (`react`, `react-dom`, `lucide-react`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa`, `typescript`) und Skripte (`dev`, `build`, `preview`, `typecheck`, `icons`). |
| `vite.config.ts` | Vite-Konfiguration mit `base` (`VITE_BASE_PATH ?? '/english-coach-pwa/'`), Tailwind v4 Plugin und `VitePWA` (`registerType: 'autoUpdate'`, `skipWaiting`, `clientsClaim`, Manifest + Workbox Precache). |
| `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` | Strict TypeScript-Konfiguration (`noUnusedLocals`, `noUnusedParameters`, `moduleResolution: "bundler"`). |
| `index.html` | Einstiegspunkt (`lang="de"`), iOS/Android PWA-Meta-Tags, `<meta name="color-scheme" content="light dark">` + Inline-FOUC-Schutz-Script (nach Modern Web Guidance). |
| `.gitignore` | Ignoriert `node_modules`, `dist`, `.env`, `.env.*` (inkl. lokalem `.env.local`). `package-lock.json` bleibt bewusst versioniert für `npm ci`. |
| `.env.local` *(nicht in Git)* | Lokale Dev-Variable `VITE_PROXY_URL=https://hfvteoxpaebnbfvbyxtz.supabase.co/functions/v1/coach-proxy`. |
| `scripts/generate-icons.mjs` | Reines Node-Skript (`node:zlib` + CRC32) zum Generieren der 4 PNG-Icons in `public/`. |
| `public/favicon.svg`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png` | PWA- und iOS-Startbildschirm-Icons. |
| `.github/workflows/deploy.yml` | Baut bei jedem Push auf `main` mit `VITE_PROXY_URL` (aus GitHub Repo Variable) und veröffentlicht `dist/` auf GitHub Pages. |
| `.github/workflows/keepalive.yml` | Cron-Job alle 3 Tage (`0 9 */3 * *`), pingt `${{ vars.VITE_PROXY_URL }}` per `curl`, damit das kostenlose Supabase-Projekt aktiv bleibt. |
| `README.md` | Nutzer- & Installationsanleitung (iOS Safari, Android Chrome, lokale Entwicklung & Updates). |

### 2.2 Einstieg, Styling & Typen (`src/`)

| Dateipfad | Aufgabe & Exporte |
|---|---|
| `src/main.tsx` | Mountet `<App />` und registriert den Service Worker via `registerSW({ immediate: true })`. |
| `src/vite-env.d.ts` | TypeScript-Referenzen für `vite/client` und `vite-plugin-pwa/client`. |
| `src/index.css` | Tailwind v4 (`@import "tailwindcss"`), `:root` `color-scheme: light dark` + `light-dark()` Design-Tokens, `@theme`-Mapping, Safe-Area-Helfer (`pt-safe`, `pb-safe`) und Animationen (`pulse-ring`, `wave-bar`, `xp-fly`, `bar-impact`, `confetti-fall`, `pop-in`, inkl. `prefers-reduced-motion`). |
| `src/types/index.ts` | Zentrale TypeScript-Interfaces: `Scenario`, `ChatMessage`, `VoiceStatus`, `PracticeMode`, `CefrLevel`, `FeedbackScores`, `FeedbackResult`, `SavedPhrase`, `SessionRecord`, `DailyUsage`, `UsageSummary`, `ModeStats`, `ProgressStats`, `AppSettings`, `TtsProvider`, `GroqVoiceId`, `GeminiVoiceId`. |
| `src/App.tsx` | Haupt-Orchestrator: verwaltet Navigation (`home` / `phrasebook` / `settings` + `chat` / `feedback`), alle persistenten States (`sessions`, `phrases`, `customScenarios`, `dailyUsage`, `xpPenaltyTotal`, `bonusXpTotal`, `tourState`), Supabase Auto-Sync (Pull beim Start + 1,6s Debounce-Push), XP-Abzug mit Level-Schutz (`handleSpendTranslationXp`), Bonus-XP (`handleAwardBonusXp`), XP-/Level-Up-Feier (`queueXpCelebration`) und Startseiten-Tour (`HOME_TOUR_STEPS`). |

### 2.3 Daten & Hooks (`src/data/`, `src/hooks/`)

| Dateipfad | Aufgabe & Exporte |
|---|---|
| `src/data/scenarios.ts` | 11 Standard-Alltagsszenarien (`SCENARIOS`, je mit 3 `missions`), 5 freischaltbare Profi-Szenarien (`UNLOCKABLE_SCENARIOS` ab Level 3, 5, 6, 7, 8 bis C1–C2) sowie `findScenarioById(id, customScenarios)`. |
| `src/data/dailyPhrases.ts` | 30 kuratierte englische Alltags-Redewendungen (`DAILY_PHRASES`) + deterministische Tagesauswahl `getDailyPhrase()` (0 API-Calls). |
| `src/hooks/useTheme.ts` | Synchronisiert `localStorage('color-scheme')`, `<meta name="color-scheme">`, `matchMedia('(prefers-color-scheme: dark)')` und Cross-Tab `storage`-Events (3 Modi: `system`, `light`, `dark`). |
| `src/hooks/useVoices.ts` | Reaktiver Hook für englische Browser-Stimmen (`speechSynthesis.onvoiceschanged`). |

### 2.4 Services (`src/services/`)

| Dateipfad | Aufgabe & wichtigste Funktionen |
|---|---|
| `src/services/proxy.ts` | Liest `import.meta.env.VITE_PROXY_URL` aus (`PROXY_URL`, `isProxyConfigured()`). |
| `src/services/storage.ts` | Typisierte `localStorage`-Persistenz für Settings, Merkliste (`addPhrase`, `removePhrase`, `togglePhraseMastered`, `replacePhrases`, `isPhraseSaved`), Sessions (`upsertSession`, `removeSession`, `clearAllSessions`, `replaceSessions`), eigene Szenarien (`loadCustomScenarios`, `upsertCustomScenario`, `removeCustomScenario`, `replaceCustomScenarios`), XP-Abzug/Bonus (`loadXpPenalty`, `saveXpPenalty`, `loadBonusXp`, `saveBonusXp`) und Tutorial-Status (`loadTourState`, `markTourDone`, `resetAllTours`). |
| `src/services/tts.ts` | 3-stufige Sprachausgabe (**Groq Orpheus** `canopylabs/orpheus-v1-english` mit 185-Zeichen-Chunking & Prefetch ↔ **Google Gemini TTS** `gemini-2.5-flash-preview-tts` mit PCM16→WAV-Konverter → **Browser `speechSynthesis`**). Enthält: dauerhaften Disk-Cache (`Cache Storage: english-coach-tts-v1`, max. 140 Clips), RAM-Cache, Quota-Circuit-Breaker mit Cooldown (`65s` Minutenlimit / `60m` Tageslimit), iOS-Safari-Audio-Unlock (`primeAudioPlayback`), Nutzungs-Tracking & 2-Minuten-Wechselwarnung. |
| `src/services/stt.ts` | Einheitlicher `SpeechRecorder`: nutzt Groq Whisper (`whisper-large-v3-turbo`) über Proxy oder Key mit `24 kbps` Audio-Komprimierung, lokalem `AudioContext`-RMS-Stille-Filter und Halluzinations-Filter; automatischer Fallback auf Browser Web Speech API (`SpeechRecognition`). |
| `src/services/gemini.ts` | KI-Gespräch inkl. Live-Erkennung erledigter Gesprächsziele (`sendConversationTurn` mit `[[MISSIONS_DONE: ...]]`-Tag-Auswertung ohne Zusatz-API-Call), strukturiertes JSON-Feedback inkl. 0–100 Scores, CEFR-Stufe & Missions-Auswertung (`generateFeedback`), Formulierungshilfe „Wie sage ich…?“ (`getPhraseHelp`), Entwurf eigener Szenarien (`generateCustomScenarioDraft`), Notfall-Übersetzung (`translateTextWithGemini`) und Verbindungstest (`testGeminiConnection`). |
| `src/services/translate.ts` | Key-freie EN→DE Übersetzung (`translateEnToDe`) mit Cache: 1. Browser `Translator` API (lokal), 2. kostenlose MyMemory API, 3. Fallback auf `gemini-2.5-flash-lite`. |
| `src/services/usage.ts` | Tages-Nutzungszähler (`loadDailyUsage`, `recordGroqTtsUsage`, `recordGeminiTtsUsage`, `markTtsProviderExhausted`, `addPracticeSeconds`, `replaceDailyUsage`, `computeUsageSummary`), täglicher Reset um 0 Uhr, schätzt Restminuten und löst die 2-Minuten-Wechselwarnung einmalig aus. |
| `src/services/progress.ts` | Punkte-, Noten-, Level-, CEFR- & Wochenziel-Engine: `getLevelInfo`, `scoreToGermanGrade`, `calculateSessionXp`, `getTranslationXpCost` (−5 / −10 / −15 XP), `computeProgressStats` (Sprechen 60 % / Schreiben 40 % für Gesamtnote, Wochenziel 3×/Woche). |
| `src/services/sync.ts` | Accountfreier Cloud-Sync: erzeugt & verwaltet `COACH-XXXX-WORD` (`initOrLoadSyncCode`, liest optional `?sync=...` URL-Parameter), generiert Kopplungs-Link (`buildSyncShareUrl`), führt verlustfreie Merges durch (`mergeSessions`, `mergePhrases`, `mergeCustomScenarios`, `mergeDailyUsage`) und kommuniziert via `pullCloudProfile` / `pushCloudProfile` mit `coach-proxy`. |

### 2.5 UI-Komponenten (`src/components/`)

| Dateipfad | Aufgabe & Hauptelemente |
|---|---|
| `src/components/HomeView.tsx` | Startseite: Lernstand-Karte (Level, Gesamtnote, CEFR, pulsierender XP-Balken, Sprechen/Schreiben getrennt, 3×-Wochenziel, immer sichtbarer Sync-Code mit Kopieren-Button), Tageslimit/Restdauer-Karte, Alltags-Phrase des Tages, Sprechen/Schreiben-Umschalter, Kategorie-Filter, „+ Eigenes“, 11 Standard- + eigene Szenarien sowie die 5 freischaltbaren Profi-Szenarien (mit `data-tour` Ankern). |
| `src/components/ChatView.tsx` | Gesprächsbildschirm (Sprach- & Schreib-Modus): Kopfzeile mit „?“ („Wie sage ich…?“), Modus-Wechsel (`🎙️`/`⌨️`), Transkript-Toggle & „Feedback“-Button; aufklappbare Gesprächsziele (nur lesbar, werden von der KI live erkannt & automatisch abgehakt inkl. grünem Aufblink-Effekt `animate-mission-flash` & Status-Banner); Fokus-Ansicht oder Chat-Verlauf mit „Anhören“ + „Übersetzen“ (inkl. XP-Bestätigungs-Dialog); 1-Tipp-Wechsel in den Schreib-Modus bei Limit/Fehler; Chat-Spotlight-Tour (4 Schritte). |
| `src/components/FeedbackView.tsx` | Auswertung nach dem Gespräch: Note/Punkte/CEFR/XP/Missions-Bonus-Karte, 3 Fortschrittsbalken, Zusammenfassung, *Was richtig gut lief*, *Noch natürlicher klingen*, *Grammatik & Wortwahl* (je mit Anhören & Merken) sowie aufklappbares Transkript. |
| `src/components/PhrasebookView.tsx` | Zwei Tabs: **Merkliste** (inkl. Start-Button fürs Nachsprech-Training, Anhören, „Sitzt!“-Status, Löschen) und **Verlauf** (Modus-Icon, Dauer, Note/Punkte, Wiederöffnen). |
| `src/components/PhraseSprintModal.tsx` | Interaktives 5-Karten-Nachsprech-Training für die Merkliste: Vorhören (aus Cache), Laut-Nachsprechen per Whisper, Wort-Trefferquote in %, +10 XP pro Treffer (≥ 70 %). |
| `src/components/CustomScenarioModal.tsx` | Modal zum Anlegen & Bearbeiten eigener Szenarien (Titel, deutsche Situation, Rolle, Niveau, optional eigener Startsatz; KI generiert automatisch den englischen Rollen-Prompt). |
| `src/components/SettingsView.tsx` | Cloud-Sync-Karte (Sync-Code, Code/Geräte-Link kopieren, bestehenden Code laden, manueller Sync), KI-Stimme & Tempo (Groq/Gemini/Browser + Stimmtest), optionale API-Key-Überschreibung + Gemini-Test, Erscheinungsbild (System/Hell/Dunkel), „Kurze Einführung nochmal starten“ und Verlaufs-Reset. |
| `src/components/SpotlightTour.tsx` | Wiederverwendbare Spotlight-Klick-Tour (misst `[data-tour="..."]`, scrollt weich ins Bild, positioniert Karte automatisch ober-/unterhalb, jederzeit überspringbar). |
| `src/components/XpCelebrationOverlay.tsx` | 3-phasige Feier auf der Startseite: 1. fliegende `+XX XP`-Chips auf den Level-Balken mit Puls-Aufprall, 2. Konfetti-Level-Up-Glückwunsch-Modal, 3. Spotlight-Hinweis auf neu freigeschaltete Profi-Szenarien. |

### 2.6 Backend (`supabase/`)

| Dateipfad | Aufgabe & Endpunkte |
|---|---|
| `supabase/functions/coach-proxy/index.ts` | Deno Edge Function (`verify_jwt: false`, `v: 3`). Routet: `GET` (Health-Check), `POST multipart/form-data` (Groq Whisper STT), `POST JSON` mit `action`: `'gemini'` (Kaskade `2.5-flash` → `2.5-flash-lite` → `2.0-flash` → Groq `llama-3.3-70b-versatile`), `'tts-groq'` (Orpheus WAV), `'tts-gemini'` (Gemini TTS), `'sync-pull'` & `'sync-push'` (liest/schreibt `public.coach_profiles` über `SUPABASE_SERVICE_ROLE_KEY` mit SHA-256-Hash des Sync-Codes). |

---

## 3. Speicher-Schlüssel & Datenbankschema

### `localStorage`-Schlüssel
- `color-scheme`: `'light'` | `'dark'` (fehlend = System)
- `english_coach_v1_settings`: `AppSettings` (inkl. optionaler lokaler API-Keys – werden **nie** synchronisiert)
- `english_coach_v1_sessions`: `SessionRecord[]` (max. 60)
- `english_coach_v1_phrases`: `SavedPhrase[]`
- `english_coach_v1_custom_scenarios`: `Scenario[]`
- `english_coach_v1_daily_usage`: `DailyUsage` (Reset täglich nach lokalem Datum `YYYY-MM-DD`)
- `english_coach_v1_tts_cooldowns`: temporäre `429`-Pausen pro TTS-Anbieter
- `english_coach_v1_xp_penalty`: kumulierte abgezogene Übersetzungs-/Hilfe-XP (level-geschützt)
- `english_coach_v1_bonus_xp`: kumulierte Bonus-XP (Nachsprech-Training)
- `english_coach_v1_sync_code`: aktueller Sync-Code (z. B. `COACH-4829-SUN`)
- `english_coach_v1_tour`: `{ homeDone: boolean, chatDone: boolean }`
- `english_coach_v1_privacy_ack`: `boolean` (einmaliger Datenschutz-Hinweis beim ersten Szenario)

### Browser `Cache Storage`
- `english-coach-tts-v1`: Persistente WAV-Audiodateien (max. 140 Einträge, Schlüssel über deterministischen Text-Hash).

### Supabase Postgres (`public.coach_profiles`)
- Spalten: `profile_hash text primary key` (SHA-256 Hex, 64 Zeichen), `payload jsonb` (max. 512 KB), `created_at timestamptz`, `updated_at timestamptz`.
- Sicherheit: `ENABLE ROW LEVEL SECURITY`, `REVOKE ALL` für `public, anon, authenticated`, `GRANT ALL` nur für `service_role`.

---

## 4. Code-Audit: Integration, Edge-Cases, Datenschutz & Sicherheit

### 4.1 Funktions-Integration (Gesamturteil: sehr sauber)
- TypeScript strict (`tsc --noEmit`) und Vite-PWA-Build laufen mit **0 Fehlern**.
- Alle Datenflüsse (Voice/Text-Chat → Feedback → XP/Level/CEFR → Celebration → Supabase Auto-Sync) greifen sauber ineinander.

### 4.2 Behobene Audit-Punkte & verbleibende Hinweise
- ✅ **Auto-Sync-Intervall optimiert (`src/App.tsx`):** `dailyUsage`-Timer-Ticks alle 5 Sek. lösen keinen eigenen Cloud-Push mehr aus; die Tageszeit wird stattdessen beim Senden von Nachrichten, Feedback und beim Zurückkehren auf die Startseite mitgesichert.
- ✅ **Sauberer Verlaufs-Reset (`src/App.tsx`):** „Gesprächsverlauf leeren“ setzt jetzt auch `xpPenaltyTotal` sauber auf `0` zurück.
- ✅ **Strikter `Origin`-Check bei `POST` (`coach-proxy`):** `POST`-Anfragen ohne oder mit fremdem `Origin`-Header werden mit `403` abgewiesen (`GET` bleibt für `keepalive.yml` offen).
- ✅ **Einmaliger Datenschutz-Hinweis (`src/App.tsx`):** Vor dem allerersten Szenario erscheint ein freundlicher Hinweis, keine sensiblen persönlichen Daten (Adresse, Passwörter, Bank-/Ausweisdaten) einzusprechen.
- ℹ️ **Hinweis zum Sync-Code-Wechsel:** `pullAndMerge` führt lokale und Cloud-Daten bewusst verlustfrei zusammen.

### 4.3 Datenschutz & Sicherheit
- **API-Keys:** 0 API-Keys im GitHub-Repository oder im ausgelieferten JS-Bundle; liegen ausschließlich als Supabase Edge Function Secrets (`GEMINI_API_KEY`, `GROQ_API_KEY`).
  - *Empfehlung:* Da beide Keys anfangs einmal im Chat geteilt wurden, bei Gelegenheit in Google AI Studio & Groq Console neu generieren und in Supabase aktualisieren.
- **Datenbank-Zugriff:** `public.coach_profiles` ist per RLS + `REVOKE ALL` komplett gegen direkten Zugriff aus dem Browser gesperrt; Sync-Codes werden ausschließlich als SHA-256-Hash gespeichert.
- **CORS / Origin-Prüfung (`coach-proxy`):** Blockiert bei `POST` alle fehlenden oder fremden `Origin`-Header mit `403`.
- **Sync-Code-Stärke:** `COACH-XXXX-WORD` bietet ~216.000 Kombinationen – perfekt merkbar für den Familiengebrauch, aber nicht als Hochsicherheits-Passwort gedacht.
- **Drittanbieter-Verarbeitung:** Sprach-/Texteingaben gehen zur Verarbeitung an Groq (Whisper/Orpheus/Llama), Google (Gemini) und optional beim Übersetzen an MyMemory (falls kein lokaler Browser-Translator vorhanden ist).

---

## 5. Vollständiges Änderungsprotokoll (Changelog)

| # | Commit | Datum | Was wurde geändert & wie wurde es umgesetzt |
|---|---|---|---|
| 1 | `717074e` | 23.12.2026 | **Initialer Prototyp:** React 18 + Vite 6 + TypeScript + Tailwind v4 + `vite-plugin-pwa` (Auto-Update, Manifest, Workbox, generierte PNG-Icons), Modern-Web-Guidance Dark/Light-Theme (`color-scheme` + `light-dark()`), 5 Alltagsszenarien, Groq Whisper STT + Web Speech Fallback, Gemini Chat & strukturiertes deutsches JSON-Feedback, Browser-TTS, Merkliste, Einstellungen, GitHub Actions `deploy.yml` & `README.md`. |
| 2 | `de982c9` | 23.12.2026 | **Natürliche KI-Stimmen & Proxy-Vorbereitung:** Groq Orpheus TTS (`canopylabs/orpheus-v1-english` mit 185-Zeichen-Chunking & 6 Stimmen) + Google Gemini TTS (`gemini-2.5-flash-preview-tts` mit PCM16→WAV-Konverter & 5 Stimmen), nahtloser automatischer Fallback mit Hinweis-Banner, iOS-Audio-Unlock, RAM-Audio-Cache, Proxy-Client (`src/services/proxy.ts`) und Supabase Edge Function (`supabase/functions/coach-proxy/index.ts`). |
| 3 | `1ddc9a4` | 24.12.2026 | **Supabase Proxy Live-Anbindung & Keep-Alive:** Neues kostenloses Supabase-Projekt `english-coach` (`eu-central-1`), `coach-proxy` deployed, `VITE_PROXY_URL` als GitHub Variable & `.env.local` gesetzt, `.github/workflows/keepalive.yml` (3-Tage-Ping) ergänzt und `README.md` aktualisiert. |
| 4 | `5a3d2d6` | 24.12.2026 | **Kontingent- & Performance-Optimierungen (verlustfrei):** Persistenter Disk-Audio-Cache (`Cache Storage`), intelligenter Quota-Circuit-Breaker (`65s`/`60m` Cooldown), lokale Stille-Erkennung (`AudioContext` RMS) + `24 kbps` Opus-Kompression + Whisper-Halluzinations-Filter, 3-stufiger Text-Fallback (`gemini-2.5-flash` → `flash-lite` → `2.0-flash` → Groq `llama-3.3-70b-versatile` in `coach-proxy` v2). |
| 5 | `c023b31` | 24.12.2026 | **Nutzungs-Tracker, 2-Min-Warnung, mehr & eigene Szenarien, Schreib-Modus & Bewertungssystem:** `usage.ts` (Tagesdauer, Restminuten Groq/Gemini, 2-Minuten-Wechselhinweis), `progress.ts` (differenzierte Punkte/Noten für Sprechen vs. Schreiben, Gesamtnote, Level 1–8+, CEFR), 11 Standard-Szenarien + Kategorie-Filter, `CustomScenarioModal.tsx` (eigene Szenarien mit KI-Entwurf), vollwertiger Schreib-Modus in `ChatView.tsx`, Score-Karten in `FeedbackView.tsx` & Verlaufs-Badges in `PhrasebookView.tsx`. |
| 6 | `72423bf` | 24.12.2026 | **Accountfreier Supabase-Cloud-Sync:** Migration `create_coach_profiles_sync_table` (RLS + `REVOKE ALL`), `coach-proxy` v3 (`sync-pull` & `sync-push` mit SHA-256-Hash), `sync.ts` (Sync-Code `COACH-XXXX-WORD`, `?sync=`-Kopplungslink, verlustfreier Merge), jederzeit sichtbarer Sync-Code auf Startseite & in Einstellungen. |
| 7 | `84bde4e` | 24.12.2026 | **Übersetzungsfunktion & 1-Tipp-Schreib-Wechsel:** `translate.ts` (Browser Translator → MyMemory → Gemini Flash Lite Fallback + Cache), „Übersetzen“-Button an jeder Coach-Nachricht sowie direkter „Im Schreib-Modus weitermachen“-Button in Limit-/Fehler-Bannern. |
| 8 | `f504125` | 24.12.2026 | **Ausbalancierte Übersetzungs-XP & Level-Schutz:** Längenabhängiger XP-Abzug (−5 / −10 / −15 XP) mit Bestätigungs-Dialog vor jeder neuen Übersetzung, sicherer Level-Boden (kein Level-Abstieg möglich, keine Minus-Schulden) und Cloud-Sync von `xpPenaltyTotal`. |
| 9 | `eb07bac` | 24.12.2026 | **5 Lern-Features & Profi-Szenarien:** „Wie sage ich…?“ (`?` Formulierungshilfe, −5 XP), 3 Gesprächsziele pro Szenario inkl. automatischer Gemini-Prüfung & bis zu +15 Bonus-XP, `PhraseSprintModal.tsx` (Nachsprech-Training in der Merkliste mit +10 XP & Bonus-XP-Sync), entspanntes 3×-Wochenziel, `dailyPhrases.ts` (30 Alltags-Phrasen des Tages) sowie 5 echt freischaltbare Profi-Szenarien (Level 3–8, bis C1–C2). |
| 10 | `8c78a64` | 24.12.2026 | **Interaktives 2-teiliges Spotlight-Tutorial:** `SpotlightTour.tsx` mit dynamischem Cutout-Highlight, 6 Schritten auf der Startseite und 4 Schritten im ersten Gespräch (pausiert Begrüßungs-TTS bis Abschluss), jederzeit überspringbar & über die Einstellungen neu startbar. |
| 11 | `396a62a` | 24.12.2026 | **XP-Fluganimation, pulsierender Balken & Level-Up-Feier:** `XpCelebrationOverlay.tsx` + CSS-Keyframes (`xp-fly`, `bar-impact`, `confetti-fall`, `pop-in`), fliegende `+XX XP`-Chips in den Level-Balken mit Aufprall-Puls, Konfetti-Glückwunsch-Modal und Spotlight-Hinweis auf neu freigeschaltete Profi-Szenarien. |
| 12 | `e4f939e` | 24.12.2026 | **App-Analyse & `Dokumentation.md`:** Vollständiger Funktions-, Edge-Case- und Sicherheits-Audit sowie Erstellung dieser zentralen Projekt-Dokumentation. |
| 13 | `5afa078` | 24.12.2026 | **Audit-Fixes & Datenschutz-Popup:** Auto-Sync von 5s-Timer entkoppelt (spart Akku/Calls), `xpPenaltyTotal` beim Verlauf-Leeren mit zurückgesetzt, strikter `Origin`-Check für `POST` in `coach-proxy` (`403` ohne gültigen Origin) sowie einmaliges Datenschutz-Popup beim ersten Szenario („keine sensiblen persönlichen Daten nennen“). |
| 14 | *aktuell* | 24.12.2026 | **Automatische Gesprächsziel-Erkennung mit Aufblink-Effekt:** Manuelles Abhaken der Gesprächsziele entfernt; `sendConversationTurn` prüft offene Szenario-Ziele live ohne Zusatz-API-Call (`[[MISSIONS_DONE: ...]]`, sauber vor TTS/Anzeige entfernt). Bei Treffer blinkt die ausklappbare `Gesprächsziele`-Leiste grün auf (`animate-mission-flash`), zeigt eine „Ziel erreicht!“-Badge plus kurze Bestätigungszeile und hakt das Ziel animiert ab. |
