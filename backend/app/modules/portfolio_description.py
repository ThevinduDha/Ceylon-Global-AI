"""Bounded offline descriptions using only explicitly selected artisan facts."""

import json
from typing import Protocol

from pydantic import ValidationError

from app.modules.export_generation import FixturePrompt, GenerationRejected
from app.schemas.portfolio import PortfolioDescriptionDraft, PortfolioDescriptionRequest

CRAFT = {
    "batik": {
        "en": "batik textiles",
        "si": "බතික් රෙදිපිළි",
        "ta": "பத்திக் துணிகள்",
    },
    "handloom": {
        "en": "handloom textiles",
        "si": "අත්යන්ත්‍ර රෙදිපිළි",
        "ta": "கைத்தறித் துணிகள்",
    },
    "other_handmade_textile": {
        "en": "handmade textiles",
        "si": "අතින් සාදන රෙදිපිළි",
        "ta": "கையால் செய்யப்பட்ட துணிகள்",
    },
}
CATEGORY = {
    "textile_fabric": {"en": "fabrics", "si": "රෙදි වර්ග", "ta": "துணி வகைகள்"},
    "apparel": {"en": "clothing", "si": "ඇඟලුම්", "ta": "ஆடைகள்"},
    "accessory": {"en": "accessories", "si": "උපාංග", "ta": "அணிகலன்கள்"},
    "home_textile": {
        "en": "home textiles",
        "si": "ගෘහස්ථ රෙදිපිළි",
        "ta": "வீட்டுப் பயன்பாட்டுத் துணிகள்",
    },
    "other_textile": {"en": "textile items", "si": "රෙදිපිළි භාණ්ඩ", "ta": "துணிப் பொருட்கள்"},
}
MATERIAL = {
    "cotton": {"en": "cotton", "si": "කපු", "ta": "பருத்தி"},
    "silk": {"en": "silk", "si": "සේද", "ta": "பட்டு"},
    "linen": {"en": "linen", "si": "ලිනන්", "ta": "லினன்"},
    "rayon": {"en": "rayon", "si": "රේයෝන්", "ta": "ரேயான்"},
    "wool": {"en": "wool", "si": "ලොම්", "ta": "கம்பளி"},
    "synthetic_fibre": {"en": "synthetic fibre", "si": "කෘත්‍රිම තන්තු", "ta": "செயற்கை நார்"},
    "other": {"en": None, "si": None, "ta": None},
}
INTRODUCTIONS = {
    "en": ("We make {craft}.", "Our work focuses on {craft}."),
    "si": ("අපි {craft} සාදන්නෙමු.", "අපගේ කාර්යය {craft} නිර්මාණය කිරීමයි."),
    "ta": ("நாங்கள் {craft} தயாரிக்கிறோம்.", "{craft} தயாரிப்பதில் கவனம் செலுத்துகிறோம்."),
}
PRODUCTS = {
    "en": (
        "Our collection includes {category}.",
        "Among the items we make are {category}.",
    ),
    "si": ("අපගේ එකතුවට {category} ඇතුළත් වේ.", "අප සාදන නිෂ්පාදන අතර {category} ද ඇත."),
    "ta": ("எங்கள் தொகுப்பில் {category} உள்ளன.", "நாங்கள் தயாரிப்பவற்றில் {category} அடங்கும்."),
}
MATERIALS = {
    "en": ("We work with {material}.", "{material} is among the materials we use."),
    "si": ("අපි {material} භාවිත කරමු.", "අප භාවිත කරන ද්‍රව්‍ය අතර {material} ද ඇත."),
    "ta": (
        "நாங்கள் {material} பயன்படுத்துகிறோம்.",
        "நாங்கள் பயன்படுத்தும் பொருட்களில் {material} அடங்கும்.",
    ),
}
SYSTEM = (
    "Write a short artisan portfolio introduction in the requested language. "
    "Use only the verified selection in the JSON data. Choose suitable wording "
    "and order from the permitted structured output. Do not add claims."
)


def permitted_wording(request: PortfolioDescriptionRequest) -> tuple[str, ...]:
    language = request.language
    craft = CRAFT[request.craft][language]
    category = CATEGORY[request.category][language] if request.category else None
    material = MATERIAL[request.material][language] if request.material else None
    choices = []
    for index, introduction in enumerate(INTRODUCTIONS[language]):
        start = introduction.format(craft=craft)
        details = []
        if category:
            details.append(PRODUCTS[language][index].format(category=category))
        if material:
            details.append(MATERIALS[language][index].format(material=material))
        choices.append(" ".join([start, *details]))
        if len(details) > 1:
            choices.append(" ".join([start, *reversed(details)]))
    return tuple(choices)


class DescriptionWorker(Protocol):
    async def draft(
        self,
        prompt: FixturePrompt,
        *,
        deadline: float,
        compact_choices: tuple[str, ...],
    ) -> bytes: ...


async def generate(
    worker: DescriptionWorker, request: PortfolioDescriptionRequest, deadline: float
) -> PortfolioDescriptionDraft:
    wording = permitted_wording(request)
    # The transport meters the owner-selected facts with its existing grounded-input budget.
    data = {
        "language": request.language,
        "evidence": request.model_dump(
            include={"craft", "category", "material"}, exclude_none=True
        ),
    }
    raw = await worker.draft(
        FixturePrompt("portfolio-description-v1", SYSTEM, json.dumps(data), 224),
        deadline=deadline,
        compact_choices=tuple(
            PortfolioDescriptionDraft(
                language=request.language, description=text
            ).model_dump_json()
            for text in wording
        ),
    )
    try:
        result = PortfolioDescriptionDraft.model_validate_json(raw)
    except ValidationError:
        raise GenerationRejected("structure") from None
    if result.language != request.language or result.description not in wording:
        raise GenerationRejected("support")
    return result
