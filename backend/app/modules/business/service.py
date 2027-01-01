from uuid import UUID

from app.core.profile_database import Connection, ProfileDatabaseError
from app.schemas.business import DISTRICT_PROVINCES, Business, BusinessInput
from app.schemas.profile import PROFILE_COLUMNS, Profile

EDITABLE = (
    "name",
    "business_type",
    "district_code",
    "business_stage",
    "primary_craft",
    "sales_channels",
    "market_experience",
    "objectives",
    "primary_crafts",
    "other_craft_detail",
)
BUSINESS_COLUMNS = (
    "id",
    *EDITABLE,
    "onboarding_completed_at",
    "created_at",
    "updated_at",
    "revision",
)
BUSINESS_FIELDS = ", ".join(BUSINESS_COLUMNS)
SELECT_PROFILE = "SELECT id FROM public.profiles WHERE id = %s"
SELECT_ACCOUNT = (
    f"SELECT {', '.join(f'p.{field}' for field in PROFILE_COLUMNS)}, "
    f"{', '.join(f'b.{field}' for field in BUSINESS_COLUMNS)} "
    "FROM public.profiles AS p LEFT JOIN public.business_profiles AS b "
    "ON b.owner_profile_id = p.id WHERE p.id = %s"
)
SELECT_BUSINESS = f"SELECT {BUSINESS_FIELDS} FROM public.business_profiles WHERE owner_profile_id = %s"
INSERT_BUSINESS = (
    f"INSERT INTO public.business_profiles (owner_profile_id, {', '.join(EDITABLE)}) "
    f"VALUES ({', '.join(['%s'] * (1 + len(EDITABLE)))}) "
    f"ON CONFLICT (owner_profile_id) DO NOTHING RETURNING {BUSINESS_FIELDS}"
)
UPDATE_BUSINESS = (
    "UPDATE public.business_profiles SET "
    f"{', '.join(f'{field} = %s' for field in EDITABLE)} "
    f"WHERE owner_profile_id = %s AND revision = %s RETURNING {BUSINESS_FIELDS}"
)


class BusinessConflict(Exception):
    def __init__(self, code: str, message: str) -> None:
        self.error = (code, message)


def _business(row: tuple) -> Business:
    data = dict(zip(BUSINESS_COLUMNS, row, strict=True))
    return Business(**data, province_code=DISTRICT_PROVINCES[data["district_code"]])


def _values(business: BusinessInput) -> tuple:
    return tuple(getattr(business, field) for field in EDITABLE)


async def _require_profile(conn: Connection, owner: UUID) -> None:
    if await (await conn.execute(SELECT_PROFILE, (owner,))).fetchone() is None:
        raise BusinessConflict("PROFILE_REQUIRED", "Set up your display profile first.")


async def read_account(
    conn: Connection, owner: UUID
) -> tuple[Profile | None, Business | None]:
    row = await (await conn.execute(SELECT_ACCOUNT, (owner,))).fetchone()
    if row is None:
        return None, None
    profile_size = len(PROFILE_COLUMNS)
    profile = Profile(**dict(zip(PROFILE_COLUMNS, row[:profile_size], strict=True)))
    business_row = row[profile_size:]
    return profile, _business(business_row) if business_row[0] is not None else None


async def complete(
    conn: Connection, owner: UUID, business: BusinessInput
) -> tuple[Business, bool]:
    await _require_profile(conn, owner)
    values = _values(business)
    row = await (await conn.execute(INSERT_BUSINESS, (owner, *values))).fetchone()
    if row is not None:
        return _business(row), True

    # At READ COMMITTED this new statement observes a concurrent committed winner.
    row = await (await conn.execute(SELECT_BUSINESS, (owner,))).fetchone()
    if row is None:
        raise ProfileDatabaseError("Completion conflict returned no business.")
    current = _business(row)
    if _values(current) != values:
        raise BusinessConflict(
            "ONBOARDING_ALREADY_COMPLETE",
            "Onboarding is already complete. Reload the saved business.",
        )
    return current, False


async def replace(
    conn: Connection, owner: UUID, business: BusinessInput, expected_revision: int
) -> Business:
    await _require_profile(conn, owner)
    row = await (
        await conn.execute(f"{SELECT_BUSINESS} FOR NO KEY UPDATE", (owner,))
    ).fetchone()
    if row is None:
        raise BusinessConflict("ONBOARDING_REQUIRED", "Complete onboarding first.")
    current = _business(row)
    if current.revision != expected_revision:
        raise BusinessConflict(
            "BUSINESS_VERSION_CONFLICT",
            "Reload and review the latest business profile.",
        )
    values = _values(business)
    if _values(current) == values:
        return current
    row = await (
        await conn.execute(UPDATE_BUSINESS, (*values, owner, expected_revision))
    ).fetchone()
    if row is None:
        raise ProfileDatabaseError("Revision-checked update returned no business.")
    return _business(row)
