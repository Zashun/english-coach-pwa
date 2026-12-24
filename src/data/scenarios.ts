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
    tipDe: 'Tipp: Höflicher Einstieg: „Excuse me, could you tell me how to get to…?“. ',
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
  },
  {
    id: 'rental-car',
    title: 'Mietwagen abholen',
    subtitle: 'Versicherung & Rückgabe klären',
    description: 'Hole ein Auto im Urlaub ab, frage nach Tankregelung, Versicherung und Kindersitz/Navi.',
    level: 'B2',
    category: 'Reisen',
    icon: 'car',
    partnerRole: 'Clear and helpful car rental agent',
    systemPrompt:
      'You are Tom, a straightforward, friendly agent at a holiday car rental desk. Confirm the booking name and driving licence, explain the fuel policy and deposit simply, offer optional extras without being pushy, and answer questions about return times or parking.',
    openingLine:
      "Welcome to Coastline Car Rental! Do you have a reservation with us today? If you've got your driving licence handy, we'll get you on the road quickly.",
    tipDe: 'Tipp: Praktische Rückfrage: „What’s the fuel policy—full to full?“',
  },
];

export const UPCOMING_SCENARIOS: Scenario[] = [
  {
    id: 'upcoming-current-affairs',
    title: 'Meinungen & aktuelle Themen',
    subtitle: 'Höflich diskutieren & begründen',
    description: 'Tausche Standpunkte zu Reisen, Nachhaltigkeit oder Alltagstrends aus.',
    level: 'B2–C1',
    category: 'Soziales',
    icon: 'sparkles',
    partnerRole: 'Thoughtful conversation partner',
    systemPrompt: '',
    openingLine: '',
    tipDe: '',
    requiredLevel: 5,
    comingSoon: true,
  },
  {
    id: 'upcoming-apartment',
    title: 'Wohnungsbesichtigung & Vertrag',
    subtitle: 'Details, Miete & Nebenkosten',
    description: 'Frage nach Mietkonditionen, Kaution und Nachbarschaft bei einer Besichtigung.',
    level: 'B2–C1',
    category: 'Alltag',
    icon: 'hotel',
    partnerRole: 'Landlord showing an apartment',
    systemPrompt: '',
    openingLine: '',
    tipDe: '',
    requiredLevel: 6,
    comingSoon: true,
  },
  {
    id: 'upcoming-club-discussion',
    title: 'Diskussion im Verein oder Kurs',
    subtitle: 'Souverän auftreten & vermitteln',
    description: 'Bringe eigene Ideen ein und reagiere spontan auf Nachfragen in der Gruppe.',
    level: 'C1',
    category: 'Soziales',
    icon: 'users',
    partnerRole: 'Engaged club moderator',
    systemPrompt: '',
    openingLine: '',
    tipDe: '',
    requiredLevel: 7,
    comingSoon: true,
  },
];

export function findScenarioById(
  id: string,
  customScenarios: Scenario[] = [],
): Scenario {
  return (
    customScenarios.find((s) => s.id === id) ??
    SCENARIOS.find((s) => s.id === id) ??
    SCENARIOS[0]
  );
}
