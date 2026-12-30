#!/usr/bin/env python3
"""Extract the translatable strings from the source into po/rezmon.pot.

Only the strings wrapped in the gettext helper are collected, and every entry
keeps a reference to the file and line it came from so that translators can
find the context they need.
"""

import re
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT / "src"
OUTPUT = ROOT / "po" / "rezmon.pot"

# _("text") or _('text'), with the usual escapes inside the string.
PATTERN = re.compile(r"_\(\s*(?P<quote>['\"])(?P<text>(?:\\.|(?!\1).)*)\1", re.DOTALL)

HEADER = '''# RezMon translation template.
# Copyright (C) 2026 AZZlOl
#
msgid ""
msgstr ""
"Project-Id-Version: rezmon\\n"
"Report-Msgid-Bugs-To: https://github.com/ezyway/RezMon\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=UTF-8\\n"
"Content-Transfer-Encoding: 8bit\\n"
'''


def escape(text):
    return text.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


def collect():
    """Return {string: [references]} for every translatable string."""
    found = {}

    for path in sorted(SOURCE_DIR.rglob("*.js")):
        relative = path.relative_to(ROOT)
        lines = path.read_text(encoding="utf-8").split("\n")

        for number, line in enumerate(lines, start=1):
            for match in PATTERN.finditer(line):
                text = match.group("text")
                if not text:
                    continue

                reference = f"{relative}:{number}"
                found.setdefault(text, []).append(reference)

    return found


def main():
    found = collect()

    if not found:
        print("No translatable strings were found")
        return 1

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)

    with OUTPUT.open("w", encoding="utf-8") as pot:
        pot.write(HEADER)
        pot.write("\n")

        for text in sorted(found):
            for reference in found[text]:
                pot.write(f"#: {reference}\n")
            pot.write(f'msgid "{escape(text)}"\n')
            pot.write('msgstr ""\n')
            pot.write("\n")

    print(f"Wrote {OUTPUT.relative_to(ROOT)} with {len(found)} strings")
    return 0


if __name__ == "__main__":
    sys.exit(main())
