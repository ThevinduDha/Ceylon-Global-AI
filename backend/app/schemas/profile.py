from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

PROFILE_COLUMNS = ("id", "full_name", "created_at", "updated_at")
NAME_SPACE = (
    "\u0009\u000a\u000b\u000c\u000d\u0020\u0085\u00a0\u1680"
    "\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a"
    "\u2028\u2029\u202f\u205f\u3000"
)


class Profile(BaseModel):
    id: UUID
    full_name: str
    created_at: datetime
    updated_at: datetime


def normalize_name(value: str) -> str:
    name = value.strip(NAME_SPACE)
    if not 1 <= len(name) <= 100 or any(
        char == "\0" or 0xD800 <= ord(char) <= 0xDFFF for char in name
    ):
        raise ValueError("Enter a valid name.")
    return name
