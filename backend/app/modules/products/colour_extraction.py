"""Bounded foreground palette estimation for prepared product images."""

from collections import Counter
from colorsys import rgb_to_hsv
from io import BytesIO
from statistics import median

from PIL import Image

from app.schemas.product import Colour

VERSION = "foreground-border-palette-v1"


def palette(rgb: tuple[int, int, int]) -> Colour | None:
    h, s, v = rgb_to_hsv(*(channel / 255 for channel in rgb))
    h *= 360
    if v < 0.22:
        return "black"
    if s < 0.14:
        return "white" if v >= 0.91 else "grey"
    if s < 0.24:
        return "beige" if 25 <= h <= 59 and v >= 0.69 else None
    if h < 16 or h >= 345:
        return "pink" if v > 0.83 and s < 0.56 else "red"
    if h < 48:
        return "brown" if v < 0.58 else "orange"
    if h < 69:
        return "yellow"
    if h < 168:
        return "green"
    if h < 258:
        return "blue"
    if h < 319:
        return "purple"
    return "pink"


def extent(flags: list[bool]) -> tuple[int, int]:
    hits = [index for index, flag in enumerate(flags) if flag]
    return (hits[0], hits[-1]) if len(hits) >= 4 else (1, 0)


def estimate(webp: bytes) -> list[Colour] | None:
    with (
        Image.open(BytesIO(webp), formats=("WEBP",)) as image,
        image.convert("RGBA") as sample,
    ):
        sample.thumbnail((96, 96), Image.Resampling.BOX)
        width, height = sample.size
        pixels = list(sample.get_flattened_data())
    if min(width, height) < 12:
        return None
    border = [
        pixels[y * width + x]
        for y in range(height)
        for x in range(width)
        if x in (0, width - 1) or y in (0, height - 1)
    ]
    if all(pixel[3] < 32 for pixel in border):
        foreground = [pixel[:3] for pixel in pixels if pixel[3] >= 230]
    else:
        channels = tuple(median(pixel[i] for pixel in border) for i in range(3))
        distance = lambda pixel: max(
            abs(value - base) for value, base in zip(pixel[:3], channels, strict=True)
        )
        if (
            sum(pixel[3] < 230 or distance(pixel) > 18 for pixel in border)
            > len(border) * 0.15
        ):
            return None
        mask = [pixel[3] >= 230 and distance(pixel) >= 29 for pixel in pixels]
        rows = [extent(mask[y * width : (y + 1) * width]) for y in range(height)]
        columns = [extent(mask[x::width]) for x in range(width)]
        foreground = []
        for index, pixel in enumerate(pixels):
            y, x = divmod(index, width)
            # A bright neutral patch needs support on all sides to count as
            # product white when it is close to the backdrop colour.
            interior_white = (
                pixel[3] >= 230
                and min(pixel[:3]) >= 245
                and distance(pixel) >= 12
                and rows[y][0] < x < rows[y][1]
                and columns[x][0] < y < columns[x][1]
            )
            if mask[index] or interior_white:
                foreground.append(pixel[:3])
    if not len(pixels) * 0.055 <= len(foreground) <= len(pixels) * 0.86:
        return None
    histogram = Counter(palette(pixel) for pixel in foreground)
    if histogram[None] > 0.2 * len(foreground):
        return None
    colours = sorted(
        colour
        for colour, count in histogram.items()
        if colour is not None and count >= 0.08 * len(foreground)
    )
    return colours if 1 <= len(colours) <= 5 else None
