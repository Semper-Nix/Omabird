"""Run with: python3 -m unittest discover tests"""
import json, os, select, shutil, struct, subprocess, tempfile, unittest
from pathlib import Path

HELPER = Path(__file__).resolve().parent.parent / "bin/omabird"
NAME = "org.omarchy.omabird"
GOOD = Path(os.environ.get("OMARCHY_PATH", "/usr/share/omarchy")) / "themes/tokyo-night/colors.toml"


class HelperTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.home)
        self.current = self.home / ".local/state/omarchy/current"
        (self.current / "theme").mkdir(parents=True)
        self.colors = self.current / "theme/colors.toml"
        self.state = self.home / ".local/state/omabird/theme.json"
        shutil.copy(GOOD, self.colors)
        (self.current / "theme.name").write_text("tokyo-night\n")

    def run_helper(self, *args):
        return subprocess.run([HELPER, *args], env={**os.environ, "HOME": str(self.home)},
                              capture_output=True, text=True, timeout=20)

    def files(self):
        return {p for p in self.home.rglob("*") if p.is_file()}

    def test_sync_writes_palette(self):
        self.assertEqual(self.run_helper("sync").returncode, 0)
        data = json.loads(self.state.read_text())
        self.assertEqual(data["theme"], "tokyo-night")
        self.assertEqual(data["palette"]["mode"], "dark")
        self.assertEqual(data["palette"]["background"], "#1a1b26")

    def test_bad_palettes_keep_previous_colors(self):
        self.run_helper("sync")
        before = self.state.read_bytes()
        for text in ("garbage [[[", "", 'background = "#zzz"\n', None):
            with self.subTest(text=text):
                if text is None:
                    self.colors.unlink()
                else:
                    self.colors.write_text(text)
                result = self.run_helper("sync")
                self.assertNotEqual(result.returncode, 0)
                self.assertTrue(result.stderr.startswith("omabird: "), result.stderr)
                self.assertEqual(self.state.read_bytes(), before)

    def test_setup_then_remove_leaves_other_files_alone(self):
        other = self.home / ".config/omarchy/hooks/theme-set.d/other"
        other.parent.mkdir(parents=True)
        other.write_text("#!/bin/bash\n")
        before = self.files()
        self.assertEqual(self.run_helper("setup").returncode, 0)
        manifest = json.loads(
            (self.home / f".mozilla/native-messaging-hosts/{NAME}.json").read_text())
        self.assertEqual(manifest["name"], NAME)
        self.assertEqual(manifest["path"], str(HELPER))
        self.assertEqual(manifest["allowed_extensions"], ["omabird@omarchy.local"])
        self.assertEqual(len(self.files() - before), 3)
        self.assertEqual(self.run_helper("remove").returncode, 0)
        self.assertEqual(self.files(), before)

    def test_host_messages(self):
        self.run_helper("sync")
        host = subprocess.Popen([HELPER, f"/x/{NAME}.json", "omabird@omarchy.local"],
                                env={**os.environ, "HOME": str(self.home)},
                                stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        self.addCleanup(host.stdout.close)
        self.addCleanup(host.kill)

        def read():
            self.assertTrue(select.select([host.stdout], [], [], 10)[0], "no message")
            size = struct.unpack("=I", host.stdout.read(4))[0]
            return json.loads(host.stdout.read(size))

        self.assertEqual(read()["palette"]["background"], "#1a1b26")
        self.run_helper("sync")  # unchanged: must stay silent
        self.assertFalse(select.select([host.stdout], [], [], 1)[0], "sent without a change")
        shutil.copy(GOOD.parent.parent / "gruvbox/colors.toml", self.colors)
        self.run_helper("sync")
        self.assertEqual(read()["palette"]["background"], "#282828")
        host.stdin.close()
        self.assertEqual(host.wait(10), 0)


if __name__ == "__main__":
    unittest.main()
