export default {
  // On the profile. {n}, {from} and {to} are numbers.
  elo: 'Elo against the computer',
  below: 'below {n}',
  above: 'above {n}',
  between: 'probably between {from} and {to}',
  atMost: 'probably {to} at most',
  atLeast: 'probably {from} at least',
  fromOne: 'from one game',
  fromSome: 'from {n} games',
  fromLatest: 'from your latest {n} games',
  only: 'It only holds against this computer and is no club rating.',
  // What the rating is called next to it
  rating: 'Rating from puzzles',

  // Before a game. {n} is the number of the opponent.
  suits: 'Opponent: 1 is very easy, {n} suits you',

  // Beside a game: whether it counts, and if not, why. {n} is a number.
  counts: 'Counts for the Elo',
  readIn: 'Does not count: read in from a file',
  opponent: 'Does not count: strength of the opponent unknown',
  takenBack: 'Does not count: a move was taken back',
  solution: 'Does not count: you looked at the solution',
  replaced: 'Does not count: a different move after a stop',
  abandoned: 'Does not count: abandoned',
  goesOn: 'Counts once it is over',
  future: 'Does not count: its date lies in the future',
  old: 'No longer counts: only the latest {n} do',
};
