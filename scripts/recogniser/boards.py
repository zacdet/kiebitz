"""
Draws chessboards as websites, programs and phones show them, with everything about them left to
chance: the pieces, the colours, marked squares, arrows, and what a screenshot does to all that. The
recogniser learns from them and never sees the same one twice.

All of it happens on the graphics unit, for many boards at once. So the first side of every tensor
is the board. Colours go from 0 to 1.
"""

import math

import numpy as np
import torch
import torch.nn.functional as F

# How many points a square is wide for the recogniser, as in src/image/net.ts.
TILE = 32
# How many points it is wide on the picture. There are only these few sizes, because the graphics
# unit keeps memory for each of them.
SQUARES = [17, 20, 24, 28, 33, 40, 48, 56, 64, 72]
# So wide a whole board may be once somebody has made the picture larger or smaller.
RESIZED = [136, 176, 224, 288, 368, 464]

# Light and dark squares as they are common. Three quarters of all boards have nearly these colours.
GROUNDS = """
f0d9b5 b58863  eeeed2 769656  ebecd0 739552  dee3e6 8ca2ad  ffffdd 86a666  9f90b0 7d4a8d  eae9d2 4b7399
efefef 8877b7  e3c16f b88b4a  ffce9e d18b47  f2e6d6 c1a17d  ffffff c0c0c0  cccccc 888888  cfd8dc 546e7a
5d6673 3a414c  8f8f8f 4a4a4a  4b5563 1f2937  a9a9a9 696969  e6f0e6 3c6e47  f5e6c8 8b5a2b  dcdcdc ababab
c5d6e8 6a8cae  fbe9e7 d08770  ffffff 5c5c5c  e8edf9 b7c0d8  d7ccc8 6d4c41  ecd9b9 ae8968  77818c 49525c
fafafa e0e0e0  6b7b8c 3f4d5a
"""
MARKS = """
ffff33 f7ec5a baca44 9bc700 14551e 63a8ff 52b0dc ff5050 ffaa00 eb6150 c878ff 6eb4e6 829769 aaa23a
"""
ARROWS = "15781b 882020 003088 e68f00 ffaa00 f8553f 52b0dc 9fcf3f 5a5a5a 48c1f9"


def colours(text: str) -> torch.Tensor:
    return torch.tensor([[int(c[i : i + 2], 16) / 255 for i in (0, 2, 4)] for c in text.split()])


class Chance:
    """Random numbers on the graphics unit."""

    def __init__(self, device: torch.device, seed: int):
        self.device = device
        self.generator = torch.Generator(device=device)
        self.generator.manual_seed(seed)
        # What all boards that are drawn together have in common
        self.shared = np.random.default_rng(seed)

    def between(self, low: float, high: float, *shape: int) -> torch.Tensor:
        return torch.rand(shape, generator=self.generator, device=self.device) * (high - low) + low

    def whether(self, share: float, *shape: int) -> torch.Tensor:
        """1 for this share of them, otherwise 0"""
        return (self.between(0, 1, *shape) < share).float()

    def one_of(self, choices: torch.Tensor, *shape: int) -> torch.Tensor:
        return choices[self.below(len(choices), *shape)]

    def below(self, count: int, *shape: int) -> torch.Tensor:
        return torch.randint(count, shape, generator=self.generator, device=self.device)

    def now(self, share: float) -> bool:
        """Whether something happens to all boards that are drawn together"""
        return self.shared.random() < share


def mix(below: torch.Tensor, above: torch.Tensor, share: torch.Tensor) -> torch.Tensor:
    return below * (1 - share) + above * share


class Boards:
    def __init__(self, folder: str, device: torch.device, seed: int, sets: list[int] | None = None):
        self.device = device
        self.chance = Chance(device, seed)
        # [sets, 12, height, width, 4] with KQRBNP of White first, and then of Black
        pieces = torch.from_numpy(np.load(f"{folder}/pieces.npy")).permute(0, 1, 4, 2, 3)
        pieces = (pieces if sets is None else pieces[sets]).float() / 255
        # Where a piece is not there, it has no colour either.
        pieces[:, :, :3] *= pieces[:, :, 3:]
        count, _, _, large, _ = pieces.shape
        self.pieces = {
            size: F.avg_pool2d(pieces.flatten(0, 1), large // size)
            .view(count, 12, 4, size, size)
            .to(device)
            for size in (large, large // 2, large // 4)
        }
        # [fonts, signs, height, width], with 1 to 8 and a to h first
        signs = torch.from_numpy(np.load(f"{folder}/signs.npy"))[:, :16]
        self.signs = (signs.float() / 255).to(device)
        # [positions, 64], with 0 for an empty square and then the pieces in the same order
        self.positions = torch.from_numpy(np.load(f"{folder}/positions.npy")).to(device)
        self.grounds = colours(GROUNDS).view(-1, 6).to(device)
        self.marks = colours(MARKS).to(device)
        self.arrow_colours = colours(ARROWS).to(device)
        row = torch.arange(8, device=device)
        self.is_light = ((row[:, None] + row) % 2 == 0).float().flatten()
        self.is_black = torch.tensor([0] * 6 + [1] * 6, device=device)

    def draw(self, count: int, square: int, plain: bool = False) -> tuple[torch.Tensor, torch.Tensor]:
        """
        Boards as the recogniser gets them, [count, 3, 8 * TILE, 8 * TILE], and what stands on their
        squares, [count, 64]. On `plain` ones, the pieces look as their designers want them to.
        """
        chance = self.chance
        labels = self._labels(count, 0 if plain else 0.3)
        drawn = self._pieces_on_squares(labels, square, plain)
        light, dark = self._ground_colours(count)
        ground = mix(dark[:, None], light[:, None], self.is_light[None, :, None])
        ground = ground[..., None, None].expand(-1, -1, -1, square, square)
        if chance.now(0.75):
            ground = self._marked(ground, square, 0.8, below=True)
        if chance.now(0.5):
            ground = self._with_signs(ground, square, light, dark)
        squares = drawn[:, :, :3] + ground * (1 - drawn[:, :, 3:])
        if chance.now(0.3):
            squares = self._marked(squares, square, 0.7, below=False)
        if chance.now(0.06):
            squares = self._with_lines(squares, square)
        board = squares.view(count, 8, 8, 3, square, square).permute(0, 3, 1, 4, 2, 5)
        board = board.reshape(count, 3, 8 * square, 8 * square)
        if chance.now(0.3):
            board = self._grained(board)
        if chance.now(0.4):
            for _ in range(int(chance.shared.integers(1, 3))):
                board = self._with_arrow(board, square)
        if chance.now(0.12):
            board = self._with_pointer(board, square)
        return self._cut(self._photographed(board)), labels

    def _labels(self, count: int, at_random: float) -> torch.Tensor:
        """Half of the boards are seen from Black's side. Some have pieces just anywhere."""
        chance = self.chance
        real = chance.one_of(self.positions, count).long()
        real = torch.where(chance.whether(0.5, count, 1) > 0, real.flip(1), real)
        anywhere = chance.below(12, count, 64) + 1
        anywhere *= chance.between(0, 1, count, 64) > chance.between(0.2, 0.8, count, 1)
        return torch.where(chance.whether(at_random, count, 1) > 0, anywhere, real)

    def _pieces_on_squares(self, labels: torch.Tensor, square: int, plain: bool) -> torch.Tensor:
        """[count, 64, 4, square, square], where nothing stands as well"""
        chance, count = self.chance, len(labels)
        size = next(size for size in sorted(self.pieces) if square <= size or size == 160)
        pieces = self._from_sets(self.pieces[size], count, plain)
        if not plain:
            pieces = self._in_other_style(pieces)
        # Every program has its own idea of how large pieces are. All of them on a board share it.
        scale = chance.between(0.74, 1.04, count)
        ratio = torch.exp(chance.between(-0.1, 0.1, count)) if not plain else torch.ones_like(scale)
        # Some sets are a lot slimmer than most.
        slim = chance.between(0.62, 1, count) if chance.now(0.25) and not plain else 1
        slant = chance.between(-0.06, 0.06, count) * (0 if plain else 1)
        place = torch.zeros(count, 2, 3, device=self.device)
        place[:, 0, 0] = 1 / (scale * ratio * slim)
        place[:, 0, 1] = slant
        place[:, 0, 2] = chance.between(-0.06, 0.06, count) / scale
        place[:, 1, 1] = ratio / scale
        place[:, 1, 2] = chance.between(-0.1, 0.1, count) / scale
        grid = F.affine_grid(place, [count, 1, square, square], align_corners=False)
        if not plain:
            grid = grid + self._waves(grid)
        pieces = F.grid_sample(pieces.flatten(1, 2), grid, align_corners=False)
        pieces = pieces.view(count, 12, 4, square, square)
        pieces = torch.cat([torch.zeros_like(pieces[:, :1]), pieces], 1)
        return pieces[torch.arange(count, device=self.device)[:, None], labels]

    def _from_sets(self, sets: torch.Tensor, count: int, plain: bool) -> torch.Tensor:
        """
        The twelve pieces of every board, [count, 12, 4, size, size]. On some boards each piece comes
        from another set, so that what a piece is never depends on what the others look like. And of
        some, Black has the pieces of White as on a negative, or the other way round.
        """
        chance = self.chance
        chosen = chance.below(len(sets), count, 1).expand(count, 6)
        if plain:
            return sets[chosen[:, 0]]
        mixed = chance.below(len(sets), count, 6)
        chosen = torch.where(chance.whether(0.25, count, 1) > 0, mixed, chosen)
        role = torch.arange(6, device=self.device)
        white, black = sets[chosen, role], sets[chosen, role + 6]
        for own, other in ((black, white), (white, black)):
            is_negative = chance.whether(0.08, count, 1, 1, 1, 1) > 0
            cover = other[:, :, 3:]
            own[:] = torch.where(is_negative, torch.cat([cover - other[:, :, :3], cover], 2), own)
        return torch.cat([white, black], 1)

    def _waves(self, grid: torch.Tensor) -> torch.Tensor:
        """Bends all pieces of a board a little, so that there are more shapes than sets."""
        chance, count = self.chance, len(grid)
        strength = chance.between(0, 0.05, count, 1, 1, 4) * chance.whether(0.5, count, 1, 1, 1)
        phase = chance.between(0, 2 * math.pi, count, 1, 1, 4)
        pace = chance.between(1, 3.5, count, 1, 1, 4)
        x, y = grid[..., :1], grid[..., 1:]
        waves = strength * torch.sin(pace * torch.cat([y, x, x, y], -1) + phase)
        return torch.cat([waves[..., :2].sum(-1, True), waves[..., 2:].sum(-1, True)], -1)

    def _in_other_style(self, pieces: torch.Tensor) -> torch.Tensor:
        """
        Two of five boards keep the colours of their set. On the others, each side has two new ones,
        and either the drawing stays or only the outline of the pieces.
        """
        chance, count, size = self.chance, len(pieces), pieces.shape[-1]
        cover = pieces[:, :, 3:]
        colour = pieces[:, :, :3] / cover.clamp(min=1e-3)
        weights = torch.tensor([0.299, 0.587, 0.114], device=self.device).view(3, 1, 1)
        bright = (colour * weights).sum(2, keepdim=True)

        def tones(low: float, high: float) -> torch.Tensor:
            tone = chance.between(low, high, count, 1, 3)
            gray = tone.mean(-1, keepdim=True).expand_as(tone)
            return torch.where(is_gray > 0, gray, tone)

        # White is white, or nearly. Black may have any colour.
        is_gray = chance.whether(0.5, count, 1, 1)
        fill = torch.cat([tones(0.68, 1), tones(0.15, 0.8)], 1)
        ink = torch.cat([tones(0, 0.4), tones(0, 0.35)], 1) * chance.between(0, 1, count, 2, 1)
        ink = torch.minimum(ink, fill)
        fill, ink = (of[:, self.is_black, :, None, None] for of in (fill, ink))
        contrast = torch.exp(chance.between(-0.5, 0.5, count, 1, 1, 1, 1))
        tinted = ink + (fill - ink) * bright.clamp(1e-3, 1) ** contrast
        # Of an outline, White is filled in its light colour and Black in its dark one. Whatever is
        # drawn inside may still show.
        is_black = self.is_black.view(12, 1, 1, 1) > 0
        dark = ink + (fill - ink) * 0.25
        detail = (bright - bright.amin((3, 4), keepdim=True)).clamp(0, 1)
        flat = torch.where(is_black, dark, fill)
        inside = torch.where(is_black, dark + (fill - ink) * 0.7 * detail, ink + (fill - ink) * bright)
        outlined = mix(flat, inside, 0.8 * chance.whether(0.6, count, 1, 1, 1, 1))
        style = chance.between(0, 1, count, 1, 1, 1, 1)
        colour = torch.where(style < 0.4, colour, torch.where(style < 0.73, tinted, outlined))

        # Bricks, stripes or squares on some of the pieces: dark lines on White, light ones on Black
        if chance.now(0.25):
            lines = self._lines(count, size) * chance.whether(0.4, count, 6, 1, 1, 1).repeat(1, 2, 1, 1, 1)
            colour = mix(colour, torch.where(is_black, fill[:, :6].repeat(1, 2, 1, 1, 1), ink), lines)

        # Light from one side
        line = torch.linspace(-1, 1, size, device=self.device)
        shade = chance.between(-0.25, 0.25, count, 1, 1, 1, 1) * line.view(-1, 1)
        shade = shade + chance.between(-0.2, 0.2, count, 1, 1, 1, 1) * line
        colour = (colour * (1 + shade * chance.whether(0.3, count, 1, 1, 1, 1))).clamp(0, 1)

        # A line around each piece, mostly a dark one, and a shadow
        drawn, whole = colour * cover, cover
        flat_cover = cover.flatten(0, 1)
        width = round(int(chance.shared.choice([0, 0, 1, 2, 3])) * size / 80)
        if width:
            wide = F.max_pool2d(flat_cover, 2 * width + 1, 1, width).view_as(cover)
            wide = wide * chance.whether(0.45, count, 2)[:, self.is_black].view(count, 12, 1, 1, 1)
            whole = torch.maximum(wide, cover)
            line_is_dark = chance.whether(0.75, count, 2, 1) > 0
            line_colour = torch.where(
                line_is_dark, chance.between(0, 0.25, count, 2, 3), chance.between(0.7, 1, count, 2, 3)
            )
            drawn = drawn + line_colour[:, self.is_black, :, None, None] * (whole - cover)
        if chance.now(0.3):
            soft = max(1, size // 40)
            shadow = F.avg_pool2d(whole.flatten(0, 1), 2 * soft + 1, 1, soft).view_as(whole)
            shadow = torch.roll(shadow, (soft, soft if chance.now(0.5) else 0), (3, 4))
            strength = chance.between(0.1, 0.55, count, 1, 1, 1, 1)
            shadow = shadow * strength * chance.whether(0.7, count, 1, 1, 1, 1)
            whole = whole + shadow * (1 - whole)
        return torch.cat([drawn, whole], 2)

    def _lines(self, count: int, size: int) -> torch.Tensor:
        """Lines across a piece, and others down that move on by half a step in every second row"""
        chance = self.chance
        line = (torch.arange(size, device=self.device) + 0.5) / size
        rows, columns = (chance.between(4, 11, count, 1, 1) for _ in range(2))
        thick = chance.between(0.12, 0.4, count, 1, 1)
        y = line.view(1, -1, 1) * rows
        x = line.view(1, 1, -1) * columns + (y.floor() % 2) * 0.5 * chance.whether(0.6, count, 1, 1)
        across = ((y % 1) < thick).float() * chance.whether(0.8, count, 1, 1)
        down = ((x % 1) < thick).float() * chance.whether(0.7, count, 1, 1)
        lines = torch.maximum(across.expand(count, size, size), down.expand(count, size, size))
        return (lines * chance.between(0.4, 1, count, 1, 1))[:, None, None]

    def _ground_colours(self, count: int) -> tuple[torch.Tensor, torch.Tensor]:
        chance = self.chance
        common = chance.one_of(self.grounds, count) + chance.between(-0.05, 0.05, count, 6)
        light = chance.between(0.45, 1, count, 3)
        dark = light - chance.between(0.1, 0.5, count, 1) - chance.between(0, 0.12, count, 3)
        drawn = torch.cat([light, dark], 1)
        both = torch.where(chance.whether(0.25, count, 1) > 0, drawn, common).clamp(0, 1)
        return both[:, :3], both[:, 3:]

    def _marked(self, squares: torch.Tensor, square: int, share: float, below: bool) -> torch.Tensor:
        """The last move, a king in check, or where a piece may go: below the pieces or above them"""
        chance, count = self.chance, len(squares)
        x = (torch.arange(square, device=self.device) * 2 + 1) / square - 1
        x, y = x.expand(square, square), x[:, None].expand(square, square)
        away, edge = torch.sqrt(x**2 + y**2), torch.maximum(x.abs(), y.abs())

        def soft(distance: torch.Tensor) -> torch.Tensor:
            """1 inside, where the distance is below zero, 0 outside, and in between at the edge"""
            return (0.5 - distance * square / 2).clamp(0, 1)

        if below:
            whole, glow = torch.ones_like(x), (1 - away / 1.35).clamp(0, 1) ** 0.7
            shapes = torch.stack([whole, glow, soft(0.88 - edge), 1 - soft(away - 1.05)])
            kind = torch.tensor([8, 1, 1, 0.5])
        else:
            ring = soft((away - 0.92).abs() - 0.07)
            shapes = torch.stack([ring, 1 - soft(away - 1.05), soft(away - 0.28)])
            kind = torch.tensor([1.5, 0.5, 3])
        chosen = torch.multinomial(kind, count * 64, True).view(count, 64).to(self.device)
        often = chance.between(0, 0.1, count, 1) * chance.whether(share, count, 1)
        is_marked = chance.between(0, 1, count, 64) < often
        same, other = chance.one_of(self.marks, count, 1), chance.one_of(self.marks, count, 64)
        colour = torch.where(chance.whether(0.2, count, 64, 1) > 0, other, same)
        if not below:
            gray = chance.between(0, 0.4, count, 1, 1).expand(count, 1, 3)
            colour = torch.where(chance.whether(0.5, count, 1, 1) > 0, gray, colour)
        strength = chance.between(0.2, 0.95, count, 1, 1, 1) * is_marked[..., None, None]
        return mix(squares, colour[..., None, None], (shapes[chosen] * strength)[:, :, None])

    def _with_signs(
        self, squares: torch.Tensor, square: int, light: torch.Tensor, dark: torch.Tensor
    ) -> torch.Tensor:
        """1 to 8 and a to h in the corners of the squares along two edges"""
        chance, count = self.chance, len(squares)
        eight = torch.arange(8, device=self.device)
        on_left, is_turned = (chance.whether(0.5, count, 1) > 0 for _ in range(2))
        ranks = torch.where(is_turned, eight, 7 - eight)
        files = torch.where(is_turned, 7 - eight, eight) + 8
        signs = self.signs[chance.below(len(self.signs), count, 1), torch.cat([ranks, files], 1)]
        places = torch.cat([eight * 8 + torch.where(on_left, 0, 7), (56 + eight).expand(count, 8)], 1)
        size = chance.between(0.17, 0.34, count, 1)
        near = size / 2 + chance.between(0, 0.04, count, 1)
        across = torch.where(on_left, near, 1 - near)
        x = torch.cat([across.expand(count, 8), (1 - across).expand(count, 8)], 1)
        y = torch.cat([near.expand(count, 8), (1 - near).expand(count, 8)], 1)
        signs = pasted(signs.flatten(0, 1), x.flatten(), y.flatten(), 1.4 * size.expand(-1, 16), square)
        signs = signs.view(count, 16, 1, square, square) * chance.whether(0.75, count, 1, 1, 1, 1)
        # Most of them have the colour of the other squares.
        other = mix(light[:, None], dark[:, None], self.is_light[places][..., None])
        gray = chance.between(0, 1, count, 1, 1).expand_as(other)
        colour = torch.where(chance.whether(0.7, count, 1, 1) > 0, other, gray)[..., None, None]
        squares = squares.clone()
        boards = torch.arange(count, device=self.device)[:, None]
        # The square in the corner may have one of both.
        for half in (slice(0, 8), slice(8, 16)):
            at = (boards, places[:, half])
            squares[at] = mix(squares[at], colour[:, half], signs[:, half])
        return squares

    def _with_lines(self, squares: torch.Tensor, square: int) -> torch.Tensor:
        """Some boards have lines between their squares."""
        chance, count = self.chance, len(squares)
        width = int(chance.shared.integers(1, 3)) / 2
        x = (torch.arange(square, device=self.device) + 0.5).expand(square, square)
        to_edge = torch.minimum(torch.minimum(x, x.T), square - torch.maximum(x, x.T))
        lines = (width + 0.5 - to_edge).clamp(0, 1) * 0.9 * chance.whether(0.7, count, 1, 1, 1, 1)
        return mix(squares, chance.between(0, 1, count, 1, 1, 1, 1), lines)

    def _grained(self, board: torch.Tensor) -> torch.Tensor:
        """Like wood or marble"""
        chance, (count, _, size, _) = self.chance, board.shape
        grain = 0
        for shape in ((3, 30), (30, 3), (12, 12)):
            noise = torch.randn((count, 1, *shape), generator=chance.generator, device=self.device)
            grain = grain + F.interpolate(noise, (size, size), mode="bilinear", align_corners=False)
        return (board * (1 + grain * chance.between(0, 0.09, count, 1, 1, 1))).clamp(0, 1)

    def _with_arrow(self, board: torch.Tensor, square: int) -> torch.Tensor:
        """An arrow from one square to another, or a circle around one"""
        chance, count = self.chance, len(board)
        row = (torch.arange(8 * square, device=self.device) + 0.5) / square
        start, end = (chance.below(8, count, 2) + 0.5 for _ in range(2))
        length = (end - start).norm(dim=1).clamp(min=1e-3)
        way = (end - start) / length[:, None]

        def each(values: torch.Tensor) -> torch.Tensor:
            return values.view(count, 1, 1)

        def drawn(low: float, high: float) -> torch.Tensor:
            return chance.between(low, high, count, 1, 1)

        x, y = row[None, None] - each(start[:, 0]), row[None, :, None] - each(start[:, 1])
        along = x * each(way[:, 0]) + y * each(way[:, 1])
        beside = (x * each(way[:, 1]) - y * each(way[:, 0])).abs()
        begin = drawn(0, 0.42) * chance.whether(0.5, count, 1, 1)
        tip, head = each(length) - drawn(0, 0.2), drawn(0.25, 0.5)
        shaft = torch.maximum(torch.maximum(begin - along, along - tip + head), beside - drawn(0.05, 0.13))
        point = torch.maximum(tip - head - along, beside - drawn(0.16, 0.32) * (tip - along) / head)
        circle = (torch.sqrt(x**2 + y**2) - drawn(0.4, 0.47)).abs() - drawn(0.02, 0.05)
        is_circle = (each(length) < 0.5) | (chance.whether(0.12, count, 1, 1) > 0)
        distance = torch.where(is_circle, circle, torch.minimum(shaft, point))
        cover = (0.5 - distance * square).clamp(0, 1)
        cover = cover * drawn(0.45, 1) * chance.whether(0.75, count, 1, 1)
        colour = chance.one_of(self.arrow_colours, count)[..., None, None]
        return mix(board, colour, cover[:, None])

    def _with_pointer(self, board: torch.Tensor, square: int) -> torch.Tensor:
        """The mouse, somewhere on the board"""
        chance, count = self.chance, len(board)
        row = (torch.arange(8 * square, device=self.device) + 0.5) / square
        size = chance.between(0.25, 0.7, count, 1, 1)
        x = (row[None, None] - chance.between(0.2, 7.7, count, 1, 1)) / size
        y = (row[None, :, None] - chance.between(0.2, 7.7, count, 1, 1)) / size
        outside = torch.maximum(torch.maximum(-x, (x - y) * 0.7), x * 0.45 + y * 0.9 - 0.77)
        is_there = chance.whether(0.6, count, 1, 1)
        is_light = chance.whether(0.5, count, 1, 1, 1)
        for inset, colour in ((0, is_light), (0.07, 1 - is_light)):
            cover = (0.5 - (outside + inset) * square * size).clamp(0, 1) * is_there
            board = mix(board, colour, cover[:, None])
        return board

    def _photographed(self, board: torch.Tensor) -> torch.Tensor:
        """What happens to a board on its way into a picture"""
        chance, (count, _, size, _) = self.chance, board.shape
        if chance.now(0.45):
            for middle in (0.5, 0):
                board = (board - middle) * chance.between(0.55, 1.1, count, 1, 1, 1) + middle
            board = board + chance.between(-0.06, 0.06, count, 1, 1, 1)
        if chance.now(0.15):
            gray = board.mean(1, keepdim=True)
            board = mix(gray, board, chance.between(0, 1.2, count, 1, 1, 1))
        board = board.clamp(0, 1)
        if chance.now(0.3):
            new = int(chance.shared.choice([n for n in RESIZED if 0.45 * size <= n <= 1.6 * size]))
            if new < size:
                start = torch.zeros(1, device=self.device)
                shares = averages(start, start + size / new, new, size, start, start + size)[0]
                board = torch.einsum("yi,bcij,xj->bcyx", shares, board, shares)
            else:
                board = F.interpolate(board, (new, new), mode="bilinear", align_corners=False)
        if chance.now(0.12):
            soft = F.avg_pool2d(F.pad(board, (1, 1, 1, 1), mode="replicate"), 3, 1)
            board = mix(board, soft, torch.tensor(0.6, device=self.device))
        if chance.now(0.35):
            is_small = chance.now(0.7)
            offset = int(chance.shared.choice([0, 3]))
            board = as_jpeg(board, float(chance.shared.uniform(30, 92)), offset, is_small)
        if chance.now(0.1):
            noise = torch.randn(board.shape, generator=chance.generator, device=self.device)
            board = (board + noise * float(chance.shared.uniform(0.004, 0.03))).clamp(0, 1)
        return board

    def _cut(self, board: torch.Tensor) -> torch.Tensor:
        """
        Cuts it into squares as src/image/picture.ts does. The app does not find a board to the
        point, so neither does this. And of some boards a part is missing at the edge.
        """
        chance, (count, _, size, _) = self.chance, board.shape
        square = size / 8
        missing = chance.between(0.03, 0.55, count, 4) * chance.whether(0.5, count, 4)
        missing = missing * chance.whether(0.18, count, 1) * square
        shares = []
        for first, last in ((0, 1), (2, 3)):
            start = chance.between(-0.045, 0.045, count) * square
            step = chance.between(0.994, 1.006, count) * square / TILE
            begin, end = missing[:, first].ceil(), size - missing[:, last].ceil()
            shares.append(averages(start, step, 8 * TILE, size, begin, end))
        return torch.einsum("byi,bcij,bxj->bcyx", shares[0], board, shares[1])


def averages(
    start: torch.Tensor, step: torch.Tensor, count: int, size: int, begin: torch.Tensor, end: torch.Tensor
) -> torch.Tensor:
    """
    How much of each of `size` old points goes into each of `count` new ones, as in
    src/image/picture.ts. Outside of `begin` and `end`, it goes on like the last point.
    """
    points = torch.arange(size, device=start.device)
    start, step, begin, end = (values[:, None] for values in (start, step, begin, end))
    low = start + torch.arange(count, device=start.device) * step
    high = low + step
    low = torch.minimum(torch.maximum(low, begin), end - 1e-3)
    high = torch.maximum(torch.minimum(torch.maximum(high, begin + 1e-3), end), low + 1e-3)
    shares = torch.minimum(high[..., None], points + 1) - torch.maximum(low[..., None], points)
    shares = shares.clamp(min=0)
    return shares / shares.sum(-1, keepdim=True).clamp(min=1e-9)


def pasted(
    pictures: torch.Tensor, x: torch.Tensor, y: torch.Tensor, size: torch.Tensor, square: int
) -> torch.Tensor:
    """Each of these gray pictures on a square of its own, with its middle at x and y from 0 to 1"""
    size = size.flatten()
    place = torch.zeros(len(pictures), 2, 3, device=pictures.device)
    place[:, 0, 0] = place[:, 1, 1] = 1 / size
    place[:, 0, 2], place[:, 1, 2] = -(2 * x - 1) / size, -(2 * y - 1) / size
    grid = F.affine_grid(place, [len(pictures), 1, square, square], align_corners=False)
    return F.grid_sample(pictures[:, None], grid, align_corners=False)


# How JPEG rounds, from its standard: the brightness, and the colours
JPEG_BRIGHT = torch.tensor(
    [
        [16, 11, 10, 16, 24, 40, 51, 61],
        [12, 12, 14, 19, 26, 58, 60, 55],
        [14, 13, 16, 24, 40, 57, 69, 56],
        [14, 17, 22, 29, 51, 87, 80, 62],
        [18, 22, 37, 56, 68, 109, 103, 77],
        [24, 35, 55, 64, 81, 104, 113, 92],
        [49, 64, 78, 87, 103, 121, 120, 101],
        [72, 92, 95, 98, 112, 100, 103, 99],
    ]
).float()
JPEG_COLOUR = torch.full((8, 8), 99.0)
JPEG_COLOUR[:4, :4] = torch.tensor(
    [[17, 18, 24, 47], [18, 21, 26, 66], [24, 26, 56, 99], [47, 66, 99, 99]]
).float()
COSINES = torch.tensor(
    [
        [math.cos((2 * x + 1) * u * math.pi / 16) * (math.sqrt(0.125) if u == 0 else 0.5) for x in range(8)]
        for u in range(8)
    ]
)


def as_jpeg(pictures: torch.Tensor, quality: float, offset: int, is_small: bool) -> torch.Tensor:
    """What is left of them in this quality. With `is_small`, colours have half the resolution."""
    count, _, height, width = pictures.shape
    factor = (5000 / quality if quality < 50 else 200 - 2 * quality) / 100
    cosines = COSINES.to(pictures.device)

    def rounded(layer: torch.Tensor, table: torch.Tensor) -> torch.Tensor:
        high, wide = layer.shape[1:]
        margins = (offset, -(wide + offset) % 8, offset, -(high + offset) % 8)
        layer = F.pad(layer[:, None], margins, mode="replicate")[:, 0]
        blocks = cosines @ layer.unfold(1, 8, 8).unfold(2, 8, 8) @ cosines.T
        steps = (table.to(layer.device) * factor).clamp(1, 255)
        blocks = cosines.T @ (torch.round(blocks / steps) * steps) @ cosines
        down, across = blocks.shape[1:3]
        layer = blocks.permute(0, 1, 3, 2, 4).reshape(count, down * 8, across * 8)
        return layer[:, offset : offset + high, offset : offset + wide]

    def colour(layer: torch.Tensor) -> torch.Tensor:
        if not is_small:
            return rounded(layer, JPEG_COLOUR)
        half = F.avg_pool2d(layer[:, None], 2, 2, ceil_mode=True, count_include_pad=False)[:, 0]
        half = rounded(half, JPEG_COLOUR)[:, None]
        return F.interpolate(half, (height, width), mode="bilinear", align_corners=False)[:, 0]

    red, green, blue = (pictures * 255).unbind(1)
    bright = rounded(0.299 * red + 0.587 * green + 0.114 * blue - 128, JPEG_BRIGHT) + 128
    bluish = colour(-0.1687 * red - 0.3313 * green + 0.5 * blue)
    reddish = colour(0.5 * red - 0.4187 * green - 0.0813 * blue)
    mixed = [bright + 1.402 * reddish, bright - 0.3441 * bluish - 0.7141 * reddish, bright + 1.772 * bluish]
    return (torch.stack(mixed, 1) / 255).clamp(0, 1)
