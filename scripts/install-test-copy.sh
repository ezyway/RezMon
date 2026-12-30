#!/bin/bash
# Install the working tree under a throwaway UUID so that GNOME Shell imports
# it as a brand new module (an extension can only be imported once per shell
# session). Used to test changes without restarting the shell.
set -e

UUID="rezmontest@azz.lol"
SCHEMA="org.gnome.shell.extensions.rezmontest"
SRC="/home/azzlol/dev/RezMon/src"
DEST="$HOME/.local/share/gnome-shell/extensions/$UUID"

rm -rf "$DEST"
mkdir -p "$DEST"
cp -r "$SRC/." "$DEST/"

python3 - "$DEST" "$UUID" "$SCHEMA" <<'PY'
import json, sys, pathlib

dest, uuid, schema = sys.argv[1], sys.argv[2], sys.argv[3]

meta_path = pathlib.Path(dest) / 'metadata.json'
meta = json.loads(meta_path.read_text())
meta['uuid'] = uuid
meta['name'] = 'Resource Monitor (test)'
meta['settings-schema'] = schema
meta_path.write_text(json.dumps(meta, indent=2) + '\n')

schemas = pathlib.Path(dest) / 'schemas'
old = schemas / 'org.gnome.shell.extensions.rezmon.gschema.xml'
new = schemas / f'{schema}.gschema.xml'
text = old.read_text()
text = text.replace('org.gnome.shell.extensions.rezmon', schema)
new.write_text(text)
old.unlink()
PY

glib-compile-schemas "$DEST/schemas"
echo "Test extension installed at $DEST"
