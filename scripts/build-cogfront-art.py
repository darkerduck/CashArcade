"""Build the web copies of the COGFRONT art. Requires Pillow.

The PNG/JPEG files named in docs/COGFRONT_ART_SPEC.md stay in cogfront/art/ as masters.
The game downloads a WebP copy of each listed master (same name, .webp extension),
which is roughly a quarter of the size. Run this after adding or changing any master:

    python3 scripts/build-cogfront-art.py            # rebuild only stale copies
    python3 scripts/build-cogfront-art.py --all      # rebuild everything
"""
import argparse
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "cogfront/art"
QUALITY = 84  # colour quality; alpha is always stored losslessly


def listed_files():
    source = (ART / "files.js").read_text(encoding="utf-8")
    body = source.split("CogfrontArtFiles", 1)[1]
    return re.findall(r"'([^']+\.(?:png|jpg))'", body)


def web_name(name):
    return Path(name).with_suffix(".webp").name


def build(name):
    master, target = ART / name, ART / web_name(name)
    with Image.open(master) as image:
        image.load()
        mode = "RGBA" if image.mode in ("RGBA", "LA", "P") else "RGB"
        image.convert(mode).save(target, "WEBP", quality=QUALITY, alpha_quality=100, method=6, exact=False)
    with Image.open(target) as check:
        if check.size != Image.open(master).size:
            raise SystemExit(f"{target.name}: size changed")
    return master.stat().st_size, target.stat().st_size


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--all", action="store_true", help="rebuild every copy, not only stale ones")
    args = parser.parse_args()
    before = after = built = 0
    for name in listed_files():
        master, target = ART / name, ART / web_name(name)
        if not master.exists():
            sys.exit(f"missing master: {name}")
        if args.all or not target.exists() or target.stat().st_mtime < master.stat().st_mtime:
            build(name)
            built += 1
        before += master.stat().st_size
        after += target.stat().st_size
    print(f"built {built} file(s); masters {before / 1048576:.1f} MB -> web copies {after / 1048576:.1f} MB")


if __name__ == "__main__":
    main()
