# SuperZoo 2026 follow-up campaign

Built from the 276-scan lead intelligence workbook (activation SZ69961081183, Aug 12–14 2026).

**Nothing here sends.** Every script defaults to a dry run, every Brevo campaign is created as a
draft, and `--execute` on the sender is refused outright until a segment is signed off in
`approval.json` — flag set true *and* a named approver. The gate reads the segment off the CSV
rows rather than the filename, so a renamed file can't route around it. Approval is a committed
file, so "who approved this send, and when" has an answer in git history.

**The one shot goes to Southeast Pet** — see `silver-bullet-southeast-pet.md`. It's a phone call,
not an email, and it's fused to `wholesale-one-pager.md`, which is six unmade decisions long.

---

## The blocker the workbook flagged is now answered

The workbook was built without knowing what we sell, and it said so — bucket logic, tier logic and
the entire segment playbook were provisional until someone filled in the product. We sell **dog
supplements (five daily soft-chew SKUs) and freeze-dried raw treats (two SKUs)**. That resolves
every fork the playbook left open:

| Segment | Workbook's open question | Resolved |
|---|---|---|
| Groomers (59) | Consumable buyer, or shelf? | **Shelf.** We sell no shampoo, tools, dryers or tables. A groomer is a retail counter with a captive, high-trust clientele. |
| Trainers (31) | Amplifier program, or wholesale? | **Amplifier.** Our freeze-dried treats *are* training treats — no argument needed for the use case. |
| Vets (13) | Commit to the channel, or drop it? | **Recommend drop for now.** We have no clinical substantiation and claim none. See `drafts/06`. |
| Retail (50) | Conventional route-to-rep | Confirmed, but see the open question below. |

---

## Four things to decide before anything sends

**1. There is no wholesale program, and three campaigns depend on one.**
The workbook's pricing rule — never a number in writing, route the lead to their distributor's
rep — assumes a distribution network to route into. Our documented channels are Amazon, Chewy,
Walmart and the Shopify store. No pet-specialty distributor appears anywhere in our own materials.

"Who do you order through?" is still exactly the right question and every draft asks it: it tells
us which distributor to go approach. But when 39 retail buyers answer it, we need something to
send them. Needed before campaign A goes out: a wholesale line sheet, MOQ and terms, and a
decision on whether we take direct orders when a lead has no distributor.

**2. The groomer small-account program and the trainer pro program don't exist.**
Both campaigns ask people to join something. Groomers need an order floor and terms built for
two-chair salons — the one place going direct doesn't cannibalise a channel partner, because no
distributor wanted the account anyway. Trainers need a referral code with a defined payout.
G1 and T1 can honestly say "we're building this"; G2/T2 cannot.

**3. Sending domain and authentication.**
202 of 276 leads gave a personal Gmail/Yahoo/AOL address. A cold-domain blast to that list lands
in spam and takes our reputation with it. Before any bulk send: SPF, DKIM and DMARC configured in
Brevo, a warmed sending identity, and batches of ~50 across a week rather than one blast.

Recommendation: **split the domains.** Send the 1:1 Tier A and Tier D mail from `pupchoice.com`
where reply-rate and reputation matter and volume is tiny; send Tier B and C bulk from a
subdomain like `mail.pupchoice.com`, so a spam complaint from the giveaway-line traffic can't
damage the domain our real conversations run on.

**4. `BREVO_API_KEY` is not set in this environment,** and CAN-SPAM requires a **full postal
address** in every bulk footer. The drafts carry `[FULL POSTAL ADDRESS REQUIRED]` as a
deliberate placeholder — the badge scan only gives us "Wilmington, Delaware".

---

## Segments

276 scans → **223 sendable, 53 suppressed.**

| Segment | n | Send method | Draft |
|---|---|---|---|
| `D_channel_phone_first` | 11 | **Phone first**, then 1:1 transactional | `01` |
| `A_retail_buyers` | 39 | 1:1 transactional, no tracking, no footer | `02` |
| `B_groomers_shelf` | 59 | Bulk, 3 emails, batches of ~50 | `03` |
| `B_trainers_pro` | 31 | Bulk, 2 emails | `04` |
| `C_creators` | 12 | 1:1 transactional | `05` |
| `C_press` | 1 | By hand | `05` |
| `A_vet_committee` | 1 | By hand, **after** the vet go/no-go | `06` |
| `B_vet_staff` | 12 | **Hold, unmailed** | `06` |
| `B_general_nurture` | 57 | Bulk, 1 email | `07` |

### Why Tier A and D don't go through the campaign engine

The action plan targets a 15–20% reply rate on Tier A. That is achievable from a real mailbox with
a real signature and one question in it; it is not achievable from something with an ESP footprint,
a tracking pixel and an unsubscribe block. So Tier A, Tier D and the creators go out through
Brevo's **transactional** API one at a time — scripted for consistency, shaped like a person wrote
them. Bulk campaigns are for Tiers B and C, where the volume justifies the tradeoff and CAN-SPAM
requires the footer anyway.

### Suppressed (53)

| n | Reason |
|---|---|
| 48 | Brand/supplier — manufacturers, packaging (Amcor, Extrupac), ingredient houses, co-packers, competitors. Not customers, and a buying pitch to them is a wasted impression. |
| 2 | **Our own directors**, who scanned in at our own booth and are sitting in the lead file. |
| 2 | Company Name field contains a phone number instead of a name (both Earthwise Pet, Virginia). |
| 1 | No email address on the scan (Elly Zhong). |

**23 more are flagged but not suppressed** — `SZ_REVIEW_FLAG` marks companies whose name suggests
aquarium, reptile, exotic, bird or equine retail. We're dog-only. Six of them are in Tier A, where
a wrong send is most expensive. Five minutes per website resolves each one; `send_transactional.py
--skip-flagged` holds them back until then.

### Data repairs applied

The source export wrote `?` where apostrophes belonged, so `Aly?s Grooming` would have reached
Aly Foster as her own salon name, misspelled, in the first line of a cold email. `segment_leads.py`
repairs the pattern on load. Whitespace stripped throughout; duplicate emails collapsed.

---

## Mis-tiering worth correcting in the workbook

The workbook asked to be told what looked wrong. Three things:

- **Tier A contains 16 Brand/Supplier rows** — Amcor (packaging), Extrupac (packaging), Zhong Sha
  (Xiamen manufacturer), KENT Worldwide, California Equine. They're senior titles at real
  companies, which is what the rule caught, but none of them buys retail dog supplements.
  Suppressed here.
- **Six Tier A retailers are probably not dog retailers.** 3rd Reef Divers & Pets, Pan Ocean
  Aquarium, BLVD Aquarium, Simply Exotic, RAD Exotics, Feathered Friends. Flagged, not dropped.
- **The one Tier A vet is correctly tiered but wrongly sequenced.** Calusa is the highest-intent
  signal in the file *and* the lead most damaged by a premature email. It needs the channel
  decision first, not a faster send.

---

## Runbook

```bash
cd campaign/scripts

# 1. Build the segment CSVs and the suppression report
python3 segment_leads.py \
    --workbook /path/to/SuperZoo_2026_Lead_Intelligence.xlsx \
    --outdir ../data

# 2. Read the dry run before anything touches Brevo
python3 brevo_setup.py --datadir ../data

# 3. Provision folder, attributes, lists, imports and DRAFT campaigns
BREVO_API_KEY=xkeysib-... python3 brevo_setup.py --datadir ../data --execute

# 4. Preview every merged 1:1 email, then send
python3 send_transactional.py --csv ../data/A_retail_buyers.csv \
    --body ../drafts/bodies/A1.txt \
    --subject "Pup Choice — following up from SuperZoo" --skip-flagged
```

Bulk copy is pasted into the Brevo editor from `drafts/` and scheduled by hand. Send a test to
yourself first — `POST /emailCampaigns/{id}/sendTest`.

`campaign/data/` holds lead PII and is gitignored. Don't commit it: this repo is public.

---

## Sequencing

Show closed Aug 14 and recall decays daily.

| When | What |
|---|---|
| Day 1 | Answer blocker 1. Phone Southeast Pet, then CFD. |
| Day 1–2 | Domain auth in Brevo. Resolve the 6 flagged Tier A leads. |
| Day 2 | Tier D brokers and marketplace emails (8). |
| Day 2–4 | Tier A 1:1 sends (39). Target 15–20% reply. |
| Day 3 | Creators (12) and the press note (1). |
| Day 5+ | Groomers G1 and trainers T1 — **only if** their programs are signed off. |
| Week 2 | Clean the 21 unclassified rows, then general nurture. Vet go/no-go. |
| Week 3 | Tier A second touch; phone the top 20 non-responders. |

**Set expectations on Tier B now.** 126 of 276 scans share a timestamp with another scan, and 149
of them came on the final day. Much of Tier B is giveaway-line traffic. Low conversion there is a
property of the list, not a failure of the emails — the fix is at the next show's booth, not in
this campaign.
