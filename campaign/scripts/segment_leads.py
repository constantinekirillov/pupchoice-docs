#!/usr/bin/env python3
"""Turn the SuperZoo 2026 lead workbook into Brevo-ready segment CSVs.

Reads the lead intelligence workbook, applies the suppression rules and the
Pup-Choice-specific segment logic, and writes one CSV per Brevo list plus a
suppression report.

    python3 segment_leads.py --workbook path/to/SuperZoo_2026_Lead_Intelligence.xlsx \
        --outdir ../data

Output CSVs contain lead PII and are gitignored. Never commit them.
"""

import argparse
import csv
import os
import re
import sys
from collections import Counter, defaultdict

import openpyxl

# Pup Choice is a dog-only supplement and treat brand. These company-name
# signals mean the lead most likely buys for a non-dog category and needs a
# human to look before we mail them a dog pitch.
NON_DOG_SIGNALS = (
    "aquarium", "aquatic", "reef", "exotic", "reptile", "bird", "feather",
    "equine", "horse", "poultry", "coral", "fish",
)

# Our own people scanned our own booth. They are in the file.
OWN_DOMAINS = ("brainiacbrands.com", "pupchoice.com")

ROLE_INBOX = re.compile(r"^(info|sales|hello|admin|support|contact|orders|office)@", re.I)

# Buckets that are never sent a buying pitch.
NOT_CUSTOMERS = {"Brand / Supplier"}

OUT_COLUMNS = [
    "EMAIL", "FIRSTNAME", "LASTNAME", "COMPANY", "JOB_TITLE", "CITY", "STATE",
    "COUNTRY", "WEBSITE", "PHONE", "SZ_TIER", "SZ_BUCKET", "SZ_SEGMENT",
    "SZ_EMAIL_TYPE", "SZ_SCAN_TIME", "SZ_REVIEW_FLAG",
]


def clean(value):
    """Strip whitespace and repair the source export's apostrophe fault.

    The badge export wrote '?' where an apostrophe belonged, so "Aly?s Grooming"
    reaches us instead of "Aly's Grooming". Merging that raw would send a lead
    their own company name misspelled.
    """
    if value is None:
        return ""
    text = str(value).strip()
    text = re.sub(r"(?<=[A-Za-z])\?(?=[a-z])", "’", text)
    return text


def load_rows(workbook_path):
    wb = openpyxl.load_workbook(workbook_path, data_only=True)
    ws = wb["ALL LEADS"]
    header = [clean(c) for c in next(ws.iter_rows(min_row=3, max_row=3, values_only=True))]
    rows = []
    for raw in ws.iter_rows(min_row=4, values_only=True):
        if not raw[0]:
            continue
        rows.append({k: clean(v) for k, v in zip(header, raw)})
    return rows


def suppression_reason(row, seen_emails):
    """Return why this lead must not be mailed, or None if it is sendable."""
    email = row["Email Address"].lower()

    if not email:
        return "no email address on the badge scan"
    if any(domain in email for domain in OWN_DOMAINS):
        return "our own team — Pup Choice staff scanned at our own booth"
    if email in seen_emails:
        return "duplicate email, already counted once"
    if row["Bucket"] in NOT_CUSTOMERS:
        return "brand/supplier — manufacturer, packaging or ingredient house, not a customer"
    # A phone number in the Company Name field only makes the record unusable when
    # nothing else identifies the company. A corporate email domain does identify it
    # — dropping those cost us a franchise-chain GM on the first pass.
    if re.fullmatch(r"[\d\s\-()]+", row["Company Name"] or ""):
        if row["Email Type"] == "Corporate":
            return None
        return "company name field is a phone number and the email is personal — unidentifiable"
    return None


def review_flag(row):
    """Non-blocking warnings a human should read before the send goes out."""
    flags = []
    company = row["Company Name"].lower()
    if any(sig in company for sig in NON_DOG_SIGNALS):
        flags.append("possibly non-dog category")
    if ROLE_INBOX.match(row["Email Address"]):
        flags.append("role inbox, not a person")
    if row["Email Type"] == "Personal":
        flags.append("personal email domain")
    return "; ".join(flags)


def segment_of(row):
    """Assign the Brevo segment.

    Groomers and trainers are segmented by BUCKET, not tier: the playbook treats
    every groomer as a potential shelf and every trainer as an amplifier
    regardless of how senior their title is.
    """
    bucket, tier = row["Bucket"], row["Tier"]

    if bucket == "Distributor / Channel":
        return "D_channel_phone_first"
    if bucket == "Creator / Media":
        return "C_press" if "wattglobal" in row["Email Address"].lower() else "C_creators"
    if bucket == "Grooming":
        return "B_groomers_shelf"
    if bucket == "Training / Boarding":
        return "B_trainers_pro"
    if bucket == "Veterinary":
        return "A_vet_committee" if tier.startswith("A") else "B_vet_staff"
    if tier.startswith("A"):
        return "A_retail_buyers"
    return "B_general_nurture"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workbook", required=True)
    parser.add_argument("--outdir", default="../data")
    args = parser.parse_args()

    rows = load_rows(args.workbook)
    os.makedirs(args.outdir, exist_ok=True)

    segments = defaultdict(list)
    suppressed = []
    seen_emails = set()

    for row in rows:
        reason = suppression_reason(row, seen_emails)
        if reason:
            suppressed.append((row, reason))
            continue

        email = row["Email Address"].lower()
        seen_emails.add(email)
        segment = segment_of(row)
        segments[segment].append({
            "EMAIL": email,
            "FIRSTNAME": row["First Name"],
            "LASTNAME": row["Last Name"],
            "COMPANY": row["Company Name"],
            "JOB_TITLE": row["Title"],
            "CITY": row["Address City"],
            "STATE": row["Address State"],
            "COUNTRY": row["Address Country"],
            "WEBSITE": row["Website"],
            "PHONE": row["Phone Number"],
            "SZ_TIER": row["Tier"],
            "SZ_BUCKET": row["Bucket"],
            "SZ_SEGMENT": segment,
            "SZ_EMAIL_TYPE": row["Email Type"],
            "SZ_SCAN_TIME": row["Scan Time"],
            "SZ_REVIEW_FLAG": review_flag(row),
        })

    for segment, contacts in sorted(segments.items()):
        path = os.path.join(args.outdir, f"{segment}.csv")
        with open(path, "w", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=OUT_COLUMNS)
            writer.writeheader()
            writer.writerows(contacts)

    path = os.path.join(args.outdir, "_suppressed.csv")
    with open(path, "w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(["Email", "First Name", "Last Name", "Company", "Bucket", "Reason"])
        for row, reason in suppressed:
            writer.writerow([row["Email Address"], row["First Name"], row["Last Name"],
                             row["Company Name"], row["Bucket"], reason])

    print(f"{len(rows)} leads read\n")
    print("SEGMENTS")
    for segment, contacts in sorted(segments.items()):
        flagged = sum(1 for c in contacts if c["SZ_REVIEW_FLAG"] and "possibly non-dog" in c["SZ_REVIEW_FLAG"])
        note = f"  ({flagged} flagged possibly non-dog)" if flagged else ""
        print(f"  {segment:<26} {len(contacts):3d}{note}")
    print(f"\n  {'sendable total':<26} {sum(len(c) for c in segments.values()):3d}")

    print("\nSUPPRESSED")
    for reason, count in Counter(reason for _, reason in suppressed).most_common():
        print(f"  {count:3d}  {reason}")
    print(f"\n  {len(suppressed):3d}  total suppressed")
    print(f"\nWrote CSVs to {os.path.abspath(args.outdir)}")


if __name__ == "__main__":
    sys.exit(main())
