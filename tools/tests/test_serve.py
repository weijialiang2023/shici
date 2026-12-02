import json
import os
import tempfile
import unittest
from pathlib import Path

import serve


class ServeTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp_dir.cleanup)
        root = Path(self.temp_dir.name)
        self.orig_state_dir = serve.STATE_DIR
        self.orig_state_file = serve.STATE_FILE
        self.orig_prev_file = serve.PREV_FILE
        self.orig_daily_dir = serve.DAILY_DIR
        self.orig_checkpoint_dir = serve.CHECKPOINT_DIR

        serve.STATE_DIR = root
        serve.STATE_FILE = root / "state.json"
        serve.PREV_FILE = root / "state.prev.json"
        serve.DAILY_DIR = root / "history" / "daily"
        serve.CHECKPOINT_DIR = root / "history" / "checkpoints"

    def tearDown(self):
        serve.STATE_DIR = self.orig_state_dir
        serve.STATE_FILE = self.orig_state_file
        serve.PREV_FILE = self.orig_prev_file
        serve.DAILY_DIR = self.orig_daily_dir
        serve.CHECKPOINT_DIR = self.orig_checkpoint_dir

    def _make_handler(self):
        return serve.Handler.__new__(serve.Handler)

    def test_is_hidden_path_blocks_dotfiles_and_dotdirs(self):
        self.assertTrue(serve._is_hidden_path("/.git/config"))
        self.assertTrue(serve._is_hidden_path("/.gitignore"))
        self.assertTrue(serve._is_hidden_path("/.github/workflows/pages.yml"))
        self.assertTrue(serve._is_hidden_path("/docs/.secret?v=1"))
        self.assertFalse(serve._is_hidden_path("/index.html"))
        self.assertFalse(serve._is_hidden_path("/data/books/gaokao.json?v=27"))

    def test_write_state_is_atomic_and_preserves_prev(self):
        handler = self._make_handler()
        first = json.dumps({"words": {}, "meta": {"revision": 1}}).encode("utf-8")
        second = json.dumps({"words": {"w1": {"seen": 1}}, "meta": {"revision": 2}}).encode("utf-8")

        status1, _ = handler._write_state(first, expected_revision=0)
        self.assertEqual(status1, "ok")
        self.assertEqual(serve.STATE_FILE.read_bytes(), first)
        self.assertFalse(serve.PREV_FILE.exists())

        status2, _ = handler._write_state(second, expected_revision=1)
        self.assertEqual(status2, "ok")
        self.assertEqual(serve.STATE_FILE.read_bytes(), second)
        self.assertEqual(serve.PREV_FILE.read_bytes(), first)

        conflict_status, details = handler._write_state(second, expected_revision=1)
        self.assertEqual(conflict_status, "conflict")
        self.assertEqual(details[0], 2)
        self.assertEqual(details[1], second)


if __name__ == "__main__":
    unittest.main()
