/**
 * What the openings with a German name are called in the other collection, wherever the two do not
 * have the same name for them in English. Some are there more than once, because other moves lead to
 * them as well. One name may stand for several openings, so whoever changes something should compare
 * the moves. Wikidata has them for most entries, under the number that is in the collection.
 */
export const german: Record<string, readonly string[]> = {
  // The same in English, but this one is about all openings that begin like it.
  'Italienische Partie und ähnliche Schacheröffnungen': [],
  'Italienische Partie': ['Italian Game'],
  'Aljechin-Verteidigung': ['Alekhine Defense'],
  'Blumenfeld-Gambit': ['Blumenfeld Countergambit'],
  Dreispringerspiel: ['Three Knights Opening'],
  'Känguru-Verteidigung': ['Kangaroo Defense'],
  'Mexikanische Verteidigung': ['Mexican Defense'],
  'Owen-Verteidigung': ['Owen Defense'],
  'Sokolski-Eröffnung': ['Polish Opening'],
  'Van’t-Kruijs-Eröffnung': ["Van't Kruijs Opening"],

  'Modern Benoni': ['Benoni Defense: Modern Variation'],
  'Schweizer Gambit': ['Bird Opening: Swiss Gambit'],
  'Diemer-Rosenberg-Angriff': ['Blackmar-Diemer Gambit: Diemer-Rosenberg Attack'],
  'Panow-Angriff': ['Caro-Kann Defense: Panov Attack'],

  'Hort-Antoschin-Variante': ['Dutch Defense: Hort-Antoshin System'],
  'Leningrader System': ['Dutch Defense: Leningrad Variation', 'Dutch Defense: Leningrad'],
  'Staunton-Gambit': ['Dutch Defense: Staunton Gambit'],

  'Englische Symmetrievariante': [
    'English Opening: Symmetrical Variation',
    'English Opening: Symmetrical',
  ],
  'Sizilianisch im Anzuge': ["English Opening: King's English Variation, Reversed Sicilian"],

  'Halloween-Gambit': ['Four Knights Game: Halloween Gambit'],
  'Spanisches Vierspringerspiel': ['Four Knights Game: Spanish Variation'],

  'Abtauschvariante (Französische Verteidigung)': ['French Defense: Exchange Variation'],
  'Aljechin-Chatard-Angriff': ['French Defense: Alekhine-Chatard Attack'],
  'Klassisches System (Französische Verteidigung)': [
    'French Defense: Classical Variation',
    'French Defense: Classical',
  ],
  'Königsindischer Angriff': ["King's Indian Attack", "French Defense: King's Indian Attack"],
  'MacCutcheon-Variante': ['French Defense: McCutcheon Variation'],
  'Winawer-Variante': ['French Defense: Winawer Variation'],

  'Basman-Williams-Angriff': ['Indian Defense: Anti-Grünfeld, Basman-Williams Attack'],
  'Budapester Gambit': ['Indian Defense: Budapest Gambit'],
  'Döry-Verteidigung': ['Döry Defense', 'Indian Defense: Döry Indian'],
  'Fajarowicz-Gambit': ['Indian Defense: Budapest Gambit Accepted, Fajarowicz Defense'],

  'Evans-Gambit': ['Italian Game: Evans Gambit'],
  'Fegatello-Variante': ['Italian Game: Two Knights Defense, Fried Liver Attack'],
  'Fritz-Variante': [
    'Italian Game: Two Knights Defense, Fritz Variation',
    'Italian Game: Two Knights Defense, Fritz',
  ],
  'Max-Lange-Angriff': [
    'Italian Game: Two Knights Defense, Max Lange Attack',
    'Italian Game: Scotch Gambit, Max Lange Attack',
  ],
  'Polerio-Variante': ['Italian Game: Two Knights Defense, Polerio Defense'],
  'Preußische Partie': ['Italian Game: Two Knights Defense, Knight Attack, Normal Variation'],
  'Traxler-Gegenangriff': ['Italian Game: Two Knights Defense, Traxler Counterattack'],
  'Ulvestad-Variante': ['Italian Game: Two Knights Defense, Ulvestad Variation'],
  'Ungarische Verteidigung': ['Italian Game: Hungarian Defense'],
  'Zweispringerspiel im Nachzuge': ['Italian Game: Two Knights Defense'],

  'Cunningham-Gambit': ["King's Gambit Accepted: Cunningham Defense"],
  'Eingeschränktes Königsläufergambit': ["King's Gambit Accepted: Tartakower Gambit"],
  'Falkbeer-Gegengambit': ["King's Gambit Declined: Falkbeer Countergambit"],
  'Fischer-Verteidigung': ["King's Gambit Accepted: Fischer Defense"],
  'Kieseritzky-Gambit': ["King's Gambit Accepted: Kieseritzky Gambit"],
  'Moderne Verteidigung (Königsgambit)': ["King's Gambit Accepted: Modern Defense"],
  'Quaade-Gambit': ["King's Gambit Accepted: Quaade Gambit"],
  'Schallopp-Verteidigung': ["King's Gambit Accepted: Schallopp Defense"],

  'Klassisches System (Königsindische Verteidigung)': ["King's Indian Defense: Orthodox Variation"],

  'Alapin-Eröffnung': ["King's Pawn Game: Alapin Opening"],
  'Damianos Verteidigung': ["King's Pawn Game: Damiano Defense"],
  'Greco-Verteidigung': ["King's Pawn Game: McConnell Defense"],
  'Napoleon-Eröffnung': ["King's Pawn Game: Napoleon Attack"],
  'Parhams Angriff': ["King's Pawn Game: Wayward Queen Attack"],

  'Abtauschvariante (Damengambit)': ["Queen's Gambit Declined: Exchange Variation"],
  'Albins Gegengambit': ["Queen's Gambit Declined: Albin Countergambit"],
  'Keres-Verteidigung': ["Queen's Gambit Declined: Baltic Defense"],
  'Lasker-Verteidigung': ["Queen's Gambit Declined: Lasker Defense"],
  'Marshall-Verteidigung': ["Queen's Gambit Declined: Marshall Defense"],
  'Orthodoxe Verteidigung': ["Queen's Gambit Declined: Orthodox Defense"],
  'Ragosin-Variante': ["Queen's Gambit Declined: Ragozin Defense"],
  'Tarrasch-Verteidigung': ['Tarrasch Defense', "Queen's Gambit Declined: Tarrasch Defense"],
  'Tartakower-Verteidigung': ["Queen's Gambit Declined: Tartakower Defense"],
  'Tschigorin-Verteidigung': ["Queen's Gambit Declined: Chigorin Defense"],
  'Verbesserte Tarrasch-Verteidigung': ["Queen's Gambit Declined: Semi-Tarrasch Defense"],
  'Westphalia-Variante': ["Queen's Gambit Declined: Manhattan Variation"],
  'Wiener Variante': [
    "Queen's Gambit Declined: Vienna Variation",
    "Queen's Gambit Declined: Ragozin Defense, Vienna Variation",
    "Queen's Gambit Declined: Three Knights, Vienna Variation",
  ],

  'Barry-Angriff': ["Queen's Pawn Game: Barry Attack"],
  'Colle-System': [
    'Colle System',
    "Queen's Pawn Game: Colle System",
    'Indian Defense: Colle System',
  ],
  'Londoner System': [
    'London System',
    "Queen's Pawn Game: London System",
    'Indian Defense: London System',
  ],
  'Moderne Verteidigung': ['Modern Defense', "Queen's Pawn Game: Modern Defense"],
  'Stonewall-Angriff': ["Queen's Pawn Game: Stonewall Attack"],
  'Torre-Angriff': ['Torre Attack', "Queen's Pawn Game: Torre Attack"],
  'Weressow-Eröffnung': [
    'Richter-Veresov Attack',
    "Queen's Pawn Game: Veresov Attack",
    "Queen's Pawn Game: Veresov",
  ],

  'Abtauschvariante (Spanische Partie)': ['Ruy Lopez: Exchange Variation', 'Ruy Lopez: Exchange'],
  'Berliner Verteidigung': ['Ruy Lopez: Berlin Defense'],
  'Bird-Verteidigung': ['Ruy Lopez: Bird Variation'],
  'Cordel-Verteidigung': ['Ruy Lopez: Classical Variation', 'Ruy Lopez: Classical Defense'],
  'Geschlossene Verteidigung (Spanische Partie)': ['Ruy Lopez: Closed'],
  'Marshall-Angriff': ['Ruy Lopez: Marshall Attack'],
  'Offene Verteidigung (Spanische Partie)': ['Ruy Lopez: Open'],
  'Tarrasch-Falle': ['Ruy Lopez: Berlin Defense, Tarrasch Trap', 'Ruy Lopez: Open, Tarrasch Trap'],

  // Not the one against the Sicilian Defense
  'Moskauer Variante': ['Semi-Slav Defense: Moscow Variation'],

  Bauernraubvariante: ['Sicilian Defense: Najdorf Variation, Poisoned Pawn Variation'],
  'Beschleunigte Drachenvariante': [
    'Sicilian Defense: Accelerated Dragon',
    'Sicilian Defense: Dragon Variation, Accelerated Dragon',
  ],
  'Englischer Angriff': [
    'Sicilian Defense: Najdorf Variation, English Attack',
    'Sicilian Defense: Scheveningen Variation, English Attack',
    'Sicilian Defense: Taimanov Variation, Bastrikov Variation, English Attack',
  ],
  'Katalymov-Variante': ['Sicilian Defense: Katalimov Variation'],
  'Polugajewski-Variante': ['Sicilian Defense: Najdorf Variation, Polugaevsky Variation'],
  'Richter-Rauser-Variante': ['Sicilian Defense: Richter-Rauzer Variation'],
  'Scheveninger Variante': [
    'Sicilian Defense: Scheveningen Variation',
    'Sicilian Defense: Najdorf Variation, Scheveningen Variation',
  ],
  'Sibirische Falle': [
    'Sicilian Defense: Smith-Morra Gambit Accepted, Siberian Variation, Siberian Trap',
  ],
  'Sizilianisches Vierspringerspiel': ['Sicilian Defense: Four Knights Variation'],
  'Sosin-Variante': [
    'Sicilian Defense: Sozin Attack',
    'Sicilian Defense: Classical Variation, Sozin Attack',
  ],
  'Sweschnikow-Variante': ['Sicilian Defense: Lasker-Pelikan Variation, Sveshnikov Variation'],

  'Frankenstein-Dracula-Variante': [
    'Vienna Game: Frankenstein-Dracula Variation',
    'Vienna Game: Stanley Variation, Frankenstein-Dracula Variation',
  ],
};
