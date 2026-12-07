#!/usr/bin/env python3
"""Build and sync the WASM bundles used by the documentation site."""

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUNDLES = (
    ("wasm-bindings", "wasm", "modern_colorthief_wasm"),
    ("wasm-bindings-webgpu", "wasm-webgpu", "modern_colorthief_webgpu"),
)


def sync_bundles(check: bool) -> int:
    synced = True
    for crate, output, name in BUNDLES:
        crate_dir = ROOT / "crates" / crate
        destination = ROOT / "docs" / "public" / output
        if not check:
            subprocess.run(
                [
                    "wasm-pack",
                    "build",
                    "--release",
                    "--target",
                    "web",
                    "--out-name",
                    name,
                ],
                cwd=crate_dir,
                check=True,
            )
            destination.mkdir(parents=True, exist_ok=True)

        for filename in (f"{name}.js", f"{name}_bg.wasm"):
            source = crate_dir / "pkg" / filename
            target = destination / filename
            if check:
                if (
                    not source.is_file()
                    or not target.is_file()
                    or source.read_bytes() != target.read_bytes()
                ):
                    print(
                        f"{target.relative_to(ROOT)} is missing or out of sync with {source.relative_to(ROOT)}",
                        file=sys.stderr,
                    )
                    synced = False
            else:
                shutil.copyfile(source, target)
    return 0 if synced else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check", action="store_true", help="Compare bundles without rebuilding."
    )
    try:
        return sync_bundles(parser.parse_args().check)
    except (OSError, subprocess.CalledProcessError) as error:
        print(f"WASM sync failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
