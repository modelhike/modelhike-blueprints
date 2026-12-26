# Official Blueprints Catalog

Deep-dive reference for the three embedded blueprints, verified against their verbatim sources in `resources/blueprints/`. Every blueprint is a folder whose `main.ss` SoupyScript entry point drives `render-file` / `render-folder` / `copy-folder` statements against the hydrated model; the generation contract automatically renders the `_root_/` folder to the output root first, before `main.ss` executes. For the scripting language itself see the [modelhike scripting guide](https://github.com/modelhike/modelhike/blob/main/docs/scripting-and-templates.md).

A shared convention across all three blueprints: front matter at the top of `main.ss` declares **default** configuration values (`Product-name`, `Company-name`, …) that the model's own `main.tconfig` can override, plus `symbols-to-load`, which selects the language type/default-value mappings used by the `typename` and `default-value` modifiers.

---

## `api-nestjs-monorepo` — NestJS + TypeScript + MongoDB

**Target stack:** NestJS monorepo, TypeScript, MongoDB, CQRS command/query buses, Yup validation, Jest.

### Front matter

```text
Product-name : Example Product
Company-name : Example Company
symbols-to-load : typescript, mongodb_typescript
```

### Supported API kinds

`main.ss` inspects `entity | apis` and dispatches on these members — anything else hits `fatal-error unknown api '<name>', with type '<type>'`:

| API wrapper member | Generated artifact |
|---|---|
| `api.is-create` | `create.<entity>.ts` — `Create<Entity>Command` |
| `api.is-update` | `update.<entity>.ts` — `Update<Entity>Command` |
| `api.is-delete` | `delete.<entity>.ts` — `Delete<Entity>Command` |
| `api.is-get-by-id` | `get.<entity>.byId.ts` — `Get<Entity>Query` |
| `api.is-list` | `list.<entities>.ts` — `Find<Entity>ByQuery` |
| `api.is-list-by-custom-props` | `<api-name-kebab>.ts` — `<ApiName>Query` |

Each command/query file records `api.cqrs-classname` and `api.cqrs-file-import-path` back onto the API object so `entity.controller.teso` can import them.

### Generated project layout

| Output path | Source template / assets |
|---|---|
| `/libs/domain-models/domain.entities.ts` | `domain-model-files/typescript.domain.classes.teso` — exports a class per type in every module, importing shared types from `./common.classes` |
| `/libs/domain-models/common.classes.ts` | `domain-model-files/typescript.common.classes.teso` |
| `/libs/validation/yup.domain.entities.schema.ts` | `validation-files/yup.domain.classes.teso` |
| `/libs/validation/yup.common.classes.schema.ts` | `validation-files/yup.common.classes.teso` |
| `/apps/<module>/src/<entity>/crud/*` | `entity-files/crud/*.teso` — one command/query file per supported API |
| `/apps/<module>/src/<entity>/controller.ts` | `entity-files/rest-api/entity.controller.teso` — versioned `@Controller` wired to `CommandBus`/`QueryBus` |
| `/apps/<module>/src/<entity>/controller.test.ts` | `entity.controller.testing.teso` — Jest test scaffold |
| `/apps/<module>/src/<entity>/module.ts` | `entity.module.teso` — NestJS module |
| `/apps/<module>/src/<entity>/validator.ts` | `entity.validator.teso` — Yup-backed validator |
| `/apps/<module>/src/<entity>/requests.http` | `api.invoke.rest.client.teso` — REST Client request samples |
| `/apps/<module>/src/app.module.ts`, `/apps/<module>/src/main.ts` | `app-files/app.module.teso`, `app.main.teso` |
| `/apps/<module>/tsconfig.app.json`, `/apps/<module>/jest.config.js` | `app.tsconfig.json.teso`, `app.jest.config.js.teso` |
| `/docs/class-diag/<module>.puml` | `plantuml.classes.teso` — PlantUML class diagram per module |
| `/docker-compose.yml`, `/package.json`, `/nest-cli.json`, `/jest.config.ts` | `workspace-files/*.teso` |
| `/libs/**` | `copy-folder "libs"` — static auth (`auth.token.ts`), db (`db.client.ts`), includes (`audit.ts`, `constants.ts`, `external.response.ts`, `internal.response.ts`), validation (`yup.validator.ts`) |
| `/.dockerignore`, `/.env*`, `/.gitignore`, `/.prettierrc.json`, `/Dockerfile`, `/README.md`, `/eslint.config.mjs`, `/tests/common-initialization.js`, `/tsconfig*.json` | `_root_/` — rendered to the output root before `main.ss` runs (text copied byte-exact, `.teso` files rendered) |

### Generated-application caveats

The generated NestJS project is a scaffold, not a hardened production service. This release does not install or enforce authentication/authorization middleware and does not populate `request.jwt` itself. `UserSessionJwt` is present so audit fields can propagate identity when a host application adds middleware that supplies `request.jwt`. The `.env*` files contain blank secret values; callers must provide environment-specific secrets outside source control. Review authentication, authorization, validation, CORS, network exposure, database credentials, and deployment configuration before using generated output in production.

### Model conventions

- Entities drive everything; folder names are `module.name | lowercase + kebabcase` and `entity.given-name | lowercase + kebabcase`.
- The templates iterate `module.entities`, `@container.modules`, and `@container.commons` (shared/common modules contribute types to `common.classes.ts`).
- Property types are mapped through the `typescript` + `mongodb_typescript` symbol libraries via `property | typename`.
- `import-file "typescript.imports"` injects shared template functions (`renderMethod` and friends); `entity-files/entity.query.functions.teso` and the common/domain function templates hold the reusable query-building logic.

---

## `api-springboot-monorepo` — Spring Boot reactive Java + GraphQL

**Target stack:** Spring Boot WebFlux reactive monorepo, Java, GraphQL controllers, MongoDB/R2DBC data access, Gradle wrapper, Docker Compose.

### Front matter

```text
Product-name : Example Product
Company-name : Example Company
company-pkg-prefix : com.example
api-base-path : /api/v1
db-uri : mongodb://localhost:27017/example
allowed-cors-url : *
symbols-to-load : java
```

### Supported API kinds

`main.ss` validates every API up front; unsupported kinds abort with `fatal-error`:

`is-create`, `is-update`, `is-delete`, `is-get-by-id`, `is-list`, `is-mutation-by-custom-logic`, `is-get-by-custom-logic`, `is-list-by-custom-logic`, `is-list-by-custom-props`.

### Generated project layout

Module package names are computed as `{{company-pkg-prefix}}.{{module.name | package-case + lowercase}}` and converted into directory structure with `replace(".", "/")`; every entity gets `<module-pkg>.<entity-package>` under `/base-services/<module>/src/`.

| Output path | Source |
|---|---|
| `<entity-dir>/model/<Entity>.java` | `entity-files/model/{{entity.name}}.java.teso` — Lombok `@Data` MongoDB `@Document` model; conditionally imports `DatabaseClient`/`R2dbcEntityTemplate`, `ReactiveTransactionManager`, `WebClient`, `WebSocketClient`, or `ManagedChannel` when the entity carries db/db-transaction/http/websocket/grpc code logic (`entity.has-db-logic`, `has-db-txn-logic`, `has-http-logic`, `has-ws-logic`, `has-grpc-logic`) |
| `<entity-dir>/model/<Entity>Input.java`, `<Entity>Repository.java` | `entity-files/model/*.teso` |
| `<entity-dir>/crud/*.java` | `entity-files/crud/*.teso` — `Create<Entity>Command`, `Update<Entity>Command`, `Delete<Entity>Command`, `Get<Entity>ByIdQuery`, `List<Entities>Query`, `ListCustom<Entities>Query`, `CustomLogicApi`, `CustomLogicListApi` |
| `<entity-dir>/<Entity>Controller.java`, `Apis.http` | `entity-graphql-api/*.teso` — active rendering path: `@Controller` with `@MutationMapping`/`@QueryMapping`/`@SubscriptionMapping` methods; `Apis.http` sample requests |
| `resources/graphql/<module>.graphqls` | `graphql-schema-module.teso` rendered by the `render-graphQl-schema()` script function |
| `types/<EmbeddedType>.java`, `<EmbeddedType>Input.java` | `embedded-type-files/*.teso` — for `module.embedded-types` |
| `types/Reference.java`, `types/ExtendedReference.java`, `types/CodedValue.java` | `common-type-files/*.teso` — rendered for every module; the script scans all entity/DTO/embedded-type properties through `property | typename` and tracks `uses_reference` / `uses_extended_reference` / `uses_coded_value` |
| `<Service>.java` | `service-files/{{service.name}}.java.teso` — behavior-only service classes (no persistence) for `module.services` |
| `/base-services/<module>/build.gradle`, `settings.gradle`, `resources/application.yml` | `base-service-files/*.teso` |
| `<module-src>/App.java`, `AppConfig.java` | `base-service-files-src/*.teso` |
| `/docs/class-diag/<module>.puml` | `plantuml.classes.teso` |
| `/Dockerfile`, docker-compose files, `settings.gradle`, `gradle/wrapper/*`, `gradlew`, `gradlew.bat`, dotfiles | `_root_/` — includes the binary `gradle-wrapper.jar` (embedded as base64) and executable `gradlew` |

### GraphQL vs REST templates

The bundle ships both `entity-graphql-api/` and `entity-rest-api/` template folders. `main.ss` actively renders **GraphQL** (`render-folder "entity-graphql-api"`); the REST controller templates are present in the bundle for blueprint variants but the corresponding `render-folder "entity-rest-api"` line is commented out in `main.ss`.

### Generated-application caveats

Custom-logic mutation/get/list operations intentionally emit Java stubs for application-specific business logic. Review authentication, authorization, validation, secret management, CORS, network exposure, database credentials, Docker Compose usage, and deployment configuration before using generated output in production. The checked-in Gradle wrapper is redistributed for convenience; inspect it like any other third-party build tool before use.

### Model conventions

- Iterates `module.entities-and-dtos` — DTOs get the same model/input/repository treatment as entities.
- `symbols-to-load : java` switches `typename`/`default-value` to Java mappings (`int`, `String`, `BigDecimal`, …).
- `module.has-embedded-types` and the reference-type scan decide whether the `types` package is needed (`module_needs_types`).
- `import-file "java.imports"` provides shared template functions.

---

## `web-react-app` — Vite + React + TypeScript

**Target stack:** Vite + React + TypeScript single-page frontend with typed domain interfaces, deterministic mock data, service modules, and generated view components.

### Front matter

```text
Product-name : Example App
symbols-to-load : typescript
```

### Generated project layout

| Output path | Source |
|---|---|
| `/index.html`, `/package.json`, `/tsconfig.json`, `/vite.config.ts`, `/src/index.css`, `/src/vite-env.d.ts`, `/.gitignore` | `_root_/` — rendered to `/` by the generation contract before `main.ss` runs (the script's own leading `render-folder "_root_" to "/"` re-renders it deterministically) |
| `/src/types/<Entity>.ts` | `entity.type.teso` — one `export interface <Entity>` per entity/DTO of every module; array properties render `<type>[]` |
| `/src/data/mockData.ts` | `mock.data.teso` — three deterministic sample records per entity using the `sample-value` modifier, exported as `<entities>: <Entity>[]` |
| `/src/services/<Service>.ts` | `service.functions.teso` — one module per `module.services` entry |
| `/src/components/<View>.tsx` | `ui.component.teso` — one React function component per `module.ui-views` entry |
| `/src/App.tsx`, `/src/main.tsx` | `app.tsx.teso`, `main.tsx.teso` |

### Model expectations

- **Entities and DTOs** (`module.entities-and-dtos`) produce the TypeScript interfaces and mock data.
- A single `Reference@Entity` property is typed as `Partial<Entity>` in the generated React code. This makes every target field optional. For example, HelpDesk’s generated `Ticket.requester` is `Partial<Requester>`, and its mock value supplies only `email`.
- **Services** (`module.services`) produce `/src/services/<Service>.ts`.
- **UIView objects** (`module.ui-views`) drive the components: `view.name` becomes the component/function name, `view.title` the `<h2>`, `view.has-description`/`view.description` the optional paragraph, and `view.sections` render `<fieldset>` groups whose controls map by `control.type-name` — `Boolean` → checkbox, `DateTime`/`Date` → date input, `Int`/`Float`/`Number` → number input, everything else → text input. View actions (`view.actions`) generate `handle_<trigger>` functions with explicit TODO placeholders for their action lines.
- `react.imports` / `react.common.functions.teso` hold shared template logic; types resolve through the `typescript` symbol library.

---

## Common generation semantics

1. **Blueprint selection.** A container selects its blueprint with `#blueprint(<name>)`; engines may override per render. The blueprint must contain `main.ss` or generation fails with `E101`.
2. **Automatic `_root_` rendering.** Before `main.ss` executes, the generation contract renders the `_root_/` folder to the output root when the bundle contains one (equivalent to `render-folder "_root_" to "/"`), and seeds the script context with the front-matter defaults and `symbols-to-load` language mappings. Text files are copied byte-exact and `.teso` files are rendered. Asset permission modes survive the whole pipeline as metadata — embedding captures them, and copied artifacts carry the original `mode` — while the current publisher writes every file atomically at mode `0o644`, so executable bits such as `gradlew`'s are present in artifact metadata but not yet applied to the files on disk.
3. **Deterministic failure.** `fatal-error` in `main.ss` aborts the render with a diagnostic instead of emitting partial output silently; the engine surfaces the abort in its structured diagnostics.
4. **Working directory.** `set working_dir = ...` retargets subsequent `render-file` output paths; multi-line `set-str` blocks compose paths inline with `{{ ... }}` interpolation.
