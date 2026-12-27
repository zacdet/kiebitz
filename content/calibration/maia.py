"""How often people find a move, estimated by the neural network Maia-2."""

import contextlib
import sqlite3
import sys
from itertools import batched
from pathlib import Path

import numpy as np

# Outside the repository, like everything that this experiment downloads or keeps.
FOLDER = Path.home() / ".cache" / "freibauer" / "maia2"

CLASSES = 11
"""Below 1100, then steps of 100, then 2000 and more."""


class Maia:
    """Keeps every answer in a file, so that it can be stopped at any time and goes on from there."""

    def __init__(self, folder: Path = FOLDER, store: Path | None = None):
        self._folder = folder
        self._network = None
        self._store = sqlite3.connect(store or folder / "shares.sqlite")
        self._store.execute(
            "CREATE TABLE IF NOT EXISTS shares (fen TEXT, move TEXT, shares BLOB, PRIMARY KEY (fen, move))"
        )

    def shares(self, questions: list[tuple[str, str]]) -> np.ndarray:
        """For each position and move, the share of players who play it: a row with all classes."""
        missing = [question for question in dict.fromkeys(questions) if self._kept(question) is None]
        for done, batch in enumerate(batched(missing, 64)):
            print(f"Maia-2: {done * 64} of {len(missing)}", end="\r", file=sys.stderr)
            answers = self._ask(batch)
            with self._store:
                self._store.executemany(
                    "INSERT INTO shares VALUES (?, ?, ?)",
                    [(*question, row.tobytes()) for question, row in zip(batch, answers)],
                )
        return np.array([self._kept(question) for question in questions], dtype=float)

    def _kept(self, question: tuple[str, str]) -> np.ndarray | None:
        row = self._store.execute(
            "SELECT shares FROM shares WHERE fen = ? AND move = ?", question
        ).fetchone()
        return row and np.frombuffer(row[0], dtype=np.float32)

    def _ask(self, questions: tuple[tuple[str, str], ...]) -> np.ndarray:
        import torch
        from maia2 import inference, model, utils

        if self._network is None:
            torch.set_num_threads(2)
            # Downloads it once, 280 MB, and compares it with the checksum of its authors.
            with contextlib.redirect_stdout(sys.stderr):
                self._network = model.from_pretrained("rapid", "cpu", str(self._folder)).eval()
        network = self._network
        moves, elos, _ = inference.prepare()

        # The network always looks from the side of the player to move, as if that were White.
        rows = [inference.preprocessing(fen, 1500, 1500, elos, moves) for fen, _ in questions]
        boards, legal = torch.stack([row[0] for row in rows]), torch.stack([row[3] for row in rows])
        wanted = torch.tensor(
            [moves[utils.mirror_move(move) if " b " in fen else move] for fen, move in questions]
        ).unsqueeze(1)
        for (fen, move), possible in zip(questions, legal.gather(1, wanted)):
            if not possible:
                raise ValueError(f"{move} is against the rules in {fen}")

        answers = []
        with torch.inference_mode():
            # The same steps as in `forward` of the network. But the part that looks at the board does
            # not know how strong the players are, so once is enough for all classes.
            board = network.chess_cnn(boards).flatten(start_dim=2)
            board = network.to_patch_embedding(board) + network.pos_embedding
            for strength in range(CLASSES):
                players = network.elo_embedding(torch.full((len(rows),), strength))
                both = torch.cat((players, players), dim=1)
                seen = network.last_ln(network.transformer(board, both).mean(dim=1))
                votes = network.fc_1(seen).masked_fill(legal == 0, float("-inf"))
                answers.append(votes.softmax(dim=1).gather(1, wanted))
        return torch.cat(answers, dim=1).numpy()
