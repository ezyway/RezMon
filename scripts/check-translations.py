#!/usr/bin/env python3
"""Check that a .po file covers every string in the .pot template.

A missing translation is not an error, but a translation of a string that no
longer exists is a sign that the template and the catalogue have drifted
apart.
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
POT = ROOT / "po" / "rezmon.pot"
PO = ROOT / "po" / "es.po"

MSGID = re.compile(r'^msgid\s+"(.*)"\s*$')
MSGLINE = re.compile(r'^"(.*)"\s*$')


def read_msgids(path):
    """Return the message ids of a .po or .pot file."""
    ids = []
    current = None
    collecting = False

    for line in path.read_text(encoding="utf-8").split("\n"):
        match = MSGID.match(line)
        if match:
            current = match.group(1)
            collecting = True
            continue

        if collecting:
            continuation = MSGLINE.match(line)
            if continuation:
                current += continuation.group(1)
                continue

            if current is not None:
                ids.append(current)
                current = None
                collecting = False

    if current is not None:
        ids.append(current)

    return [i for i in ids if i]


def main():
    template = set(read_msgids(POT))
    catalogue = set(read_msgids(PO))

    missing = sorted(template - catalogue)
    obsolete = sorted(catalogue - template)

    for msgid in missing:
        print(f"missing translation: {msgid}")

    for msgid in obsolete:
        print(f"obsolete translation: {msgid}")

    if obsolete:
        print("\nThe catalogue has strings that the template no longer has.")
        return 1

    print(f"The catalogue covers all {len(template)} strings")
    return 0


if __name__ == "__main__":
    sys.exit(main())
