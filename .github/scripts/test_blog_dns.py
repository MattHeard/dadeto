"""Simulate the provider without DNS or cloud access."""
import hashlib
import os
import unittest
from unittest.mock import patch

import blog_dns as dns

BLUE = {dns.APEX: ["75.2.60.5", "2600:1f18:16e:df01::259"], dns.WWW: ["75.2.60.5"]}
EDGE = "34.120.10.11"
HOME = b"<title>Matt Heard</title>"


class SwitchTest(unittest.TestCase):
    def setUp(self):
        self.blue, self.green = dns.addresses(BLUE, EDGE)
        self.writes = []
        self.rows = {}
        self.counter = 0
        self.fail_once = False
        for host, kind, value in self.blue:
            self.add(dict(hostname=host, type=kind, value=value))
        self.add(dict(hostname=dns.APEX, type="MX", value="mail.example"))
        self.add(dict(hostname="staging." + dns.APEX, type="A", value=EDGE))
        for mock in (
            patch.object(dns, "api", self.api),
            patch.object(dns, "request", self.request),
            patch.dict(os.environ, VERIFIED_HOME=hashlib.sha256(HOME).hexdigest()),
        ):
            mock.start()
            self.addCleanup(mock.stop)

    def add(self, data):
        self.counter += 1
        self.rows[str(self.counter)] = dict(data, id=str(self.counter), managed=False)

    def api(self, method="GET", suffix="", data=None):
        if method == "GET":
            return list(self.rows.values()) if suffix else {"name": dns.APEX}
        self.writes.append(method)
        if method == "POST":
            self.add(data)
        elif method == "DELETE":
            del self.rows[suffix.split("/")[-1]]
            if self.fail_once:
                self.fail_once = False
                raise TimeoutError()

    def request(self, host, path, address):
        if host == dns.WWW:
            return 301, {"location": "https://" + dns.APEX + path}, b""
        return 200, {}, HOME

    def switch(self, target="green", apply=True):
        dns.switch(target, apply, self.blue, self.green)

    def test_round_trip(self):
        self.switch(apply=False)
        self.assertFalse(self.writes)
        self.switch()
        self.assertEqual(self.writes, ["POST", "POST", "DELETE", "DELETE", "DELETE"])
        self.assertEqual(set(dns.read(self.green)), self.green)
        self.writes.clear()
        self.switch()
        self.assertFalse(self.writes)
        del os.environ["VERIFIED_HOME"]
        self.switch("blue")
        self.assertEqual(set(dns.read(self.blue)), self.blue)
        self.assertEqual(self.rows["4"]["type"], "MX")
        self.assertEqual(self.rows["5"]["hostname"], "staging." + dns.APEX)

    def test_failed_delete_compensates(self):
        self.fail_once = True
        with self.assertRaises(TimeoutError):
            self.switch()
        self.assertEqual(set(dns.read(self.blue)), self.blue)

    def test_wrong_release(self):
        os.environ["VERIFIED_HOME"] = "0" * 64
        with self.assertRaises(RuntimeError):
            self.switch()
        self.assertFalse(self.writes)

    def test_managed_or_unknown_record(self):
        self.rows["1"]["managed"] = True
        with self.assertRaises(ValueError):
            self.switch()
        self.rows["1"].update(managed=False, value="8.8.8.8")
        with self.assertRaises(ValueError):
            self.switch("blue")
        self.assertFalse(self.writes)

    def test_partial_switch_requires_blue(self):
        self.add(dict(hostname=dns.APEX, type="A", value=EDGE))
        with self.assertRaises(ValueError):
            self.switch()
        self.switch("blue")
        self.assertEqual(set(dns.read(self.blue)), self.blue)


if __name__ == "__main__":
    unittest.main()
