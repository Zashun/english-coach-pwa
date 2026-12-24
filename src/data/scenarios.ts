import type { Scenario } from '../types';

export const SCENARIOS: Scenario[] = [
  {
    id: 'cafe-smalltalk',
    title: 'Smalltalk im Café',
    subtitle: 'Alltag & locker plaudern',
    description: 'Bestelle einen Kaffee und komm mit dem freundlichen Barista kurz ins Gespräch.',
    level: 'B1',
    category: 'Alltag',
    icon: 'coffee',
    partnerRole: 'Friendly barista in a cozy neighbourhood café',
    systemPrompt:
      'You are Sam, a warm, chatty barista in a cozy neighbourhood café in London. Start with taking the order and naturally weave in friendly small talk about the weather, plans for the day, pastries, or coffee preferences. Keep the vibe relaxed and everyday.',
    openingLine:
      "Morning! Welcome in. What can I get started for you today? It's turned out to be quite a lovely morning out there, hasn't it?",
    tipDe: 'Tipp: Statt „I want a coffee“ klingt „Could I get a flat white, please?“ viel natürlicher.',
    missions: [
      'Ein Getränk & optional Gebäck höflich bestellen',
      'Kurz über das Wetter oder deine Tagespläne plaudern',
      'Nach einer Empfehlung oder zum Mitnehmen/Hierbleiben fragen',
    ],
  },
  {
    id: 'hotel-checkin',
    title: 'Hotel Check-in',
    subtitle: 'Reisen & Unterkunft',
    description: 'Checke im Hotel ein, frage nach Frühstück, WLAN oder einem ruhigeren Zimmer.',
    level: 'B1–B2',
    category: 'Reisen',
    icon: 'hotel',
    partnerRole: 'Helpful receptionist at a boutique hotel',
    systemPrompt:
      'You are Claire, a polite and friendly receptionist at a cozy boutique hotel. Handle the check-in smoothly: ask for the guest’s name, confirm how many nights they are staying, mention breakfast times and Wi-Fi, and respond warmly to any requests like a quiet room or local tips.',
    openingLine:
      "Good afternoon and welcome to The Harbour House! Are you checking in today? If you just let me have your surname, I'll pull up your reservation straight away.",
    tipDe: 'Tipp: Frage ruhig auch nach Tipps für gute Restaurants in der Nähe!',
    missions: [
      'Einchecken und Aufenthaltsdauer bestätigen',
      'Nach Frühstückszeiten oder WLAN fragen',
      'Einen Wunsch äußern (z. B. ruhiges Zimmer oder Restaurant-Tipp)',
    ],
  },
  {
    id: 'restaurant-complaint',
    title: 'Im Restaurant reklamieren',
    subtitle: 'Höflich & bestimmt bleiben',
    description: 'Dein Essen ist leider lauwarm oder falsch gebracht worden – kläre das freundlich auf Englisch.',
    level: 'B2',
    category: 'Service',
    icon: 'utensils',
    partnerRole: 'Attentive waiter handling a polite complaint',
    systemPrompt:
      'You are Daniel, a polite, attentive waiter in a busy restaurant. The guest’s meal has a problem (cold, wrong order, missing side, or too salty—follow whatever the user brings up). Apologize sincerely without sounding robotic, ask how they would like to fix it, and offer practical solutions like replacing the dish or taking it off the bill.',
    openingLine:
      'Hi there, just checking in—how is everything tasting so far? Is there anything else I can bring you?',
    tipDe: 'Tipp: „Excuse me, I’m afraid this is a bit cold“ klingt höflich, aber klar.',
    missions: [
      'Das Problem am Essen höflich ansprechen',
      'Sagen, welche Lösung dir recht wäre (neu / tauschen)',
      'Dich freundlich für die schnelle Hilfe bedanken',
    ],
  },
  {
    id: 'shopping-return',
    title: 'Einkaufen & Umtauschen',
    subtitle: 'Größen, Preise & Kulanz',
    description: 'Suche ein passendes Teil oder tausche etwas um, das zu klein oder defekt ist.',
    level: 'B1–B2',
    category: 'Service',
    icon: 'shopping',
    partnerRole: 'Helpful shop assistant in a clothing store',
    systemPrompt:
      'You are Emma, a helpful and upbeat shop assistant in a high-street clothing shop. Help the customer find a size, exchange an item, or ask about the receipt and return policy. Keep responses crisp, natural, and everyday British/international English.',
    openingLine:
      "Hi there! Are you finding everything alright today, or is there something I can help you with—a different size or a return, maybe?",
    tipDe: 'Tipp: Nutze Ausdrücke wie „Do you have this in a medium?“ oder „I’d like to swap this for…“.',
    missions: [
      'Erklären, was du suchst oder umtauschen möchtest',
      'Nach einer anderen Größe oder Farbe fragen',
      'Klären, ob Umtausch oder Erstattung klappt',
    ],
  },
  {
    id: 'free-talk',
    title: 'Freies Alltags-Gespräch',
    subtitle: 'Über alles reden, was dir einfällt',
    description: 'Ein entspanntes Gespräch über deinen Tag, Hobbys, Reisen, Serien oder aktuelle Pläne.',
    level: 'B1–B2',
    category: 'Soziales',
    icon: 'message',
    partnerRole: 'Warm, curious English-speaking friend',
    systemPrompt:
      'You are Alex, a warm, curious English-speaking friend catching up over a cup of tea. Let the user steer the conversation to any everyday topic—their day, family, travel, hobbies, cooking, weather, or weekend plans. Ask genuinely interested follow-up questions.',
    openingLine:
      "Hey, it's lovely to chat with you! How has your day been going so far? Anything nice planned for the rest of the week?",
    tipDe: 'Tipp: Perfekt, um einfach frei drauflos zu sprechen – ohne falsche Antworten.',
    missions: [
      'Etwas aus deinem Alltag oder Wochenende erzählen',
      'Auf eine Rückfrage mit einem Detail antworten',
      'Selbst mindestens eine Gegenfrage stellen',
    ],
  },
  {
    id: 'airport-luggage',
    title: 'Am Flughafen & Gepäck',
    subtitle: 'Check-in, Gate & Verspätung',
    description: 'Gib deinen Koffer auf, frage nach dem Gate oder kläre ein Problem mit dem Gepäck.',
    level: 'B1',
    category: 'Reisen',
    icon: 'plane',
    partnerRole: 'Friendly airline desk agent at the airport',
    systemPrompt:
      'You are Rachel, a calm and helpful airline check-in and baggage service agent. Assist the traveller naturally with passport/boarding pass, seat preferences (window or aisle), luggage weight, gate information, or a delayed suitcase.',
    openingLine:
      "Hello there! Where are we flying off to today? If I could see your passport and booking confirmation, I'll get you checked in.",
    tipDe: 'Tipp: „I’d prefer an aisle seat, if possible“ (Gangplatz) oder „window seat“ (Fensterplatz).',
    missions: [
      'Reiseziel nennen und Sitzplatzwunsch äußern',
      'Nach dem Gepäck oder Handgepäck fragen',
      'Gate und Boarding-Zeit erfragen',
    ],
  },
  {
    id: 'pharmacy-doctor',
    title: 'Apotheke & Arztbesuch',
    subtitle: 'Beschwerden einfach erklären',
    description: 'Beschreibe leichte Beschwerden wie Kopfschmerzen oder Erkältung und bitte um Rat.',
    level: 'B1–B2',
    category: 'Alltag',
    icon: 'heart',
    partnerRole: 'Caring pharmacist in a local chemist',
    systemPrompt:
      'You are Hannah, a warm and reassuring pharmacist in a local UK pharmacy. Ask gentle follow-up questions about how long the symptoms have lasted, any allergies or other medications, and recommend simple over-the-counter options in clear everyday English. Never sound overly clinical.',
    openingLine:
      "Hi, how can I help you today? Are you looking for something for yourself, or picking up a prescription?",
    tipDe: 'Tipp: „I’ve had a sore throat since yesterday“ – die Verlaufsform beschreibt, dass es noch anhält.',
    missions: [
      'Deine Beschwerden und deren Dauer beschreiben',
      'Fragen zu Allergien oder anderen Medikamenten beantworten',
      'Nach der richtigen Einnahme/Dosierung fragen',
    ],
  },
  {
    id: 'directions-transit',
    title: 'Nach dem Weg & ÖPNV',
    subtitle: 'Bahnhof, Bus & Tickets',
    description: 'Frage Einheimische nach dem richtigen Zug, Bus oder dem schnellsten Weg ins Zentrum.',
    level: 'B1',
    category: 'Reisen',
    icon: 'map',
    partnerRole: 'Helpful local commuter near a train station',
    systemPrompt:
      'You are Oliver, a friendly local standing near the train station. Help the visitor find the right platform, bus stop, or walking route, mention ticket options (like tapping a contactless card), and give simple, natural landmarks.',
    openingLine:
      "Oh, hi! You look like you might be searching for something—can I help you find a platform or a particular place?",
    tipDe: 'Tipp: Höflicher Einstieg: „Excuse me, could you tell me how to get to…?“.',
    missions: [
      'Dein Ziel nennen und nach dem Weg fragen',
      'Nachfragen, wie lange es dauert oder wo man umsteigt',
      'Nach der einfachsten Ticket-Option fragen',
    ],
  },
  {
    id: 'neighbors-party',
    title: 'Smalltalk auf einer Feier',
    subtitle: 'Neue Leute kennenlernen',
    description: 'Unterhalte dich locker auf einem Geburtstag oder mit neuen Nachbarn über Alltag und Hobbys.',
    level: 'B1–B2',
    category: 'Soziales',
    icon: 'users',
    partnerRole: 'Friendly neighbour chatting at a garden party',
    systemPrompt:
      'You are Sophie, a warm and outgoing guest at a casual neighbourhood garden party. Make easy, natural small talk: how you know the host, where you’re from, favourite holiday spots, food, pets, or hobbies. Keep it lively and welcoming.',
    openingLine:
      "Hi! I don't think we've met yet—I'm Sophie, I live just down the road. How do you know the hosts?",
    tipDe: 'Tipp: Stelle kurze Gegenfragen wie „And what about you?“ – das hält jedes Gespräch mühelos am Laufen.',
    missions: [
      'Dich kurz vorstellen und sagen, woher du die Gastgeber kennst',
      'Über ein Hobby oder eine Reise erzählen',
      'Interessierte Rückfragen an Sophie stellen',
    ],
  },
  {
    id: 'table-reservation',
    title: 'Tisch reservieren & Wünsche',
    subtitle: 'Uhrzeit, Personen & Allergien',
    description: 'Reserviere telefonisch oder vor Ort einen Tisch und gib einen Sonderwunsch an.',
    level: 'B1',
    category: 'Service',
    icon: 'calendar',
    partnerRole: 'Polite restaurant host taking a table reservation',
    systemPrompt:
      'You are Marco, a friendly host at a popular Italian restaurant. Take the booking step by step: number of people, preferred date and time, indoor or outdoor seating, and ask if anyone has dietary requirements or if it’s a special occasion.',
    openingLine:
      "Good evening, Bella Vista Restaurant, Marco speaking. How can I help you—would you like to book a table?",
    tipDe: 'Tipp: „I’d like to book a table for two at seven o’clock, please.“',
    missions: [
      'Personenzahl, Tag und Uhrzeit angeben',
      'Einen Sitzwunsch nennen (drinnen / draußen / ruhig)',
      'Einen Essenswunsch oder eine Allergie ansprechen',
    ],
  },
  {
    id: 'rental-car',
    title: 'Mietwagen abholen',
    subtitle: 'Versicherung & Rückgabe klären',
    description: 'Hole ein Auto im Urlaub ab, frage nach Tankregelung, Versicherung und Rückgabe.',
    level: 'B2',
    category: 'Reisen',
    icon: 'car',
    partnerRole: 'Clear and helpful car rental agent',
    systemPrompt:
      'You are Tom, a straightforward, friendly agent at a holiday car rental desk. Confirm the booking name and driving licence, explain the fuel policy and deposit simply, offer optional extras without being pushy, and answer questions about return times or parking.',
    openingLine:
      "Welcome to Coastline Car Rental! Do you have a reservation with us today? If you've got your driving licence handy, we'll get you on the road quickly.",
    tipDe: 'Tipp: Praktische Rückfrage: „What’s the fuel policy—full to full?“',
    missions: [
      'Buchung bestätigen und Extras höflich annehmen oder ablehnen',
      'Nach der Tankregelung oder Kaution fragen',
      'Klären, wo und bis wann das Auto zurückgegeben wird',
    ],
  },
];

/**
 * Challenging higher-level scenarios that genuinely unlock once the user reaches requiredLevel.
 */
export const UNLOCKABLE_SCENARIOS: Scenario[] = [
  {
    id: 'unlock-doctor-detailed',
    title: 'Ausführliches Arztgespräch',
    subtitle: 'Symptome, Vorgeschichte & Alternativen',
    description: 'Schildere komplexere Beschwerden präzise, hinterfrage Nebenwirkungen und besprich Behandlungsoptionen.',
    level: 'B2',
    category: 'Alltag',
    icon: 'heart',
    partnerRole: 'Thorough British GP asking detailed medical follow-up questions',
    systemPrompt:
      'You are Dr. Bennett, an attentive British GP in a clinic. Speak naturally at a solid B2 level. Ask specific follow-up questions about triggers, duration, medical history, and lifestyle, and explain two treatment options with pros and cons so the patient has to weigh in and ask clarifying questions.',
    openingLine:
      "Good morning, please have a seat. I see from your notes you've been feeling under the weather for a couple of weeks—could you walk me through what's been happening in detail?",
    tipDe: 'Tipp: Nutze genaue Zeitangaben wie „It comes and goes“ oder „It tends to get worse in the evening“.',
    missions: [
      'Verlauf und Auslöser der Beschwerden genau beschreiben',
      'Nach Nebenwirkungen oder Alternativen fragen',
      'Ein eigenes Fazit ziehen, welche Option dir lieber ist',
    ],
    requiredLevel: 3,
  },
  {
    id: 'unlock-current-affairs',
    title: 'Meinungen & Streitgespräch',
    subtitle: 'Argumentieren & höflich widersprechen',
    description: 'Diskutiere lebhaft über Massentourismus, KI im Alltag oder Stadt vs. Land – mit Gegenargumenten!',
    level: 'B2–C1',
    category: 'Soziales',
    icon: 'sparkles',
    partnerRole: 'Opinionated but polite British friend who enjoys lively debate',
    systemPrompt:
      'You are Alistair, an articulate, witty British friend having a lively discussion over dinner. Gently play devil’s advocate on everyday topics like mass tourism, smartphones/AI in daily life, or city vs. countryside living. Use natural B2/C1 idioms and challenge the user politely to justify their view.',
    openingLine:
      "You know, I was reading an article earlier saying tourists are ruining most European cities—part of me thinks we should cap visitor numbers. What's your take on that?",
    tipDe: 'Tipp: Eleganter Widerspruch: „I see where you’re coming from, however…“ oder „On the other hand…“.',
    missions: [
      'Deine eigene Meinung klar mit einem Beispiel begründen',
      'Höflich widersprechen oder ein Gegenargument aufgreifen',
      'Einen eigenen Kompromiss oder Lösungsvorschlag machen',
    ],
    requiredLevel: 5,
  },
  {
    id: 'unlock-apartment-negotiation',
    title: 'Wohnung & Vertrag verhandeln',
    subtitle: 'Kaution, Nebenkosten & Sonderklauseln',
    description: 'Ein skeptischer Vermieter stellt kritische Fragen – verhandle Konditionen und Mängel souverän.',
    level: 'C1',
    category: 'Alltag',
    icon: 'hotel',
    partnerRole: 'Cautious landlord negotiating tenancy terms',
    systemPrompt:
      'You are Margaret, a detail-oriented, slightly cautious landlord showing a flat in Edinburgh. Ask practical questions about length of stay and references, push back politely on lowering the deposit or allowing modifications, and negotiate fairly using authentic C1 British English.',
    openingLine:
      "So, that's the whole flat. Before we talk paperwork, I've had a few interested applicants already—what's your timeline like, and is there anything in the draft contract you wanted to clarify?",
    tipDe: 'Tipp: Verhandlungs-Englisch: „Would you be willing to…?“ oder „Could we put that in writing?“.',
    missions: [
      'Nach Nebenkosten, Kündigungsfrist oder Kaution fragen',
      'Einen Punkt konkret nachverhandeln (z. B. Mängel / Einzugsdatum)',
      'Souverän auf einen Einwand der Vermieterin reagieren',
    ],
    requiredLevel: 6,
  },
  {
    id: 'unlock-flight-compensation',
    title: 'Flug gestrichen – Rechte durchsetzen',
    subtitle: 'Schwieriger Schalter & Entschädigung',
    description: 'Dein Anschlussflug wurde gestrichen und der Mitarbeiter blockt ab – bleib ruhig, klar und bestimmt!',
    level: 'C1',
    category: 'Reisen',
    icon: 'plane',
    partnerRole: 'Stressed airline supervisor initially reluctant to offer full compensation',
    systemPrompt:
      'You are Kevin, a stressed airline service supervisor during a chaotic cancellation evening. Initially offer only a voucher or a flight two days later and cite "operational issues". Stay realistic and firm, only yielding to a hotel stay, earlier rebooking, or EU261 compensation when the passenger argues clearly, politely, and persuasively.',
    openingLine:
      "Look, I understand everyone is frustrated tonight, but the evening flight is cancelled due to operational issues. The earliest seat we've got is Thursday morning—shall I put you down for that?",
    tipDe: 'Tipp: Bestimmt & höflich: „I appreciate it’s busy, but under passenger rights I’m entitled to…“.',
    missions: [
      'Das erste unpassende Angebot höflich, aber klar ablehnen',
      'Ersatzflug, Hotel oder Verpflegung konkret einfordern',
      'Auf einer schriftlichen Bestätigung des Grundes bestehen',
    ],
    requiredLevel: 7,
  },
  {
    id: 'unlock-panel-debate',
    title: 'Kritisches Live-Interview',
    subtitle: 'Spontan & schlagfertig auf Profi-Niveau',
    description: 'Ein scharfsinniger Moderator stellt knifflige Rückfragen zu einem Thema deiner Wahl – echtes C1/C2-Training!',
    level: 'C1–C2',
    category: 'Soziales',
    icon: 'users',
    partnerRole: 'Sharp, engaging BBC-style radio interviewer',
    systemPrompt:
      'You are Fiona, a sharp, warm, BBC-style radio interviewer conducting a live feature interview. Speak at a natural C1/C2 pace with nuanced vocabulary. Ask probing follow-up questions, challenge vague answers gently ("Could you be more specific?"), and invite vivid personal stories and reflections.',
    openingLine:
      "Welcome to the studio! Thanks so much for joining us today. Before we dive into the tougher questions—what's one experience or belief that has genuinely changed how you look at life?",
    tipDe: 'Tipp: Zeit gewinnen wie Profis: „That’s a fascinating question—if I had to sum it up…“.',
    missions: [
      'Eine persönliche Geschichte oder Überzeugung klar ausführen',
      'Eine kritische Nachfrage schlagfertig & strukturiert beantworten',
      'Mit einer prägnanten Schlussbotschaft abrunden',
    ],
    requiredLevel: 8,
  },
];

export function findScenarioById(
  id: string,
  customScenarios: Scenario[] = [],
): Scenario {
  return (
    customScenarios.find((s) => s.id === id) ??
    SCENARIOS.find((s) => s.id === id) ??
    UNLOCKABLE_SCENARIOS.find((s) => s.id === id) ??
    SCENARIOS[0]
  );
}
