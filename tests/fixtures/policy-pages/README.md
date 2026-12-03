Built HTML of the two policy pages, copied from `dist/<route.file>` of a full build (commit
abd9cb8, Header and Footer included). Stored under the static file path of each route in
`tests/helpers/policy-routes.mjs`. `tests/policy-guard.test.mjs` runs the policy checkers on these
pages changed in memory (mutation controls), so the guard is proven without a built page in `dist/`.
