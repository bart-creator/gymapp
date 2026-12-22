/**
 * Short lines for the rest screen (chapter 10): dry father-and-son humour. No jokes about looks, weight or weakness,
 * no pressure, no slogans. Each appears at most once per workout.
 */
export const REST_LINES = [
  'Sztanga nie ucieknie. Sprawdzaliśmy.',
  'Woda, nie kawa z automatu.',
  'Kto zapisał wynik, ten nie musi pamiętać.',
  'Talerze odkłada się na stojak.',
  'Przerwa to też trening. Tak mówi trener, my tylko przekazujemy.',
  'Ojciec liczy serie, syn liczy minuty. Apka liczy jedno i drugie.',
  'Ciężar też odpoczywa.',
  'Ktoś zostawił hantle na podłodze. Na pewno nie my.',
  'Wdech nosem, wydech ustami, narzekanie po treningu.',
  'Zaciski na sztandze? Lepiej sprawdzić teraz.',
  'Pij małymi łykami. Butelka nie bije rekordów.',
  'Rozmowa o pogodzie skraca przerwę. Rozmowa o piłce ją wydłuża.',
  'Trener widzi wszystko. Arkusz też.',
  'Po treningu obiad. To nie nagroda, to plan.',
  'Głośniejsza muzyka to nie nasza decyzja.',
  'Najpierw technika. Liczbę i tak zapiszemy.',
  'Ławka wolna. Jeszcze.',
  'Ręcznik na ławkę. Zasady są zasady.',
  'Stojak, sztanga, zaciski. W tej kolejności.',
  'Zegar i tak zawibruje. Można nie patrzeć.',
  'Hantle wracają tam, skąd przyszły.',
  'W szatni nikt nie pyta o wynik. Apka pyta.',
  'Na wszelki wypadek: sznurówki.',
  'Dwóch na jednej sztandze. Kolejność ustaliło koło.',
  'Karnet się zapełnia. Pieczątki nie kłamią.',
  'Kto pierwszy odłoży telefon, ten pierwszy ćwiczy.',
  'Spokojnie. Ciężar nie wie, która godzina.',
  'Odpoczynek liczy się w minutach, nie w westchnieniach.',
  'Plan jest prosty: seria, przerwa, seria.',
  'Woda się kończy szybciej niż serie. Warto sprawdzić butelkę.',
];

/** The n-th rest of a workout gets a line, starting at a per-workout offset, never the same one twice. */
export function restLine(seed: number, n: number): string | null {
  if (n < 0 || n >= REST_LINES.length) return null;
  return REST_LINES[(Math.abs(seed) + n) % REST_LINES.length];
}
