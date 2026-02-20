# maktaba

This template sets up a Vue 3 + Vite + TypeScript app with Pinia and Vue Router.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
npm install
```

## Backend Configuration

This app uses Vite env variables. The scaffold includes `.env` with:

```
VITE_BACKEND_API_ORIGIN=http://localhost:8000
VITE_API_BASE_URL=/api
VITE_API_BASE=/
```

During local development, Vite proxies `/api` to `VITE_BACKEND_API_ORIGIN` to avoid CORS.

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check

```sh
npm run typecheck
```

### Compile and Minify for Production

```sh
npm run build
```

## Vercel Routing

This app uses Vue Router with `createWebHistory()`, so direct refreshes on routes like
`/dashboard` or `/library` need an SPA fallback.

`vercel.json` is included to rewrite non-file, non-`/api` paths to `index.html`.

If deploying on Vercel:

1. Set the project Root Directory to `maktaba`.
2. Keep build command as `npm run build`.
3. Keep output directory as `dist`.
