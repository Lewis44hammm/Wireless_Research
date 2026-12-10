"""Bounded, serial HTTPS client. Only endpoint names appear in errors."""

import hashlib
import json
import logging
import os
import ssl
import sys
import tempfile
import time
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, HTTPRedirectHandler, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def atomic_write(path, body):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        temp = f.name
        f.write(body)
    os.replace(temp, path)


class Client:
    def __init__(self, cfg, cache=Path(".cache/http")):
        self.remaining = cfg["request_budget"]
        self.ttl = cfg["cache_hours"] * 3600
        self.cache = cache
        self.last = {}
        if (
            sys.platform == "darwin"
            and not ssl.get_default_verify_paths().cafile
            and Path("/etc/ssl/cert.pem").is_file()
        ):
            os.environ.setdefault("SSL_CERT_FILE", "/etc/ssl/cert.pem")
        self.open = build_opener(NoRedirect()).open

    def get(self, endpoint, params=None, headers=None, payload=None, as_json=True):
        url = endpoint + ("?" + urlencode(params) if params else "")
        host = urlsplit(url).hostname
        key = hashlib.sha256((url + str(payload) + str(headers)).encode()).hexdigest()
        dest = self.cache / key
        if dest.exists() and time.time() - dest.stat().st_mtime < self.ttl:
            body = dest.read_bytes()
            return json.loads(body) if as_json else body
        delay = {"export.arxiv.org": 3.2, "api.semanticscholar.org": 1.2}.get(host, 1.0)
        request = Request(
            url,
            data=json.dumps(payload).encode() if payload else None,
            headers={
                "User-Agent": "WirelessResearchRadar/1.0 "
                + os.getenv("RADAR_EMAIL", ""),
                **(headers or {}),
            },
        )
        for attempt in range(4):
            if self.remaining <= 0:
                raise RuntimeError("API 请求预算已耗尽")
            self.remaining -= 1
            time.sleep(max(0, self.last.get(host, 0) + delay - time.monotonic()))
            self.last[host] = time.monotonic()
            try:
                with self.open(request, timeout=40) as response:
                    body = response.read(16_000_001)
                if len(body) > 16_000_000:
                    raise ValueError("响应超出大小限制")
                result = json.loads(body) if as_json else body
                atomic_write(dest, body)
                return result
            except (URLError, TimeoutError, ConnectionError) as exc:
                wait = 2 ** (attempt + 1)
                if isinstance(exc, HTTPError):
                    if exc.code not in (408, 429, 500, 502, 503, 504):
                        raise RuntimeError(f"{host} HTTP {exc.code}") from None
                    retry = exc.headers.get("Retry-After")
                    if retry:
                        try:
                            wait = max(wait, int(retry))
                        except ValueError:
                            wait = max(
                                wait,
                                parsedate_to_datetime(retry).timestamp() - time.time(),
                            )
                logging.warning(
                    "%s request failed (%s), attempt %d/4",
                    host,
                    getattr(exc, "code", type(exc).__name__),
                    attempt + 1,
                )
                if attempt == 3 or wait > 180:
                    raise RuntimeError(f"{host} 暂时无法访问") from None
                time.sleep(wait)
