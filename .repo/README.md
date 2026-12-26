# Repository metadata

This folder holds repository-maintenance material for `modelhike-blueprints`. It is not runtime package code.

| Path | Purpose |
|---|---|
| `README.md` | This index for the `.repo` folder. |
| `REPO.md` | Package layout, generated-file notes, and module responsibilities. |
| `CHANGELOG.md` | Release history. |
| `THIRD_PARTY_NOTICES.md` | Third-party attribution and redistribution notices, including the Gradle wrapper. |
| `LICENSES/Apache-2.0.txt` | Full Apache License 2.0 text for the redistributed Gradle wrapper. |

## Why the Apache license is kept here

The package-level [`LICENSE`](../LICENSE) is the MIT license for ModelHike itself. The `api-springboot-monorepo` blueprint redistributes the Gradle wrapper (`gradlew`, `gradlew.bat`, and `gradle-wrapper.jar`) so generated Spring Boot projects can build without a preinstalled Gradle distribution. The Gradle wrapper is licensed under Apache License 2.0, which requires including the Apache license text and attribution notice when redistributing it. `LICENSES/Apache-2.0.txt` and `THIRD_PARTY_NOTICES.md` satisfy that requirement and must be kept with the package.
