/**
 * Tonnage comparisons (chapter 10). Weights checked against the sources listed; where a source gives a range,
 * the middle value is used. Forms: one, 2–4, 5+ (Polish plural rules).
 */
export const FUN_OBJECTS: { kg: number; one: string; few: string; many: string; source: string }[] = [
  { kg: 3.5, one: 'cegła', few: 'cegły', many: 'cegieł', source: 'https://kb.pl/aktualnosci/budowa-domu/waga-roznych-rodzajow-cegiel-_z/' },
  { kg: 15, one: 'worek ziemniaków', few: 'worki ziemniaków', many: 'worków ziemniaków', source: 'https://allegrolokalnie.pl/oferta/ziemniaki-red-lady-mlode-15-kg-czerwone' },
  { kg: 25, one: 'worek cementu', few: 'worki cementu', many: 'worków cementu', source: 'https://kb.pl/cenniki/produkty/cement/' },
  { kg: 65, one: 'pralka', few: 'pralki', many: 'pralek', source: 'https://www.morele.net/pralka-amica-pralka-wa5s714alish-13400117/' },
  { kg: 110, one: 'tucznik', few: 'tuczniki', many: 'tuczników', source: 'https://czasopisma.up.lublin.pl/jasbb/article/download/266/222/405' },
  { kg: 151, one: 'wanna wody', few: 'wanny wody', many: 'wanien wody', source: 'https://www.hunker.com/13400924/capacity-of-the-average-bathtub' },
  { kg: 350, one: 'konik polski', few: 'koniki polskie', many: 'koników polskich', source: 'https://pl.wikipedia.org/wiki/Konik_polski' },
  { kg: 480, one: 'fortepian koncertowy', few: 'fortepiany koncertowe', many: 'fortepianów koncertowych', source: 'https://en.wikipedia.org/wiki/Piano' },
  { kg: 600, one: 'maluch', few: 'maluchy', many: 'maluchów', source: 'https://pl.wikipedia.org/wiki/Fiat_126p' },
  { kg: 640, one: 'łoś', few: 'łosie', many: 'łosi', source: 'https://pl.wikipedia.org/wiki/Łoś_euroazjatycki' },
  { kg: 700, one: 'żubr', few: 'żubry', many: 'żubrów', source: 'https://pl.wikipedia.org/wiki/Żubr_europejski' },
  { kg: 725, one: 'krowa', few: 'krowy', many: 'krów', source: 'https://en.wikipedia.org/wiki/Holstein_Friesian' },
  { kg: 940, one: 'syrenka', few: 'syrenki', many: 'syrenek', source: 'https://pl.wikipedia.org/wiki/FSO_Syrena' },
  { kg: 970, one: 'duży fiat', few: 'duże fiaty', many: 'dużych fiatów', source: 'https://pl.wikipedia.org/wiki/Polski_Fiat_125p' },
  { kg: 1130, one: 'polonez', few: 'polonezy', many: 'polonezów', source: 'https://pl.wikipedia.org/wiki/FSO_Polonez' },
  { kg: 1400, one: 'żuk', few: 'żuki', many: 'żuków', source: 'https://pl.wikipedia.org/wiki/FSC_Żuk' },
  { kg: 1675, one: 'ciągnik Ursus', few: 'ciągniki Ursus', many: 'ciągników Ursus', source: 'https://pl.wikipedia.org/wiki/Ursus_C-330' },
  { kg: 7350, one: 'star', few: 'stary', many: 'starów', source: 'https://pl.wikipedia.org/wiki/Star_266' },
  { kg: 16800, one: 'tramwaj', few: 'tramwaje', many: 'tramwajów', source: 'https://pl.wikipedia.org/wiki/Konstal_105N' },
];
