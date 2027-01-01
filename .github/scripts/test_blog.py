import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import blog


class BlogTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(tmp.name)
        env = patch.dict(os.environ, GITHUB_SHA="a" * 40)
        env.start()
        self.addCleanup(env.stop)
        Path("observation.json").write_text("{}")
        blog.ROOT.mkdir()
        (blog.ROOT / "index.html").write_text("home")
        (blog.ROOT / "app.js").write_text("script")
        (blog.ROOT / "_headers").write_text("Netlify only")
        self.release = blog.manifest()
        Path("manifest.json").write_text(json.dumps(self.release))

    def test_netlify_config_at_any_depth(self):
        for folder in (blog.ROOT, blog.ROOT / "browser/assets"):
            folder.mkdir(parents=True, exist_ok=True)
            for name in ("_headers", "_redirects"):
                (folder / name).write_text("Netlify only")
        (blog.ROOT / "browser/assets/_headers.txt").write_text("public")
        self.assertEqual(set(blog.manifest()["files"]),
                         {"index.html", "app.js", "browser/assets/_headers.txt"})

    @patch("blog.time.sleep")
    @patch("blog.request")
    def test_stale_asset_revalidated(self, request, sleep):
        request.side_effect = [(200, {}, b"old"), (200, {}, b"script")]
        blog.check_file(blog.STAGE, "/app.js", self.release["files"]["app.js"])
        self.assertEqual(request.call_count, 2)
        self.assertTrue(request.call_args.kwargs["revalidate"])

    @patch("blog.time.sleep")
    @patch("blog.request", return_value=(200, {}, b"wrong"))
    def test_persistent_mismatch_fails(self, request, sleep):
        with self.assertRaisesRegex(ValueError, "mattheard.net/app.js"):
            blog.check_file(blog.APEX, "/app.js", self.release["files"]["app.js"])
        self.assertEqual(request.call_count, 4)

    def test_altered_artifact_fails_before_network(self):
        (blog.ROOT / "app.js").write_bytes(b"edited")
        with self.assertRaisesRegex(ValueError, "Altered release"):
            blog.verify(self.release)

    @patch("blog.time.sleep")
    @patch.dict(os.environ, BLOG_EDGE_IP="192.0.2.1")
    def test_verify_release_routes(self, sleep):
        Path("infra").mkdir()
        Path("infra/blog-pages.txt").write_text("/billing/index.html\n/index.html\n")
        (blog.ROOT / "billing").mkdir()
        (blog.ROOT / "billing/index.html").write_bytes(b"billing")

        def serve(host, path, edge=False, **kwargs):
            if host.startswith("www." + blog.APEX):
                return 301, {"location": "https://" + blog.APEX + path}, b""
            if host.endswith(".nz"):
                return 200, {}, b"other site"
            if not edge:
                self.assertEqual((host, path), (blog.STAGE, "/"))
            if path == "/missing-blog-validation-404":
                return 404, {}, b""
            if path in ("/billing", "/billing/index", "/index"):
                return 301, {"location": "/" if path == "/index" else "/billing/"}, b""
            if path == "/app.js":
                return 200, {}, b"script"
            body = b"billing" if path.startswith("/billing/") else b"home"
            return 200, {"age": "5"}, blog.staging_html(body) if host == blog.STAGE else body

        with patch("blog.request", side_effect=serve):
            blog.verify(blog.manifest())
        self.assertTrue(Path("verified.json").exists())

    def test_hash_and_cache(self):
        self.assertEqual(set(self.release["files"]), {"index.html", "app.js"})
        self.assertIn("immutable", blog.cache("fonts/sarasa-gothic/v1.0.40/a.ttf"))
        self.assertIn("s-maxage=300", blog.cache("index.html"))
        self.assertIn("no-cache", blog.cache("app.js"))
        self.assertIn("immutable", blog.cache("app.012345abcdef.js"))
        (blog.ROOT / "index.html").write_text("changed")
        with self.assertRaises(ValueError):
            blog.publish(blog.APEX, self.release, Mock())

    def test_publish_and_restore(self):
        from base64 import b64encode
        from hashlib import md5
        bucket = Mock()
        stale = Mock(metadata={}, generation=7)
        stale.name = "browser/assets/_headers"
        objects = {stale.name: stale}
        bucket.delete_blob.side_effect = lambda key, **kwargs: objects.pop(key)
        uploaded = []
        bucket.list_blobs.side_effect = lambda: list(objects.values())

        def new(key):
            blob = Mock(metadata={}, generation=1)
            blob.name = key

            def upload(path, **kwargs):
                blob.md5_hash = b64encode(md5(Path(path).read_bytes()).digest()).decode()
                blob.content_type = kwargs["content_type"]
                objects[key] = blob
                uploaded.append(key)

            blob.upload_from_filename.side_effect = upload
            return blob

        bucket.blob.side_effect = new
        for contents in ("home", "new", "home"):
            (blog.ROOT / "index.html").write_text(contents)
            Path("manifest.json").write_text(json.dumps(blog.manifest()))
            blog.publish(blog.APEX, blog.manifest(), bucket)
        bucket.delete_blob.assert_called_once_with(stale.name, if_generation_match=7)
        self.assertEqual(uploaded[0], "app.js")
        self.assertCountEqual(uploaded[1:], ["index.html", "_staging/index.html"] * 3)
        self.assertEqual(blog.manifest(), self.release)
        self.assertEqual(json.loads(Path("deployment.json").read_text())["storageDeployment"]["objects"], 3)

    def test_only_staging_html_gets_noindex(self):
        for start in (b"<html><head>", b"<html lang='en'>"):
            page = start + b"<title>Blog</title>"
            self.assertEqual(blog.staging_html(page), start + blog.NOINDEX + b"<title>Blog</title>")
        with self.assertRaises(ValueError):
            blog.publish(blog.STAGE, self.release, Mock())

    def test_bad_upload_blocks_html(self):
        bucket = Mock()
        bucket.list_blobs.return_value = []
        with self.assertRaises(ValueError):
            blog.publish(blog.APEX, self.release, bucket)
        bucket.blob.assert_called_once_with("app.js")
        self.assertFalse(Path("deployment.json").exists())


if __name__ == "__main__":
    unittest.main()
