"""Password demo must never silently replace ordinary OTP or hosted guards."""

import pytest

from app.core.config import Settings


@pytest.mark.parametrize(
    "overrides, expected",
    [
        ({}, False),
        ({"local_password_signup": True}, False),
        ({"local_auth": True, "local_password_signup": True}, False),
        (
            {
                "local_auth": True,
                "local_actor_access": True,
                "local_password_signup": True,
            },
            True,
        ),
        (
            {
                "environment": "production",
                "local_auth": True,
                "local_actor_access": True,
                "local_password_signup": True,
            },
            False,
        ),
        (
            {
                "hosted_staging": True,
                "local_auth": True,
                "local_actor_access": True,
                "local_password_signup": True,
            },
            False,
        ),
        ({"environment": "staging", "hosted_staging": True}, False),
        (
            {
                "environment": "staging",
                "hosted_staging": True,
                "staging_password_signup": True,
            },
            True,
        ),
    ],
)
def test_explicit_password_demo_boundaries(overrides, expected):
    settings = Settings(_env_file=None, **overrides)
    assert settings.password_signup_enabled is expected
