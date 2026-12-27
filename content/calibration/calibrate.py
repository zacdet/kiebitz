"""Can the puzzles on strategy share a scale with those from Lichess? README.md has the rules."""

import argparse
import hashlib
import json
import sys
from collections.abc import Callable, Iterable, Iterator
from compression import zstd
from dataclasses import dataclass
from itertools import pairwise
from pathlib import Path

import chess
import numpy as np

from maia import Maia

DATABASE = Path.home() / ".cache" / "freibauer" / "lichess_db_puzzle.csv.zst"
"""The open puzzle database of Lichess, https://database.lichess.org/#puzzles"""

STRATEGY = Path(__file__).parents[1] / "strategy" / "strategy.json"

STEPS = {1350: "1200 to 1500", 1650: "1500 to 1800", 1900: "from 1800", 2100: "from 1800"}
"""The steps of the collection on strategy, by the ratings that the app gives them."""

HARDLY = 0.1
"""An estimate says hardly more than the mean if its error is not even this much smaller."""


def read_database(file: Path, theme: str = "") -> Iterator[dict[str, str]]:
    """All puzzles of a theme. Unpacked, the whole database would take more than a gigabyte."""
    with zstd.open(file, "rt", encoding="utf-8", newline="\n") as lines:
        columns = next(lines).rstrip("\n").split(",")
        for line in lines:
            if theme not in line:
                continue
            # No field contains a comma, so there are no quotes to deal with.
            row = dict(zip(columns, line.rstrip("\n").split(","), strict=True))
            if not theme or theme in row["Themes"].split():
                yield row


def is_quiet(board: chess.Board, move: chess.Move) -> bool:
    """The rule by which Lichess gives the theme quietMove, for a single move.

    https://github.com/ornicar/lichess-puzzler/blob/master/tagger/cook.py
    """
    after = board.copy(stack=False)
    after.push(move)
    piece = board.piece_type_at(move.from_square)
    rank = chess.square_rank(move.to_square)
    is_far = rank >= 5 if board.turn == chess.WHITE else rank <= 2
    return not (
        board.is_check()
        or after.is_check()
        or board.is_capture(move)
        or any(after.color_at(square) == after.turn for square in after.attacks(move.to_square))
        or piece == chess.KING
        or (piece == chess.PAWN and is_far)
    )


@dataclass(frozen=True)
class Puzzle:
    id: str
    fen: str
    """The position that the player has to solve."""
    move: str
    """The first move of the solution."""
    rating: int
    length: int
    """How many moves of the player the solution has."""


def draw(
    rows: Iterable[dict[str, str]], tuning: int = 3000, checking: int = 1000
) -> dict[str, list[Puzzle]]:
    """The puzzles for tuning, those for checking, and as many others whose first move is not quiet."""

    def lot(row: dict[str, str]) -> str:
        return hashlib.sha256(row["PuzzleId"].encode()).hexdigest()

    sizes = {"tuning": tuning, "checking": checking, "others": checking}
    drawn: dict[str, list[Puzzle]] = {name: [] for name in sizes}
    seen = set()
    for row in sorted(filter(is_good, rows), key=lot):
        opponent, first, *_ = moves = row["Moves"].split()
        board = chess.Board(row["FEN"])
        board.push_uci(opponent)
        # The pieces, the side to move, castling and en passant
        if board.epd() in seen:
            continue
        seen.add(board.epd())

        move = chess.Move.from_uci(first)
        is_for_tuning = lot(row) < "8"
        if is_quiet(board, move):
            part = drawn["tuning" if is_for_tuning else "checking"]
        elif not is_for_tuning and is_like_strategy(board, move):
            part = drawn["others"]
        else:
            continue
        part.append(Puzzle(row["PuzzleId"], board.fen(), first, int(row["Rating"]), len(moves) // 2))
    return {name: part[: sizes[name]] for name, part in drawn.items()}


def is_good(row: dict[str, str]) -> bool:
    """The filter of the app, see `scripts/choose.ts`."""
    return (
        int(row["Popularity"]) >= 90
        and int(row["NbPlays"]) >= 1000
        and int(row["RatingDeviation"]) <= 90
    )


def is_like_strategy(board: chess.Board, move: chess.Move) -> bool:
    """What all moves of the collection on strategy have in common."""
    return not (board.is_capture(move) or board.gives_check(move) or move.promotion)


def level_and_gain(shares: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """How much harder a move is than the players are strong, and how much of that strength takes away.

    Both in points of Elo, from the shares of players in the eleven classes who find the move.
    """
    limited = np.clip(shares, 0.001, 0.999)
    points = 400 * np.log10((1 - limited) / limited)
    return points.mean(axis=1), points[:, :5].mean(axis=1) - points[:, -5:].mean(axis=1)


# From simple to complex
CANDIDATES = {
    "level": lambda level, gain: [level],
    "level, level²": lambda level, gain: [level, level**2],
    "level, gain": lambda level, gain: [level, gain],
    "level, gain, level², gain², level·gain": lambda level, gain: [
        level,
        gain,
        level**2,
        gain**2,
        level * gain,
    ],
}


@dataclass(frozen=True)
class Formula:
    terms: str
    weights: tuple[float, ...]
    """What every puzzle gets, then the weight of each term, with level and gain in hundreds of points."""

    def estimates(self, shares: np.ndarray) -> np.ndarray:
        return columns(self.terms, shares) @ np.array(self.weights)


def columns(terms: str, shares: np.ndarray) -> np.ndarray:
    level, gain = level_and_gain(shares)
    return np.column_stack([np.ones(len(shares)), *CANDIDATES[terms](level / 100, gain / 100)])


def fit(terms: str, shares: np.ndarray, ratings: np.ndarray) -> Formula:
    weights, *_ = np.linalg.lstsq(columns(terms, shares), ratings)
    return Formula(terms, tuple(weights.tolist()))


def cross_validated(terms: str, shares: np.ndarray, ratings: np.ndarray) -> float:
    """The error, root mean square. Each tenth of the puzzles is estimated from the other nine."""
    tenth = np.arange(len(ratings)) % 10
    errors = np.empty(len(ratings))
    for hidden in (tenth == part for part in range(10)):
        formula = fit(terms, shares[~hidden], ratings[~hidden])
        errors[hidden] = formula.estimates(shares[hidden]) - ratings[hidden]
    return float(np.sqrt(np.mean(errors**2)))


def simplest(errors: dict[str, float]) -> str:
    """The first formula whose error is at most 1 % above the lowest."""
    return next(terms for terms, error in errors.items() if error <= 1.01 * min(errors.values()))


GROUP = 100
ALLOWED = 75
"""How many points the mean estimate of a group may be away from its mean rating."""


def in_groups(estimates: np.ndarray, size: int = GROUP) -> np.ndarray:
    """Which puzzles are in which group, from low to high. Equal ones stay in the order of their lots."""
    return np.argsort(estimates, kind="stable").reshape(-1, size)


def differences(estimates: np.ndarray, ratings: np.ndarray, size: int = GROUP) -> np.ndarray:
    """For each group, how far the mean estimate is above the mean rating."""
    return (estimates - ratings)[in_groups(estimates, size)].mean(axis=1)


def are_close(differences: np.ndarray) -> bool:
    return bool(np.abs(differences).max() <= ALLOWED)


def rises(means: list[float]) -> bool:
    return all(low < high for low, high in pairwise(means))


def luck_of_the_mean(mean: float, ratings: np.ndarray, orders: int = 10_000) -> float:
    """How often somebody who always names the mean is close enough, in random orders."""
    random = np.random.default_rng(15)
    same = np.full(len(ratings), mean)
    lucky = [are_close(differences(same, random.permutation(ratings))) for _ in range(orders)]
    return sum(lucky) / orders


def mean_with_error(values: np.ndarray) -> tuple[float, float]:
    """The mean and its standard error."""
    return float(values.mean()), float(values.std(ddof=1) / np.sqrt(len(values)))


@dataclass(frozen=True)
class Sample:
    puzzles: list[Puzzle]
    shares: np.ndarray
    """How many players of each class find the first move of each puzzle."""

    @property
    def ratings(self) -> np.ndarray:
        return np.array([puzzle.rating for puzzle in self.puzzles], dtype=float)


FORMULA: Formula | None = None
"""Settled on the puzzles for tuning, before any other puzzle was estimated."""


def tune(sample: Sample) -> Formula:
    errors = {terms: cross_validated(terms, sample.shares, sample.ratings) for terms in CANDIDATES}
    formula = fit(simplest(errors), sample.shares, sample.ratings)
    print(f"\nFORMULA, from {len(sample.puzzles)} quiet first moves from Lichess, for tuning")
    print("  error per puzzle (root mean square, cross-validated)")
    print(f"    {'always the mean':40}{sample.ratings.std():5.1f}")
    for terms, error in errors.items():
        print(f"    {terms:40}{error:5.1f}{'  chosen' if terms == formula.terms else ''}")
    first, *others = formula.weights
    terms = zip(others, formula.terms.split(", "), strict=True)
    print(f"  rating = {first:.3f}{''.join(f' {weight:+.3f} · {term}' for weight, term in terms)}")
    print("  with level and gain in hundreds of points")
    return formula


def show_groups(formula: Formula, sample: Sample) -> float:
    """Prints a line for each group and returns the largest difference."""
    estimates, found = formula.estimates(sample.shares), sample.shares.mean(axis=1)
    print("  group  found by  estimate  rating  difference")
    for number, group in enumerate(in_groups(estimates), start=1):
        mean, error = mean_with_error((estimates - sample.ratings)[group])
        print(
            f"  {number:5}  {found[group].mean():8.1%}  {estimates[group].mean():8.0f}"
            f"  {sample.ratings[group].mean():6.0f}  {mean:+10.0f} ± {error:.0f}"
        )
    return float(np.abs(differences(estimates, sample.ratings)).max())


def show_gain(formula: Formula, sample: Sample, mean: float) -> float:
    """Prints how much more the estimate says than the mean. Returns how much smaller its error is."""
    estimates, ratings = formula.estimates(sample.shares), sample.ratings
    lowest, *_, highest = ratings[in_groups(estimates)].mean(axis=1)
    error, plain = np.abs(estimates - ratings).mean(), np.abs(mean - ratings).mean()
    smaller = float(1 - error / plain)
    print(
        f"  mean rating of the lowest group {lowest:.0f}, of the highest {highest:.0f}:"
        f" {highest - lowest:.0f} apart"
    )
    print(
        f"  mean error per puzzle {error:.0f}, or {plain:.0f} for always naming the mean {mean:.0f}:"
        f" {smaller:.0%} smaller"
    )
    return smaller


def check(
    formula: Formula, tuning: Sample, checking: Sample, others: Sample, strategy: Sample
) -> None:
    mean = float(tuning.ratings.mean())

    print(f"\nCONDITION 1, {len(checking.puzzles)} quiet first moves from Lichess, for checking")
    largest = show_groups(formula, checking)
    is_close = largest <= ALLOWED
    print(f"  largest difference {largest:.1f}, allowed {ALLOWED}: {met(is_close)}")
    is_hardly_more = show_gain(formula, checking, mean) < HARDLY
    lucky = luck_of_the_mean(mean, checking.ratings)
    print(f"  the mean alone would meet this condition in {lucky:.0%} of random orders")

    print(f"\nCONDITION 2, {len(strategy.puzzles)} puzzles on strategy")
    is_rising = show_steps(formula, strategy)
    print(f"  rises from each step to the next: {met(is_rising)}")

    print("\nHOW FAR THIS CARRIES OVER TO STRATEGY")
    show_transfer(formula, tuning, checking, others, strategy)

    result = "succeeded" if is_close and is_rising else "not succeeded"
    warning = ", but the estimate says hardly more than the mean" if is_hardly_more else ""
    print(f"\nRESULT: {result}{warning}")


def met(condition: bool) -> str:
    return "met" if condition else "not met"


def by_step(strategy: Sample) -> dict[str, np.ndarray]:
    """Which puzzles are on which step."""
    steps = np.array([STEPS[puzzle.rating] for puzzle in strategy.puzzles])
    return {step: steps == step for step in dict.fromkeys(STEPS.values())}


def show_steps(formula: Formula, strategy: Sample) -> bool:
    """Prints a line for each step and for each distance. Returns whether the estimate rises."""
    estimates, steps = formula.estimates(strategy.shares), by_step(strategy)
    print("  step          puzzles  found by  estimate")
    means = {step: mean_with_error(estimates[where]) for step, where in steps.items()}
    for step, (mean, error) in means.items():
        where = steps[step]
        found = strategy.shares[where].mean()
        print(f"  {step:12}  {where.sum():7}  {found:8.1%}  {mean:8.0f} ± {error:.0f}")
    for (step, (low, low_error)), (other, (high, high_error)) in pairwise(means.items()):
        distance, error = high - low, float(np.hypot(low_error, high_error))
        print(
            f"  {step} → {other}: {distance:+.0f} ± {error:.0f}, {distance / error:.1f} standard errors,"
            f" {'certain' if distance >= 2 * error else 'not certain'}"
        )
    return rises([mean for mean, _ in means.values()])


def show_transfer(
    formula: Formula, tuning: Sample, checking: Sample, others: Sample, strategy: Sample
) -> None:
    print(f"  {len(others.puzzles)} other first moves from Lichess")
    print(f"  largest difference {show_groups(formula, others):.1f}")
    show_gain(formula, others, float(tuning.ratings.mean()))

    print("  the puzzles for checking, by how many moves of one's own the solution has")
    lengths = np.array([puzzle.length for puzzle in checking.puzzles])
    errors = formula.estimates(checking.shares) - checking.ratings
    for name, where in {"2": lengths == 2, "3": lengths == 3, "4 or more": lengths >= 4}.items():
        mean, error = mean_with_error(errors[where])
        print(f"    {name:9}  {where.sum():4} puzzles, difference {mean:+.0f} ± {error:.0f}")

    print("  the puzzles on strategy, by the kind of move")
    quiet = np.array(
        [is_quiet(chess.Board(p.fen), chess.Move.from_uci(p.move)) for p in strategy.puzzles]
    )
    estimates = formula.estimates(strategy.shares)
    for step, where in by_step(strategy).items():
        for name, kind in {"quiet": quiet, "others": ~quiet}.items():
            mean, error = mean_with_error(estimates[where & kind])
            print(f"    {step:12}  {name:6}  {(where & kind).sum():4}, {mean:.0f} ± {error:.0f}")

    (known, _), (level, _) = level_and_gain(tuning.shares), level_and_gain(strategy.shares)
    print(
        f"  puzzles on strategy that are easier than all for tuning: {(level < known.min()).sum()},"
        f" harder: {(level > known.max()).sum()}"
    )


def read_strategy() -> list[Puzzle]:
    puzzles = json.loads(STRATEGY.read_text(encoding="utf-8"))["puzzles"]
    return [Puzzle(p["id"], p["fen"], p["moves"], p["rating"], 1) for p in puzzles]


def run(
    drawn: dict[str, list[Puzzle]],
    strategy: list[Puzzle],
    ask: Callable[[list[Puzzle]], np.ndarray],
    only_tune: bool = False,
) -> None:
    tuning = Sample(drawn["tuning"], ask(drawn["tuning"]))
    formula = tune(tuning)
    if only_tune:
        return
    if (
        FORMULA is None
        or formula.terms != FORMULA.terms
        or not np.allclose(formula.weights, FORMULA.weights, rtol=0, atol=0.01)
    ):
        sys.exit("This is not the formula that was settled before. So nothing else is estimated.")
    rest = [Sample(part, ask(part)) for part in (drawn["checking"], drawn["others"], strategy)]
    check(FORMULA, tuning, *rest)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--tune", action="store_true", help="look at nothing but the puzzles for tuning"
    )
    only_tune = parser.parse_args().tune

    with DATABASE.open("rb") as file:
        print(f"Lichess puzzle database, sha256 {hashlib.file_digest(file, 'sha256').hexdigest()}")
    maia = Maia()
    run(
        draw(read_database(DATABASE, "quietMove")),
        read_strategy(),
        lambda puzzles: maia.shares([(puzzle.fen, puzzle.move) for puzzle in puzzles]),
        only_tune,
    )


if __name__ == "__main__":
    main()
