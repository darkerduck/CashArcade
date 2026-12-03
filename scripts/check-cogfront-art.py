"""Validate delivered COGFRONT images. Requires Node.js and Pillow."""
import argparse
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "cogfront/art"


def read_definitions():
    script = """
        require('./cogfront/art/files.js');
        const {SLOTS} = require('./cogfront/art.js');
        console.log(JSON.stringify([Object.values(SLOTS), globalThis.CogfrontArtFiles]));
    """
    data = subprocess.check_output(["node", "-e", script], cwd=ROOT, text=True)
    slots, listed = json.loads(data)
    return {slot["file"]: slot for slot in slots}, listed


def inspect(path, slot):
    with Image.open(path) as image:
        frames = slot.get("frames", 1)
        size = slot["w"] * frames, slot["h"]
        if image.size != size:
            raise ValueError(f"expected {size}, got {image.size}")
        if path.suffix == ".jpg":
            if image.format != "JPEG" or "A" in image.getbands():
                raise ValueError("expected opaque JPEG")
            image.load()
            return
        if image.format != "PNG" or "A" not in image.getbands():
            raise ValueError("expected PNG with alpha")
        alpha = image.getchannel("A")
        if alpha.getextrema()[0] == 255 or alpha.getextrema()[1] < 128:
            raise ValueError("missing transparent or painted pixels")
        if slot.get("type") == "sprite":
            previous = None
            for index in range(frames):
                left = index * slot["w"]
                cell = image.crop((left, 0, left + slot["w"], slot["h"]))
                if not cell.getchannel("A").getbbox():
                    raise ValueError(f"empty frame {index + 1}")
                pixels = cell.tobytes()
                if pixels == previous:
                    raise ValueError(f"identical adjacent frames at {index + 1}")
                previous = pixels
        if slot.get("tile"):
            # Compare the new centre join after exchanging the left and right halves.
            swapped = ImageChops.offset(image.convert("RGBa"), image.width // 2, 0)
            x = image.width // 2
            first = swapped.crop((x - 1, 0, x, image.height))
            second = swapped.crop((x, 0, x + 1, image.height))
            error = max(ImageStat.Stat(ImageChops.difference(first, second)).mean)
            if error > 12:
                raise ValueError(f"tile seam mean channel difference {error:.1f}/255")
        if slot.get("layer") == "ground":
            # Renderer places the 256px texture in a 142px band starting at y=398.
            y = round(40 * image.height / 142)
            if alpha.crop((0, 0, image.width, y - 1)).getbbox():
                raise ValueError("ground above the walkable surface")
            if ImageStat.Stat(alpha.crop((0, y + 2, image.width, y + 3))).mean[0] < 200:
                raise ValueError("ground below the walkable surface")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--listed-only", action="store_true", help="check an incremental delivery")
    incremental = parser.parse_args().listed_only
    slots, listed = read_definitions()
    expected = set(slots)
    names = set(listed)
    errors = []
    if len(listed) != len(names) or names - expected:
        errors.append("manifest contains duplicate or unknown names")
    if not incremental and names != expected:
        errors.append(f"missing manifest entries: {sorted(expected - names)}")
    for name in sorted(names & expected):
        slot = slots[name]
        if slot["type"] == "sprite":
            group = name.rsplit("-", 1)[0] + "-"
            if any(other.startswith(group) and other not in names for other in expected):
                errors.append(f"incomplete character: {group}")
        try:
            inspect(ART / name, slot)
        except (OSError, ValueError) as error:
            errors.append(f"{name}: {error}")
    cover = ROOT / "assets/covers/cogfront.jpg"
    if cover.exists() or not incremental:
        try:
            inspect(cover, {"w": 1672, "h": 941})
        except (OSError, ValueError) as error:
            errors.append(f"cover: {error}")
    if errors:
        sys.exit("\n".join(dict.fromkeys(errors)))
    print(f"Verified {len(names)} of {len(slots)} game images" + (" and cover" if cover.exists() else ""))


if __name__ == "__main__":
    main()
