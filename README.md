# Signalist — UCS503P Project

**UCS503: Software Engineering (Project), TIET Patiala, 2026-27 ODD**

Signalist is an AI-assisted stock market tracker: live charts and company data, personal watchlists, email price alerts, a paper trader for practising with virtual money and an autonomous, Gemini-powered AI trading agent.

**Live demo:** https://agentic-trading-six-puce.vercel.app/

## Team

| Roll number | Name |
| --- | --- |
| 1024170307 | Vandit Gupta |
| 1024170305 | Sambhav Jain |
| 1024170306 | Abhinav |
| 1024170295 | Parth Gupta |
| 1024170296 | Jiya Mahajan |

This repository follows the [UCS503P project template](https://github.com/tiet-ucs503/ucs503p-202627odd-template).

## Repository layout

| Folder | What it holds |
| --- | --- |
| [`code/`](code/) | The Next.js application (source, config, `package.json`). See [`code/README.md`](code/README.md) for features, architecture and setup. |
| [`docs/`](docs/) | Project documentation as Markdown, built into a site with mkdocs. |
| [`journals/`](journals/) | One folder per team member for their weekly journal entries. |
| [`project-proposal/`](project-proposal/) | Project proposal (LaTeX). |
| [`project-report-prototype-stage/`](project-report-prototype-stage/) | Prototype-stage report (LaTeX). |
| [`project-report-final/`](project-report-final/) | Final report (LaTeX). |

## Running the app

```bash
cd code
npm install
npm run dev
```

The app needs a `.env` file in `code/`. The variables are listed in [`code/README.md`](code/README.md#getting-started). From the repository root, `make install`, `make dev`, `make build` and `make lint` run the same npm scripts.

## Documentation

The docs are plain Markdown in [`docs/`](docs/), built with [mkdocs](https://www.mkdocs.org/) and the Material theme. To preview them locally (Python 3.9+):

```bash
make docs-install   # once: installs mkdocs and its plugins
make docs           # serves the site at http://localhost:8000
```

`make docbuild` writes a static copy to `site/`.

## Journals

Each team member keeps their journal in `journals/<roll-number>-<name>/`. Start from the member's `index.md` and add one Markdown file per week, for example `w1-<topic>.md`. Journals are included in the docs site.

## Licence

[MIT](LICENSE)
