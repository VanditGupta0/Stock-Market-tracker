### ---------------------------------------------------
### Documentation (mkdocs)
### ---------------------------------------------------
# Optional: `make docs PORT=8001` to pick the port.
PORT	?= 8000
PYTHON	?= python

docs-install :
	$(PYTHON) -m pip install mkdocs mkdocs-material mkdocs-literate-nav mkdocs-section-index pymdown-extensions

docserve :
	$(PYTHON) -m mkdocs serve -a localhost:$(PORT) --livereload

docbuild :
	$(PYTHON) -m mkdocs build --strict

docs : docserve

### ---------------------------------------------------
### App (Next.js, in code/)
### ---------------------------------------------------
install :
	npm --prefix code install

dev :
	npm --prefix code run dev

build :
	npm --prefix code run build

lint :
	npm --prefix code run lint

.PHONY : docs docs-install docserve docbuild install dev build lint
### ---------------------------------------------------
