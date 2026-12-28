"""
Draws small parts of pictures in which there may be a sign from the edge of a board: 1 to 8, a to h,
or none of them. The recogniser learns to read those signs, because they tell who sits where.
"""

import torch
import torch.nn.functional as F

from boards import Boards, mix, pasted

# So many points such a part is wide, as SIGN in src/image/net.ts.
SIZE = 20
# It is drawn larger, and made smaller in the end.
DRAWN = 48


def draw_signs(boards: Boards, signs: torch.Tensor, count: int) -> tuple[torch.Tensor, torch.Tensor]:
    """
    Gray pictures, [count, 1, SIZE, SIZE], and what is on them: a number up to 15, or 16 for none.
    `signs` has 1 to 8 and a to h first, and then A to H, which mean the same. After that, there are
    other letters, so that the recogniser also gets to know what looks like a sign and is none.
    """
    chance, device = boards.chance, signs.device
    x = (torch.arange(DRAWN, device=device) + 0.5) / DRAWN
    ground = chance.between(0, 1, count, 1, 1, 1)
    picture = ground.expand(count, 1, DRAWN, DRAWN)

    # The edge of the board, or another square
    edge = chance.between(0, 0.25, count, 1, 1, 1)
    across = torch.where(chance.whether(0.5, count, 1, 1, 1) > 0, x.view(1, 1, 1, -1), x.view(1, 1, -1, 1))
    across = torch.where(chance.whether(0.5, count, 1, 1, 1) > 0, across, 1 - across)
    beyond = (across < edge) * chance.whether(0.35, count, 1, 1, 1)
    picture = mix(picture, chance.between(0, 1, count, 1, 1, 1), beyond)

    # A part of a piece that reaches into it
    pieces = chance.one_of(boards.pieces[80].flatten(0, 1), count)
    weights = torch.tensor([0.299, 0.587, 0.114], device=device).view(3, 1, 1)
    size = chance.between(1.6, 3.2, count)
    corner = chance.whether(0.5, count, 2) * 2 - 1
    middle = 0.5 + corner * chance.between(0.75, 1.5, count, 2) * size[:, None] / 4
    place = torch.zeros(count, 2, 3, device=device)
    place[:, 0, 0] = place[:, 1, 1] = 1 / size
    place[:, :, 2] = -(2 * middle - 1) / size[:, None]
    grid = F.affine_grid(place, [count, 1, DRAWN, DRAWN], align_corners=False)
    piece = F.grid_sample(pieces, grid, align_corners=False)
    is_there = chance.whether(0.4, count, 1, 1, 1)
    bright = (piece[:, :3] * weights).sum(1, keepdim=True)
    picture = picture * (1 - piece[:, 3:] * is_there) + bright * is_there

    # The sign, or another letter
    letters = chance.below(24, count)
    others = chance.below(signs.shape[1] - 24, count) + 24
    letters = torch.where(chance.whether(0.12, count) > 0, others, letters)
    height = chance.between(0.28, 0.78, count)
    free = (1 - height) * 0.5
    middle = 0.5 + chance.between(-1, 1, count, 2) * free[:, None]
    drawn = signs[chance.below(len(signs), count), letters]
    # Digits are half as high as the pictures of the signs.
    drawn = pasted(drawn, middle[:, 0], middle[:, 1], 2 * height, DRAWN)
    has_sign = chance.whether(0.72, count)
    contrast = chance.between(0.14, 1, count, 1, 1, 1)
    darker, lighter = (ground - contrast).clamp(0, 1), (ground + contrast).clamp(0, 1)
    # Not so near to the ground that nobody could read it
    is_darker = torch.where(chance.whether(0.5, count, 1, 1, 1) > 0, ground > 0.14, ground > 0.86)
    colour = torch.where(is_darker, darker, lighter)
    strength = chance.between(0.55, 1, count, 1, 1, 1) * has_sign.view(-1, 1, 1, 1)
    picture = mix(picture, colour, drawn * strength)

    if chance.now(0.33):
        picture = F.interpolate(picture, (14, 14), mode="area")
        picture = F.interpolate(picture, (DRAWN, DRAWN), mode="bilinear", align_corners=False)
    elif chance.now(0.5):
        picture = F.avg_pool2d(F.pad(picture, (1, 1, 1, 1), mode="replicate"), 3, 1)
    picture = F.interpolate(picture, (SIZE, SIZE), mode="area")
    noise = torch.randn(picture.shape, generator=chance.generator, device=device)
    picture = picture + noise * 0.012 * chance.whether(0.4, count, 1, 1, 1)
    labels = torch.where(letters < 16, letters, letters - 8)
    return picture, torch.where((letters < 24) & (has_sign > 0), labels, 16)
