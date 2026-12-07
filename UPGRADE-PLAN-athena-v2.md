# UCF WordPress Theme v1.0.0 — Athena v2 Upgrade Plan

**Status:** Draft · **Prepared:** December 3, 2026 · **Branch:** `rc-v1.0.0-alpha.1` (local, cut from `master` at v0.12.0) · **Target:** `ucf-athena-framework@2.0.0-alpha.1`

## What this upgrade is

This is not a dependency bump. Athena v2 moves from Bootstrap 4.0.0-alpha.6 to Bootstrap 5.3.9, adopts the 2026 brand, and drops jQuery, and the theme touches all three. We are calling the result v1.0.0 because the theme's own output changes — markup, fonts, colors — in ways child themes and plugins will notice.

The good news is that the theme's surface area is small. About 40 v1-only class names and `data-` attributes appear across 13 PHP files, and they cluster in the two navbar templates and the nav walker. The Sass and build are where most of the real risk sits, and two of those risks compile without a single warning.

## What will break outright

These fail loudly or stop the page from working, so they come first.

- **Bootstrap is no longer bundled with Athena.** Athena imports `bootstrap/scss/*` from `node_modules`, but lists Bootstrap only as a devDependency, so `npm install ucf-athena-framework` will not pull it in. The theme must add `bootstrap@5.3.9` to its own `package.json`. We should also ask whether Athena ought to declare it as a peerDependency, since every Sass consumer will hit this.
- **Removed Sass variables stop the build.** `$brand-*`, `$brand-*-aw`, `$ucf-gold`, `$gray`, `$gray-light`, `$spacer-x/y`, `$grid-gutter-width-base`, `$font-size-base-md`, `$input-padding-y-md`, `$font-family-slab-serif` and `$btn-primary-*` no longer exist. The migration guide maps each one. They appear in 14 of the theme's partials, heaviest in `_header.scss`, `_widgets.scss` and `_fact-icons.scss`.
- **Removed mixins stop the build.** `sr-only`/`sr-only-focusable` become `visually-hidden`/`visually-hidden-focusable`. `button-variant-overrides` (used by the media background video toggle) does not exist in v2. `button-variant` changed its argument order. `hover-focus` survives in Athena.
- **`$.fn.mediaBackground` is gone.** `src/js/media-background-lazyload.js` calls it on every `lazyloaded` event, which will throw. The file exists only for IE 11, which v2 drops, so we should delete it.
- **Navbar dropdowns stop opening.** The nav walker (`includes/nav-functions.php`) and both navbar templates emit `data-toggle`/`data-target`. Bootstrap 5 only reads `data-bs-*`. The compatibility shim can paper over this, but the theme should emit v2 attributes itself.

## What will break silently

These compile cleanly and pass a quick look, which is why they matter more than the list above.

**`media-breakpoint-down()` changed meaning by one breakpoint.** In v1, `media-breakpoint-down(md)` meant "below 992px." In Bootstrap 5 it means "below 768px." The theme uses it 11 times, plus one `media-breakpoint-only`. Every call needs to move up one breakpoint name, or layouts will change at tablet widths with no error to warn us.

The navbar collapse class has the same off-by-one problem in reverse: `.navbar-toggleable-md` becomes `.navbar-expand-lg`, not `-md`. Hard-coded brand colors in `_variables.scss` (`#fc0` for the calendar icon, `#0262b6` for pagination arrows) will keep compiling and quietly stop matching the new Bold Gold and Horizon Blue.

## Markup changes

The migration guide's tables cover every class we use. Ours fall into a handful of groups.

- **Navbar** (`nav.php`, `nav-mainsite.php`): `navbar-inverse` → `data-bs-theme="dark"`, `navbar-toggleable-md` → `navbar-expand-lg`, `bg-inverse` → `bg-secondary`, `ml-a`/`ml-md-a`/`mr-lg-5` → `ms-auto`/`ms-md-auto`/`me-lg-5`, `data-*` → `data-bs-*`.
- **Nav walker**: `dropdown-menu-right` → `dropdown-menu-end`, `data-toggle` → `data-bs-toggle`.
- **Header, footer and calendar**: `bg-inverse`, `text-inverse`, `badge-inverse` and `bg-complementary`. Complementary blue is retired by the brand, so the header needs a design decision, not just a rename.
- **Utilities scattered through `includes/`**: `sr-only` → `visually-hidden`, `font-italic` → `fst-italic`, `mr-*`/`pr-*` → `me-*`/`pe-*`, `no-gutters` → `g-0`, `hidden-xs-down`/`hidden-lg-up` → `d-*`, `input-group-btn` → direct child of `.input-group`, and `font-slab-serif` → retired.

`object-fit-cover` is native in Bootstrap 5 and needs no change.

## Fonts and type

The theme already moved its condensed face to Adobe Fonts DIN (`din-2014-narrow`, via Typekit) in v0.12.0, and it does that by overriding `$font-family-condensed`. That override still works in v2. But v2 drives headings from `$athena-font-headings`, which defaults to Oswald, not from `$font-family-condensed`. **Left alone, we would ship DIN on `.font-condensed` and Oswald on every heading.** We need to choose one: point `$athena-font-headings` at DIN to keep the current look, or drop the override and adopt Oswald as the brand's web face. That is a brand question, and it belongs to us rather than to Athena.

The rest is mechanical. Athena's fonts move to `montserrat/`, `oswald/` and `roboto-mono/` under `dist/fonts`, and the existing gulp task already copies them to the right place. We should delete the stale `ucf-sans-serif-alt`, `ucf-condensed-alt` and `tulia` directories from `static/fonts`, and update the preload list in `includes/meta.php`, which currently preloads two UCF Sans Serif Alt files that will no longer exist. The serif blockquote variables in `_variables.scss` can go with them.

## JavaScript

Athena's bundle keeps the same path, so the `=require` in `script.js` keeps working, and it now exposes `window.bootstrap`. Tether can be removed from `meta.php`. jQuery cannot, yet: `media-background-video.js`, `count-up.js` and the UCF Alert integration all depend on it. Rewriting those in plain JavaScript is worth doing, but it is not required for the alpha, and we should treat it as a follow-up.

## Build tooling

Three things will likely need attention once the new package is installed. These are estimates until we run the build.

- **Sass toolchain.** We pin `gulp-sass ~5.1` and `sass ^1.49`. Athena builds with `gulp-sass ^6` and `sass ^1.108` and relies on `quietDeps` to silence Bootstrap's `@import` deprecations. We should match it.
- **Linting.** `sass-lint` is abandoned and cannot parse modern Sass. Athena replaced it with stylelint, and we should too.
- **Lockfile parsing.** The gulpfile reads Font Awesome versions from `package-lock.json`'s top-level `dependencies` key. That key exists in our lockfile v2 but not in v3, which Node 22's npm may write on reinstall. We should read from `packages` instead.

## Compatibility layer

The theme should enqueue `framework-v1-compat.min.css` and `framework-v1-compat.min.js` by default for all of v1.x. The theme's own templates are not the problem. The content is. Years of page content written in the editor, Athena Shortcodes output, and the UCF plugins this theme styles (degree search, events, post list, sections, alerts) all emit v1 markup that the theme does not control.

The theme compiles the compat stylesheet from Athena's source against its own variables, as it already does for the framework, and copies the JS shim as-is. Both are controlled by a Customizer setting, on by default, and a `ucfwp_enable_athena_v1_compat` filter. A WP-CLI command, `wp ucfwp athena-migrate`, will audit and rewrite stored markup so that sites can eventually turn the layer off. `MARKUP-MIGRATION-ANALYSIS.md` covers both, including where the migration can't reach.

## Order of work

1. Add `bootstrap@5.3.9`, install `ucf-athena-framework@2.0.0-alpha.1`, and update the Sass toolchain and linter until the build runs.
2. Fix removed variables and mixins, and correct every `media-breakpoint-down` call.
3. Migrate navbar templates and the nav walker, then the remaining PHP markup.
4. Resolve the heading font decision, update the font preloads, and remove stale fonts.
5. Remove Tether and the lazyload shim, and enqueue the compat layer with its Customizer setting and filter.
6. Build `wp ucfwp athena-migrate` (`audit`, `run`, `revert`). Only `audit` is needed for the alpha.
7. Bump to `1.0.0-alpha.1`, then do a visual review at each breakpoint, with special attention to the header, navbar and fact icons.

## Decisions we need

- **Heading face:** DIN (current look, Adobe Fonts) or Oswald (Athena default, self-hosted).
- **Header `bg-complementary`:** what replaces the retired blue.
- **Compat layer default:** on by default with an opt-out, as recommended above, or opt-in.
- **jQuery rewrite:** part of v1.0.0, or a later minor release.
