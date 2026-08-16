#!/usr/bin/env python3
"""Build tonight's Tier-1 list: distributors, channel partners and multi-store buyers.

This is a one-shot send to the highest-value leads in the file, so the audience is an
explicit allowlist keyed on company and job title, never on a rule. Rules are right for 223 leads
and wrong for 18 — a mis-bucketed row here costs a relationship we only get to open once.

    python3 build_tonight_list.py --workbook /path/to/leads.xlsx --outdir ../data

Writes data/T1_tonight.csv (gitignored) and reports any allowlist entry without a unique match.
"""

import argparse
import csv
import os
import sys

from segment_leads import load_rows, clean, OUT_COLUMNS

# Leads are selected by company and job title, never by email address. This repo is
# public, so no lead's contact details live in it — the addresses are read out of your
# local copy of the workbook at run time and written to gitignored CSVs.
#
# `company` matches a case-insensitive substring of Company Name; `domain` matches the
# email domain instead, for rows where the badge export corrupted the company field.
ALLOWLIST = [
    # --- Distributors and channel partners (Tier D, all but Gollon Brothers) ---
    {"company": "southeast pet",        "title": "purchasing agent",
     "why": "Southeast Pet — distributor since 1975, 6-state coverage. Best lead in the file."},
    {"company": "cooperative feed",     "title": "category manager",
     "why": "Co-operative Feed Dealers — Category Manager, the title that decides listings."},
    {"company": "procurepoint",         "title": "director of brand sourcing",
     "why": "ProcurePoint Partners — brand sourcing agency."},
    {"company": "harvest group",        "title": "vice president",
     "why": "Harvest Group — national retail broker."},
    {"company": "harvest group",        "title": "accounts director",
     "why": "Harvest Group — second contact, same firm."},
    {"company": "pacific nw pet",       "title": "owner",
     "why": "Pacific NW Pet Marketing — manufacturer's rep group."},
    {"company": "amazon",               "title": "account executive",
     "why": "Amazon — Account Executive, Pet. Our primary channel."},
    {"company": "tiktok shop",          "title": "tiktok shop partner",
     "why": "TikTok Shop via Bamboo eCommerce — channel we have no presence on."},
    {"company": "sellerslice",          "title": "amazon growth account manager",
     "why": "SellerSlice — Amazon growth agency."},
    {"company": "food export",          "title": "liaison",
     "why": "Food Export USA — export channel resource."},

    # --- Chains and multi-store retail ---
    {"company": "animates",             "title": "senior category manager",
     "why": "Animates — largest NZ pet retail chain, Senior Category Manager."},
    {"domain": "earthwisepet.com",      "title": "general manager",
     "why": "Earthwise Pet — General Manager, national franchise chain.",
     "company_override": "Earthwise Pet"},
    {"company": "earthwise pet",        "title": "owner",
     "why": "Earthwise Pet — owner, Meridian ID location."},
    {"company": "belt fed",             "title": "cfo",
     "why": "Belt Fed Kennel Supply — 2-store indie, working-dog and raw focus."},
    {"company": "kajo",                 "title": "owner",
     "why": "KaJo Pets — family e-commerce retailer, ~20 staff."},
    {"company": "a&a pet supply",       "title": "president",
     "why": "A&A Pet Supply — largest indie in Summit County CO."},
    {"company": "what's up dog",        "title": "coo",
     "why": "What's Up Dog? — COO title implies multi-location."},
    {"company": "dogs etc",             "title": "founder/ceo",
     "why": "Dogs Etc. — Founder/CEO, dog-specialty retail."},
]

# Deliberately held back from tonight, recorded so the reasoning survives.
EXCLUDED = [
    ("Gollon Brothers",   "live-bait/aquatics wholesaler. We are dog-only."),
    ("Earthwise Norfolk", "same store as the GM, who outranks. One email per location."),
    ("Calusa Veterinary", "needs the vet-channel decision first, and a different email."),
    ("BLVD Aquarium",     "non-dog category."),
    ("Pan Ocean Aquarium", "non-dog category."),
]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workbook", required=True)
    parser.add_argument("--outdir", default="../data")
    args = parser.parse_args()

    rows = load_rows(args.workbook)

    def find(rule):
        """The one workbook row matching this rule, or None if it isn't unique."""
        hits = []
        for row in rows:
            email = (row["Email Address"] or "").strip().lower()
            if not email:
                continue
            if rule["title"].lower() not in (row["Title"] or "").lower():
                continue
            if "domain" in rule:
                if not email.endswith("@" + rule["domain"]):
                    continue
            elif rule["company"].lower() not in (row["Company Name"] or "").lower():
                continue
            hits.append(row)
        return hits[0] if len(hits) == 1 else None

    selected, missing = [], []
    for rule in ALLOWLIST:
        row = find(rule)
        if row is None:
            missing.append(rule.get("company") or rule.get("domain"))
            continue
        email = row["Email Address"].strip().lower()
        selected.append({
            "EMAIL": email,
            "FIRSTNAME": row["First Name"],
            "LASTNAME": row["Last Name"],
            "COMPANY": rule.get("company_override") or row["Company Name"],
            "JOB_TITLE": row["Title"],
            "CITY": row["Address City"],
            "STATE": row["Address State"],
            "COUNTRY": row["Address Country"],
            "WEBSITE": row["Website"],
            "PHONE": row["Phone Number"],
            "SZ_TIER": row["Tier"],
            "SZ_BUCKET": row["Bucket"],
            "SZ_SEGMENT": "T1_tonight",
            "SZ_EMAIL_TYPE": row["Email Type"],
            "SZ_SCAN_TIME": row["Scan Time"],
            "SZ_REVIEW_FLAG": rule["why"],
        })

    os.makedirs(args.outdir, exist_ok=True)
    path = os.path.join(args.outdir, "T1_tonight.csv")
    with open(path, "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=OUT_COLUMNS)
        writer.writeheader()
        writer.writerows(selected)

    print(f"TONIGHT'S LIST — {len(selected)} recipients\n")
    for contact in selected:
        name = f"{contact['FIRSTNAME']} {contact['LASTNAME']}".strip()
        print(f"  {name:<24} {contact['COMPANY'][:30]:<32} {contact['EMAIL']}")
        print(f"  {'':24} └─ {contact['SZ_REVIEW_FLAG']}")

    print(f"\nHELD BACK — {len(EXCLUDED)}")
    for who, reason in EXCLUDED:
        print(f"  {who:<22} {reason}")

    if missing:
        print(f"\n⚠️  NO UNIQUE MATCH — {len(missing)}", file=sys.stderr)
        for who in missing:
            print(f"  {who}", file=sys.stderr)
        return 1

    print(f"\nWrote {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
