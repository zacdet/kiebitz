import tempfile
import unittest
from pathlib import Path

import chess
import numpy as np

from maia import FOLDER, Maia

ITALIAN = "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4"
THREAT = "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3"


@unittest.skipUnless((FOLDER / "rapid_model.pt").exists(), "Maia-2 is not on this computer")
class MaiaTest(unittest.TestCase):
    def setUp(self):
        self.store = Path(self.enterContext(tempfile.TemporaryDirectory())) / "shares.sqlite"

    def test_it_says_the_same_as_the_function_of_its_authors(self):
        from maia2 import inference, model

        questions = [(ITALIAN, "c2c3"), (ITALIAN, "e1g1"), (THREAT, "g7g6"), (THREAT, "g8f6")]
        shares = Maia(store=self.store).shares(questions)
        self.assertEqual(shares.shape, (4, 11))

        network, prepared = model.from_pretrained("rapid", "cpu", str(FOLDER)), inference.prepare()
        for (fen, move), row in zip(questions, shares):
            for elo, share in zip(range(1050, 2100, 100), row):
                expected = inference.inference_each(network, prepared, fen, elo, elo)[0][move]
                self.assertAlmostEqual(share, expected, delta=0.0001, msg=f"{move} at {elo}")

    def test_what_it_has_answered_before_it_was_stopped_is_kept(self):
        board = chess.Board(ITALIAN)
        questions = []
        for reply in ["d7d6", "d8f6", "g8f6"]:
            after = board.copy()
            after.push_uci("c2c3")
            after.push_uci(reply)
            questions += [(after.fen(), move.uci()) for move in after.legal_moves]
        questions = questions[:64]
        self.assertEqual(len(questions), 64)
        with self.assertRaisesRegex(ValueError, "e1e5"):
            Maia(store=self.store).shares([*questions, (ITALIAN, "e1e5")])

        without_network = Maia(folder=Path("nowhere"), store=self.store)
        shares = without_network.shares(questions)
        self.assertEqual(shares.shape, (64, 11))
        # The moves of one position: together, everybody plays one of them.
        first = [row for (fen, _), row in zip(questions, shares) if fen == questions[0][0]]
        np.testing.assert_allclose(np.sum(first, axis=0), 1, atol=1e-5)


if __name__ == "__main__":
    unittest.main()
