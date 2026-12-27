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
One of the 23 themes a player can practise on purpose. Belongs to exactly one area.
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
What the app shows when a round is over: how many of its puzzles were solved, and what that has changed: the profile, the standing in an exercise or the mistakes that are due.
_Avoid_: Result, score

**Suggestion** (Vorschlag):
The single next round the start page offers, and why.
_Avoid_: Recommendation, plan

### Learning from mistakes

**Wrong move** (falscher Zug):
A move that does not solve the puzzle. It either loses something or only misses something.
_Avoid_: Error, blunder

**Aftermath** (was folgt):
What the app shows and says after a wrong move, before it shows the solution: the reply, the continuation and the cost.
_Avoid_: Consequence, analysis

**Reply** (Antwort):
The best move against a wrong move.
_Avoid_: Refutation, punishment

**Continuation** (so kann es weitergehen):
The moves the board plays after the reply. They are one way it can go on. Only the reply itself is reliable.
_Avoid_: Variation, refutation

**Cost** (was er kostet):
What a wrong move leads to after the reply: mate, lost material, a worse position or only a missed chance. Never an amount.
_Avoid_: Loss, penalty

**Missed chance** (verpasste Chance):
The cost of a wrong move that leaves the player about as well off as at the start of the puzzle.
_Avoid_: Inaccuracy

**Gain** (was sie bringt):
What the solution of a puzzle leads to: mate, a new queen, won material, a clear advantage or equality. Never an amount.
_Avoid_: Profit, reward

**Reason** (Grund):
What makes a move wrong or a solution work, named only when it can be proven on the board.
_Avoid_: Explanation, comment

**Motif** (Motiv):
A pattern a fixed rule can prove in a position, such as a fork or a pin.
_Avoid_: Tactic, theme

**Your mistakes** (Deine Fehler):
The list of puzzles a player has missed in a round and not solved since, the latest 50 at most. A puzzle is due three days after it was missed. The list is not an exercise.
_Avoid_: Review queue, history

**Blunder** (Blunder):
A move in a game that throws away a large part of the winning chances. Belongs to games, not to puzzles.
_Avoid_: Mistake, wrong move

### Assessing

**Area** (Bereich):
One of the five parts of the game a player is assessed in: tactics, calculation, strategy, endgame, opening.
_Avoid_: Category, skill

**Rating** (Wertung):
The estimated strength at puzzles. It is not the Elo a player has in games. Below the easiest puzzles, there is no number, only “below 400”.
_Avoid_: Elo, score

**Range** (Spanne):
The span around a rating that contains the true strength in 19 of 20 cases.
_Avoid_: Error, deviation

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
A player's rating, range and five areas taken together.
_Avoid_: Dashboard, statistics

### Keeping

**Result** (Ergebnis):
What happened in one attempt at one puzzle. Never changes once recorded.
_Avoid_: Event, log entry

**Occasion** (Art):
What a puzzle was given for: the placement test, a mixed round, an exercise, or none of them when a player solves puzzles freely.
_Avoid_: Mode, type

**Device** (Gerät):
A browser or the Mac app, wherever results are recorded. Two browsers on one Mac are two devices.
_Avoid_: Computer, client

**Progress** (Fortschritt):
All results of a player, from every device.
_Avoid_: Save game, history
