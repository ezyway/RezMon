UUID := $(shell grep -Po '"uuid":\s*"\K[^"]+' src/metadata.json)

EXTDIR := $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
BUILD := build/$(UUID)

SRC := $(shell find src -type f)

.PHONY: build install reload uninstall zip clean pot mo test lint check


test:
	gjs -m tests/run.js


lint:
	@if command -v node >/dev/null; then \
		for f in $$(find src tests -name '*.js'); do \
			node --check "$$f" || exit 1; \
		done; \
		echo "JavaScript syntax OK"; \
	fi
	glib-compile-schemas --strict --dry-run src/schemas/
	python3 -m json.tool src/metadata.json > /dev/null
	python3 scripts/check-imports.py
	python3 scripts/check-methods.py
	@if grep -rnE '\.(set|get)_visible\(|\.set_show_on_set_parent\(|\b(add|remove)_actor\(|Clutter\.(Container|Color|Image)\b' \
		src/panel src/metrics src/utils src/extension.js; then \
		echo "Removed Clutter API used in shell code (see above)"; exit 1; \
	fi
	echo "Lint passed"


check: lint test


build: $(SRC)
	rm -rf build
	mkdir -p $(BUILD)
	cp -r src/* $(BUILD)

	@if [ -d "po" ]; then \
		echo "Compiling gettext locales..."; \
		python3 scripts/compile-locales.py $(BUILD)/locale; \
	fi

	@if [ -d "$(BUILD)/schemas" ]; then \
		echo "Compiling schemas..."; \
		glib-compile-schemas $(BUILD)/schemas; \
	fi


install: build
	@mkdir -p $(EXTDIR)
	@for entry in $(EXTDIR)/*; do \
		[ -e "$$entry" ] || continue; \
		rel=$${entry#$(EXTDIR)/}; \
		if [ ! -e "$(BUILD)/$$rel" ]; then rm -rf "$$entry"; fi; \
	done
	cp -r $(BUILD)/. $(EXTDIR)/

	gnome-extensions disable $(UUID) 2>/dev/null || true
	gnome-extensions enable $(UUID) 2>/dev/null || true

	echo "Installed $(UUID)"


reload: install
	echo "Reloaded $(UUID)"


uninstall:
	gnome-extensions disable $(UUID) 2>/dev/null || true
	rm -rf $(EXTDIR)

	echo "Uninstalled $(UUID)"


zip: build
	rm -f $(UUID).zip
	cd $(BUILD) && zip -r ../../$(UUID).zip . \
		-x "*.git*" "*node_modules*" "*__pycache__*" "*.DS_Store" "*gschemas.compiled*"

	echo "Created $(UUID).zip"


clean:
	rm -rf build

pot:
	python3 scripts/make-pot.py

mo:
	python3 scripts/compile-locales.py
