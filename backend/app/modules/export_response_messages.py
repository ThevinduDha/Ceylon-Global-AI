"""Versioned application messages. Sinhala and Tamil copy awaits native review."""

from typing import Literal

from app.modules.knowledge_embeddings import Language
from app.schemas.export_response import ClarificationCode, ErrorCode, MessageCode

DetailCode = Literal[
    "COVERAGE_GAP",
    "DEPENDENCY_UNAVAILABLE",
    "ANNEX_UNAVAILABLE",
    "EVIDENCE_GROUP_INCOMPLETE",
    "APPLICABILITY_UNCERTAIN",
    "PROVISION_UNAVAILABLE",
    "EDITION_UNAVAILABLE",
    "REFERENCE_FORMAT_UNSUPPORTED",
    "DOCUMENT_OUTSIDE_CORPUS",
    "UNSUPPORTED_JURISDICTION",
    "UNSUPPORTED_TOPIC",
    "SEMANTIC_UNAVAILABLE",
    "LEXICAL_UNAVAILABLE",
    "RESOURCE_LIMIT",
]
MessageKey = DetailCode | ClarificationCode | ErrorCode | MessageCode
TEMPLATE_VERSION = "export-response-messages-v1"

# Each entry contains English, Sinhala and Tamil interface text, in that order.
MESSAGES: dict[MessageKey, tuple[str, str, str]] = {
    "CLARIFICATION_REQUIRED": (
        "A detail is needed to assess this question.",
        "මෙම ප්‍රශ්නය තක්සේරු කිරීමට තවත් විස්තරයක් අවශ්‍යයි.",
        "இந்தக் கேள்வியை மதிப்பிட இன்னும் ஒரு விவரம் தேவை.",
    ),
    "INSUFFICIENT_EVIDENCE": (
        "The available evidence is insufficient to answer this question.",
        "මෙම ප්‍රශ්නයට පිළිතුරු දීමට දැනට තිබෙන සාක්ෂි ප්‍රමාණවත් නොවේ.",
        "இந்தக் கேள்விக்குப் பதிலளிக்கக் கிடைத்த ஆதாரம் போதவில்லை.",
    ),
    "OUT_OF_SCOPE": (
        "This question falls outside the pilot's coverage of two EU regulatory editions.",
        "මෙම ප්‍රශ්නය යුරෝපා සංගමයේ නියාමන සංස්කරණ දෙකකට සීමා වූ නියමු සේවාවේ විෂය පථයෙන් පිටතයි.",
        "இந்தக் கேள்வி ஐரோப்பிய ஒன்றியத்தின் இரண்டு ஒழுங்குமுறைப் பதிப்புகளைக் கையாளும் முன்னோடிச் சேவையின் வரம்புக்கு வெளியே உள்ளது.",
    ),
    "TARGET_JURISDICTION_REQUIRED": (
        "Which market or jurisdiction is your question about?",
        "ඔබේ ප්‍රශ්නය අදාළ වන්නේ කුමන වෙළෙඳපොළට හෝ අධිකරණ බල ප්‍රදේශයටද?",
        "உங்கள் கேள்வி எந்தச் சந்தை அல்லது அதிகார வரம்பைப் பற்றியது?",
    ),
    "CONFIRM_TARGET_JURISDICTION": (
        "Which single jurisdiction should this assessment use?",
        "මෙම තක්සේරුව සඳහා සලකා බැලිය යුතු එක් බල ප්‍රදේශය කුමක්ද?",
        "இந்த மதிப்பீட்டில் எந்த ஒரு அதிகார வரம்பைக் கருத்தில் கொள்ள வேண்டும்?",
    ),
    "PRODUCT_CATEGORY_REQUIRED": (
        "What type of product is this?",
        "මෙය කුමන වර්ගයේ නිෂ්පාදනයක්ද?",
        "இது எந்த வகைப் பொருள்?",
    ),
    "PRODUCT_MATERIAL_REQUIRED": (
        "Does the product contain any non-textile parts of animal origin?",
        "නිෂ්පාදනයේ සත්ත්ව සම්භවයක් ඇති රෙදිපිළි නොවන කොටස් තිබේද?",
        "பொருளில் விலங்கு மூலத்திலிருந்து பெறப்பட்ட துணி அல்லாத பாகங்கள் உள்ளனவா?",
    ),
    "PRODUCT_USE_REQUIRED": (
        "What is the product's intended use?",
        "නිෂ්පාදනය භාවිත කිරීමට අදහස් කරන්නේ කුමක් සඳහාද?",
        "பொருளை எதற்குப் பயன்படுத்தத் திட்டமிட்டுள்ளீர்கள்?",
    ),
    "SALES_CONTEXT_REQUIRED": (
        "Can you confirm the remaining sales or production details for this product?",
        "මෙම නිෂ්පාදනය ගැන තහවුරු කළ යුතු ඉතිරි අලෙවි හෝ නිෂ්පාදන විස්තර ලබා දිය හැකිද?",
        "இந்தப் பொருளுக்கான மீதமுள்ள விற்பனை அல்லது உற்பத்தி விவரங்களை உறுதிப்படுத்த முடியுமா?",
    ),
    "PRODUCT_FACTS_CONFLICT": (
        "Can you clarify the conflicting product details?",
        "එකිනෙකට නොගැළපෙන නිෂ්පාදන විස්තර පැහැදිලි කළ හැකිද?",
        "முரண்படும் பொருள் விவரங்களைத் தெளிவுபடுத்த முடியுமா?",
    ),
    "REGULATION_REFERENCE_REQUIRED": (
        "Which regulation does your reference belong to?",
        "ඔබ සඳහන් කරන යොමුව අයත් වන්නේ කුමන නියාමනයටද?",
        "நீங்கள் குறிப்பிட்ட மேற்கோள் எந்த ஒழுங்குமுறையைச் சேர்ந்தது?",
    ),
    "COVERAGE_GAP": (
        "The reviewed sources do not cover the detail needed for this question.",
        "මෙම ප්‍රශ්නයට අවශ්‍ය විස්තර සමාලෝචනය කළ මූලාශ්‍රවලින් ආවරණය නොවේ.",
        "இந்தக் கேள்விக்குத் தேவையான விவரம் ஆய்வு செய்யப்பட்ட மூலங்களில் இடம்பெறவில்லை.",
    ),
    "DEPENDENCY_UNAVAILABLE": (
        "A supporting provision needed to assess this question is unavailable.",
        "මෙම ප්‍රශ්නය තක්සේරු කිරීමට අවශ්‍ය ආධාරක විධිවිධානයක් ලබාගත නොහැක.",
        "இந்தக் கேள்வியை மதிப்பிடத் தேவையான துணை விதி ஒன்று கிடைக்கவில்லை.",
    ),
    "ANNEX_UNAVAILABLE": (
        "An annex needed to assess this question is unavailable.",
        "මෙම ප්‍රශ්නය තක්සේරු කිරීමට අවශ්‍ය ඇමුණුමක් ලබාගත නොහැක.",
        "இந்தக் கேள்வியை மதிப்பிடத் தேவையான இணைப்பு ஒன்று கிடைக்கவில்லை.",
    ),
    "EVIDENCE_GROUP_INCOMPLETE": (
        "The complete evidence group could not be included within the assessment limits.",
        "තක්සේරුවේ සීමා තුළ සම්පූර්ණ සාක්ෂි කාණ්ඩය ඇතුළත් කළ නොහැකි විය.",
        "மதிப்பீட்டு வரம்புகளுக்குள் முழு ஆதாரத் தொகுப்பையும் சேர்க்க முடியவில்லை.",
    ),
    "APPLICABILITY_UNCERTAIN": (
        "The available facts do not establish how the evidence applies here.",
        "සාක්ෂි මෙහි අදාළ වන්නේ කෙසේදැයි දැනට තිබෙන කරුණුවලින් තහවුරු කළ නොහැක.",
        "இங்கு ஆதாரம் எவ்வாறு பொருந்தும் என்பதை கிடைத்த தகவல்கள் உறுதிப்படுத்தவில்லை.",
    ),
    "PROVISION_UNAVAILABLE": (
        "The referenced provision is unavailable in the reviewed material.",
        "සඳහන් කළ විධිවිධානය සමාලෝචනය කළ ලේඛනවලින් ලබාගත නොහැක.",
        "குறிப்பிட்ட விதி ஆய்வு செய்யப்பட்ட ஆவணங்களில் கிடைக்கவில்லை.",
    ),
    "EDITION_UNAVAILABLE": (
        "The referenced edition is unavailable in the reviewed collection.",
        "සඳහන් කළ සංස්කරණය සමාලෝචනය කළ එකතුවෙහි ලබාගත නොහැක.",
        "குறிப்பிட்ட பதிப்பு ஆய்வு செய்யப்பட்ட தொகுப்பில் கிடைக்கவில்லை.",
    ),
    "REFERENCE_FORMAT_UNSUPPORTED": (
        "The supplied reference format could not be resolved.",
        "ලබා දුන් යොමු ආකෘතිය හඳුනාගත නොහැකි විය.",
        "அளிக்கப்பட்ட மேற்கோள் வடிவத்தைப் புரிந்துகொள்ள முடியவில்லை.",
    ),
    "DOCUMENT_OUTSIDE_CORPUS": (
        "The referenced document falls outside the reviewed collection.",
        "සඳහන් කළ ලේඛනය සමාලෝචනය කළ එකතුවට අයත් නොවේ.",
        "குறிப்பிட்ட ஆவணம் ஆய்வு செய்யப்பட்ட தொகுப்புக்கு வெளியே உள்ளது.",
    ),
    "UNSUPPORTED_JURISDICTION": (
        "The requested jurisdiction is outside this pilot.",
        "ඉල්ලා ඇති බල ප්‍රදේශය මෙම නියමු සේවාවට අයත් නොවේ.",
        "கோரப்பட்ட அதிகார வரம்பு இந்த முன்னோடிச் சேவையில் உள்ளடங்கவில்லை.",
    ),
    "UNSUPPORTED_TOPIC": (
        "The requested topic is outside this pilot.",
        "ඉල්ලා ඇති මාතෘකාව මෙම නියමු සේවාවට අයත් නොවේ.",
        "கோரப்பட்ட தலைப்பு இந்த முன்னோடிச் சேவையில் உள்ளடங்கவில்லை.",
    ),
    "SEMANTIC_UNAVAILABLE": (
        "Meaning-based retrieval was unavailable.",
        "අර්ථය මත පදනම් වූ සෙවුම ලබාගත නොහැකි විය.",
        "பொருள் அடிப்படையிலான தேடல் கிடைக்கவில்லை.",
    ),
    "LEXICAL_UNAVAILABLE": (
        "Term-based retrieval was unavailable.",
        "පද මත පදනම් වූ සෙවුම ලබාගත නොහැකි විය.",
        "சொல் அடிப்படையிலான தேடல் கிடைக்கவில்லை.",
    ),
    "RESOURCE_LIMIT": (
        "The assessment could not consider all details within its limits.",
        "තක්සේරුවේ සීමා තුළ සියලුම විස්තර සලකා බැලිය නොහැකි විය.",
        "மதிப்பீட்டு வரம்புகளுக்குள் எல்லா விவரங்களையும் பரிசீலிக்க முடியவில்லை.",
    ),
    "SERVICE_UNAVAILABLE": (
        "The assessment could not be completed. Please try again.",
        "තක්සේරුව සම්පූර්ණ කළ නොහැකි විය. කරුණාකර නැවත උත්සාහ කරන්න.",
        "மதிப்பீட்டை நிறைவு செய்ய முடியவில்லை. மீண்டும் முயலுங்கள்.",
    ),
    "RETRIEVAL_UNAVAILABLE": (
        "Evidence retrieval or verification is currently unavailable. Please try again.",
        "සාක්ෂි ලබාගැනීම හෝ සත්‍යාපනය දැනට ලබාගත නොහැක. කරුණාකර නැවත උත්සාහ කරන්න.",
        "ஆதாரத்தைப் பெறவோ சரிபார்க்கவோ தற்போது முடியவில்லை. மீண்டும் முயலுங்கள்.",
    ),
    "GENERATION_UNAVAILABLE": (
        "The service cannot deliver a supported answer right now.",
        "දැනට සාක්ෂි සහිත පිළිතුරක් ලබා දීමට සේවාවට නොහැක.",
        "தற்போது ஆதாரத்துடன் ஒரு பதிலை வழங்க முடியவில்லை.",
    ),
    "QUERY_TOO_LONG": (
        "Please shorten the question while keeping the facts that affect it.",
        "අදාළ කරුණු තබාගෙන ප්‍රශ්නය කෙටි කරන්න.",
        "முக்கிய விவரங்களை வைத்துக்கொண்டு கேள்வியைச் சுருக்குங்கள்.",
    ),
}


def message(code: MessageKey, language: Language) -> str:
    return MESSAGES[code][{"en": 0, "si": 1, "ta": 2}[language]]
