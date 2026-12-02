# Fluo documentation site

This repository owns the English documentation website, not the framework API
or package release process. Content was migrated from
[`fluojs/fluo@984140a`](https://github.com/fluojs/fluo/tree/984140aec8e1cab4d6c84da27bc2c8fa75a33d51/apps/docs).
The site uses Node 24.21.0 and pnpm 10.4.1.

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm typecheck
pnpm build
pnpm package:site
pnpm smoke
```

`pnpm dev` serves the site locally. The standalone artifact lives at
`.artifacts/docs-site`; launch it from that directory with
`HOSTNAME=0.0.0.0 PORT=3000 node apps/docs/server.js`.

## Framework provenance

`apps/docs/framework-source.json` records the pinned framework revision, active
public package manifest paths, blob identities and source versions, the entire
original site file inventory, and verified guide evidence paths. The source
versions are not npm latest versions. The framework's package READMEs,
[contracts](https://github.com/fluojs/fluo/tree/main/docs/contracts), and
Changesets remain authoritative. A separate, explicit Git-tree audit can
reproduce the snapshot from the pinned revision without checking out or
executing framework code:

```sh
node tooling/docs/import-framework-source.mjs /path/to/framework-git 984140aec8e1cab4d6c84da27bc2c8fa75a33d51
git diff --exit-code -- apps/docs/framework-source.json
```

The build and tests do not need that Git repository. Site guide evidence
fixtures retain their original historical framework paths and commands; runtime
and API evidence execution stays the framework's responsibility. The optional
`node tooling/docs/check-learning-path.mjs` reproduces the original learning
path against published packages, not sibling package builds.

## Deployment (approval required)

The existing metadata origin is `https://fluo.ayden94.com`. The existing
hosting target is the intended destination, but the actual provider, credentials,
current deployment and DNS control must be established separately by an approved
maintainer. No provider or automated deployment is assumed here.

1. Select the verified CI artifact for the approved site commit. Its manifest
   records the site repository/commit and framework repository/revision and
   versions. Do not deploy a dirty artifact.
2. Confirm the existing host and its approved deployment procedure. Retain
   the prior deployment for rollback, unpack the artifact, and start its
   `apps/docs/server.js` using the host's existing process and HTTPS routing.
3. Run `node tooling/docs/check-site.mjs https://fluo.ayden94.com`,
   `node tooling/docs/check-english-site.mjs https://fluo.ayden94.com`, and
   `node tooling/docs/check-search.mjs https://fluo.ayden94.com` against the
   actual deployed origin. Record the artifact/commit, timestamps, status,
   redirects, representative navigation and search observations and provider
   evidence. Roll back on any failure using the existing host procedure.
4. Only after deployment is separately verified may the framework repository
   remove its original site.

Local or CI artifact smoke is not public deployment evidence.
