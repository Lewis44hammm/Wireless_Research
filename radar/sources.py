"""Normalize public scientific metadata; each adapter yields source-backed records."""

import html
import os
import re
from datetime import date
from urllib.parse import quote
from xml.etree import ElementTree as ET

NS = {
    "a": "http://www.w3.org/2005/Atom",
    "x": "http://arxiv.org/schemas/atom",
    "o": "http://a9.com/-/spec/opensearch/1.1/",
}


def clean(value):
    return " ".join(html.unescape(re.sub("<[^>]+>", " ", value or "")).split())


def day(value):
    try:
        return date.fromisoformat((value or "")[:10]).isoformat()
    except ValueError:
        return None


def arxiv(client, cfg, start, end, notes):
    terms = cfg["queries"] + [
        "precoding",
        "channel state information",
        "PMI feedback",
        "AI-native air interface",
    ]
    # Date filtering on the sorted revision stream also finds older manuscripts with new versions.
    query = "(" + " OR ".join('abs:"' + term + '"' for term in terms) + ")"
    size = cfg["page_size"]
    for page in range(cfg.get("arxiv_pages", 60)):
        body = client.get(
            "https://export.arxiv.org/api/query",
            {
                "search_query": query,
                "sortBy": "lastUpdatedDate",
                "sortOrder": "descending",
                "start": page * size,
                "max_results": size,
            },
            as_json=False,
        )
        root = ET.fromstring(body)
        if root.tag != "{" + NS["a"] + "}feed":
            raise ValueError("arXiv response is not Atom")
        rows = root.findall("a:entry", NS)
        for row in rows:

            def field(path):
                return " ".join((row.findtext(path, "", NS) or "").split())

            if field("a:title").lower() == "error":
                raise RuntimeError("arXiv returned an error entry")
            updated = day(field("a:updated"))
            if not updated:
                raise ValueError("arXiv revision date missing")
            if updated < start:
                return
            if updated > end:
                continue
            version = field("a:id").rsplit("/", 1)[-1]
            ident = re.sub(r"v\d+$", "", version)
            url = "https://arxiv.org/abs/" + ident
            yield dict(
                title=field("a:title"),
                authors=[a.text for a in row.findall("a:author/a:name", NS)],
                institutions=[
                    a.text for a in row.findall("a:author/x:affiliation", NS) if a.text
                ],
                abstract=field("a:summary"),
                doi=field("x:doi") or None,
                arxiv_id=ident,
                first_date=day(field("a:published")),
                updated_date=updated,
                venue=field("x:journal_ref") or None,
                status="正式发表" if field("x:journal_ref") else "预印本",
                url=url,
                pdf="https://arxiv.org/pdf/" + ident,
                keywords=[x.get("term") for x in row.findall("a:category", NS)],
                sources=[url + "v" + version.split("v")[-1] if "v" in version else url],
            )
        if len(rows) < size:
            return
    notes.append("arXiv 达到分页上限，仅覆盖最新的一部分匹配项")


def crossdate(row, *keys):
    dates = []
    for key in keys:
        parts = row.get(key, {}).get("date-parts", [[]])[0]
        if len(parts) == 3:
            dates.append(date(*parts).isoformat())
    return min(dates, default=None)


def crossref(client, cfg, start, end, notes):
    for term in cfg["queries"]:
        cursor = "*"
        for _ in range(cfg["max_pages"]):
            params = {
                "query.title": '"' + term + '"',
                "filter": f"from-created-date:{start},until-created-date:{end}",
                "rows": cfg["page_size"],
                "cursor": cursor,
            }
            if os.getenv("RADAR_EMAIL"):
                params["mailto"] = os.environ["RADAR_EMAIL"]
            message = client.get("https://api.crossref.org/works", params)["message"]
            for row in message["items"]:
                if row.get("type") not in (
                    "journal-article",
                    "proceedings-article",
                    "posted-content",
                ):
                    continue
                doi = row["DOI"].lower()
                url = "https://doi.org/" + doi
                published = crossdate(
                    row, "published-online", "published-print", "published"
                )
                preprint = row.get("type") == "posted-content"
                authors = row.get("author", [])
                yield dict(
                    title=clean(next(iter(row.get("title", [])), "")),
                    authors=[
                        clean(
                            " ".join(
                                filter(
                                    None,
                                    (a.get("given"), a.get("family") or a.get("name")),
                                )
                            )
                        )
                        for a in authors
                    ],
                    institutions=[
                        s["name"]
                        for a in authors
                        for s in a.get("affiliation", [])
                        if s.get("name")
                    ],
                    doi=doi,
                    abstract=clean(row.get("abstract")),
                    venue=next(iter(row.get("container-title", [])), None),
                    first_date=published,
                    published_date=None if preprint else published,
                    indexed_date=day(row.get("created", {}).get("date-time")),
                    status="预印本" if preprint else "正式发表",
                    url=url,
                    sources=["https://api.crossref.org/works/" + doi, url],
                    keywords=row.get("subject", []),
                    pdf=next(
                        (
                            s["URL"]
                            for s in row.get("link", [])
                            if s.get("content-type") == "application/pdf"
                        ),
                        None,
                    ),
                )
            cursor = message.get("next-cursor")
            if not cursor or len(message["items"]) < cfg["page_size"]:
                break
        else:
            notes.append("Crossref 分页上限 · " + term)


def openalex(client, cfg, start, end, notes):
    for term in cfg["queries"]:
        cursor = "*"
        for _ in range(cfg["max_pages"]):
            params = dict(
                search=term,
                filter=f"from_publication_date:{start},to_publication_date:{end}",
                cursor=cursor,
                per_page=cfg["page_size"],
            )
            if os.getenv("OPENALEX_API_KEY"):
                params["api_key"] = os.environ["OPENALEX_API_KEY"]
            response = client.get("https://api.openalex.org/works", params)
            for row in response["results"]:
                words = sorted(
                    (pos, word)
                    for word, positions in (
                        row.get("abstract_inverted_index") or {}
                    ).items()
                    for pos in positions
                )
                loc = row.get("primary_location") or {}
                doi = (row.get("doi") or "").removeprefix("https://doi.org/") or None
                published = day(row.get("publication_date"))
                yield dict(
                    title=row.get("display_name") or "",
                    authors=[a["author"]["display_name"] for a in row["authorships"]],
                    institutions=[
                        i["display_name"]
                        for a in row["authorships"]
                        for i in a["institutions"]
                    ],
                    abstract=" ".join(w for _, w in words),
                    doi=doi,
                    venue=(loc.get("source") or {}).get("display_name"),
                    first_date=published,
                    published_date=published if loc.get("is_published") else None,
                    status="正式发表"
                    if loc.get("is_published")
                    else ("预印本" if row.get("type") == "preprint" else "未知"),
                    url=loc.get("landing_page_url") or row["id"],
                    pdf=(row.get("best_oa_location") or {}).get("pdf_url"),
                    sources=[row["id"]],
                )
            cursor = response["meta"].get("next_cursor")
            if not cursor or len(response["results"]) < cfg["page_size"]:
                break
        else:
            notes.append("OpenAlex 分页上限 · " + term)


def enrich(client, paper):
    doi = paper.get("doi")
    if doi and os.getenv("IEEE_API_KEY") and doi.lower().startswith("10.1109/"):
        data = client.get(
            "https://ieeexploreapi.ieee.org/api/v1/search/articles",
            {"doi": doi, "apikey": os.environ["IEEE_API_KEY"], "format": "json"},
        )
        for record in data.get("articles", []):
            if record.get("doi", "").lower() == doi.lower():
                paper["abstract"] = paper.get("abstract") or clean(
                    record.get("abstract")
                )
                paper["venue"] = record.get("publication_title") or paper.get("venue")
                if record.get("html_url"):
                    paper["sources"].append(record["html_url"])
                break
    if os.getenv("S2_API_KEY") and (doi or paper.get("arxiv_id")):
        ident = "DOI:" + doi if doi else "ARXIV:" + paper["arxiv_id"]
        try:
            row = client.get(
                "https://api.semanticscholar.org/graph/v1/paper/"
                + quote(ident, safe=":"),
                {"fields": "abstract,externalIds,openAccessPdf,url"},
                headers={"x-api-key": os.environ["S2_API_KEY"]},
            )
        except RuntimeError as exc:
            if "HTTP 404" in str(exc):
                return
            raise
        paper["abstract"] = paper.get("abstract") or row.get("abstract") or ""
        paper["doi"] = doi or row["externalIds"].get("DOI")
        paper["arxiv_id"] = paper.get("arxiv_id") or row["externalIds"].get("ArXiv")
        paper["pdf"] = paper.get("pdf") or (row.get("openAccessPdf") or {}).get("url")
        if row.get("url"):
            paper["sources"].append(row["url"])
