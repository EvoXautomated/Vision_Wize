# Licencias de terceros

Dependencias de código abierto que se instalan en producción en la API (`api/`) y la web (`web/`). Generado con `node scripts/licenses.mjs` el 2026-12-08; vuelva a generarlo al cambiar dependencias.

Los paquetes con binarios nativos (`@img/sharp-*`, `@next/swc-*`…) dependen del sistema: aquí figuran los del ordenador donde se generó la lista; en el servidor se instalan los equivalentes para Linux, con la misma licencia.

El código propio del proyecto no se publica con licencia abierta (`UNLICENSED`); su titularidad es la que fija el contrato. Las herramientas de desarrollo (compiladores, pruebas, linters) no se distribuyen y no figuran aquí.

## Resumen

285 paquetes.

| Licencia | Paquetes |
|---|---|
| MIT | 224 |
| Apache-2.0 | 29 |
| ISC | 11 |
| BSD-3-Clause | 7 |
| BSD-2-Clause | 6 |
| BlueOak-1.0.0 | 3 |
| LGPL-3.0-or-later | 1 |
| PSF-2.0 | 1 |
| CC-BY-4.0 | 1 |
| 0BSD | 1 |
| (MIT OR CC0-1.0) | 1 |

## Para revisar

Licencias que no son de las permisivas habituales (MIT, ISC, BSD, Apache-2.0 y similares):

- `@img/sharp-libvips-darwin-arm64` 1.3.4: LGPL-3.0-or-later. Es la biblioteca de imágenes que Next.js carga como binario aparte (enlace dinámico), sin modificarla. La LGPL lo permite en software cerrado si se conserva su aviso de licencia (va dentro del paquete) y se puede sustituir la biblioteca por otra versión, cosa que el enlace dinámico ya permite.

## Lista completa

| Paquete | Versión | Licencia | Dónde | Proyecto |
|---|---|---|---|---|
| `@babel/code-frame` | 7.29.7 | MIT | web | https://babel.dev/docs/en/next/babel-code-frame |
| `@babel/compat-data` | 7.29.7 | MIT | web | https://github.com/babel/babel |
| `@babel/core` | 7.29.13 | MIT | web | https://babel.dev/docs/en/next/babel-core |
| `@babel/generator` | 7.29.15 | MIT | web | https://babel.dev/docs/en/next/babel-generator |
| `@babel/helper-annotate-as-pure` | 7.29.7 | MIT | web | https://babel.dev/docs/en/next/babel-helper-annotate-as-pure |
| `@babel/helper-compilation-targets` | 7.29.13 | MIT | web | https://github.com/babel/babel |
| `@babel/helper-create-class-features-plugin` | 7.29.13 | MIT | web | https://github.com/babel/babel |
| `@babel/helper-member-expression-to-functions` | 7.29.14 | MIT | web | https://babel.dev/docs/en/next/babel-helper-member-expression-to-functions |
| `@babel/helper-module-imports` | 7.29.7 | MIT | web | https://babel.dev/docs/en/next/babel-helper-module-imports |
| `@babel/helper-module-transforms` | 7.29.14 | MIT | web | https://babel.dev/docs/en/next/babel-helper-module-transforms |
| `@babel/helper-optimise-call-expression` | 7.29.7 | MIT | web | https://babel.dev/docs/en/next/babel-helper-optimise-call-expression |
| `@babel/helper-plugin-utils` | 7.29.7 | MIT | web | https://babel.dev/docs/en/next/babel-helper-plugin-utils |
| `@babel/helper-replace-supers` | 7.29.7 | MIT | web | https://babel.dev/docs/en/next/babel-helper-replace-supers |
| `@babel/helper-skip-transparent-expression-wrappers` | 7.29.13 | MIT | web | https://github.com/babel/babel |
| `@babel/helper-validator-identifier` | 7.29.7 | MIT | web | https://github.com/babel/babel |
| `@babel/helper-validator-option` | 7.29.7 | MIT | web | https://github.com/babel/babel |
| `@babel/helpers` | 7.29.15 | MIT | web | https://babel.dev/docs/en/next/babel-helpers |
| `@babel/parser` | 7.29.15 | MIT | web | https://babel.dev/docs/en/next/babel-parser |
| `@babel/plugin-syntax-jsx` | 7.29.7 | MIT | web | https://babel.dev/docs/en/next/babel-plugin-syntax-jsx |
| `@babel/plugin-syntax-typescript` | 7.29.7 | MIT | web | https://babel.dev/docs/en/next/babel-plugin-syntax-typescript |
| `@babel/plugin-transform-modules-commonjs` | 7.29.14 | MIT | web | https://babel.dev/docs/en/next/babel-plugin-transform-modules-commonjs |
| `@babel/plugin-transform-typescript` | 7.29.15 | MIT | web | https://babel.dev/docs/en/next/babel-plugin-transform-typescript |
| `@babel/preset-typescript` | 7.29.7 | MIT | web | https://babel.dev/docs/en/next/babel-preset-typescript |
| `@babel/runtime` | 8.1.3 | MIT | web | https://babel.dev/docs/en/next/babel-runtime |
| `@babel/template` | 7.29.7 | MIT | web | https://babel.dev/docs/en/next/babel-template |
| `@babel/traverse` | 7.29.15 | MIT | web | https://babel.dev/docs/en/next/babel-traverse |
| `@babel/types` | 7.29.15 | MIT | web | https://babel.dev/docs/en/next/babel-types |
| `@base-ui/react` | 1.9.0 | MIT | web | https://base-ui.com |
| `@base-ui/utils` | 0.5.0 | MIT | web | https://github.com/mui/base-ui |
| `@dotenvx/dotenvx` | 1.75.1 | BSD-3-Clause | web | https://github.com/dotenvx/dotenvx |
| `@dotenvx/primitives` | 0.8.0 | BSD-3-Clause | web | https://github.com/dotenvx/dotenvx |
| `@esbuild/darwin-arm64` | 0.28.2 | MIT | api | https://github.com/evanw/esbuild |
| `@floating-ui/core` | 1.8.0 | MIT | web | https://floating-ui.com |
| `@floating-ui/dom` | 1.8.0 | MIT | web | https://floating-ui.com |
| `@floating-ui/react-dom` | 2.1.9 | MIT | web | https://floating-ui.com/docs/react-dom |
| `@floating-ui/utils` | 0.2.12 | MIT | web | https://floating-ui.com |
| `@img/colour` | 1.1.0 | MIT | web | https://github.com/lovell/colour |
| `@img/sharp-darwin-arm64` | 0.35.5 | Apache-2.0 | web | https://sharp.pixelplumbing.com |
| `@img/sharp-libvips-darwin-arm64` | 1.3.4 | LGPL-3.0-or-later | web | https://sharp.pixelplumbing.com |
| `@jridgewell/gen-mapping` | 0.3.13 | MIT | web | https://github.com/jridgewell/sourcemaps/tree/main/packages/gen-mapping |
| `@jridgewell/remapping` | 2.3.5 | MIT | web | https://github.com/jridgewell/sourcemaps/tree/main/packages/remapping |
| `@jridgewell/sourcemap-codec` | 1.6.0 | MIT | web | https://github.com/jridgewell/sourcemaps/tree/main/packages/sourcemap-codec |
| `@jridgewell/trace-mapping` | 0.3.31 | MIT | web | https://github.com/jridgewell/sourcemaps/tree/main/packages/trace-mapping |
| `@lukeed/csprng` | 1.1.0 | MIT | api | lukeed/csprng |
| `@microsoft/tsdoc` | 0.17.1 | MIT | api | https://tsdoc.org/ |
| `@modelcontextprotocol/core` | 2.4.0 | Apache-2.0 | web | https://modelcontextprotocol.io |
| `@modelcontextprotocol/server` | 2.4.0 | Apache-2.0 | web | https://modelcontextprotocol.io |
| `@nestjs/common` | 12.6.0 | MIT | api | https://nestjs.com |
| `@nestjs/config` | 12.1.1 | MIT | api | https://github.com/nestjs/config |
| `@nestjs/core` | 12.6.0 | MIT | api | https://nestjs.com |
| `@nestjs/mapped-types` | 12.0.1 | MIT | api | https://github.com/nestjs/mapped-types |
| `@nestjs/platform-express` | 12.6.0 | MIT | api | https://nestjs.com |
| `@nestjs/schedule` | 12.0.4 | MIT | api | https://github.com/nestjs/schedule |
| `@nestjs/swagger` | 12.1.2 | MIT | api | https://github.com/nestjs/swagger |
| `@next/env` | 16.4.6 | MIT | web | https://github.com/vercel/next.js |
| `@next/swc-darwin-arm64` | 16.4.6 | MIT | web | https://github.com/vercel/next.js |
| `@nodelib/fs.stat` | 2.0.5 | MIT | web | https://github.com/nodelib/nodelib/tree/master/packages/fs/fs.stat |
| `@nodelib/fs.walk` | 1.2.8 | MIT | web | https://github.com/nodelib/nodelib/tree/master/packages/fs/fs.walk |
| `@prisma/adapter-pg` | 7.10.1 | Apache-2.0 | api | https://github.com/prisma/orm |
| `@prisma/client` | 7.10.1 | Apache-2.0 | api | https://www.prisma.io |
| `@prisma/client-runtime-utils` | 7.10.1 | Apache-2.0 | api | https://github.com/prisma/orm |
| `@prisma/debug` | 7.10.1 | Apache-2.0 | api | https://www.prisma.io |
| `@prisma/driver-adapter-utils` | 7.10.1 | Apache-2.0 | api | https://github.com/prisma/orm |
| `@scarf/scarf` | 1.4.0 | Apache-2.0 | api | https://github.com/scarf-sh/scarf-js |
| `@shadcn/registry` | 0.2.1 | MIT | web | https://ui.shadcn.com/docs/registry |
| `@standard-schema/spec` | 1.1.0 | MIT | api | https://standardschema.dev |
| `@swc/helpers` | 0.5.23 | Apache-2.0 | web | https://swc.rs |
| `@tanstack/query-core` | 5.108.2 | MIT | web | https://tanstack.com/query |
| `@tanstack/react-query` | 5.108.2 | MIT | web | https://tanstack.com/query |
| `@tokenizer/inflate` | 0.6.1 | MIT | api | https://github.com/Borewit/tokenizer-inflate |
| `@ts-morph/common` | 0.27.0 | MIT | web | https://github.com/dsherret/ts-morph |
| `@types/luxon` | 3.7.6 | MIT | api | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/luxon |
| `@types/node` | 24.19.2 | MIT | api | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node |
| `@types/pg` | 8.23.1 | MIT | api | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/pg |
| `@types/react` | 19.3.0 | MIT | web | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react |
| `@types/validate-npm-package-name` | 4.0.2 | MIT | web | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/validate-npm-package-name |
| `abort-controller` | 3.0.0 | MIT | api | https://github.com/mysticatea/abort-controller#readme |
| `ajv` | 8.20.0 | MIT | web | https://ajv.js.org |
| `ajv-formats` | 2.1.1 | MIT | web | https://github.com/ajv-validator/ajv-formats#readme |
| `ansi-colors` | 4.1.3 | MIT | web | https://github.com/doowb/ansi-colors |
| `ansi-regex` | 5.0.1 | MIT | web | chalk/ansi-regex |
| `archiver-node` | 8.0.9 | MIT | api | https://github.com/catamphetamine/node-archiver |
| `argparse` | 3.0.4 | PSF-2.0 | api | nodeca/argparse |
| `async` | 3.2.6 | MIT | api | https://caolan.github.io/async/ |
| `atomically` | 1.7.0 | MIT | web | https://github.com/fabiospampinato/atomically |
| `b4a` | 1.9.1 | Apache-2.0 | api | https://github.com/holepunchto/b4a#readme |
| `balanced-match` | 4.0.4 | MIT | api, web | https://github.com/juliangruber/balanced-match |
| `bare-buffer` | 3.7.4 | Apache-2.0 | api | https://github.com/holepunchto/bare-buffer#readme |
| `bare-events` | 2.10.3 | Apache-2.0 | api | https://github.com/holepunchto/bare-events#readme |
| `bare-fs` | 4.8.8 | Apache-2.0 | api | https://github.com/holepunchto/bare-fs#readme |
| `bare-path` | 3.1.3 | Apache-2.0 | api | https://github.com/holepunchto/bare-path#readme |
| `bare-stream` | 2.13.4 | Apache-2.0 | api | https://github.com/holepunchto/bare-stream#readme |
| `bare-url` | 2.7.0 | Apache-2.0 | api | https://github.com/holepunchto/bare-url |
| `base64-js` | 1.5.1 | MIT | api | https://github.com/beatgammit/base64-js |
| `baseline-browser-mapping` | 2.11.39 | Apache-2.0 | web | https://github.com/web-platform-dx/baseline-browser-mapping |
| `bcryptjs` | 3.0.3 | BSD-3-Clause | api | https://github.com/dcodeIO/bcrypt.js |
| `brace-expansion` | 5.0.13 | MIT | api, web | https://github.com/juliangruber/brace-expansion |
| `browserslist` | 4.29.6 | MIT | web | browserslist/browserslist |
| `buffer` | 6.0.3 | MIT | api | https://github.com/feross/buffer |
| `buffer-crc32` | 1.0.0 | MIT | api | https://github.com/brianloveswords/buffer-crc32 |
| `bundle-name` | 4.1.1 | MIT | web | sindresorhus/bundle-name |
| `caniuse-lite` | 1.0.30001826 | CC-BY-4.0 | web | browserslist/caniuse-lite |
| `class-transformer` | 0.5.1 | MIT | api | https://github.com/typestack/class-transformer |
| `class-validator` | 0.15.1 | MIT | api | https://github.com/typestack/class-validator |
| `class-variance-authority` | 0.7.1 | Apache-2.0 | web | https://github.com/joe-bell/cva#readme |
| `client-only` | 0.0.1 | MIT | web | https://reactjs.org/ |
| `clsx` | 2.1.1 | MIT | web | lukeed/clsx |
| `cn` | 0.2.6 | MIT | web | https://github.com/shadcn-ui/cn |
| `code-block-writer` | 13.0.3 | MIT | web | https://github.com/dsherret/code-block-writer#readme |
| `commander` | 11.1.0 | MIT | web | https://github.com/tj/commander.js |
| `commander` | 14.0.3 | MIT | web | https://github.com/tj/commander.js |
| `compress-commons` | 7.0.1 | MIT | api | https://github.com/archiverjs/node-compress-commons |
| `conf` | 10.2.0 | MIT | web | sindresorhus/conf |
| `convert-source-map` | 2.0.0 | MIT | web | https://github.com/thlorenz/convert-source-map |
| `crc-32` | 1.2.2 | Apache-2.0 | api | https://sheetjs.com/ |
| `crc32-stream` | 7.0.1 | MIT | api | https://github.com/archiverjs/node-crc32-stream |
| `cron` | 4.4.0 | MIT | api | https://github.com/kelektiv/node-cron |
| `cross-spawn` | 7.0.6 | MIT | web | https://github.com/moxystudio/node-cross-spawn |
| `date-fns` | 4.4.0 | MIT | web | https://github.com/date-fns/date-fns |
| `debounce-fn` | 4.0.0 | MIT | web | sindresorhus/debounce-fn |
| `debug` | 4.4.3 | MIT | api, web | https://github.com/debug-js/debug |
| `dedent` | 1.7.2 | MIT | web | https://github.com/dmnd/dedent |
| `deepmerge` | 4.3.1 | MIT | web | https://github.com/TehShrike/deepmerge |
| `default-browser` | 5.5.1 | MIT | web | sindresorhus/default-browser |
| `default-browser-id` | 5.0.1 | MIT | web | sindresorhus/default-browser-id |
| `define-lazy-prop` | 2.0.0 | MIT | web | sindresorhus/define-lazy-prop |
| `define-lazy-prop` | 3.0.0 | MIT | web | sindresorhus/define-lazy-prop |
| `detect-libc` | 2.1.2 | Apache-2.0 | web | https://github.com/lovell/detect-libc |
| `diff` | 8.0.4 | BSD-3-Clause | web | https://github.com/kpdecker/jsdiff |
| `dot-prop` | 6.0.1 | MIT | web | sindresorhus/dot-prop |
| `dotenv` | 17.4.2 | BSD-2-Clause | api, web | https://github.com/motdotla/dotenv#readme |
| `dotenv` | 18.0.10 | BSD-2-Clause | api | https://github.com/motdotla/dotenv#readme |
| `dotenv` | 18.0.3 | BSD-2-Clause | api | https://github.com/motdotla/dotenv#readme |
| `dotenv-expand` | 13.0.0 | BSD-2-Clause | api | https://github.com/motdotla/dotenv-expand |
| `enquirer` | 2.4.1 | MIT | web | https://github.com/enquirer/enquirer |
| `env-paths` | 2.2.1 | MIT | web | sindresorhus/env-paths |
| `es-toolkit` | 1.53.1 | MIT | api | https://es-toolkit.dev |
| `esbuild` | 0.28.2 | MIT | api | https://github.com/evanw/esbuild |
| `event-target-shim` | 5.0.1 | MIT | api | https://github.com/mysticatea/event-target-shim |
| `events` | 3.3.0 | MIT | api | https://github.com/Gozala/events |
| `execa` | 5.1.1 | MIT | web | sindresorhus/execa |
| `execa` | 9.6.1 | MIT | web | sindresorhus/execa |
| `fast-deep-equal` | 3.1.3 | MIT | web | https://github.com/epoberezkin/fast-deep-equal#readme |
| `fast-fifo` | 1.3.2 | MIT | api | https://github.com/mafintosh/fast-fifo |
| `fast-glob` | 3.3.3 | MIT | web | mrmlnc/fast-glob |
| `fast-safe-stringify` | 2.1.1 | MIT | api | https://github.com/davidmarkclements/fast-safe-stringify#readme |
| `fast-uri` | 3.1.9 | BSD-3-Clause | web | https://github.com/fastify/fast-uri |
| `fdir` | 6.5.0 | MIT | web | https://github.com/thecodrr/fdir#readme |
| `fflate` | 0.8.3 | MIT | web | https://101arrowz.github.io/fflate |
| `fflate` | 0.8.4 | MIT | api | https://101arrowz.github.io/fflate |
| `file-type` | 22.3.0 | MIT | api | sindresorhus/file-type |
| `find-up` | 3.0.0 | MIT | web | sindresorhus/find-up |
| `fs-extra` | 11.4.1 | MIT | web | https://github.com/jprichardson/node-fs-extra |
| `fsevents` | 2.3.3 | MIT | api | https://github.com/fsevents/fsevents |
| `fuzzysort` | 3.1.0 | MIT | web | https://github.com/farzher/fuzzysort |
| `gensync` | 1.0.0-beta.2 | MIT | web | https://github.com/loganfsmyth/gensync |
| `get-stream` | 6.0.1 | MIT | web | sindresorhus/get-stream |
| `glob-parent` | 5.1.2 | ISC | web | gulpjs/glob-parent |
| `graceful-fs` | 4.2.12 | BlueOak-1.0.0 | web | https://github.com/isaacs/node-graceful-fs |
| `helmet` | 8.3.0 | MIT | api | https://helmet.js.org/ |
| `human-signals` | 2.1.0 | Apache-2.0 | web | https://git.io/JeluP |
| `ieee754` | 1.2.1 | BSD-3-Clause | api | https://github.com/feross/ieee754 |
| `ignore` | 5.3.2 | MIT | web | git@github.com:kaelzhang/node-ignore |
| `is-docker` | 2.2.1 | MIT | web | sindresorhus/is-docker |
| `is-docker` | 3.0.0 | MIT | web | sindresorhus/is-docker |
| `is-glob` | 4.0.3 | MIT | web | https://github.com/micromatch/is-glob |
| `is-in-ssh` | 1.0.0 | MIT | web | sindresorhus/is-in-ssh |
| `is-inside-container` | 1.0.0 | MIT | web | sindresorhus/is-inside-container |
| `is-obj` | 2.0.0 | MIT | web | sindresorhus/is-obj |
| `is-stream` | 2.0.1 | MIT | web | sindresorhus/is-stream |
| `is-stream` | 4.0.1 | MIT | api | sindresorhus/is-stream |
| `is-wsl` | 2.2.0 | MIT | web | sindresorhus/is-wsl |
| `is-wsl` | 3.1.1 | MIT | web | sindresorhus/is-wsl |
| `isexe` | 3.1.5 | BlueOak-1.0.0 | web | https://github.com/isaacs/isexe |
| `iterare` | 1.2.1 | ISC | api | https://github.com/felixfbecker/iterare |
| `js-tokens` | 4.0.0 | MIT | web | lydell/js-tokens |
| `js-yaml` | 5.5.0 | MIT | api | nodeca/js-yaml |
| `jsesc` | 3.1.0 | MIT | web | https://mths.be/jsesc |
| `json-schema-traverse` | 1.0.0 | MIT | web | https://github.com/epoberezkin/json-schema-traverse#readme |
| `json-schema-typed` | 7.0.3 | BSD-2-Clause | web | https://github.com/typeslick/json-schema-typed |
| `json5` | 2.2.3 | MIT | web | http://json5.org/ |
| `kleur` | 4.1.5 | MIT | web | lukeed/kleur |
| `load-esm` | 1.0.3 | MIT | api | https://github.com/Borewit/load-esm#readme |
| `locate-path` | 3.0.0 | MIT | web | sindresorhus/locate-path |
| `lru-cache` | 5.1.1 | ISC | web | https://github.com/isaacs/node-lru-cache |
| `lucide-react` | 1.77.0 | ISC | web | https://lucide.dev |
| `luxon` | 3.7.2 | MIT | api | https://github.com/moment/luxon |
| `merge-stream` | 2.0.0 | MIT | web | grncdr/merge-stream |
| `merge2` | 1.4.1 | MIT | web | https://github.com/teambition/merge2 |
| `micromatch` | 4.0.8 | MIT | web | https://github.com/micromatch/micromatch |
| `mimic-fn` | 2.1.0 | MIT | web | sindresorhus/mimic-fn |
| `mimic-fn` | 3.1.0 | MIT | web | sindresorhus/mimic-fn |
| `minimatch` | 10.2.6 | BlueOak-1.0.0 | api, web | git@github.com:isaacs/minimatch |
| `minimist` | 1.2.8 | MIT | web | https://github.com/minimistjs/minimist |
| `ms` | 2.1.3 | MIT | web | vercel/ms |
| `nanoid` | 3.3.20 | MIT | web | ai/nanoid |
| `next` | 16.4.6 | MIT | web | https://nextjs.org |
| `next-themes` | 0.4.6 | MIT | web | https://github.com/pacocoursey/next-themes |
| `node-int64` | 0.4.0 | MIT | web | https://github.com/broofa/node-int64 |
| `normalize-path` | 3.0.0 | MIT | api | https://github.com/jonschlinkert/normalize-path |
| `npm-run-path` | 4.0.1 | MIT | web | sindresorhus/npm-run-path |
| `object-treeify` | 1.1.33 | MIT | web | https://github.com/blackflux/object-treeify#readme |
| `onetime` | 5.1.2 | MIT | web | sindresorhus/onetime |
| `open` | 11.0.4 | MIT | web | sindresorhus/open |
| `open` | 8.4.2 | MIT | web | sindresorhus/open |
| `ora` | 8.2.0 | MIT | web | sindresorhus/ora |
| `p-limit` | 2.3.0 | MIT | web | sindresorhus/p-limit |
| `p-locate` | 3.0.0 | MIT | web | sindresorhus/p-locate |
| `p-try` | 2.2.0 | MIT | web | sindresorhus/p-try |
| `path-browserify` | 1.0.1 | MIT | web | https://github.com/browserify/path-browserify |
| `path-exists` | 3.0.0 | MIT | web | sindresorhus/path-exists |
| `path-key` | 3.1.1 | MIT | web | sindresorhus/path-key |
| `path-to-regexp` | 8.4.2 | MIT | api | https://github.com/pillarjs/path-to-regexp |
| `pg` | 8.23.1 | MIT | api | https://github.com/brianc/node-postgres |
| `pg-protocol` | 1.16.1 | MIT | api | https://github.com/brianc/node-postgres |
| `pg-types` | 2.2.0 | MIT | api | https://github.com/brianc/node-pg-types |
| `picocolors` | 1.1.1 | ISC | web | alexeyraspopov/picocolors |
| `picomatch` | 4.0.7 | MIT | web | https://github.com/micromatch/picomatch |
| `pkg-up` | 3.1.0 | MIT | web | sindresorhus/pkg-up |
| `postcss` | 8.5.23 | MIT | web | https://postcss.org/ |
| `postcss-selector-parser` | 7.2.1 | MIT | web | https://github.com/postcss/postcss-selector-parser |
| `postgres-array` | 3.0.4 | MIT | api | bendrucker/postgres-array |
| `powershell-utils` | 0.2.1 | MIT | web | sindresorhus/powershell-utils |
| `prisma` | 7.10.1 | Apache-2.0 | api | https://www.prisma.io |
| `process` | 0.11.10 | MIT | api | https://github.com/shtylman/node-process |
| `prompts` | 2.4.2 | MIT | web | terkelg/prompts |
| `react` | 19.3.0 | MIT | web | https://react.dev/ |
| `react-dom` | 19.3.0 | MIT | web | https://react.dev/ |
| `read-excel-file` | 9.3.20 | MIT | web | https://gitlab.com/catamphetamine/read-excel-file#readme |
| `readable-stream` | 4.8.0 | MIT | api | https://github.com/nodejs/readable-stream |
| `readdir-glob` | 3.0.0 | Apache-2.0 | api | https://github.com/Yqnn/node-readdir-glob |
| `recast` | 0.23.21 | MIT | web | http://github.com/benjamn/recast |
| `reflect-metadata` | 0.2.2 | Apache-2.0 | api | http://rbuckton.github.io/reflect-metadata |
| `require-from-string` | 2.0.2 | MIT | web | floatdrop/require-from-string |
| `reselect` | 5.3.0 | MIT | web | https://github.com/reduxjs/reselect |
| `run-applescript` | 7.1.0 | MIT | web | sindresorhus/run-applescript |
| `rxjs` | 7.8.2 | Apache-2.0 | api | https://rxjs.dev |
| `safe-buffer` | 5.2.1 | MIT | api | https://github.com/feross/safe-buffer |
| `saxen` | 11.2.0 | MIT | web | https://github.com/nikku/saxen |
| `semver` | 6.3.2 | ISC | web | https://github.com/npm/node-semver |
| `semver` | 7.8.6 | ISC | web | https://github.com/npm/node-semver |
| `shadcn` | 4.23.0 | MIT | web | https://ui.shadcn.com |
| `sharp` | 0.35.5 | Apache-2.0 | web | https://sharp.pixelplumbing.com |
| `signal-exit` | 3.0.7 | ISC | web | https://github.com/tapjs/signal-exit |
| `socks` | 2.8.11 | MIT | web | https://github.com/JoshGlazebrook/socks/ |
| `sonner` | 2.0.8 | MIT | web | https://sonner.emilkowal.ski/ |
| `source-map-js` | 1.2.4 | BSD-3-Clause | web | https://github.com/7rulnik/source-map-js |
| `streamx` | 2.28.1 | MIT | api | https://github.com/mafintosh/streamx |
| `string_decoder` | 1.4.0 | MIT | api | https://github.com/nodejs/string_decoder |
| `stringify-object` | 5.0.0 | BSD-2-Clause | web | yeoman/stringify-object |
| `strip-ansi` | 6.0.1 | MIT | web | chalk/strip-ansi |
| `strip-bom` | 3.0.0 | MIT | web | sindresorhus/strip-bom |
| `strip-final-newline` | 2.0.0 | MIT | web | sindresorhus/strip-final-newline |
| `strtok3` | 10.8.0 | MIT | api | https://github.com/Borewit/strtok3 |
| `styled-jsx` | 5.1.6 | MIT | web | vercel/styled-jsx |
| `swagger-ui-dist` | 5.34.1 | Apache-2.0 | api | git@github.com:swagger-api/swagger-ui |
| `systeminformation` | 5.33.23 | MIT | web | https://systeminformation.io |
| `tailwind-merge` | 3.7.1 | MIT | web | https://github.com/dcastil/tailwind-merge |
| `tar-stream` | 3.3.0 | MIT | api | https://github.com/mafintosh/tar-stream |
| `teex` | 1.0.1 | MIT | api | https://github.com/mafintosh/teex |
| `token-types` | 6.2.0 | MIT | api | https://github.com/Borewit/token-types |
| `ts-morph` | 26.0.0 | MIT | web | https://github.com/dsherret/ts-morph#readme |
| `tsconfig-paths` | 4.2.0 | MIT | web | https://github.com/dividab/tsconfig-paths |
| `tslib` | 2.9.1 | 0BSD | api, web | https://www.typescriptlang.org/ |
| `tsx` | 4.23.15 | MIT | api | https://tsx.hirok.io |
| `tw-animate-css` | 1.4.0 | MIT | web | https://github.com/Wombosvideo/tw-animate-css#readme |
| `type-fest` | 4.41.0 | (MIT OR CC0-1.0) | web | sindresorhus/type-fest |
| `typescript` | 6.0.3 | Apache-2.0 | api | https://www.typescriptlang.org/ |
| `uid` | 2.0.2 | MIT | api | lukeed/uid |
| `uint8array-extras` | 1.6.0 | MIT | api | sindresorhus/uint8array-extras |
| `undici` | 7.30.2 | MIT | web | https://undici.nodejs.org |
| `undici-types` | 7.24.6 | MIT | api | https://undici.nodejs.org |
| `unzipper-esm` | 0.13.3 | MIT | web | https://github.com/catamphetamine/node-unzipper |
| `use-sync-external-store` | 1.7.0 | MIT | web | https://github.com/react/react |
| `util-deprecate` | 1.0.2 | MIT | web | https://github.com/TooTallNate/util-deprecate |
| `validate-npm-package-name` | 7.0.2 | ISC | web | https://github.com/npm/validate-npm-package-name |
| `which` | 4.0.0 | ISC | web | https://github.com/npm/node-which |
| `worker-f` | 0.1.25 | MIT | web | https://gitlab.com/catamphetamine/worker-f#readme |
| `write-excel-file` | 4.1.8 | MIT | api | https://gitlab.com/catamphetamine/write-excel-file#readme |
| `wsl-utils` | 1.0.1 | MIT | web | sindresorhus/wsl-utils |
| `yallist` | 3.1.1 | ISC | web | https://github.com/isaacs/yallist |
| `yocto-spinner` | 1.2.2 | MIT | web | sindresorhus/yocto-spinner |
| `yoctocolors` | 2.2.0 | MIT | web | sindresorhus/yoctocolors |
| `zip-stream` | 7.0.5 | MIT | api | https://github.com/archiverjs/node-zip-stream |
| `zod` | 4.6.7 | MIT | web | https://zod.dev |
