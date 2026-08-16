#!/usr/bin/env python3
"""Provision the SuperZoo 2026 campaign in Brevo.

Creates the contact folder, custom attributes, one list per segment, imports the
segment CSVs, and creates each bulk campaign as a DRAFT. Nothing is ever sent —
scheduling and sending stay manual in the Brevo UI, on purpose.

    export BREVO_API_KEY=xkeysib-...
    python3 brevo_setup.py --datadir ../data            # dry run, prints every call
    python3 brevo_setup.py --datadir ../data --execute  # actually provision

Tier A and Tier D are deliberately NOT provisioned as campaigns here. Those go out
one at a time through send_transactional.py so they arrive looking like a person
wrote them. See the drafts for why that distinction matters.
"""

import argparse
import csv
import json
import os
import sys
import urllib.error
import urllib.request

API_BASE = "https://api.brevo.com/v3"

FOLDER_NAME = "SuperZoo 2026"

SENDER = {"name": "Constantine at Pup Choice", "email": "woof@pupchoice.com"}
REPLY_TO = "woof@pupchoice.com"

# Custom contact attributes carried over from the lead workbook so campaigns can
# be filtered and reported on inside Brevo without going back to the spreadsheet.
ATTRIBUTES = {
    "COMPANY": "text",
    "JOB_TITLE": "text",
    "CITY": "text",
    "STATE": "text",
    "COUNTRY": "text",
    "WEBSITE": "text",
    "PHONE": "text",
    "SZ_TIER": "text",
    "SZ_BUCKET": "text",
    "SZ_SEGMENT": "text",
    "SZ_EMAIL_TYPE": "text",
    "SZ_SCAN_TIME": "text",
    "SZ_REVIEW_FLAG": "text",
}

# Segments that get a bulk campaign. The rest are provisioned as lists only.
SEGMENTS = {
    "B_groomers_shelf": {
        "list_name": "SZ26 · Groomers (shelf)",
        "campaigns": [
            ("SZ26 G1 · The thing your clients ask about",
             "The thing your clients ask you about after every groom"),
            ("SZ26 G2 · Retail on a grooming table", "Retail on a grooming table"),
            ("SZ26 G3 · Try them", "Last one from me — want to try them?"),
        ],
    },
    "B_trainers_pro": {
        "list_name": "SZ26 · Trainers (pro program)",
        "campaigns": [
            ("SZ26 T1 · Pro program intro", "A training treat that isn't a compromise"),
            ("SZ26 T2 · Enrolment", "Pup Choice pro program — you're on the list"),
        ],
    },
    "B_general_nurture": {
        "list_name": "SZ26 · General nurture",
        "campaigns": [
            ("SZ26 N1 · Booth follow-up", "From the Pup Choice booth at SuperZoo"),
        ],
    },
    # Lists only — no bulk campaign. See the drafts for the send method.
    "A_retail_buyers": {"list_name": "SZ26 · Tier A retail buyers (1:1 only)", "campaigns": []},
    "A_vet_committee": {"list_name": "SZ26 · Vet — Calusa (manual only)", "campaigns": []},
    "B_vet_staff": {"list_name": "SZ26 · Vet staff (HOLD, do not send)", "campaigns": []},
    "C_creators": {"list_name": "SZ26 · Creators (1:1 only)", "campaigns": []},
    "C_press": {"list_name": "SZ26 · Press (manual only)", "campaigns": []},
    "D_channel_phone_first": {"list_name": "SZ26 · Channel (phone first)", "campaigns": []},
}


class Brevo:
    def __init__(self, api_key, execute):
        self.api_key = api_key
        self.execute = execute

    def call(self, method, path, payload=None):
        if not self.execute:
            body = json.dumps(payload, indent=2)[:600] if payload else ""
            print(f"  DRY RUN {method} {path}")
            if body:
                print("      " + body.replace("\n", "\n      "))
            return {"id": f"<dry-run-{path.strip('/').replace('/', '-')}>"}

        request = urllib.request.Request(
            f"{API_BASE}{path}",
            method=method,
            data=json.dumps(payload).encode() if payload is not None else None,
            headers={
                "api-key": self.api_key,
                "content-type": "application/json",
                "accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(request) as response:
                raw = response.read().decode()
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as error:
            detail = error.read().decode()
            # A duplicate name or attribute is expected on re-runs, not a failure.
            if error.code == 400 and ("already exist" in detail or "duplicate" in detail.lower()):
                print(f"  exists already, skipping: {path}")
                return {}
            print(f"  HTTP {error.code} on {method} {path}\n  {detail}", file=sys.stderr)
            raise


def load_csv(path):
    with open(path, newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def html_body(segment):
    """Placeholder campaign body.

    Brevo campaigns are created as drafts with this stub so the list, sender,
    subject and tracking are all wired up. The approved copy from campaign/drafts
    gets pasted into the Brevo editor before scheduling — reviewing final HTML in
    the editor beats round-tripping it through this script.
    """
    return (
        "<html><body>"
        f"<p>PLACEHOLDER — paste approved copy for {segment} from campaign/drafts/</p>"
        '<p><a href="{{ unsubscribe }}">Unsubscribe</a><br>'
        "Pup Choice, [FULL POSTAL ADDRESS REQUIRED]</p>"
        "</body></html>"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--datadir", default="../data")
    parser.add_argument("--execute", action="store_true",
                        help="actually call the API; without it every call is printed only")
    args = parser.parse_args()

    api_key = os.environ.get("BREVO_API_KEY")
    if args.execute and not api_key:
        sys.exit("BREVO_API_KEY is not set. Export it before running with --execute.")

    brevo = Brevo(api_key, args.execute)

    print("FOLDER")
    folder = brevo.call("POST", "/contacts/folders", {"name": FOLDER_NAME})
    folder_id = folder.get("id")

    print("\nATTRIBUTES")
    for name, attr_type in ATTRIBUTES.items():
        brevo.call("POST", f"/contacts/attributes/normal/{name}", {"type": attr_type})

    print("\nLISTS AND IMPORTS")
    list_ids = {}
    for segment, config in SEGMENTS.items():
        path = os.path.join(args.datadir, f"{segment}.csv")
        if not os.path.exists(path):
            print(f"  no CSV for {segment}, skipping — run segment_leads.py first")
            continue

        contacts = load_csv(path)
        created = brevo.call("POST", "/contacts/lists",
                             {"name": config["list_name"], "folderId": folder_id})
        list_id = created.get("id")
        list_ids[segment] = list_id
        print(f"  {config['list_name']} — {len(contacts)} contacts")

        with open(path, encoding="utf-8") as handle:
            brevo.call("POST", "/contacts/import", {
                "fileBody": handle.read(),
                "listIds": [list_id],
                "updateExistingContacts": True,
                "emptyContactsAttributes": False,
            })

    print("\nCAMPAIGNS (created as drafts — nothing is scheduled or sent)")
    for segment, config in SEGMENTS.items():
        if not config["campaigns"] or segment not in list_ids:
            continue
        for name, subject in config["campaigns"]:
            brevo.call("POST", "/emailCampaigns", {
                "name": name,
                "subject": subject,
                "sender": SENDER,
                "replyTo": REPLY_TO,
                "type": "classic",
                "htmlContent": html_body(segment),
                "recipients": {"listIds": [list_ids[segment]]},
                "tag": "superzoo-2026",
                "inlineImageActivation": False,
            })

    if not args.execute:
        print("\nDry run complete. Nothing was created. Re-run with --execute to provision.")
    else:
        print("\nProvisioned. Every campaign is a DRAFT — paste approved copy, send a test, "
              "then schedule in the Brevo UI.")


if __name__ == "__main__":
    sys.exit(main())
