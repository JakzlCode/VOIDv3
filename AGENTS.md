## Keep the main project and official website synchronized

Apply this rule to every VOID III update, release, bug fix, and feature change prepared for GitHub. Review the main project and the official static site in `website/` together. Update the website only where the change calls for it. Include related changes in the same push so connected hosting integrations deploy the matching website.

- Point website downloads and links to the latest official release. Keep build versions, release dates, changelogs, feature descriptions, screenshots, documentation, and performance comparisons accurate. Preserve the original version and measurements of historical comparisons.
- Reflect new, removed, and significantly changed features. Keep logos, favicons, typography, and developer credits consistent with the main project.
- Preserve proxy stability and keep `website/` deployable as a self-contained static directory.

Before every GitHub push:

1. Verify the main project and identify the official release being published.
2. Review the website for affected information, assets, and downloads.
3. Synchronize applicable changes across both components.
4. Verify download links and bytes against the correct release.
5. Test the site at its domain root and project subpath, and run relevant proxy checks.
6. Review the Git diff and confirm both components are ready for publication.

## Use the shared dropdown component

Use VOID III's shared Dropdown component and its interaction styles and behavior for all current and future custom dropdowns unless explicitly specified otherwise. Add a default browser-styled dropdown only when the user explicitly requests one. Preserve native controls on websites loaded through the proxy.

Highlight and Scale must cover the same interactive elements throughout the VOID III interface.

## VOID III public versions and build revisions

- Display vX.Y.Z from the numeric part of the development package version. Allow multi-digit components. Increment X only for a rebrand, fundamental product change or new generation. Increment Y for substantial milestones, architecture changes and large feature groups, resetting Z to zero. Increment Z for a meaningful feature or significant fix within the same milestone.
- Group minor visual adjustments, small fixes, wording and quality-of-life improvements in the appropriate release. Record meaningful changes together without bumping the public version for each adjustment. Preserve historical Entry numbers and versions.
- Keep package.json buildRevision a positive safe integer. Allocate a strictly larger revision for every new development or release build, even when the public version is unchanged. Never reset or reuse a revision. Keep prerelease suffixes and revisions in build metadata and project records, outside ordinary version labels. Generate version.js and standalone stamps through the build scripts. Never derive identity from storage or preferences.
- Preserve old candidates, signed artifacts and their distribution URLs. Use the signed sequence as the revision. Require the manifest, embedded revision, public version and SHA-256 to agree. Reject replay, sequence forks and downgrades. Include prior published changes in signed history, newest first, including intervening revisions. Check revision and history against existing release records before signing.
- Verify in the isolated updater lab with disposable keys. Test skipped versions, same-version builds, signature and rollback checks, Skip, restoration, popup fallback and responsive controls before updating the development copy. Keep production signing and publication separate and subject to explicit approval.
