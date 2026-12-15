# Toolbox (not routed yet)

The Toolbox pages live here, in a private folder (`_toolbox`), so Next.js serves no
`/toolbox` route and the nav has no link to it. The code, the API (`/toolbox/*`) and
the data stay, and keep type-checking with the rest of the app.

To bring it back when it is finished: rename this folder to `toolbox` and add
`{ href: "/toolbox", label: "Toolbox", match: ["/toolbox"] }` back to the links in
`src/components/ui/Nav.tsx`. See docs/DECISIONS.md, decision 51.
