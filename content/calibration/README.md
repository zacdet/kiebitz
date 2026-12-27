# Can the puzzles on strategy share a scale with those from Lichess?

An experiment, not a part of the app. The puzzles from Lichess have a measured rating. Those on strategy have only the step that the author of the collection gave them. So the app cannot say whether somebody is weaker at strategy than at the rest.

[Maia-2](https://github.com/CSSLab/maia2) may help. This neural network has learned from games on Lichess what people play. For any position it says how often players of a certain strength find a certain move, in eleven classes from below 1100 to 2000 and more. A formula turns that into a rating. Puzzles from Lichess with a known rating show whether it is right.

## Result

Both conditions are met. By the rules below, the experiment has **succeeded**:

1. No group is more than 50 points off. The mean rating of the lowest group is 1633, that of the highest 2152.
2. On strategy, the mean estimate rises from step to step: 1811, 1895, 1968. Both distances are certain.

But it does not show that the app may compare strategy with the other areas:

- **For a single puzzle, the estimate is only a little better than the mean.** On average it is 244 points off, always naming the mean 276 points. That is 12 % less, and below 10 % it would have been hardly more than the mean. The mean alone would meet the first condition in 78 % of random orders.
- **The order of the steps is certain, their height is not.** A rating from Lichess counts for the whole solution, but the formula knows only the first move. For solutions with two moves of one's own, the estimate is 35 points too high, for four or more it is 149 points too low. A puzzle on strategy has a single move. So its estimate is probably too high, and these puzzles cannot tell by how much.
- **For seven in ten puzzles on strategy, it is open whether the formula fits.** Their move is not quiet by the rule below. The check on other first moves was meant to show it, and there the estimate is too low in every group, by 53 to 224 points. But these puzzles have the theme `quietMove` as well. If the first move is not the quiet one, it comes later, and what is hard about the puzzle comes later too. So that check says little about puzzles with one move.

## Rules

These rules were written down before the first estimate was calculated. They have not been changed since.

### Puzzles

- **From Lichess:** puzzles with the theme `quietMove` that pass the filter of the app: popularity 90 or more, played 1,000 times or more, deviation 90 or less. If several show the same position, only the one with the lowest lot stays.
- **Quiet:** the first move of the solution is quiet itself, by the rule with which Lichess gives the theme. It does not capture, give check or escape from one, attack anything with the piece that has moved, or move the king or a far advanced pawn. The theme alone only says that there is such a move somewhere in the solution.
- **Lots:** the lot of a puzzle is the SHA-256 of its id. If it begins with 0 to 7, the puzzle is for tuning, otherwise for checking. The lowest lots are drawn: 3,000 for tuning and 1,000 for checking.
- **On strategy:** all 2,190 puzzles in `content/strategy/strategy.json`. The steps are 1200 to 1500, 1500 to 1800, and from 1800, which takes the two highest steps together because there are only 123 puzzles in them.

Why 1,000 for checking: it is the least the ticket asks for, and every further group makes the first condition below harder to meet by chance alone.

### Formula

- It knows nothing but how often the players of Maia-2 find the first move, because a puzzle on strategy has nothing else to offer. The network is the one for rapid games, and both players are of the same class.
- A share `p` counts as `400 · log10((1 − p) / p)` points, as in the formula of Elo. Shares below 0.001 or above 0.999 count as these.
- The **level** is the mean of the points over all eleven classes. The **gain** is the mean of the five weakest classes minus the mean of the five strongest.
- There are four candidates, from simple to complex: level; level and its square; level and gain; level, gain, their squares and their product. Least squares fit them to the puzzles for tuning. The simplest one wins whose error (root mean square, cross-validated in ten parts) is at most 1 % above the lowest.

### The check

It happens once, after the formula has been committed, and nothing is changed after that. The estimates of the puzzles on strategy are not looked at before either.

The experiment has **succeeded** if both conditions are met, otherwise it has not:

1. The 1,000 puzzles for checking are sorted by their estimates and divided into ten groups of 100. In every group, the mean estimate is at most 75 points away from the mean rating.
2. The mean estimate of the puzzles on strategy rises from each step to the next.

Somebody who always names the mean could meet the first condition as well. So these numbers belong to the result, although they do not decide it:

- the mean rating of the lowest and of the highest group,
- the mean error per puzzle, next to the error of always naming the mean of the puzzles for tuning. If it is less than 10 % smaller, the estimate says **hardly more than the mean**, and that is the first thing to report,
- how often the mean alone would meet the first condition, in 10,000 random orders of the puzzles for checking,
- how far apart the steps on strategy are, with the standard error. A distance is certain from two standard errors.

These show how far the result carries over to strategy:

- **Other first moves:** Every move in the collection on strategy neither captures nor gives check nor promotes, but only about three in ten are quiet by the rule above. So the same formula is checked on 1,000 more puzzles from the half for checking, whose first move is like that but not quiet by the rule.
- **Length:** The rating of a puzzle counts for its whole solution, and a puzzle on strategy has only one move. So the check is also divided by how many moves of one's own a solution has.
- **Kind of move:** the steps on strategy, separately for moves that are quiet by the rule and for the others.
- **Range:** how many moves on strategy are easier or harder for the players of Maia-2 than all moves for tuning.

## How to run it

It takes Python 3.14. Everything else is in `~/.cache/freibauer`, outside the repository: the database of Lichess, which `pnpm puzzles` downloads, and in the folder `maia2` the environment of Python, the network (280 MB) and its answers. If a run is stopped, the next one goes on from there. Without `shares.sqlite` in that folder, it asks the network everything again.

In this folder, once:

```sh
python3.14 -m venv ~/.cache/freibauer/maia2/venv
~/.cache/freibauer/maia2/venv/bin/pip install -r requirements.txt
~/.cache/freibauer/maia2/venv/bin/pip install --no-deps --ignore-requires-python maia2==0.11.0
```

Then:

```sh
~/.cache/freibauer/maia2/venv/bin/python calibrate.py         # the whole experiment
~/.cache/freibauer/maia2/venv/bin/python calibrate.py --tune  # nothing but the puzzles for tuning
~/.cache/freibauer/maia2/venv/bin/python -m unittest          # the tests, which the CI does not run
```
