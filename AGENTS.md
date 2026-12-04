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
