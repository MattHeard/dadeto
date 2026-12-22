"""Switch only reviewed, unmanaged Netlify web addresses."""
import hashlib
import ipaddress
import json
import os
import re
from urllib.parse import quote
from urllib.request import Request, urlopen

from blog import APEX, request

WWW = "www." + APEX
ZONE = "https://api.netlify.com/api/v1/dns_zones/"


def api(method="GET", suffix="", data=None):
    zone_id = quote(os.environ["NETLIFY_ZONE_ID"], safe="")
    req = Request(ZONE + zone_id + suffix, method=method,
                  data=json.dumps(data).encode() if data else None,
                  headers={"Authorization": "Bearer " + os.environ["NETLIFY_DNS_TOKEN"],
                           "Content-Type": "application/json"})
    with urlopen(req, timeout=15) as result:
        return json.loads(result.read() or b"null")


def addresses(blue, edge):
    if set(blue) != {APEX, WWW}:
        raise ValueError("Both blue hostnames are required")
    old, new = set(), set()
    for host, values in blue.items():
        if host == WWW and values == [APEX]:
            old.add((host, "CNAME", APEX))
            new.add((host, "CNAME", APEX))
            continue
        if not isinstance(values, list):
            raise ValueError("Expected an address list")
        for value in values:
            ip = ipaddress.ip_address(value)
            if not ip.is_global or str(ip) == edge:
                raise ValueError("Invalid Netlify address")
            old.add((host, "A" if ip.version == 4 else "AAAA", str(ip)))
        if not any(item[:2] == (host, "A") for item in old):
            raise ValueError("Missing blue IPv4 address")
        new.add((host, "A", edge))
    if not ipaddress.IPv4Address(edge).is_global:
        raise ValueError("Invalid Google frontend")
    return old, new


def read(allowed):
    result = {}
    for record in api("GET", "/dns_records"):
        host = record["hostname"].lower().rstrip(".")
        kind = record["type"]
        if host not in (APEX, WWW) or kind in {"TXT", "MX", "CAA", "NS", "SOA", "SRV"}:
            continue
        key = (host, kind, record["value"].lower().rstrip("."))
        if (key not in allowed or key in result or record.get("managed") is not False
                or not re.fullmatch(r"[a-zA-Z0-9_-]+", record["id"])):
            raise ValueError("Unexpected or managed web record: " + str(key))
        result[key] = record["id"]
    return result


def reconcile(desired, allowed):
    current = read(allowed)
    for host, kind, value in sorted(desired - current.keys()):
        if kind == "CNAME":
            raise ValueError("The www alias must already exist")
        api("POST", "/dns_records", dict(hostname=host, type=kind, value=value, ttl=300))
    current = read(allowed)
    if not desired <= current.keys():
        raise RuntimeError("Destination addresses missing after creation")
    for key in sorted(current.keys() - desired):
        api("DELETE", "/dns_records/" + current[key])
    if read(allowed).keys() != desired:
        raise RuntimeError("DNS readback differs from requested state")


def probe(records, digest=None):
    for host, kind, value in sorted(records):
        if kind == "AAAA":
            continue  # Hosted runners may lack IPv6 connectivity.
        ips = [value] if kind == "A" else [v for h, k, v in records if h == APEX and k == "A"]
        for ip in ips:
            path = "/" if host == APEX else "/billing/?beta"
            status, headers, body = request(host, path, address=ip)
            if host == WWW:
                if status != 301 or headers.get("location") != "https://" + APEX + path:
                    raise RuntimeError("Unexpected www redirect")
            elif status != 200 or b"<title>Matt Heard</title>" not in body:
                raise RuntimeError("Unexpected blog home page")
            elif digest and hashlib.sha256(body).hexdigest() != digest:
                raise RuntimeError("Homepage differs from the verified release")


def switch(target, apply, blue, green):
    if target not in ("green", "blue") or api()["name"].rstrip(".") != APEX:
        raise ValueError("Incorrect destination or DNS zone")
    desired = green if target == "green" else blue
    allowed = blue | green
    before = set(read(allowed))
    # A previous interruption may leave both providers serving a host.
    aliases = blue & green
    if not aliases <= before or (target == "green" and before not in (blue, green)):
        raise ValueError("DNS drift. Review the current web records before continuing.")
    for label, changes in (("Add", desired - before), ("Remove", before - desired)):
        print(label, sorted(changes))
    digest = os.environ["VERIFIED_HOME"] if target == "green" else None
    probe(desired, digest)
    if not apply or before == desired:
        return
    if set(read(allowed)) != before:
        raise RuntimeError("DNS changed during verification")
    try:
        reconcile(desired, allowed)
        probe(desired, digest)
    except Exception:
        if target == "green":
            print("Promotion failed. Restoring Netlify addresses.")
            reconcile(blue, allowed)
        raise


if __name__ == "__main__":
    switch(os.environ["TARGET"], os.environ["APPLY"] == "true",
           *addresses(json.loads(os.environ["BLOG_BLUE_DNS"]), os.environ["BLOG_EDGE_IP"]))
