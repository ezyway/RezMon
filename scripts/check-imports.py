#!/usr/bin/env python3
"""Check that every relative import in the source resolves.

Two mistakes are caught here:

  - an import path that points at a file that does not exist, such as a
    "../" that should have been "./"
  - a named import that the target module does not export

Both make the extension fail to load, so they are worth failing the lint
step for.
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIRECTORIES = [ROOT / "src", ROOT / "tests"]

IMPORT = re.compile(
    r"import\s+(?P<names>\{[^}]*\}|[A-Za-z_$][\w$]*)?\s*from\s+['\"](?P<path>\.[^'\"]+)['\"]",
    re.DOTALL,
)


def exported_names(path):
    """The names a module exports, as far as a plain scan can tell."""
    text = path.read_text(encoding="utf-8")
    names = set()

    for match in re.finditer(
        r"export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)",
        text,
    ):
        names.add(match.group(1))

    for match in re.finditer(r"export\s*\{([^}]*)\}", text):
        for part in match.group(1).split(","):
            name = part.strip().split(" as ")[-1].strip()
            if name:
                names.add(name)

    return names


def main():
    problems = []

    for directory in DIRECTORIES:
        for source in sorted(directory.rglob("*.js")):
            text = source.read_text(encoding="utf-8")

            for match in IMPORT.finditer(text):
                target = (source.parent / match.group("path")).resolve()

                if not target.exists():
                    problems.append(
                        f"{source.relative_to(ROOT)}: {match.group('path')} does not exist")
                    continue

                names = match.group("names") or ""
                if not names.startswith("{"):
                    continue

                available = exported_names(target)

                for part in names.strip("{}").split(","):
                    name = part.strip().split(" as ")[0].strip()
                    if name and name not in available:
                        problems.append(
                            f"{source.relative_to(ROOT)}: "
                            f"{match.group('path')} does not export {name}")

    for problem in problems:
        print(f"  {problem}")

    if problems:
        print(f"\n{len(problems)} import problem(s) found")
        return 1

    print("Imports resolve")
    return 0


if __name__ == "__main__":
    sys.exit(main())
