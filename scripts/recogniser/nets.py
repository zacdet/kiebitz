"""The two nets, as src/image/net.ts computes them, and how they get into one file."""

import json
import struct

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from boards import TILE

# Nothing, and the pieces of both sides
CLASSES = 13


class Seeing(nn.Module):
    """What both nets do first: filters of three by three points, on ever smaller pictures"""

    def __init__(self, layers: list[int], size: int, features: int, again: set[int] = frozenset()):
        super().__init__()
        self.steps = nn.ModuleList(
            Filters(below, own) for below, own in zip([self.colours, *layers[:-1]], layers)
        )
        self.again = nn.ModuleDict({str(i): Filters(layers[i], layers[i]) for i in sorted(again)})
        left = size // 2 ** (len(layers) - 1)
        self.features = nn.Linear(layers[-1] * left * left, features)

    def see(self, x: torch.Tensor) -> torch.Tensor:
        for i, step in enumerate(self.steps):
            x = step(F.max_pool2d(x, 2) if i else x)
            if str(i) in self.again:
                x = x + self.again[str(i)](x)
        return F.relu(self.features(x.flatten(1)))


class Filters(nn.Module):
    def __init__(self, below: int, own: int):
        super().__init__()
        self.filters = nn.Conv2d(below, own, 3, padding=1, bias=False)
        self.even = nn.BatchNorm2d(own)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return F.relu(self.even(self.filters(x)))


class Together(nn.Module):
    """Lets every square look at all others."""

    def __init__(self, size: int, heads: int = 4):
        super().__init__()
        self.heads = heads
        self.even, self.evenAgain = nn.LayerNorm(size), nn.LayerNorm(size)
        self.look, self.found = nn.Linear(size, 3 * size), nn.Linear(size, size)
        self.think, self.thought = nn.Linear(size, 2 * size), nn.Linear(2 * size, size)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        count, squares, size = x.shape
        part = size // self.heads
        asked = self.look(self.even(x)).view(count, squares, 3, self.heads, part)
        question, key, value = asked.permute(2, 0, 3, 1, 4)
        shares = (question @ key.transpose(-1, -2) / part**0.5).softmax(-1)
        x = x + self.found((shares @ value).transpose(1, 2).reshape(count, squares, size))
        return x + self.thought(F.relu(self.think(self.evenAgain(x))))


class SquareNet(Seeing):
    """What stands on the 64 squares of a board"""

    colours = 3

    def __init__(self, layers=(16, 32, 64, 96), features: int = 96, rounds: int = 2):
        super().__init__(list(layers), TILE, features, again={2})
        self.together = nn.ModuleList(Together(features) for _ in range(rounds))
        self.classes = nn.Linear(features, CLASSES)
        # What a square looks like by itself. That is only there to learn with.
        self.alone = nn.Linear(features, CLASSES)
        self.drop = nn.Dropout(0.1)

    def forward(self, boards: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        count = len(boards)
        mean = boards.mean((1, 2, 3), keepdim=True)
        spread = boards.std((1, 2, 3), keepdim=True).clamp(min=5 / 255)
        squares = ((boards - mean) / spread).view(count, 3, 8, TILE, 8, TILE)
        squares = squares.permute(0, 2, 4, 1, 3, 5).reshape(count * 64, 3, TILE, TILE)
        seen = self.see(squares)
        alone = self.alone(self.drop(seen)).view(count, 64, CLASSES)
        x = seen.view(count, 64, -1)
        for look in self.together:
            x = look(x)
        return alone, self.classes(self.drop(x))


class SignNet(Seeing):
    """Which sign there is at the edge of a board, if there is one"""

    colours = 1

    def __init__(self, layers=(12, 24, 24), features: int = 32, size: int = 20):
        super().__init__(list(layers), size, features)
        self.signs = nn.Linear(features, 17)
        self.drop = nn.Dropout(0.1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        mean = x.mean((1, 2, 3), keepdim=True)
        spread = x.std((1, 2, 3), keepdim=True).clamp(min=4 / 255)
        return self.signs(self.drop(self.see((x - mean) / spread)))


def lists_of(squares: SquareNet, signs: SignNet) -> dict[str, np.ndarray]:
    """All that they have learned, by the names in src/image/net.ts"""
    lists: dict[str, torch.Tensor] = {}

    def add(name: str, layer: nn.Module):
        lists[f"{name}.weight"], lists[f"{name}.bias"] = layer.weight, layer.bias

    def add_filters(name: str, layer: Filters):
        # What evens the numbers out becomes a part of the filters.
        even = layer.even
        factor = even.weight / torch.sqrt(even.running_var + even.eps)
        lists[f"{name}.weight"] = layer.filters.weight * factor.view(-1, 1, 1, 1)
        lists[f"{name}.bias"] = even.bias - even.running_mean * factor

    for name, net in (("square", squares), ("sign", signs)):
        for i, step in enumerate(net.steps):
            add_filters(f"{name}.step{i}", step)
        for i, step in net.again.items():
            add_filters(f"{name}.again{i}", step)
        add(f"{name}.features", net.features)
    for i, look in enumerate(squares.together):
        for name, layer in look.named_children():
            add(f"together{i}.{name}", layer)
    add("classes", squares.classes)
    add("signs", signs.signs)
    return {name: values.detach().cpu().float().numpy() for name, values in lists.items()}


def write(lists: dict[str, np.ndarray], file: str) -> int:
    """
    Writes them as `readWeights` in src/image/net.ts reads them, and says how many bytes that takes.
    Large lists become whole numbers from -127 to 127, with a factor for each row.
    """
    entries, data = [], b""
    for name, values in lists.items():
        entry = {"name": name, "shape": list(values.shape), "at": len(data)}
        if values.size > 2000:
            rows = values.reshape(len(values), -1)
            factors = np.maximum(np.abs(rows).max(1), 1e-9) / 127
            entry["factors"] = [float(f"{factor:.6g}") for factor in factors]
            data += np.round(rows / factors[:, None]).astype(np.int8).tobytes()
            data += bytes(-len(data) % 4)
        else:
            data += values.astype("<f4").tobytes()
        entries.append(entry)
    head = json.dumps(entries, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    with open(file, "wb") as out:
        out.write(struct.pack("<I", len(head)) + head + data)
    return 4 + len(head) + len(data)
