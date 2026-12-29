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

    def test_hash_and_cache(self):
        self.assertEqual(set(self.release["files"]), {"index.html", "app.js"})
        self.assertIn("immutable", blog.cache("fonts/sarasa-gothic/v1.0.40/a.ttf"))
        self.assertIn("s-maxage=300", blog.cache("index.html"))
        self.assertEqual(blog.cache("app.js"), "public,max-age=3600")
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
