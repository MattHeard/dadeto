"""Build, publish, and compare the two static blog mirrors."""
import base64
from datetime import datetime, timedelta, timezone
import hashlib
import json
import mimetypes
import os
import re
import tempfile
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, urljoin, urlsplit

ROOT = Path("public")
APEX = "mattheard.net"
STAGE = "staging." + APEX


def cache(key):
    if key.startswith("fonts/sarasa-gothic/v1.0.40/") or any(
        len(part) >= 12 and all(c in "0123456789abcdef" for c in part)
        for part in Path(key).name.split(".")[:-1]
    ):
        return "public,max-age=31536000,immutable"
    if key.endswith((".html", ".xml", ".json", ".webmanifest", ".rss", ".atom")):
        return "public,max-age=0,s-maxage=300,must-revalidate"
    return "public,max-age=3600"


def netlify_config(key):
    return key.rsplit("/", 1)[-1] in ("_headers", "_redirects")


def manifest():
    if not (ROOT / "index.html").is_file():
        raise ValueError("Missing home page")
    files = {}
    for path in sorted(ROOT.rglob("*")):
        if path.is_symlink():
            raise ValueError(path)
        key = path.relative_to(ROOT).as_posix()
        if path.is_file() and not netlify_config(key):
            files[key] = hashlib.sha256(path.read_bytes()).hexdigest()
    return dict(commit=os.environ["GITHUB_SHA"], files=files)


NOINDEX = b'<meta name="robots" content="noindex,nofollow">'


def staging_html(data):
    # Some documents omit the optional head tag.
    start = re.search(rb"<head(?:\s[^>]*)?>", data, re.I) or re.search(rb"<html(?:\s[^>]*)?>", data, re.I)
    pos = start.end() if start else 0
    return data[:pos] + NOINDEX + data[pos:]


def publish(host, release, bucket=None):
    if host != APEX or manifest() != release:
        raise ValueError("Unexpected bucket or altered release")
    if bucket is None:
        from google.cloud import storage
        bucket = storage.Client().bucket(host)
    now = datetime.now(timezone.utc)
    existing = {blob.name: blob for blob in bucket.list_blobs()}

    files = {key: ROOT / key for key in release["files"]}
    if any(key.startswith("_staging/") for key in files):
        raise ValueError("Reserved staging prefix")

    def upload(key):
        path = files[key]
        old = existing.get(key)
        digest = base64.b64encode(hashlib.md5(path.read_bytes()).digest()).decode()
        mime = mimetypes.guess_type(key)[0] or "application/octet-stream"
        if old and not (old.metadata or {}).get("retired") and (old.md5_hash, old.cache_control, old.content_type) == (digest, cache(key), mime):
            return
        obj = bucket.blob(key)
        obj.cache_control = cache(key)
        obj.upload_from_filename(str(path), content_type=mime,
                                 if_generation_match=old.generation if old else 0,
                                 checksum="md5")
        if obj.md5_hash != digest:
            raise ValueError("Upload verification failed: " + key)

    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(8) as pool:
        for key in release["files"]:
            if key.endswith(".html"):
                variant = Path(tmp) / key
                variant.parent.mkdir(parents=True, exist_ok=True)
                variant.write_bytes(staging_html(files[key].read_bytes()))
                files["_staging/" + key] = variant
        for html in (False, True):
            list(pool.map(upload, [k for k in files if k.endswith(".html") == html]))
    # Versioning retains overwritten and deleted objects for rollback.
    for key in existing.keys() - files.keys():
        blob = existing[key]
        metadata = blob.metadata or {}
        retired = metadata.get("retired")
        if netlify_config(key) or key.endswith(".html") or (retired and now - datetime.fromisoformat(retired) >= timedelta(days=30)):
            bucket.delete_blob(key, if_generation_match=blob.generation)
        elif not retired:
            blob.metadata = {**metadata, "retired": now.isoformat()}
            blob.patch(if_generation_match=blob.generation, if_metageneration_match=blob.metageneration)
    evidence = json.loads(Path("observation.json").read_text())
    evidence["storageDeployment"] = dict(
        bucket=host, sourceCommitSha=release["commit"], objects=len(files),
        manifestSha256=hashlib.sha256(Path("manifest.json").read_bytes()).hexdigest())
    Path("deployment.json").write_text(json.dumps(evidence, indent=2))


def request(host, path, edge=False, address=None):
    args = ["curl", "-sS", "--max-time", "25", "--retry", "2", "-D", "-"]
    if edge:
        address = os.environ["BLOG_EDGE_IP"]
    if address:
        args += ["--resolve", f"{host}:443:{address}"]
    raw = subprocess.check_output(args + ["--suppress-connect-headers", "https://" + host + path])
    headers, body = raw.split(b"\r\n\r\n", 1)
    lines = headers.decode("latin1").splitlines()
    fields = {k.lower(): v.strip() for k, v in (line.split(":", 1) for line in lines[1:] if ":" in line)}
    return int(lines[0].split()[1]), fields, body


class Links(HTMLParser):
    def __init__(self, path, links):
        super().__init__()
        self.path, self.links = path, links

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ("href", "src") and value:
                url = urlsplit(urljoin("https://" + APEX + self.path, value))
                if url.hostname == APEX:
                    self.links.add(quote(url.path or "/", safe="/%:@,+=-._~"))


def verify(release):
    # Keep the reference pinned to Netlify even after the public DNS switch.
    blue = json.loads(os.environ.get("BLOG_BLUE_DNS") or "{}")
    def reference(host, path):
        values = blue.get(host, [])
        if values == [APEX]:
            values = blue[APEX]
        address = next((v for v in values if ":" not in v), None)
        return request(host, path, address=address)

    pages = sorted("/" + k for k in release["files"] if k.endswith(".html"))
    if pages != Path("infra/blog-pages.txt").read_text().splitlines():
        raise ValueError("Regenerate the blog page routing list")
    links = set()
    for key in release["files"]:
        if key.endswith(".html"):
            Links("/" + key, links).feed((ROOT / key).read_text())
    paths = {"/" + quote(k) for k in release["files"]}
    for key in release["files"]:
        if key.endswith("/index.html") or key == "index.html":
            path = "/" + key[:-10]
            paths.add(path)
            if path != "/":
                paths.add(path[:-1])
    paths.update(quote(page.removesuffix(".html")) for page in pages)
    paths.add("/missing-blog-validation-404")
    def check(path):
        status, headers, body = request(STAGE, path)
        expected, original, baseline = reference(APEX, path)
        if path == "/missing-blog-validation-404" and status != 404:
            raise ValueError("Expected a real 404")
        if status != expected or status >= 500 or (path in links and status >= 400) or (path in paths and path != "/missing-blog-validation-404" and status >= 400):
            raise ValueError((path, status, expected))
        if status == 200 and "text/html" in original.get("content-type", ""):
            if body != staging_html(baseline):
                raise ValueError("Staging HTML or noindex mismatch " + path)
            code, fields, production = request(APEX, path, True)
            if code != 200 or production != baseline or "noindex" in fields.get("x-robots-tag", ""):
                raise ValueError("Production HTML or indexing mismatch " + path)
        elif status == 200 and body != baseline:
            raise ValueError("Content mismatch " + path)
        if status in (301, 302, 307, 308):
            if urljoin("https://" + APEX + path, headers["location"].replace(STAGE, APEX)) != urljoin("https://" + APEX + path, original["location"]):
                raise ValueError("Redirect mismatch " + path)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(check, sorted(paths | links)))
    for host in (APEX, "www." + APEX, "dendritestories.co.nz", "www.dendritestories.co.nz"):
        path = "/billing/?beta" if host.endswith(APEX) else "/"
        actual = request(host, path, True)
        expected = reference(host, path)
        if actual[0] != expected[0] or actual[1].get("location") != expected[1].get("location") or (
            actual[0] == 200 and actual[2] != expected[2]
        ):
            raise ValueError("Edge routing mismatch " + host)
    request(STAGE, "/")
    time.sleep(2)
    if int(request(STAGE, "/")[1].get("age", 0)) < 1:
        raise ValueError("No cached home page")
    digest = release["files"]["index.html"]
    if hashlib.sha256(request(APEX, "/", True)[2]).hexdigest() != digest:
        raise ValueError("Green home page differs from release")
    Path("verified.json").write_text(json.dumps(dict(edge=os.environ["BLOG_EDGE_IP"], home=digest)))


if __name__ == "__main__":
    file = Path("manifest.json")
    if sys.argv[1] == "manifest":
        file.write_text(json.dumps(manifest(), indent=2))
    elif sys.argv[1] == "publish":
        publish(sys.argv[2], json.loads(file.read_text()))
    elif sys.argv[1] == "verify":
        verify(json.loads(file.read_text()))
    else:
        raise ValueError("Expected manifest, publish or verify")
