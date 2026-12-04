# Hosting the official VOID III website

Publish only `website/`. It contains the self-contained VOID III application. Its JavaScript, CSS, fonts, icons and downloadable source are embedded in `index.html`. No application build, start command, environment variables, or custom server is needed. The application still needs an accessible Wisp relay for live navigation.

Use the repository root and production branch `main` on each provider.

- **Cloudflare Pages.** In Workers & Pages, create a Pages project by connecting GitHub and selecting `JakzlCode/VOIDv3`. Choose **None** for the framework, leave the build command empty, and enter `website` as the build output directory. Leave the root directory at the repository root. Deploy when ready. [Cloudflare build settings](https://developers.cloudflare.com/pages/configuration/build-configuration/)
- **Vercel.** Import the repository. Choose **Other**, leave the root at the repository root, override the build and install commands with empty values, and override the output directory with `website`. [Vercel build settings](https://vercel.com/docs/builds/configure-a-build)
- **Netlify.** Import the repository, leave the base directory and build command empty, and set the publish directory to `website`. [Netlify build settings](https://docs.netlify.com/build/configure-builds/overview/)
- **GitHub Pages.** Select **Settings → Pages → GitHub Actions**. Run **Deploy official website to GitHub Pages** on `main` for the initial deployment. Later pushes affecting the site trigger it. The workflow only uploads `website/` and supports the project URL subpath. GitHub Pages on a private personal repository requires GitHub Pro. Review the published site's visibility before enabling Pages. [GitHub Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

After connecting hosting, each provider serves the site from its selected domain root, or from the GitHub Pages project subpath. Add any custom domain settings through the chosen host.

Preview locally with `python3 -m http.server 8080 --directory website` and open `http://localhost:8080/`. During a release, compare `website/index.html` against the approved release file with `cmp 'VOID III.html' website/index.html`, then follow the pre-push checks in `AGENTS.md`.
