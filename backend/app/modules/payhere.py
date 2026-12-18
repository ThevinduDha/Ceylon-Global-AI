"""PayHere sandbox checkout and signed notification protocol."""

import hashlib
import hmac
import re
from decimal import Decimal, InvalidOperation
from urllib.parse import urlsplit
from uuid import UUID

from app.core.config import Settings

CHECKOUT_URL = "https://sandbox.payhere.lk/pay/checkout"
STATUSES = {
    "2": "verified",
    "0": "pending",
    "-1": "cancelled",
    "-2": "failed",
    "-3": "chargeback",
}


def enabled(config: Settings) -> bool:
    try:
        callback = urlsplit(config.payhere_notify_url)
    except ValueError:
        return False
    return bool(
        config.payhere_sandbox_enabled
        and (config.environment == "development" or config.staging_enabled)
        and config.payhere_merchant_id.isascii()
        and config.payhere_merchant_id.isdigit()
        and config.payhere_merchant_secret.get_secret_value()
        and config.payment_db_password.get_secret_value()
        and callback.scheme == "https"
        and callback.hostname
        and "." in callback.hostname
        and callback.username is None
        and callback.password is None
        and not callback.query
        and not callback.fragment
        and config.payhere_return_origin in config.allowed_request_origins
        and (
            not config.staging_enabled or callback.path == "/marketplace/payhere/notify"
        )
    )


def digest(value: str) -> str:
    return hashlib.md5(value.encode("utf-8"), usedforsecurity=False).hexdigest().upper()


def signature(config: Settings, *fields: str) -> str:
    return digest(
        "".join(fields) + digest(config.payhere_merchant_secret.get_secret_value())
    )


def checkout(config: Settings, order: dict) -> dict | None:
    if (
        not enabled(config)
        or order["payment_status"] != "pending"
        or order["provider_reference"]
    ):
        return None
    amount = f"{Decimal(order['total']):.2f}"
    origin = config.payhere_return_origin
    fields = {
        "merchant_id": config.payhere_merchant_id,
        "order_id": order["reference"],
        "items": order["snapshot"]["name"],
        "amount": amount,
        "currency": order["currency"],
        "return_url": origin + "/buyer/dashboard?view=orders",
        "cancel_url": origin + "/buyer/dashboard?view=orders",
        "notify_url": config.payhere_notify_url,
        # Fixed fictional identity for sandbox demonstrations.
        "first_name": "Sandbox",
        "last_name": "Buyer",
        "email": "buyer@example.com",
        "phone": "0770000000",
        "address": "Demonstration address",
        "city": "Colombo",
        "country": "Sri Lanka",
    }
    fields["hash"] = signature(
        config, fields["merchant_id"], fields["order_id"], amount, fields["currency"]
    )
    return {"url": CHECKOUT_URL, "fields": fields}


def verify_notification(config: Settings, fields: dict[str, str]):
    if not enabled(config):
        return None
    try:
        merchant, reference, amount, currency, status, proof, payment = (
            fields[key]
            for key in (
                "merchant_id",
                "order_id",
                "payhere_amount",
                "payhere_currency",
                "status_code",
                "md5sig",
                "payment_id",
            )
        )
        order = UUID(reference)
        if not re.fullmatch(r"[0-9]{1,16}\.[0-9]{2}", amount):
            return None
        value = Decimal(amount)
        if (
            merchant != config.payhere_merchant_id
            or str(order) != reference
            or not value.is_finite()
            or value <= 0
            or amount != f"{value:.2f}"
            or currency not in {"LKR", "USD"}
            or status not in STATUSES
            or not payment.isascii()
            or not payment.isalnum()
            or len(payment) > 100
            or not hmac.compare_digest(
                proof, signature(config, merchant, reference, amount, currency, status)
            )
        ):
            return None
        return order, value, currency, STATUSES[status], payment
    except (KeyError, ValueError, InvalidOperation, TypeError):
        return None
