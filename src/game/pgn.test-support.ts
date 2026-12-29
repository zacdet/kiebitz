/**
 * Games the way Lichess and Chess.com put them into a file, with everything that they write next to
 * the moves. All players in here are made up.
 */

/** White is mated as fast as possible. Somebody has had the game analysed. */
export const fromLichess = `[Event "rated blitz game"]
[Site "https://lichess.org/madeup01"]
[Date "2026.11.12"]
[White "InventedRook"]
[Black "MadeUpPawn"]
[Result "0-1"]
[GameId "madeup01"]
[UTCDate "2026.11.12"]
[UTCTime "18:03:11"]
[WhiteElo "1512"]
[BlackElo "1498"]
[WhiteRatingDiff "-6"]
[BlackRatingDiff "+6"]
[Variant "Standard"]
[TimeControl "300+3"]
[ECO "A00"]
[Opening "Barnes Opening: Fool's Mate"]
[Termination "Normal"]
[Annotator "lichess.org"]

1. f3?! { (0.18 → -0.71) Inaccuracy. e4 was best. } { [%eval -0.71] [%clk 0:05:00] } (1. e4 e5 2. Nf3 (2. f4 exf4) 2... Nc6) 1... e5 { [%eval -0.6] [%clk 0:05:00] } 2. g4?? { (-0.60 → Mate in 1) Checkmate is now unavoidable. e4 was best. } { [%eval #-1] [%clk 0:04:58] } (2. e4 Nf6 3. Nc3) 2... Qh4# { [%clk 0:05:01] } { Black wins by checkmate. } 0-1
`;

/** Black runs out of time. */
export const fromChessCom = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.11.13"]
[Round "-"]
[White "MadeUpPawn"]
[Black "NobodysBishop"]
[Result "1-0"]
[CurrentPosition "rnbq1rk1/pp2bppp/3ppn2/8/8/5N2/PPPPBPPP/RNBQ1RK1 w - - 6 7"]
[Timezone "UTC"]
[ECO "C00"]
[ECOUrl "https://www.chess.com/openings/French-Defense-Steinitz-Attack"]
[UTCDate "2026.11.13"]
[UTCTime "07:15:42"]
[WhiteElo "803"]
[BlackElo "791"]
[TimeControl "600"]
[Termination "MadeUpPawn won on time"]
[StartTime "07:15:42"]
[EndDate "2026.11.13"]
[EndTime "07:26:05"]
[Link "https://www.chess.com/game/live/100000000001"]

1. e4 {[%clk 0:09:58.1]} 1... e6 {[%clk 0:09:57]} 2. e5 {[%clk 0:09:51.6]} 2... d5 {[%clk 0:09:33.9]} 3. exd6 {[%clk 0:09:50.2]} 3... cxd6 {[%clk 0:09:30]} 4. Nf3 {[%clk 0:09:44]} 4... Nf6 {[%clk 0:09:21.7]} 5. Be2 {[%clk 0:09:40.3]} 5... Be7 {[%clk 0:09:11]} 6. O-O {[%clk 0:09:38.8]} 6... O-O {[%clk 0:08:59.4]} 1-0
`;

/** A game with these headers and moves, like "1. e4 e5 1-0". */
export const inFile = (headers: Partial<Record<string, string>>, moves: string): string =>
  [
    ...Object.entries(headers).map(([name, value]) => `[${name} "${value}"]`),
    '',
    moves,
    '',
    '',
  ].join('\n');

/** By Paul Morphy, in the opera of Paris. */
const OPERA =
  'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(
    ' ',
  );

/** The same moves over and over again, with the time that was left after each of them. */
const opera = OPERA.map((san, i) => {
  const number = `${Math.floor(i / 2) + 1}.${i % 2 === 0 ? '' : '..'}`;
  return `${number} ${san} { [%eval 0.${i}] [%clk 0:09:${59 - i}] }`;
}).join(' ');

/** So many games, as somebody gets them from Lichess who has played one every day. The latest comes first. */
export const manyGames = (count: number): string =>
  Array.from({ length: count }, (_, i) => {
    const day = new Date(Date.UTC(2026, 10, 12 - i))
      .toISOString()
      .slice(0, 10)
      .replaceAll('-', '.');
    return inFile(
      {
        Event: 'rated rapid game',
        Site: `https://lichess.org/madeup${i}`,
        Date: day,
        White: 'InventedRook',
        Black: `Made up № ${i + 1}`,
        Result: '1-0',
        UTCDate: day,
        UTCTime: '18:03:11',
        WhiteElo: '1512',
        BlackElo: '1498',
        Variant: 'Standard',
        TimeControl: '600+0',
        ECO: 'C41',
        Opening: 'Philidor Defense',
        Termination: 'Normal',
      },
      `${opera} 1-0\n`,
    );
  }).join('');
