"""Shared HTTP session: honest User-Agent, retries, polite per-host delay, CA bundle.

Some networks (corporate proxies, antivirus TLS inspection) use a root certificate
that lives only in the Windows certificate store. Python and curl_cffi (used by
yfinance) don't read that store, so we build one CA bundle from certifi plus the
OS store and point every HTTP library at it.
"""
from __future__ import annotations

import logging
import os
import ssl
import sys
import tempfile
import time
from urllib.parse import urlparse

import certifi
import requests

log = logging.getLogger(__name__)

USER_AGENT = "web_scraper/1.0 (personal research; python-requests)"
DEFAULT_DELAY_SECONDS = 1.0


def install_ca_bundle() -> str:
    """Write certifi + OS root certificates to one PEM file and export it via env vars."""
    pems = [open(certifi.where(), encoding="utf-8").read()]
    if sys.platform == "win32":
        for store in ("ROOT", "CA"):
            try:
                for cert, encoding, _trust in ssl.enum_certificates(store):
                    if encoding == "x509_asn":
                        pems.append(ssl.DER_cert_to_PEM_cert(cert))
            except OSError:
                pass
    path = os.path.join(tempfile.gettempdir(), "web_scraper_ca_bundle.pem")
    with open(path, "w", encoding="ascii", errors="ignore") as f:
        f.write("\n".join(pems))
    for var in ("SSL_CERT_FILE", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE"):
        os.environ[var] = path
    return path


class BlockedError(RuntimeError):
    """The site answered with a bot-protection page instead of content."""


class Http:
    def __init__(self, delay_seconds: float = DEFAULT_DELAY_SECONDS, retries: int = 2, timeout: int = 30):
        self.delay = delay_seconds
        self.retries = retries
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers["User-Agent"] = USER_AGENT
        self._last_hit: dict[str, float] = {}

    def _wait_turn(self, url: str) -> None:
        host = urlparse(url).netloc
        elapsed = time.monotonic() - self._last_hit.get(host, 0.0)
        if elapsed < self.delay:
            time.sleep(self.delay - elapsed)
        self._last_hit[host] = time.monotonic()

    def get(self, url: str, params: dict | None = None, allow_redirects: bool = True) -> requests.Response:
        last_exc: Exception | None = None
        for attempt in range(self.retries + 1):
            self._wait_turn(url)
            try:
                resp = self.session.get(url, params=params, timeout=self.timeout, allow_redirects=allow_redirects)
                if resp.status_code in (429, 500, 502, 503, 504):
                    raise requests.HTTPError(f"HTTP {resp.status_code}", response=resp)
                if "Attention Required! | Cloudflare" in resp.text[:2000]:
                    raise BlockedError(f"Blocked by bot protection: {url}")
                return resp
            except BlockedError:
                raise
            except (requests.ConnectionError, requests.Timeout, requests.HTTPError) as exc:
                last_exc = exc
                log.debug("GET %s failed (attempt %d): %s", url, attempt + 1, exc)
                time.sleep(2 * (attempt + 1))
        raise RuntimeError(f"GET {url} failed after {self.retries + 1} attempts: {last_exc}")

    def text(self, url: str, params: dict | None = None) -> str:
        resp = self.get(url, params=params)
        resp.raise_for_status()
        resp.encoding = resp.encoding or "utf-8"
        return resp.text
