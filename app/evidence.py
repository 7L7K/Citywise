"""Deterministic qualifications after city.clean_story.

qualify(story, raw, pages) returns a defensive copy or None when no fact can be
supported. It makes no provider calls. Matching text supports a source excerpt,
but cannot establish all semantic implications of a paraphrase.
"""
from __future__ import annotations

from copy import deepcopy
from datetime import datetime
import re
from urllib.parse import urlsplit, urlunsplit


SENSITIVE = re.compile(r"\b(?:race|racial|ethnic\w*|bipoc|minority|black|white|asian|hispanic|latino|latina|gender|sex|sexual\w*|lgbt\w*|woman|women|female|male|nonbinary|veteran|disabled|disabilit\w*|religio\w*|citizen\w*|immigra\w*|income|earnings|salary|health|medical|pregnan\w*|age|how old|household income)\b|how much (?:do you|you) (?:earn|make)|exact (?:home )?address", re.I)
TOPIC = r"(?:applications?|registrations?|enroll?ment|waitlist|waiting list|bids?|proposals?|vendor|supplier|volunteer|shifts?|admission|tickets?|appointments?|sign[ -]?ups?)"
OPEN = re.compile(r"\b(?:now|currently)\s+(?:open|accepting)|\b(?:applications?|registrations?|enroll?ment|waitlist|bids?)\s+(?:are\s+|is\s+)?(?:(?:currently|now)\s+)?(?:open|accepted)|\baccept(?:s|ing)?\s+(?:new\s+)?(?:applications?|registrations?|vendors?|suppliers?|volunteers?)|\bregister\s+(?:now|today)|\bapply\s+(?:now|today)", re.I)
CLOSED = re.compile(r"\b(?:applications?|registrations?|waitlist|bids?|enroll?ment)\s+(?:are\s+|is\s+)?(?:(?:currently|now)\s+)?closed|\b(?:not|no longer)\s+accepting\b|\b(?:applications?|registrations?)\s+(?:have\s+)?ended|\b(?:sold out|fully booked)\b", re.I)
LIMITED = re.compile(r"\b(?:limited|few|remaining)\s+(?:spaces?|slots?|places?|availability|capacity)|\b(?:spaces?|slots?|places?)\s+(?:are\s+)?limited", re.I)
UPCOMING = re.compile(r"\b(?:scheduled|will be held|takes place|to be held|upcoming|join us on|meeting on|session on|event on)\b", re.I)
DEADLINE = re.compile(r"\b(?:deadline|cutoff|cut-off|apply by|register by|closes? on|applications? due|due date|submission date)\b", re.I)
FORECAST = re.compile(r"\b(?:forecast|expected|estimated|projected|planned|anticipated|scheduled to open|slated|target(?:ed)?)\b", re.I)
AVAILABILITY_CLAIM = re.compile(r"\b(?:open|closed|accepting|eligible|qualif\w*|can apply|may apply|apply now|register now|limited spaces?|available to apply|applications? available)\b", re.I)
UNIVERSAL = re.compile(r"\b(?:all|any|every|everyone|anyone|guaranteed|guarantees?)\b", re.I)
NEGATIVE_APPLICATION = re.compile(r"\b(?:no|none|not|isn.t|aren.t)\b.{0,70}\b(?:applications?|apply|available|open)\b", re.I)
MONTH = r"(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)"
ABSOLUTE_DATE = re.compile(r"\b(?:" + MONTH + r"\.?\s+[0-9]{1,2}(?:,?\s+20[0-9]{2})?|20[0-9]{2}-[0-9]{2}-[0-9]{2})\b", re.I)


def _url(value):
    if not isinstance(value, str):
        return None
    try:
        u = urlsplit(value)
        return urlunsplit((u.scheme.lower(), u.netloc.lower(), u.path, u.query, "")) if u.scheme in {"http", "https"} and u.hostname and not u.username else None
    except ValueError:
        return None


def _norm(value):
    return " ".join(str(value).casefold().replace("’","'").replace("‘","'").replace("“",'"').replace("”",'"').split())


def _quote(item, pages):
    if not isinstance(item, dict):
        return ""
    page = pages.get(_url(item.get("url")))
    quote = item.get("evidence")
    content = str((page or {}).get("content") or (page or {}).get("raw_content") or "")
    return quote.strip() if isinstance(quote, str) and len(quote.strip()) >= 18 and _norm(quote) in _norm(content) else ""


def _status_supported(status, quote):
    if not quote:
        return False
    if status == "Open":
        return bool(OPEN.search(quote)) and not CLOSED.search(quote) and not re.search(r"\b(?:not open|will open|opens? in|opens? next|may open|if .{0,50}open)\b", quote, re.I)
    if status == "Closed":
        return bool(CLOSED.search(quote))
    if status == "Limited":
        return bool(LIMITED.search(quote))
    if status == "Upcoming":
        return bool(UPCOMING.search(quote))
    return True


def _supports_date(value, quote):
    try:
        date = datetime.strptime(str(value), "%Y-%m-%d")
    except (ValueError, TypeError):
        return False
    norm = lambda v: re.sub(r"[^a-z0-9]", "", str(v).casefold())
    forms = [date.strftime(fmt) for fmt in ("%Y-%m-%d", "%B %d %Y", "%b %d %Y", "%d %B %Y", "%m/%d/%Y")]
    forms += [form.replace(" 0", " ") for form in forms]
    return any(norm(form) in norm(quote) for form in forms)


def _date_appears(assertion, content):
    """Recognize equivalent written and numeric dates without guessing a year."""
    clean = lambda s: re.sub(r"[^a-z0-9]", "", s.casefold())
    if clean(assertion) in clean(content):
        return True
    spelling = re.sub(r"(?<=\d)(st|nd|rd|th)\b", "", assertion, flags=re.I).replace(",", "").replace(".", "")
    for fmt in ("%b %d %Y", "%B %d %Y", "%Y-%m-%d"):
        try:
            day = datetime.strptime(spelling, fmt).date().isoformat()
        except ValueError:
            continue
        return _supports_date(day, content)
    return False


def _date_label(value):
    return datetime.strptime(value, "%Y-%m-%d").strftime("%B %d, %Y").replace(" 0", " ")


def _fact_supported(text, quote):
    # An exact operator quote cannot support universal eligibility or open calls.
    if UNIVERSAL.search(text) and re.search(r"\b(?:apply|eligible|qualif|accept|available|guarantee)", text, re.I) and not UNIVERSAL.search(quote):
        return False
    if re.search(r"\b(?:open|accepting|can apply|apply now|register now)\b", text, re.I):
        if re.search(TOPIC, text, re.I) and not (_status_supported("Open", quote) and re.search(TOPIC, quote, re.I)):
            return False
    if re.search(r"\bclosed\b", text, re.I) and re.search(TOPIC, text, re.I) and not _status_supported("Closed", quote):
        return False
    if re.search(r"\b(?:eligible|qualif\w*)\b", text, re.I) and not re.search(r"\b(?:eligible|qualif\w*|requirements?|owned|ownership|certif\w*)\b", quote, re.I):
        return False
    claimed_numbers = set(re.findall(r"\b[0-9]+\b", text))
    quoted_numbers = set(re.findall(r"\b[0-9]+\b", quote))
    if claimed_numbers - quoted_numbers:
        return False
    return True


def _action_terms(out, pages):
    """Use only the linked form itself. Never combine terms across organizers."""
    url = _url((out.get("action") or {}).get("url"))
    if not url or url not in pages or out.get("status") in {"Past","Closed"}:
        return
    content = str(pages[url].get("content") or pages[url].get("raw_content") or "")
    def cite(text,excerpt):
        if not any(f["url"]==url and f["text"]==text for f in out["facts"]):
            out["facts"].append({"text":text,"url":url,"evidence":excerpt})
    header = content[:1100]
    # Numeric month-first dates are used only when their order is unambiguous.
    deadline = re.search(r"registration deadline\s*:?\s*(\d{1,2}/\d{1,2}/20\d{2})",header,re.I)
    if deadline and re.search("vendor interest form",header,re.I) and int(deadline[1].split("/")[1])>12:
        try:
            date=datetime.strptime(deadline[1],"%m/%d/%Y").date()
        except ValueError:
            return
        out["until"]=date.isoformat()
        label=_date_label(out["until"])
        out["date"]="Interest form deadline · "+label
        cite(out["date"],deadline[0])
        if date<datetime.now().date():
            out.update(status="Closed",recommended=False,priority=5,summary="The published interest deadline has passed. Ask the organizer about the next round.")
            return
        event=" for the "+_date_label(out["when"])+" event" if out.get("when") and out["when"]>out["until"] else ""
        if not event:
            # A verified event can be mentioned separately from the form cutoff.
            dates = [d for d in ABSOLUTE_DATE.findall(out.get("summary","")) if _date_appears(d,content) and not _date_appears(d,deadline[0])]
            if len(dates)==1 and re.search(r"event on|fair on|takes place",content,re.I):
                event=" for the "+dates[0]+" event"
        out.update(status="Check first",summary="Register interest by "+label+event+". Ask the organizer to confirm fit, selection and fees.",
                   priority_reason="Check the vendor terms before the interest deadline. Submitting the form does not guarantee a place.")
        out["action"]["label"]="Open the vendor interest form"
        for key in ("why","reason"):
            if re.search(r"lower[ -]cost|cheaper|low[ -]cost",str(out.get(key,"")),re.I):
                out[key]="This gives you a way to ask about selling in person. Confirm the product requirements and fees before committing."
    fees=[]
    for pattern in (r"Vendor spaces start at \$[0-9,]+(?:\.\d+)?",r"(?:a )?non[- ]refundable application fee of \$[0-9,]+(?:\.\d+)?"):
        match = re.search(pattern,content,re.I)
        if match:
            cite(match[0][0].upper()+match[0][1:]+".",match[0])
            fees.append(match[0])
    if fees and re.search(r"baked goods.{0,95}must be in a commercial kitchen",content,re.I|re.S) and re.search("baked goods|baker",out.get("summary","")+" "+out.get("title",""),re.I):
        if re.search(r"juried event",content,re.I):
            out["summary"]="Baked goods require a commercial kitchen. "+". ".join("The form lists "+f if f.startswith("a ") else f[0].upper()+f[1:] for f in fees)+". Selection is juried."
            out["title"]=re.sub(r" wants commercial-kitchen bakers.*$"," requires a commercial kitchen for baked goods",out["title"],flags=re.I)
            out["action"]["label"]="Check requirements before applying"


def qualify(story: dict, raw: dict, pages: dict) -> dict | None:
    """Qualify a cleaned story without mutating inputs or making network calls.

    All existing fields survive except unsupported claims and sensitive follow-up.
    Facts keep text/url and receive an optional short exact `evidence` excerpt.
    """
    if not isinstance(story, dict) or not isinstance(raw, dict) or not isinstance(pages, dict):
        return None
    out = deepcopy(story)
    normalized_pages = {_url(k): v for k, v in pages.items() if _url(k)}
    raw_facts = [f for f in raw.get("facts", []) if isinstance(f, dict)]
    facts, replaced = [], False
    replacements=[]
    secondary={"grantedai.com","thecraftmap.com","businesslicenseguide.com","crosodo.com","affordablehousinghub.org","findhomegrown.com","standscout.com"}
    for fact in out.get("facts", []):
        if not isinstance(fact, dict):
            continue
        matching = next((r for r in raw_facts if _url(r.get("url")) == _url(fact.get("url")) and _norm(r.get("text")) == _norm(fact.get("text"))), fact)
        quote = _quote(matching, normalized_pages)
        if not quote:
            continue
        text = str(fact.get("text") or "")
        host=(urlsplit(fact.get("url","")).hostname or "").removeprefix("www.")
        if host in secondary:
            # Third-party directories cannot speak for a public agency.
            continue
        if re.search(r"\d+ and \d+ dollars|\b(?:i|we|you) (?:was|were|think|guess)\b",quote,re.I):
            continue
        excerpt = " ".join(quote.split()[:20])[:180]
        source = _url(fact.get("url"))
        # A publication month/year can be supported by the dated official URL
        # or record even when the excerpt concerns the policy or count.
        year_in_context = {y for y in re.findall(r"\b20[0-9]{2}\b",text) if re.search("/"+y+"/",source) and re.search(r"\b(?:release|announcement|update|report|published)\b",text,re.I)}
        claim = text
        for y in year_in_context:
            claim=claim.replace(y,"")
        if not _fact_supported(claim,quote):
            replacements.append({"text":excerpt,"url":source,"evidence":excerpt})
            continue
        facts.append({"text": text[:500], "url":source, "evidence": excerpt})
    if not facts and replacements:
        facts=replacements[:2]
        replaced=True
    elif facts:
        # A paraphrase may add figures a short excerpt cannot support. Retain
        # the source's exact numerical detail, never the extra numbers.
        for item in replacements:
            if re.search(r"\d",item["evidence"]) and len(item["evidence"].split()) >= 5 and item not in facts:
                facts.append(item)
    if not facts:
        return None
    out["facts"] = facts
    if SENSITIVE.search(str(out.get("follow_up") or "")):
        out["follow_up"] = None
    availability = _quote(raw.get("availability_evidence"), normalized_pages)
    status = out.get("status")
    if status in {"Open", "Closed", "Limited", "Upcoming"} and not _status_supported(status, availability):
        out["status"] = "Check first"
        out["unknowns"] = list(dict.fromkeys([*out.get("unknowns", []), "Confirm current application or event availability with the organizer."]))
        out["priority"] = max(3, int(out.get("priority") or 3))
    negative = any(NEGATIVE_APPLICATION.search(str(out.get(key) or "")) and re.search(r"application|apply", str(out.get(key) or ""), re.I) for key in ("title", "summary"))
    if re.search(r"\b(?:unconfirmed|no application is confirmed|not confirmed|not documented|unknown|no .* was found|not yet announced)\b", out.get("title","")+" "+out.get("summary",""),re.I):
        negative=False
    if (negative and not _status_supported("Closed", availability)) or replaced:
        original = str(out.get("title") or "")
        prefix = original.split(":")[0]
        fallback = str(normalized_pages.get(facts[0]["url"],{}).get("title") or "A local route worth checking").split(" | ")[0][:94]
        out["title"] = ((prefix + " — availability needs confirmation") if negative and ":" in original and len(prefix) < 40 else (fallback if AVAILABILITY_CLAIM.search(original) or negative else original))[:105]
        out["summary"] = facts[0]["text"][:175] + (" Current eligibility and availability need confirmation." if negative else "")
        if replaced:
            out["details"] = [f["text"] for f in facts[:2]] + ["Check the source for current requirements before making plans."]
        out["status"] = "Check first"
    if status == "Closed" and _status_supported("Closed", availability):
        # An unrelated rejected detail must not erase a supported closure.
        out["status"] = "Closed"
        out["recommended"] = False
        out["title"] = " ".join(availability.split()[:19]).rstrip(".")[:120]
        out["summary"] = "This route is closed according to the organizer. Check the source for the next application period."
        out["priority"] = max(4, int(out.get("priority",4)))
    timing = _quote(raw.get("date_evidence"), normalized_pages)
    for key in ("when", "until"):
        if out.get(key) and not _supports_date(out[key], timing):
            out[key] = None
    if out.get("until") and not DEADLINE.search(timing) and FORECAST.search(timing):
        out["until"] = None
        out["date"] = "Published forecast · confirm current timing"
        out["priority"] = max(3, int(out.get("priority") or 3))
    date_label = str(out.get("date") or "")
    date_assertions = ABSOLUTE_DATE.findall(date_label)
    if ((not timing and (date_assertions or re.search(r"\b20[0-9]{2}\b|tomorrow|next week", date_label, re.I)))
            or any(not _date_appears(assertion, timing) for assertion in date_assertions)):
        out["date"] = "Timing needs confirmation"
    if timing and out.get("until") and DEADLINE.search(timing):
        # A registration cutoff and the event itself can be months apart.
        label = "Interest form deadline" if re.search(r"interest form|register interest", str(out["title"])+" "+timing, re.I) else "Published deadline"
        out["date"] = label + " · " + _date_label(out["until"])
        url = _url((raw.get("date_evidence") or {}).get("url"))
        if url and not any(_supports_date(out["until"], x["text"]) for x in facts):
            facts.append({"text":out["date"], "url":url, "evidence":" ".join(timing.split()[:20])})
    elif out.get("when") and out.get("date") == "Timing needs confirmation":
        out["date"] = "Listed date · " + _date_label(out["when"])
    # Descriptions must not smuggle in a date missing from the read sources.
    story_urls = {fact["url"] for fact in facts}
    all_content = " ".join(str(p.get("content") or p.get("raw_content") or "") for url,p in normalized_pages.items() if url in story_urls)
    for field in ("summary", "priority_reason"):
        value = str(out.get(field) or "")
        if any(not _date_appears(date, all_content) for date in ABSOLUTE_DATE.findall(value)):
            if out.get("until") and DEADLINE.search(timing):
                out[field] = (out["date"] + ". Check eligibility and selection with the organizer.") if field == "summary" else "The published deadline is approaching. Confirm the requirements before committing time or money."
            else:
                out[field] = "The practical details and timing need confirmation with the source."
    details = []
    for paragraph in out.get("details", []):
        sentences = re.split(r"(?<=[.!?])\s+", str(paragraph))
        retained = [sentence for sentence in sentences if not any(not _date_appears(date, all_content) for date in ABSOLUTE_DATE.findall(sentence))]
        if retained:
            details.append(" ".join(retained))
    if details:
        out["details"] = details
    elif out.get("details"):
        out["details"] = ["The source describes this route, but current timing needs confirmation."]
    action = out.get("action") if isinstance(out.get("action"), dict) else {}
    label = str(action.get("label") or "Read the source")
    action_quote = _quote(raw.get("action"), normalized_pages)
    if _url(action.get("url")) not in normalized_pages or not action_quote or (re.search(r"\b(?:apply|register|book|join|enroll|sign up)\b", label, re.I) and not re.search(r"\b(?:apply|application|register|registration|booking|book|join|enroll|sign up|sign-up)\b", action_quote, re.I)):
        out["action"] = {"label": "Read the source", "url": facts[0]["url"]}
    if (urlsplit(out.get("action",{}).get("url","")).hostname or "").removeprefix("www.") in secondary:
        out["action"]={"label":"Read the primary record","url":facts[0]["url"]}
    if any((urlsplit(str(f.get("url",""))).hostname or "").removeprefix("www.") in secondary for f in raw_facts):
        out["details"]=[f["text"] for f in facts[:3]]
        out["summary"]=facts[0]["text"][:180]
        if re.search(r"apply|open now",out.get("title",""),re.I):
            out["title"]="Check the current application route with the organizer"
        out["unknowns"]=list(dict.fromkeys(["Confirm the current process with the organization before acting.",*out.get("unknowns",[])]))
        if out["status"] not in {"Past","Closed"}:
            out["status"]="Check first"
    if out.get("status") == "Check first":
        reason = str(out.get("priority_reason") or "")
        if not re.search(r"confirm|check|unknown|unverified|uncertain", reason, re.I):
            out["priority_reason"] = (reason[:130] + " Confirm current availability and fit.").strip()
    # An annual meeting can put the year in its heading and the date in
    # the immediately following line. Both must be present on the same page.
    if not out.get("when") and timing:
        page_url = _url((raw.get("date_evidence") or {}).get("url"))
        page = normalized_pages[page_url].get("content", "")
        pos = _norm(page).find(_norm(timing))
        before = _norm(page)[max(0,pos-120):pos]
        annual = re.search(r"\b(20[0-9]{2})\b[^#.!?]{1,80}(?:meeting|hearing|session)\s*[-*#]*\s*$",before,re.I)
        exact = re.search(r"\b(" + MONTH + r")\.?\s+([0-9]{1,2})(?:st|nd|rd|th)?\b",timing,re.I)
        if annual and exact and re.search(r"\bwhen\b",timing,re.I):
            try:
                dt = datetime.strptime(f"{annual.group(1)} {exact.group(1)[:3]} {exact.group(2)}","%Y %b %d")
                weekday=re.search(r"Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday",timing,re.I)
                if not weekday or weekday.group(0).lower()==dt.strftime("%A").lower():
                    out["when"]=dt.date().isoformat()
                    out["date"]=f"{timing.strip().removeprefix('When: ').strip()} · {dt.year}"
                    out["timing_url"]=page_url
                    if status=="Upcoming" and out.get("suitability")!="Mismatch":
                        out["status"]="Upcoming"
                        out["unknowns"]=[q for q in out.get("unknowns",[]) if q!="Confirm current application or event availability with the organizer."]
                    if not any(f["url"]==page_url and exact.group(0) in f["text"] for f in out['facts']):
                        out["facts"].append({"text":"Meeting date listed by the organizer — "+out["date"],"url":page_url})
                    if out["when"] < datetime.now().date().isoformat():
                        out.update(status="Past",recommended=False)
            except ValueError:
                pass
    _action_terms(out,normalized_pages)
    return out
