# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "torch==2.16.0"]
# ///
"""
Teaches the recogniser of screenshots. `pnpm recogniser` calls it, once it has put together what
there is to learn from:

    python train.py <folder with pieces.npy, signs.npy and positions.npy> <file to write>

On a Mac with an M5 that takes about an hour and 2 GB of memory.
"""

import argparse
import os
import sys
import time

# Without a limit, it takes all the memory there is, and the computer comes to a stop.
os.environ.setdefault("PYTORCH_MPS_HIGH_WATERMARK_RATIO", "0.22")
os.environ.setdefault("PYTORCH_MPS_LOW_WATERMARK_RATIO", "0.14")

import numpy as np
import torch
import torch.nn.functional as F

from boards import SQUARES, Boards
from nets import CLASSES, SignNet, SquareNet, lists_of, write
from signs import draw_signs

parser = argparse.ArgumentParser()
parser.add_argument("folder")
parser.add_argument("file")
parser.add_argument("--steps", type=int, default=12000)
parser.add_argument("--without", default="", help="sets to leave out, and to try it on in the end")
options = parser.parse_args()

SEED = 77
device = torch.device(
    "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu"
)
torch.manual_seed(SEED)
names = open(f"{options.folder}/pieces.txt").read().split()
left_out = [name for name in options.without.split(",") if name]
known = [i for i, name in enumerate(names) if name not in left_out]
boards = Boards(options.folder, device, SEED, known)
begin = time.time()


def say(text: str):
    print(f"{time.time() - begin:5.0f} s  {text}", flush=True)


def learn(net: torch.nn.Module, steps: int, rate: float, loss_of):
    """Goes through that many steps. `loss_of` draws something and says how wrong the net is."""
    optimizer = torch.optim.AdamW(net.parameters(), lr=rate, weight_decay=1e-3)
    pace = torch.optim.lr_scheduler.OneCycleLR(optimizer, rate, total_steps=steps, pct_start=0.12)
    total = torch.zeros((), device=device)
    for step in range(1, steps + 1):
        loss = loss_of()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(), 5)
        optimizer.step()
        optimizer.zero_grad(set_to_none=True)
        pace.step()
        total += loss.detach()
        if step % 250 == 0:
            say(f"step {step} of {steps}, loss {total.item() / 250:.3f}")
            total.zero_()
    net.eval()


# Queens and kings are rare, so each of them counts for more.
CLASS_WEIGHTS = torch.tensor([0.55, *[1.5, 1.7, 1.2, 1.3, 1.3, 0.9] * 2], device=device)


def loss_of_squares() -> torch.Tensor:
    square = int(boards.chance.shared.choice(SQUARES))
    # Large pictures take more memory, so there are fewer of them.
    pictures, labels = boards.draw(16 if square <= 40 else 10 if square <= 56 else 8, square)
    return sum(
        F.cross_entropy(
            scores.reshape(-1, CLASSES), labels.reshape(-1), CLASS_WEIGHTS, label_smoothing=0.03
        )
        for scores in squares(pictures)
    )


squares = SquareNet().to(device)
learn(squares, options.steps, 3e-3, loss_of_squares)

for name in left_out:
    unknown = Boards(options.folder, device, SEED, [names.index(name)])
    wrong = []
    for square in (20, 33, 48, 72):
        with torch.no_grad():
            pictures, labels = unknown.draw(10, square, plain=True)
            wrong.append((squares(pictures)[1].argmax(-1) != labels).sum(1))
    wrong = torch.cat(wrong)
    say(f"{name}: {(wrong == 0).sum().item()} of {len(wrong)} boards without a mistake")

all_signs = torch.from_numpy(np.load(f"{options.folder}/signs.npy")).float().to(device) / 255
SIGN_WEIGHTS = torch.tensor([1.0] * 16 + [0.6], device=device)


def loss_of_signs() -> torch.Tensor:
    pictures, labels = draw_signs(boards, all_signs, 512)
    return F.cross_entropy(signs(pictures), labels, SIGN_WEIGHTS, label_smoothing=0.02)


signs = SignNet().to(device)
# There is less to learn about them.
learn(signs, options.steps * 2 // 3, 6e-3, loss_of_signs)

size = write(lists_of(squares, signs), options.file)
say(f"{os.path.basename(options.file)}, {size / 1e6:.2f} MB")
sys.exit(0)
