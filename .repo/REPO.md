# modelhike-blueprints package layout

This file maps the package directories, generated files, and module responsibilities for `modelhike-blueprints`.

```text
modelhike-blueprints/
├── package.blood
├── AGENTS.md
├── README.md
├── .github/
├── .repo/
├── docs/
│   ├── api-reference.md
│   ├── authoring-and-embedding.md
│   └── blueprints-catalog.md
├── official_finder.blood              # GENERATED — finder dispatch
├── official_finder_tests.blood
├── embedded/
│   ├── api_nestjs_monorepo.blood      # GENERATED — 50 assets
│   ├── api_springboot_monorepo.blood  # GENERATED — 42 assets
│   ├── web_react_app.blood            # GENERATED — 16 assets
│   └── embedded_tests.blood           # GENERATED — counts, digests, modes
├── resources/blueprints/
│   ├── api-nestjs-monorepo/           # verbatim blueprint sources
│   ├── api-springboot-monorepo/
│   └── web-react-app/
├── devtester/
│   ├── dev_main.blood
│   └── devtester_tests.blood
└── tools/
    └── embed_blueprints.blood
```

The generated files (`embedded/*.blood` and `official_finder.blood`) are generated artifacts — never edit them by hand. Edit `resources/blueprints/` (and `blueprint_specs()` in the tool when adding a blueprint) and regenerate with the Blood generator tool (`tools/embed_blueprints.blood`, no Python required).
