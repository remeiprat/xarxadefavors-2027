import importlib.util
import io
import os
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import mock

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPT = REPO_ROOT / ".github" / "scripts" / "new_entry.py"


def load_module():
    spec = importlib.util.spec_from_file_location("new_entry", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class SlugifyTests(unittest.TestCase):
    def setUp(self):
        self.mod = load_module()

    def test_strips_accents_and_punctuation(self):
        self.assertEqual(self.mod.slugify("Cafè de la Xarxa!"), "cafe-de-la-xarxa")

    def test_trims_and_collapses(self):
        self.assertEqual(self.mod.slugify("  Trobada -- de   juny  "), "trobada-de-juny")

    def test_rejects_empty(self):
        with self.assertRaises(ValueError):
            self.mod.slugify("¡¡!!")

    def test_handles_catalan_middle_dot(self):
        self.assertEqual(self.mod.slugify("Col·legi"), "col-legi")


class CreateEntryTests(unittest.TestCase):
    def setUp(self):
        self.mod = load_module()
        self.tmp = TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.today = date(2026, 12, 16)

    def tearDown(self):
        self.tmp.cleanup()

    def test_create_agenda_entry(self):
        path = self.mod.create_entry(self.root, "agenda", "Trobada de juny", self.today)
        self.assertEqual(path, self.root / "content/blog/agenda/trobada-de-juny.md")
        content = path.read_text(encoding="utf-8")
        self.assertIn('title: "Trobada de juny"', content)
        self.assertIn("date: 2026-12-16", content)
        self.assertIn("eventDate: 2026-12-16", content)
        self.assertIn('eventTime: ""', content)
        self.assertIn('location: ""', content)
        self.assertIn('category: ""', content)
        self.assertIn('summary: ""', content)
        self.assertIn("reviewNotes: []", content)

    def test_create_passada_uses_agenda_fields(self):
        path = self.mod.create_entry(self.root, "passada", "Cafè de la Xarxa", self.today)
        self.assertEqual(path, self.root / "content/blog/passades/cafe-de-la-xarxa.md")
        content = path.read_text(encoding="utf-8")
        self.assertIn("eventDate: 2026-12-16", content)
        self.assertIn('location: ""', content)

    def test_create_entrada_entry(self):
        path = self.mod.create_entry(self.root, "entrada", "Demanar ajuda", self.today)
        self.assertEqual(path, self.root / "content/blog/entrades/demanar-ajuda.md")
        content = path.read_text(encoding="utf-8")
        self.assertIn('title: "Demanar ajuda"', content)
        self.assertIn("date: 2026-12-16", content)
        self.assertIn('summary: ""', content)
        self.assertIn('description: ""', content)
        self.assertIn("reviewNotes: []", content)
        self.assertNotIn("eventDate", content)

    def test_existing_file_not_overwritten(self):
        path = self.mod.create_entry(self.root, "agenda", "Trobada de juny", self.today)
        original = path.read_bytes()
        with self.assertRaises(FileExistsError):
            self.mod.create_entry(self.root, "agenda", "Trobada de juny", self.today)
        self.assertEqual(path.read_bytes(), original)

    def test_existing_file_not_overwritten_when_exists_check_misses_race(self):
        path = self.mod.create_entry(self.root, "agenda", "Trobada de juny", self.today)
        original = path.read_bytes()
        with mock.patch.object(self.mod.Path, "exists", return_value=False):
            with self.assertRaises(FileExistsError):
                self.mod.create_entry(self.root, "agenda", "Trobada de juny", date(2027, 1, 1))
        self.assertEqual(path.read_bytes(), original)

    def test_rejects_overlong_slug(self):
        with self.assertRaises(ValueError):
            self.mod.create_entry(self.root, "agenda", "a" * 252, self.today)

    def test_existing_file_error_links_to_existing_file(self):
        self.mod.create_entry(self.root, "agenda", "Trobada de juny", self.today)
        env = {
            "GITHUB_REPOSITORY": "xarxa/favors",
            "GITHUB_REF_NAME": "main",
        }
        with mock.patch.dict(os.environ, env, clear=False):
            with self.assertRaises(FileExistsError) as ctx:
                self.mod.create_entry(self.root, "agenda", "Trobada de juny", self.today)
        self.assertIn("https://github.com/xarxa/favors/edit/main/content/blog/agenda/trobada-de-juny.md", str(ctx.exception))

    def test_title_with_quotes_is_escaped(self):
        path = self.mod.create_entry(self.root, "agenda", 'Trobada "gran"', self.today)
        content = path.read_text(encoding="utf-8")
        self.assertIn('title: "Trobada \\"gran\\""', content)

    def test_title_with_backslash_is_escaped(self):
        path = self.mod.create_entry(self.root, "entrada", "Camí C:\\barri", self.today)
        content = path.read_text(encoding="utf-8")
        self.assertIn('title: "Camí C:\\\\barri"', content)

    def test_rejects_blank_title(self):
        with self.assertRaises(ValueError):
            self.mod.create_entry(self.root, "agenda", "   ", self.today)

    def test_rejects_unknown_type(self):
        with self.assertRaises(ValueError):
            self.mod.create_entry(self.root, "altre", "Trobada", self.today)

    def test_rejects_symbol_only_title(self):
        with self.assertRaises(ValueError):
            self.mod.create_entry(self.root, "agenda", "¡¡!!", self.today)


class CliTests(unittest.TestCase):
    def setUp(self):
        self.mod = load_module()
        self.tmp = TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.today = date(2026, 12, 16)

    def tearDown(self):
        self.tmp.cleanup()

    def test_cli_prints_relative_path(self):
        out = io.StringIO()
        with mock.patch.object(self.mod, "date") as fake_date, mock.patch("pathlib.Path.cwd", return_value=self.root):
            fake_date.today.return_value = self.today
            with redirect_stdout(out):
                code = self.mod.main(["agenda", "Trobada de juny"])
        self.assertEqual(code, 0)
        self.assertEqual(out.getvalue().strip(), "content/blog/agenda/trobada-de-juny.md")

    def test_cli_reports_error_and_fails(self):
        err = io.StringIO()
        with mock.patch.object(self.mod, "date") as fake_date, mock.patch("pathlib.Path.cwd", return_value=self.root):
            fake_date.today.return_value = self.today
            with redirect_stderr(err):
                code = self.mod.main(["altre", "Trobada"])
        self.assertNotEqual(code, 0)
        self.assertIn("altre", err.getvalue())


if __name__ == "__main__":
    unittest.main()
