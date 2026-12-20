import ast
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import sync


class Spike(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.account = self.root / "fern-1"

    def worker(self, trigger="manual", fault="", expected=0):
        with tempfile.TemporaryDirectory() as cwd:
            code = """
import sys, os, runpy
def guard(event, args):
    if event.startswith(('socket.', 'subprocess.', 'os.system')):
        raise AssertionError(event)
sys.addaudithook(guard)
folder, fault = sys.argv[1:3]
sys.path.insert(0, folder)
if not fault:
    sys.argv = ['sync'] + sys.argv[3:]
    runpy.run_module('sync', run_name='__main__')
else:
    import sync
    class Timeout(sync.Ledger):
        def create(self, key, cents):
            super().create(key, cents)
            raise TimeoutError()
    options = dict(after_backup=lambda: os._exit(7)) if fault == 'crash' else dict(ledger=Timeout)
    try:
        sync.run(sync.Path(sys.argv[3]), 'manual', 'fern', **options)
    except TimeoutError:
        sys.exit(8)
"""
            result = subprocess.run(
                [sys.executable, "-IBS", "-c", code, HERE, fault,
                 self.root, trigger, "fern"], cwd=cwd, env={},
                timeout=4, capture_output=True)
            self.assertEqual(result.returncode, expected, result.stderr)
            self.assertEqual(list(Path(cwd).iterdir()), [])
            self.assertNotIn(b"fixture-canary", result.stdout + result.stderr)
            return result.stdout.strip()

    def test_repeat(self):
        self.assertEqual(self.worker(), b"1 1")
        self.assertEqual(self.worker("scheduled"), b"0 0")
        self.assertEqual(sync.Ledger(self.account).snapshot(), [["t1", 420]])
        for path in self.account.iterdir():
            self.assertNotIn(b"fixture-canary", path.read_bytes())

    def test_overlap(self):
        with ThreadPoolExecutor(2) as pool:
            self.assertCountEqual(pool.map(self.worker, ["manual", "scheduled"]),
                                  [b"1 1", b"0 0"])

    def test_crash(self):
        self.worker(fault="crash", expected=7)
        self.assertFalse((self.account / "checkpoint").exists())
        self.assertFalse((self.account / "ledger").exists())
        self.assertEqual(self.worker(), b"0 1")

    def test_timeout(self):
        self.worker(fault="timeout", expected=8)
        self.assertFalse((self.account / "checkpoint").exists())
        self.assertEqual(self.worker(), b"0 0")
        self.assertTrue((self.account / "checkpoint").exists())

    def hold(self, **options):
        with self.assertRaises(sync.Hold):
            sync.run(self.root, "manual", "fern", **options)
        self.assertFalse((self.account / "checkpoint").exists())

    def test_uncertain(self):
        ledger = Mock()
        ledger.snapshot.return_value = []
        self.hold(ledger=lambda _: ledger)
        self.hold(ledger=lambda _: ledger)
        ledger.create.assert_called_once()

    def test_access(self):
        access = sync.Access()
        sync.run(self.root, "scheduled", "moss", day=13, access=access)
        moss = self.root / "moss-2"
        before = {p: p.read_bytes() for p in moss.iterdir()}
        self.hold(access=access, day=13)
        self.hold(access=Mock(credential=lambda: None))
        self.assertFalse(self.account.exists())
        access.expiry["fern"] = 18
        self.assertEqual(sync.run(self.root, "manual", "fern", day=13, access=access), (1, 1))
        self.assertEqual(before, {p: p.read_bytes() for p in moss.iterdir()})

    def test_feed(self):
        for change in [{"next": "page2"}, {"rows": [None]}, {"account": "other"},
                       {"rows": [["posted", "", 420]]},
                       {"rows": [["posted", "a", 5]] * 2}]:
            self.hold(feed=lambda a: dict(sync.statement(a), **change))
        self.assertEqual([p.name for p in self.account.iterdir()], ["lock"])

    def test_readback(self):
        for acl in ["public", "private"]:
            class Broken(sync.Backup):
                def read(self, name):
                    return [acl, super().read(name)[1] if acl == "public" else "bad"]
            self.hold(backup=Broken, ledger=lambda _: self.fail("early ledger"))

    def test_stale(self):
        self.account.mkdir()
        sync.Files(self.account).save("checkpoint", "old")
        with self.assertRaises(sync.Hold):
            sync.run(self.root, "manual", "fern")
        self.assertFalse((self.account / "ledger").exists())

    def test_candidates(self):
        for rows in [None, [["t1", 420]] * 2, [["other", 420]], [["t1", 1]]]:
            ledger = Mock()
            ledger.snapshot.return_value = rows
            self.hold(ledger=lambda _: ledger)
            ledger.create.assert_not_called()
        ledger.snapshot.return_value = [["other", 420], ["t1", 420]]
        sync.run(self.root, "manual", "fern", ledger=lambda _: ledger)
        ledger.create.assert_not_called()

    def test_offline(self):
        self.worker("live", expected=1)
        self.assertFalse(self.account.exists())
        source = (HERE / "sync.py").read_text()
        for node in ast.walk(ast.parse(source)):
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                for alias in node.names:
                    self.assertIn(getattr(node, "module", alias.name),
                                  {"fcntl", "hashlib", "json", "os", "pathlib", "sys"})
        for folder in ["infra", ".github/workflows"]:
            for path in (HERE.parents[1] / folder).rglob("*"):
                if path.suffix in {".tf", ".yml", ".yaml"}:
                    self.assertNotIn("bank_spike", path.read_text())


if __name__ == "__main__":
    unittest.main()
