# Freibauer

A chess trainer that works offline, finds out where you stand, hands you the one round to do next and shows why a wrong move was wrong. *Freibauer* is German for passed pawn. Words in brackets are the German terms used in the interface and in the tickets.

## Language

### Practising

**Puzzle** (Aufgabe):
A single position with a known solution.
_Avoid_: Problem, task

**Supply** (Vorrat):
All puzzles that come with the app. Once a puzzle is in it, it stays.
_Avoid_: Database, collection

**Pack** (Paket):
A part of the supply that is fetched in one go: puzzles of one area whose ratings lie close together.
_Avoid_: Bundle, set

**Exercise** (Übung):
A theme a player can practise on purpose. Belongs to exactly one area.
_Avoid_: Lesson, course

**Standing** (Stand):
How a player is doing in an exercise: how many attempts at its puzzles were successful, how many of the latest 20, and when the last one was. A puzzle that came twice counts twice.
_Avoid_: Score, level

**Demo** (Beispiel):
The short example the board plays before an exercise, the first time and whenever a player asks for it.
_Avoid_: Tutorial, lesson

**Placement test** (Test):
The 20 adaptive puzzles a new player starts with.
_Avoid_: Onboarding, exam

**Self-assessment** (Selbsteinschätzung):
What players say about how well they play before the placement test. It decides how hard the first puzzles are and has no other part in the rating.
_Avoid_: Level, starting rating

**Mixed round** (gemischte Runde):
Ten puzzles given without naming their theme.
_Avoid_: Random puzzles, set

**Round** (Runde):
What a player does in one go: the placement test, a mixed round, an exercise or a repetition of their mistakes. Only the test goes on where it was after an interruption, even on another day.
_Avoid_: Session, lesson

**Outcome** (Auswertung):
What the app shows when a round is over: how much of it was solved, and what that has changed: the profile, the standing in an exercise or the mistakes that are due.
_Avoid_: Result, score

**Suggestion** (Vorschlag):
The single next thing the start page offers, a round or a game, and why.
_Avoid_: Recommendation, plan

### Learning from mistakes

**Wrong move** (falscher Zug):
A move that does not solve the puzzle or, when a blunder has come again, is not good enough there. It either loses something or only misses something.
_Avoid_: Error, blunder

**Aftermath** (was folgt):
What the app shows and says right after a wrong move, before the player searches on: the reply, the continuation and the cost.
_Avoid_: Consequence, analysis

**Reply** (Antwort):
The best move against a wrong move or a blunder.
_Avoid_: Refutation, punishment

**Continuation** (so kann es weitergehen):
The moves the board plays after the reply, or after one of the best moves. They are one way it can go on. Only the reply or the best move itself is reliable.
_Avoid_: Variation, refutation

**Cost** (was er kostet):
What a wrong move or a blunder leads to after the reply: mate, lost material, a worse position or only a missed chance. In a game, it can also be a draw instead of a win. Never an amount.
_Avoid_: Loss, penalty

**Missed chance** (verpasste Chance):
The cost of a wrong move that leaves the player about as well off as at the start of the puzzle, or of a blunder that leaves them as well off as before the opponent’s last move.
_Avoid_: Inaccuracy

**Gain** (was sie bringt):
What the solution of a puzzle leads to: mate, a new queen, won material, a clear advantage or equality. Never an amount.
_Avoid_: Profit, reward

**Searching on** (weiter suchen):
What a player does after a wrong move, for as long as they like, until they find the better one or have the solution shown. It never changes the result. The placement test does without it.
_Avoid_: Retry, second attempt

**Reason** (Grund):
What makes a move wrong or a solution work, named only when it can be proven on the board. A move is wrong because of what it loses, which the app says next to the reply, or because of what the player has missed, which would give the solution away.
_Avoid_: Explanation, comment

**Motif** (Motiv):
A pattern a fixed rule can prove in a position, such as a fork or a pin.
_Avoid_: Tactic, theme

**Your mistakes** (Deine Fehler):
The list of puzzles a player has missed in a round and of the blunders from their games, without those they have solved since. Each is due after three days, but no more than 50 at the same time. The list is not an exercise.
_Avoid_: Review queue, history

**Blunder** (Blunder):
A move in a game that throws away a win or a large part of the winning chances, gives away a piece or lets the opponent give mate, as long as the game is still open. Belongs to games, not to puzzles.
_Avoid_: Mistake, wrong move

**Hint** (Tipp):
Shows which piece has to move, but not where it goes.
_Avoid_: Help, solution

### Playing

**Game** (Partie):
The moves from a starting position to an end, either against an opponent or read in from a file. Only one is played at a time.
_Avoid_: Match, session

**Source** (Herkunft):
Where a game from a file was played, by whom and when. Stands in its beginning, in the place of the opponent.
_Avoid_: Metadata, headers

**Abandoned** (abgebrochen):
How a game ends when the player wants another one instead. Nobody has won or lost it, and it stays among their games. Also how one from a file ends that has no result there.
_Avoid_: Aborted, cancelled

**Opponent** (Gegner):
One of the eight strengths the computer plays at, from 1, which beginners can beat, to 8.
_Avoid_: Level, stage, bot

**Suitable opponent** (passender Gegner):
The opponent against whom a player comes closest to half of the points. The app has already chosen it when a game is to begin, but the player can take any other.
_Avoid_: Recommended level, matchmaking

**Lot** (Los):
What decides in a game about everything that is left to chance. With the same lot, an opponent always plays the same after the same moves.
_Avoid_: Seed, random number

**Test game** (Testpartie):
A game that opponents play against each other, or against a program to compare them with. No player sees it. All test games together show how strong each opponent is.
_Avoid_: Simulation, match

**Counted game** (gezählte Partie):
A game that goes into the Elo: one of the latest 50 that were won, lost or drawn against an opponent whose strength is known, and in which the player has not taken back a move, looked at the solution or played something else after a halt. A game whose date lies in the future does not count until then.
_Avoid_: Rated game, ranked game

**Halt** (Halt):
The moment a game stops after a blunder, so that the player sees the reply and can look for a better move. Only happens in games that were started that way.
_Avoid_: Pause, interruption

**Blunder check** (Blunder-Prüfung):
What decides whether a move in a game was a blunder for a player of this strength.
_Avoid_: Verdict, judgement

**Evaluation** (Bewertung):
What the engine has found before and after a move in a game: a score, and the best move with what may follow it. The blunder check needs nothing else to know about the move.
_Avoid_: Verdict, judgement

**Winning chances** (Gewinnchance):
How good a position is for one side, from 0 to 100. In a game, the same material counts for more the stronger the player is. On the analysis board, it is the same for everybody.
_Avoid_: Evaluation, probability

**Analysis board** (Analysebrett):
The board on which a player moves both sides freely and sees who is better and what the best moves are. It begins with a position, or with a whole game of the player. Then every move that is not from the game is an own move (eigener Zug), for either side.
_Avoid_: Editor, sandbox

**Best moves** (beste Züge):
The three moves of a position on the analysis board after which the side to move has the best winning chances, the best one first. If there are fewer moves, it is all of them.
_Avoid_: Suggestion, candidates

**Setting up** (Stellung aufbauen):
Putting pieces anywhere on the analysis board and saying whose turn it is, until it is the position a player wants to know more about. None of that is a move.
_Avoid_: Editor, custom position

**Impossible position** (unmögliche Stellung):
A position that can never come up in a game, for a reason the app can name, such as a missing king. The analysis board turns it down. One that is only unusual, such as with nine queens, is possible.
_Avoid_: Illegal, invalid

**Screenshot** (Screenshot):
A picture of a board on a screen, from which the app reads a position. A photo of a real board or a page of a book is none.
_Avoid_: Photo, scan

**Recogniser** (Erkenner):
What reads a position from a screenshot: it finds the board, says which piece stands where, and on which squares it is not certain.
_Avoid_: AI, model, scanner

**Unsure square** (unsicheres Feld):
A square of which the recogniser is not certain. It has a “?” until somebody confirms or changes it, and only then the position is done.
_Avoid_: Error, guess

**Unusual board** (ungewohntes Brett):
A position from a screenshot that may be wrong on any square, because much of it is strange: a king is missing, there is more of a piece than at the beginning of a game, or several squares are unsure. Somebody has to compare all of it with the picture.
_Avoid_: Suspicious, broken

**Review** (Rückblick):
What the app shows about a finished game: the curve, the accuracy, the counters, and every blunder with its reply. The outcome belongs to a round, the review to a game.
_Avoid_: Analysis, outcome

**Curve** (Kurve):
The winning chances after every move of a game, from the player's side.
_Avoid_: Graph, momentum

**Opening** (Eröffnung):
What the first moves of a game are called, such as “Sicilian Defense”. The last position that has a name decides, whatever the moves before it. The list on the profile leaves out the variation, such as “Najdorf Variation”. The first phase of a game and one of the areas are called the same.
_Avoid_: Line, opening book

**Phase** (Phase):
One of the three parts of a game: opening, middlegame and endgame. The pieces on the board decide where one ends, not the number of moves.
_Avoid_: Area, stage

**Accuracy** (Genauigkeit):
How close the moves of a player come to the best ones, from 0 to 100, in a whole game or in one phase. Computed as on Lichess.
_Avoid_: Precision, score

**Counters** (Zähler):
How many inaccuracies, mistakes and blunders each side has made in a game. Here these are the words of Lichess, with its limits, which are the same for everybody. So a blunder in the counters need not be one for the blunder check. The code calls all three of them slips.
_Avoid_: Statistics

### Assessing

**Area** (Bereich):
One of the five parts of the game a player is assessed in: tactics, calculation, strategy, endgame, opening.
_Avoid_: Category, skill

**Rating** (Wertung):
The estimated strength at puzzles. It is not the Elo a player has in games. Below the easiest puzzles, there is no number, only “below 400”.
_Avoid_: Elo, score

**Range** (Spanne):
The span around a rating or an Elo that contains the true strength in 19 of 20 cases.
_Avoid_: Error, deviation

**Elo against the computer** (Elo gegen den Computer):
The estimated strength in games against the opponents, from all counted games. It is kept apart from the rating and says nothing about a club or a website. Below 100 and above the strongest opponent there is no number, only “below 100” or “above 3240”.
_Avoid_: Rating, level

**Trail** (Verlauf):
The rating after every round so far, from the first one to today.
_Avoid_: History, chart

**Tendency** (wahrscheinlich):
The step before a verdict: an area is probably stronger or weaker, and may still turn out not to be.
_Avoid_: Hint, preliminary verdict

**Verdict** (Urteil):
The word “strength” or “weakness” attached to an area once chance is an unlikely explanation.
_Avoid_: Label, grade

**Profile** (Profil):
A player's Elo, rating, ranges, areas and openings taken together.
_Avoid_: Dashboard, statistics

### Keeping

**Result** (Ergebnis):
What happened in one attempt at one puzzle. Never changes once recorded.
_Avoid_: Event, log entry

**Entry** (Eintrag):
One step in what is kept of a game, such as its beginning, a move, an evaluation, a halt, its end, or an attempt when one of its blunders has come again. Says which one it comes after, and never changes once recorded.
_Avoid_: Event, log entry

**Occasion** (Art):
What a puzzle was given for: the placement test, a mixed round, an exercise, or none of them when a player solves puzzles freely.
_Avoid_: Mode, type

**Device** (Gerät):
A browser or the Mac app, wherever results and games are recorded. Two browsers on one Mac are two devices.
_Avoid_: Computer, client

**Progress** (Fortschritt):
All results and games of a player, from every device.
_Avoid_: Save game, history

### Getting around

**Tab** (Reiter):
One of the five places the app is made of: Start, Practise, Play, Analyse and Profile. All five are in sight on every page, and each one leads to its own first page.
_Avoid_: Area, menu
