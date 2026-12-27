# The website lives on GitHub Pages

The website is served from GitHub Pages at `zacdet.github.io/freibauer`, because that needs no further account, no secrets and no server. The address matters more than usual: the browser ties a player's progress to it, so moving to another address later means that everyone has to carry their progress over as a file.

## Considered options

- **Cloudflare:** also free, works while the repository is private and can send any header, but needs another account and a deploy key.

## Consequences

The repository has to be public before the first deploy, and it is renamed before that, because GitHub redirects old links to a renamed repository but not to its website. Several engine threads need two headers that GitHub Pages does not send, so the engine runs with one thread. All websites of the same account share one browser storage, so the app reads and deletes only what carries its own name.

Moving to another address, such as a domain of our own, takes some weeks. GitHub Pages would redirect everything from the old address at once, but browsers never follow a redirect to `sw.js`. So whoever has been on the website before would stay on its last version for good, without noticing. Therefore the old address first gets a version that announces the move and asks players to save their progress as a file. Only when they have had some weeks to come by does the address change.
