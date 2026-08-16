"""Sending gate.

Every path that puts mail in front of a real lead calls require_approval() first.
Approval lives in campaign/approval.json, is edited by hand, and is auditable in
git history — so "who approved this send, and when" has an answer that isn't
someone's memory of a conversation.
"""

import json
import os
import sys

APPROVAL_PATH = os.path.join(os.path.dirname(__file__), "..", "approval.json")


class NotApproved(Exception):
    pass


def load():
    with open(APPROVAL_PATH, encoding="utf-8") as handle:
        return json.load(handle)


def require_approval(segment):
    """Raise unless this segment is explicitly approved and signed off.

    Both conditions must hold: the segment flag is true, and approved_by names a
    person. A lone true flag with no name attached is treated as an accident.
    """
    try:
        approval = load()
    except FileNotFoundError:
        raise NotApproved(
            f"approval.json is missing at {os.path.abspath(APPROVAL_PATH)}. "
            "Nothing can send without it."
        )

    approver = (approval.get("approved_by") or "").strip()
    if not approver:
        raise NotApproved(
            "approval.json has no approved_by. Set it to the name of whoever is "
            "signing off on this send, along with approved_at."
        )

    if segment not in approval.get("segments", {}):
        raise NotApproved(
            f"segment '{segment}' is not listed in approval.json. Add it explicitly "
            "rather than sending to a segment nobody has reviewed."
        )

    if not approval["segments"][segment]:
        approved = [s for s, ok in approval["segments"].items() if ok] or ["none"]
        raise NotApproved(
            f"segment '{segment}' is not approved. Currently approved: {', '.join(approved)}.\n"
            f"To approve it, set segments.{segment} to true in approval.json."
        )

    return approver


def guard(segment):
    """require_approval, but exit cleanly with the reason instead of a traceback."""
    try:
        return require_approval(segment)
    except NotApproved as reason:
        print(f"\nBLOCKED — nothing was sent.\n{reason}\n", file=sys.stderr)
        sys.exit(2)
