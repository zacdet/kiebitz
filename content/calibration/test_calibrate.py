import io
import unittest
from contextlib import redirect_stdout
from itertools import islice
from statistics import NormalDist
from unittest.mock import patch

import chess
import numpy as np

from calibrate import (
    DATABASE,
    Formula,
    Puzzle,
    Sample,
    are_close,
    check,
    cross_validated,
    differences,
    draw,
    fit,
    is_quiet,
    level_and_gain,
    luck_of_the_mean,
    mean_with_error,
    read_database,
    rises,
    run,
    simplest,
)


class QuietTest(unittest.TestCase):
    @unittest.skipUnless(DATABASE.exists(), "The database of Lichess is not on this computer")
    def test_it_finds_the_puzzles_to_which_lichess_gives_the_theme(self):
        agree = {True: 0, False: 0}
        differ = []
        for row in islice(read_database(DATABASE), 40_000):
            board, quiet = chess.Board(row["FEN"]), False
            moves = [chess.Move.from_uci(move) for move in row["Moves"].split()]
            for number, move in enumerate(moves):
                # The theme is about the moves of the player, and not about the last one.
                if number % 2 == 1 and number < len(moves) - 1:
                    quiet = quiet or is_quiet(board, move)
                board.push(move)
            tagged = "quietMove" in row["Themes"].split()
            if quiet == tagged:
                agree[tagged] += 1
            else:
                differ.append(row["PuzzleId"])
        self.assertGreater(agree[True], 1000)
        self.assertLess(len(differ), 0.001 * sum(agree.values()))


def row(name: str, king: str, moves: str = "g1f1 c3b5 f1e1 b5d4", **changes) -> dict[str, str]:
    """A puzzle that is quiet from its first move on, unless other moves are given."""
    fen = f"{king}/5ppp/8/8/8/2n5/5PPP/6K1 w - - 0 1"
    good = {"Rating": 1500, "RatingDeviation": 90, "Popularity": 90, "NbPlays": 1000}
    puzzle = {"PuzzleId": name, "FEN": fen, "Moves": moves, **good, **changes}
    return {column: str(value) for column, value in puzzle.items()}


KINGS = ["6k1", "7k", "5k2", "4k3", "3k4", "2k5", "1k6", "k7"]


class DrawTest(unittest.TestCase):
    """The lots by `shasum -a 256`: d 18, f 25, c 2e, b 3e, e 3f for tuning, h aa, a ca, g cd."""

    def drawn(self, *rows, **sizes) -> dict[str, list[str]]:
        return {name: [p.id for p in part] for name, part in draw(rows, **sizes).items()}

    def test_the_lot_decides_what_a_puzzle_is_for_and_the_lowest_ones_are_drawn(self):
        rows = [row(name, king) for name, king in zip("abcdefgh", KINGS)]
        self.assertEqual(
            self.drawn(*rows), {"tuning": [*"dfcbe"], "checking": [*"hag"], "others": []}
        )
        self.assertEqual(
            self.drawn(*rows, tuning=2, checking=1),
            {"tuning": [*"df"], "checking": [*"h"], "others": []},
        )

    def test_puzzles_that_the_app_would_not_take_are_left_out(self):
        rows = [
            row("b", KINGS[0]),
            row("c", KINGS[1], Popularity=89),
            row("d", KINGS[2], NbPlays=999),
            row("e", KINGS[3], RatingDeviation=91),
        ]
        self.assertEqual(self.drawn(*rows)["tuning"], ["b"])

    def test_a_position_comes_only_once_even_if_it_would_be_in_both_halves(self):
        rows = [row(name, KINGS[0]) for name in "abc"]
        self.assertEqual(self.drawn(*rows), {"tuning": ["c"], "checking": [], "others": []})

    def test_first_moves_that_are_not_quiet_are_for_checking_apart_or_for_nothing(self):
        for moves, for_checking, for_tuning in [
            ("g1f1 c3b5 f1e1 b5d4", "checking", "tuning"),  # quiet
            ("f2f3 c3e2 g1f1 e2d4", None, None),  # check
            ("g1f1 c3e4 f1e1 e4f2", "others", None),  # attacks a pawn
            ("g1f1 g8f8 f1e1 f8e8", "others", None),  # the king
        ]:
            with self.subTest(moves):
                for name, expected in [("h", for_checking), ("d", for_tuning)]:
                    drawn = self.drawn(row(name, KINGS[0], moves))
                    where = [part for part, ids in drawn.items() if ids]
                    self.assertEqual(where, [expected] if expected else [])

    def test_a_puzzle_shows_what_the_player_gets_to_see(self):
        [puzzle] = draw([row("b", KINGS[0], Rating=1234)])["tuning"]
        self.assertEqual(puzzle.fen, "6k1/5ppp/8/8/8/2n5/5PPP/5K2 b - - 1 1")
        self.assertEqual((puzzle.move, puzzle.rating, puzzle.length), ("c3b5", 1234, 2))


def players(weak: float, middle: float, strong: float) -> list[float]:
    """The shares of the eleven classes who find a move that is so many points above them."""
    shares = {400: 1 / 11, 200: 0.2402530734, 0: 0.5, -200: 0.7597469266, -400: 10 / 11}
    return [shares[weak]] * 5 + [shares[middle]] + [shares[strong]] * 5


class FormulaTest(unittest.TestCase):
    def test_the_level_is_the_mean_of_the_points_and_the_gain_what_strength_brings(self):
        shares = [players(400, 0, -400), players(400, 200, 200), players(0, 0, 0)]
        level, gain = level_and_gain(np.array(shares))
        np.testing.assert_allclose(level, [0, 3200 / 11, 0], atol=1e-6)
        np.testing.assert_allclose(gain, [800, 200, 0], atol=1e-6)

    def test_very_rare_and_very_common_moves_count_as_one_in_a_thousand(self):
        level, _ = level_and_gain(np.array([[0.0] * 11, [0.0005] * 11, [1.0] * 11]))
        np.testing.assert_allclose(level, [1199.826, 1199.826, -1199.826], atol=0.001)

    def test_it_finds_the_rule_by_which_the_ratings_were_made(self):
        shares = [players(400, 0, -400), players(400, 200, 200), players(0, 0, 0)]
        shares += [players(200, 0, 0), players(0, 0, -200)]
        level, gain = np.array([0, 3200, 0, 1000, -1000]) / 11, np.array([800, 200, 0, 200, 200])
        ratings = 1500 + 0.5 * level + 0.25 * gain
        formula = fit("level, gain", np.array(shares), ratings)
        np.testing.assert_allclose(formula.weights, [1500, 50, 25], atol=1e-6)
        np.testing.assert_allclose(formula.estimates(np.array(shares)), ratings, atol=1e-6)

    def test_a_puzzle_is_estimated_by_a_formula_that_has_not_seen_it(self):
        random = np.random.default_rng(1)
        shares = random.uniform(0.01, 0.6, (200, 11))
        ratings = random.normal(1800, 300, 200)
        level, _ = level_and_gain(shares)
        squares = 0.0
        for part in range(10):
            hidden = np.arange(200) % 10 == part
            line = np.polyfit(level[~hidden], ratings[~hidden], 1)
            squares += np.sum((np.polyval(line, level[hidden]) - ratings[hidden]) ** 2)
        self.assertAlmostEqual(cross_validated("level", shares, ratings), (squares / 200) ** 0.5)

    def test_the_simplest_formula_wins_that_is_almost_as_good_as_the_best(self):
        self.assertEqual(simplest({"a": 101.0, "b": 100.0, "c": 100.5}), "a")
        self.assertEqual(simplest({"a": 101.1, "b": 100.9, "c": 100.0}), "b")


class CheckTest(unittest.TestCase):
    def test_broken_on_purpose(self):
        self.assertTrue(False)

    def test_groups_are_sorted_by_estimate_and_compared_by_their_means(self):
        estimates, ratings = np.array([1500, 1300, 1700, 1400]), np.array([1510, 1200, 1650, 1450])
        # 1300 and 1400 against 1200 and 1450, then 1500 and 1700 against 1510 and 1650
        np.testing.assert_allclose(differences(estimates, ratings, size=2), [25, 20])

    def test_equal_estimates_stay_in_the_order_of_their_lots(self):
        ratings = np.array([1500, 1520, 1600, 1640])
        np.testing.assert_allclose(differences(np.full(4, 1500), ratings, size=2), [-10, -120])

    def test_a_group_may_be_75_points_off_and_no_more(self):
        self.assertTrue(are_close(np.array([75, -75, 0])))
        self.assertFalse(are_close(np.array([0, 0, -75.01])))

    def test_every_step_has_to_be_higher_than_the_one_before(self):
        self.assertTrue(rises([1500, 1500.1, 1600]))
        self.assertFalse(rises([1500, 1500, 1600]))
        self.assertFalse(rises([1500, 1700, 1600]))

    def test_the_mean_alone_is_lucky_as_often_as_theory_says(self):
        # A normal distribution around 1864 with a spread of 346. For one group of 100 out of 1,000,
        # the mean is within 75 points in 97.8 % of cases, for ten groups in 79.7 %.
        ratings = np.array([NormalDist(1864, 346).inv_cdf((i + 0.5) / 1000) for i in range(1000)])
        self.assertAlmostEqual(luck_of_the_mean(1864, ratings), 0.797, delta=0.03)
        self.assertEqual(luck_of_the_mean(1500, np.full(1000, 1575)), 1)
        self.assertEqual(luck_of_the_mean(1500, np.full(1000, 1576)), 0)

    def test_the_standard_error_of_a_mean(self):
        # Squares of the distances: 9 + 1 + 1 + 9 = 20, divided by 3 and by 4, then the root
        mean, error = mean_with_error(np.array([1, 3, 5, 7]))
        self.assertEqual(mean, 4)
        self.assertAlmostEqual(error, (20 / 12) ** 0.5)


def sample(ratings: list[int], levels: list[float]) -> Sample:
    """Made-up puzzles that are equally hard for all classes. Every other first move is quiet."""
    shares = 1 / (1 + 10 ** (np.array(levels, dtype=float) / 400))
    position = "6k1/5ppp/8/8/8/2n5/5PPP/5K2 b - - 1 1"
    puzzles = [
        Puzzle(str(number), position, ["c3b5", "c3e4"][number % 2], rating, 2 + number % 3)
        for number, rating in enumerate(ratings)
    ]
    return Sample(puzzles, np.repeat(shares[:, None], 11, axis=1))


RATINGS = list(range(1400, 2400, 5))
"""Two groups, with 1897.5 as their mean"""


class ReportTest(unittest.TestCase):
    def report(self, *weights, known=None, tuning=None, steps=(-200, 0, 200)) -> str:
        tuning = tuning or sample([1395, 1400] * 100, [0] * 200)
        known = known or sample(RATINGS, [rating - 1800 for rating in RATINGS])
        others = sample(RATINGS, [rating - 1900 for rating in RATINGS])
        ratings = [1350] * 4 + [1650] * 4 + [1900] * 2 + [2100] * 2
        levels = [step + spread for step in steps for spread in (-10, 10, -10, 10)]
        with redirect_stdout(io.StringIO()) as output:
            check(Formula("level", weights), tuning, known, others, sample(ratings, levels))
        return output.getvalue()

    def test_it_succeeds_if_groups_are_close_and_steps_rise(self):
        report = self.report(1800, 100)
        self.assertIn("largest difference 0.0, allowed 75: met\n", report)
        self.assertIn("rises from each step to the next: met\n", report)
        self.assertTrue(report.endswith("\nRESULT: succeeded\n"), report)

    def test_it_does_not_succeed_if_a_group_is_too_far_away(self):
        self.assertTrue(self.report(1874.9, 100).endswith("\nRESULT: succeeded\n"))
        report = self.report(1875.1, 100)
        self.assertIn("largest difference 75.1, allowed 75: not met\n", report)
        self.assertTrue(report.endswith("\nRESULT: not succeeded\n"), report)

    def test_other_first_moves_have_no_influence_on_the_result(self):
        report = self.report(1800, 100)
        first, _, transfer = report.partition("HOW FAR THIS CARRIES OVER TO STRATEGY")
        self.assertIn("largest difference 0.0, allowed 75: met\n", first)
        self.assertIn("largest difference 100.0\n", transfer)
        self.assertTrue(report.endswith("\nRESULT: succeeded\n"), report)

    def test_the_mean_to_compare_with_comes_from_the_puzzles_for_tuning(self):
        # It is 1397.5. All ratings are above it, and their own mean is 1897.5.
        first, _, transfer = self.report(1800, 100).partition("HOW FAR")
        self.assertIn("puzzle 0, or 500 for always naming the mean 1398: 100% smaller\n", first)
        self.assertIn("puzzle 100, or 500 for always naming the mean 1398: 80% smaller\n", transfer)

    def test_it_does_not_succeed_if_a_step_is_lower_than_the_one_before(self):
        report = self.report(1800, 100, steps=(-200, 200, 0))
        self.assertIn("rises from each step to the next: not met\n", report)
        self.assertTrue(report.endswith("\nRESULT: not succeeded\n"), report)

    def test_the_result_says_so_if_the_estimate_is_hardly_more_than_the_mean(self):
        # In both groups, half of the puzzles have 1500 and half have 2100.
        known = sample([1500, 2100] * 100, [number / 10 for number in range(200)])
        report = self.report(1800, 1, known=known, tuning=known)
        self.assertIn("allowed 75: met\n", report)
        self.assertTrue(
            report.endswith(
                "\nRESULT: succeeded, but the estimate says hardly more than the mean\n"
            ),
            report,
        )

    def test_it_tells_how_certain_the_distance_of_two_steps_is(self):
        # Each step: the root of 4 · 10² / 3 / 4 = 5.77. Two of them: 5.77 · √2 = 8.16
        report = self.report(1800, 100, steps=(-200, 0, 10))
        self.assertIn("→ 1500 to 1800: +200 ± 8, 24.5 standard errors, certain\n", report)
        self.assertIn("→ from 1800: +10 ± 8, 1.2 standard errors, not certain\n", report)


class RunTest(unittest.TestCase):
    def setUp(self):
        ratings = RATINGS * 2
        levels = [rating - 1800 + (-1) ** number * 50 for number, rating in enumerate(ratings)]
        self.known = sample(ratings, levels)
        strategy = sample(sorted([1350, 1650, 1900, 2100] * 4), [0] * 16).puzzles
        sizes = {"tuning": 400, "checking": 300, "others": 200}
        self.drawn = {name: self.known.puzzles[:size] for name, size in sizes.items()}
        self.asked = []
        self.arguments = (self.drawn, strategy, self.ask)

    def ask(self, puzzles: list[Puzzle]) -> np.ndarray:
        parts = [name for name, part in self.drawn.items() if part is puzzles]
        self.asked += parts or ["strategy"]
        return self.known.shares[: len(puzzles)]

    def test_tuning_looks_at_no_other_puzzle(self):
        with redirect_stdout(io.StringIO()):
            run(*self.arguments, only_tune=True)
        self.assertEqual(self.asked, ["tuning"])

    def test_without_the_settled_formula_nothing_else_is_estimated(self):
        for settled in [Formula("level", (1800, 95)), Formula("level, gain", (1800, 100, 0))]:
            with self.subTest(settled), patch("calibrate.FORMULA", settled):
                self.asked.clear()
                with redirect_stdout(io.StringIO()), self.assertRaises(SystemExit):
                    run(*self.arguments)
                self.assertEqual(self.asked, ["tuning"])

    def test_with_the_settled_formula_everything_is_checked(self):
        settled = fit("level", self.known.shares, self.known.ratings)
        with patch("calibrate.FORMULA", settled), redirect_stdout(io.StringIO()) as output:
            run(*self.arguments)
        self.assertEqual(self.asked, ["tuning", "checking", "others", "strategy"])
        self.assertIn("\nFORMULA, from 400 quiet first moves", output.getvalue())
        self.assertIn("\nCONDITION 1, 300 quiet first moves", output.getvalue())
        self.assertIn("\nCONDITION 2, 16 puzzles on strategy\n", output.getvalue())
        self.assertIn("\n  200 other first moves", output.getvalue())
        self.assertIn("\nRESULT: ", output.getvalue())


if __name__ == "__main__":
    unittest.main()
