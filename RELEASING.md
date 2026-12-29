# Publishing releases

Only maintainers need these steps. Forks can run reports without publishing.

## First publication

Download the release archive and compare its SHA-256 digest with the release notes. Use a recent npm CLI and an npm account with two-factor authentication enabled. Run these commands from the download directory.

```sh
shasum -a 256 stock-recommender-agent-1.0.0.tgz
npm login --registry=https://registry.npmjs.org
npm whoami --registry=https://registry.npmjs.org
npm publish ./stock-recommender-agent-1.0.0.tgz --access public --ignore-scripts --registry=https://registry.npmjs.org
npm view stock-recommender-agent@1.0.0 dist.integrity --registry=https://registry.npmjs.org
```

If the name is taken, stop and verify ownership before installing anything from that listing.

## Future releases

1. In the npm package settings, configure GitHub Actions as a trusted publisher. Use owner `abhicin`, repository `stock-recommender-agent`, workflow filename `npm-publish.yml` and no environment. No npm token is needed.
2. Set the GitHub Actions repository variable `ENABLE_NPM_PUBLISH` to `true`. Leave it unset to disable publication.
3. Update the changelog and version using `npm version patch --no-git-tag-version` or the appropriate minor or major increment. Run `npm ci --ignore-scripts`, `npm test`, `npm audit` and `npm pack --ignore-scripts`. Inspect the archive for unexpected files and test it in a clean directory.
4. Commit the changes and publish a stable GitHub release from the reviewed commit with a tag matching the package version, such as `v1.0.1`. Attach the tested archive. The workflow rebuilds and publishes with provenance. Check the Actions run and the npm listing. Published versions cannot be reused.

## Manual npm release after a GitHub release

For a documentation refresh, test the archive built from the reviewed main commit. Run **Attach verified release archive** with the existing tag, the SHA-256 digest and the main option selected. The release tag stays unchanged. Run **Publish npm release** manually on main with the same digest to request trusted publishing. This explicit dispatch is independent of the automatic release flag. Both workflows check the digest. Configure npm trusted publishing first. If approval is pending, check the npm dashboard before attempting another publication.
