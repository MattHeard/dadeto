"""One fixed synthetic statement per account. Unix, standard library only."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import sys

ACCOUNTS = {"fern": "fern-1", "moss": "moss-2"}


class Hold(Exception):
    pass


def require(condition):
    if not condition:
        raise Hold()


class Access:
    def __init__(self):
        self.expiry = {"fern": 12, "moss": 20}

    def credential(self):
        return "fixture-canary"

    def consent(self, bank, day):
        return day < self.expiry[bank]


def statement(account):
    return {"account": account, "next": None, "rows": [
        ["posted", "t1", 420], ["pending", "t2", -35]]}


def posted(page, account):
    require(isinstance(page, dict) and set(page) == {"account", "next", "rows"})
    require(page["account"] == account and page["next"] is None)
    rows = page["rows"]
    require(isinstance(rows, list) and 0 < len(rows) <= 16)
    result = {}
    for row in rows:
        require(isinstance(row, list) and len(row) == 3)
        status, key, cents = row
        require(status in ("posted", "pending") and type(cents) is int)
        if status == "posted":
            require(isinstance(key, str) and key.isalnum() and len(key) <= 16)
            require(key not in result)
            result[key] = cents
    return result


class Files:
    def __init__(self, directory):
        self.directory = directory

    def read(self, name, default=None):
        path = self.directory / name
        if not path.exists():
            return default
        require(path.stat().st_size <= 16384)
        value = json.loads(path.read_bytes())
        require(value is not None)
        return value

    def clear_intent(self):
        (self.directory / "intent").unlink()

    def save(self, name, value):
        temp = self.directory / (name + ".tmp")
        temp.write_text(json.dumps(value))
        temp.replace(self.directory / name)


class Backup(Files):
    def upload_once(self, digest, body):
        if (self.directory / digest).exists():
            return 0
        self.save(digest, ["private", body])
        return 1


class Ledger(Files):
    def snapshot(self):
        rows = self.read("ledger", [])
        require(isinstance(rows, list) and len(rows) <= 32)
        for row in rows:
            require(isinstance(row, list) and len(row) == 2)
            require(isinstance(row[0], str) and row[0].isalnum() and type(row[1]) is int)
        return rows

    def create(self, key, cents):
        self.save("ledger", self.snapshot() + [[key, cents]])


def matched(ledger, key, cents):
    rows = ledger.snapshot()
    require(rows is not None)
    hits = [amount for candidate, amount in rows if candidate == key]
    if hits:
        require(hits == [cents])
        return True
    require(all(amount != cents for _, amount in rows))
    return False


def reconcile(store, ledger, entries, digest):
    intent = store.read("intent")
    if intent is not None:
        require(isinstance(intent, str) and intent in entries)
        require(matched(ledger, intent, entries[intent]))
        store.clear_intent()
    creates = 0
    for key, cents in entries.items():
        if matched(ledger, key, cents):
            continue
        store.save("intent", key)
        ledger.create(key, cents)
        require(matched(ledger, key, cents))
        creates += 1
        store.clear_intent()
    store.save("checkpoint", digest)
    return creates


def run(root, trigger, bank, *, access=None, day=10, feed=statement,
        checkpoint=Files, backup=Backup, ledger=Ledger, after_backup=lambda: None):
    require(trigger in ("manual", "scheduled") and bank in ACCOUNTS)
    access = access or Access()
    require(access.credential() and access.consent(bank, day))
    account = ACCOUNTS[bank]
    directory = root / account
    directory.mkdir(mode=0o700, exist_ok=True)
    with (directory / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        store = checkpoint(directory)
        page = feed(account)
        entries = posted(page, account)
        body = json.dumps(page, sort_keys=True)
        digest = hashlib.sha256(body.encode()).hexdigest()
        previous = store.read("checkpoint")
        require(previous in (None, digest))
        vault = backup(directory)
        uploads = vault.upload_once(digest, body)
        require(vault.read(digest) == ["private", body])
        after_backup()
        if previous == digest:
            return uploads, 0
        return uploads, reconcile(store, ledger(directory), entries, digest)


if __name__ == "__main__":
    try:
        require(len(sys.argv) == 4)
        os.umask(0o077)
        print(*run(Path(sys.argv[1]), *sys.argv[2:]))
    except (Hold, OSError, ValueError):
        sys.exit("held")
