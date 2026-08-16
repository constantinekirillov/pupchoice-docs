#!/usr/bin/env python3
"""Send the Tier A / Tier D / creator emails one at a time via Brevo's
transactional API, so they arrive shaped like a personal email rather than a
marketing blast.

    export BREVO_API_KEY=xkeysib-...
    python3 send_transactional.py --csv ../data/A_retail_buyers.csv \
        --body ../drafts/bodies/A1.txt --subject "Pup Choice — following up from SuperZoo"

Defaults to a dry run that prints the fully merged email for every recipient.
Read them before you pass --execute; a merge fault at this tier is expensive.

No open tracking, no click tracking, no campaign footer. That is the point.
"""

import argparse
import csv
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

import approval

API_URL = "https://api.brevo.com/v3/smtp/email"

SENDER = {"name": "Constantine Kyrylov", "email": "woof@pupchoice.com"}

MERGE = re.compile(r"\{\{\s*contact\.([A-Z_]+)(?:\s*\|\s*default\s*:\s*\"([^\"]*)\")?\s*\}\}")


def merge(template, row):
    """Resolve {{ contact.FIELD }} and {{ contact.FIELD | default : "x" }}."""
    def substitute(match):
        field, fallback = match.group(1), match.group(2) or ""
        return (row.get(field) or "").strip() or fallback
    return MERGE.sub(substitute, template)


def to_html(text):
    paragraphs = [p.strip().replace("\n", "<br>") for p in text.strip().split("\n\n") if p.strip()]
    return "<html><body>" + "".join(f"<p>{p}</p>" for p in paragraphs) + "</body></html>"


def send(api_key, payload):
    request = urllib.request.Request(
        API_URL,
        method="POST",
        data=json.dumps(payload).encode(),
        headers={"api-key": api_key, "content-type": "application/json",
                 "accept": "application/json"},
    )
    with urllib.request.urlopen(request) as response:
        return json.loads(response.read().decode() or "{}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", required=True, help="segment CSV from segment_leads.py")
    parser.add_argument("--body", required=True, help="plain-text email body with merge tags")
    parser.add_argument("--subject", required=True)
    parser.add_argument("--tag", default="superzoo-2026-1to1")
    parser.add_argument("--delay", type=float, default=20.0,
                        help="seconds between sends; a burst of 39 identical-shaped "
                             "messages looks like exactly what we're trying not to look like")
    parser.add_argument("--skip-flagged", action="store_true",
                        help="skip rows with SZ_REVIEW_FLAG containing 'possibly non-dog'")
    parser.add_argument("--execute", action="store_true")
    args = parser.parse_args()

    api_key = os.environ.get("BREVO_API_KEY")
    if args.execute and not api_key:
        sys.exit("BREVO_API_KEY is not set. Export it before running with --execute.")

    with open(args.body, encoding="utf-8") as handle:
        template = handle.read()
    with open(args.csv, newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))

    # Read the segment off the rows themselves rather than the filename, so a
    # renamed or hand-edited CSV can't route around the approval gate.
    segments = {row.get("SZ_SEGMENT") for row in rows}
    if args.execute:
        if len(segments) != 1:
            sys.exit(f"CSV mixes segments {sorted(segments)} — approval is per segment. "
                     "Send one segment at a time.")
        approver = approval.guard(segments.pop())
        print(f"Approved by {approver}. Sending {len(rows)} emails.\n")

    sent = skipped = 0
    for row in rows:
        if args.skip_flagged and "possibly non-dog" in (row.get("SZ_REVIEW_FLAG") or ""):
            print(f"SKIP  {row['EMAIL']} — {row['SZ_REVIEW_FLAG']}")
            skipped += 1
            continue

        text = merge(template, row)
        subject = merge(args.subject, row)

        if "{{" in text or "{{" in subject:
            print(f"SKIP  {row['EMAIL']} — unresolved merge tag, fix the template", file=sys.stderr)
            skipped += 1
            continue

        payload = {
            "sender": SENDER,
            "to": [{"email": row["EMAIL"],
                    "name": f"{row['FIRSTNAME']} {row['LASTNAME']}".strip()}],
            "replyTo": SENDER,
            "subject": subject,
            "textContent": text,
            "htmlContent": to_html(text),
            "tags": [args.tag],
        }

        if not args.execute:
            print("=" * 78)
            print(f"To: {payload['to'][0]['name']} <{row['EMAIL']}>  ({row['COMPANY']})")
            print(f"Subject: {subject}\n")
            print(text)
            sent += 1
            continue

        result = send(api_key, payload)
        print(f"SENT  {row['EMAIL']}  {result.get('messageId', '')}")
        sent += 1
        time.sleep(args.delay)

    verb = "would send" if not args.execute else "sent"
    print(f"\n{verb} {sent}, skipped {skipped}")
    if not args.execute:
        print("Dry run — nothing was sent. Re-run with --execute when the copy is approved.")


if __name__ == "__main__":
    sys.exit(main())
