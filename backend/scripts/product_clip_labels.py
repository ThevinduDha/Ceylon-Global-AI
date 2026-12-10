"""Reviewed category and pattern descriptions for local hybrid analysis."""

VERSION = "clip-textile-en-v2"
TEMPLATE = "an image of {}."
CATEGORIES = {
    "textile_fabric": (
        "a flat piece of woven fabric with raw edges",
        "a textile fabric swatch laid flat",
        "unsewn cloth yardage cut to a rectangular sample",
    ),
    "apparel": (
        "a finished garment such as a shirt, a skirt, or a dress",
        "a piece of clothing ready to wear",
    ),
    "accessory": (
        "a finished neck scarf or wrap made from fabric",
        "a cloth tote bag or handbag with handles",
        "a finished textile accessory such as a neck scarf or shoulder bag",
    ),
    "home_textile": (
        "a curtain hanging from its rail or bedding on a bed",
        "a cushion cover on a pillow or a dining tablecloth in use",
    ),
    "other_textile": (
        "a fabric tapestry suspended from a rod",
        "a framed textile wall hanging mounted for display",
    ),
    "non_textile": (
        "a hard non-textile item made of glass, metal or plastic",
        "a rigid manufactured household object with no visible fabric",
    ),
    "ambiguous": (
        "an indistinct blurred image with no clearly recognizable product",
        "an unclear image with too little detail to recognize the subject",
    ),
}
PATTERNS = {
    "Striped": ("textile with repeating parallel stripes or bands",),
    "Floral": ("textile decorated with a repeating flower or botanical motif",),
    "Geometric": (
        "textile with repeated diamonds, triangles or other geometric motifs",
    ),
    "Abstract": ("textile with irregular abstract shapes or scattered artistic marks",),
    "Solid": ("plain uniform single-colour fabric with no repeating design",),
    "Checked": ("textile with a repeating checkered grid of alternating squares",),
    "unclear_pattern": (
        "a textile surface whose pattern is unclear or difficult to see",
    ),
}


def select(scores, excluded, *, margin):
    ranked = sorted(scores, key=scores.__getitem__, reverse=True)
    first, second = ranked[:2]
    if (
        first in excluded
        or scores[first] < 0.18
        or scores[first] - scores[second] < margin
    ):
        return None
    return first
