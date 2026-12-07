# Retiring the v1 Compatibility Layer: Theme Enqueue and a WP-CLI Markup Migration

**Status:** Analysis · **Prepared:** December 3, 2026 · **Companion to:** `UPGRADE-PLAN-athena-v2.md`

**Scope:** Athena Shortcodes is getting its own major version alongside Athena v2 and this theme. Its output and its shortcode attributes are that release's job. Nothing in this document has to handle them.

## The question

The question is not whether a WP-CLI command can rewrite v1 class names in the database. It can, and for most stored content it can do it safely. The question is whether running it lets a site drop the compatibility layer. **On its own, it does not: much of the v1 markup a visitor sees is never stored in the database.** It is generated at render time by plugins and child themes, and no database migration can reach it. The command is still worth building. It needs to be one of three gates for removing the compat layer, not the only one.

## Enqueuing the compatibility layer from the theme

The theme compiles Athena's Sass into its own `style.min.css` rather than loading Athena's `dist` CSS. The compat stylesheet should be built the same way. `framework-v1-compat.scss` imports Athena's `config` and aliases v1 classes to `$primary`, `$font-family-condensed` and other variables. If we copied Athena's prebuilt file, its aliases would use Athena's defaults rather than the theme's overrides, and the DIN heading override would show up inconsistently. So we should add a `scss-build-compat` gulp task. It compiles `src/scss/framework-v1-compat.scss`, a two-line file that imports the theme's `variables` and then Athena's compat source, into `static/css/framework-v1-compat.min.css`.

The JavaScript shim is a separate case. It has no Sass, so the theme can copy `dist/js/framework-v1-compat.min.js` into `static/js` without changing it. It should stay a separate file rather than being concatenated into `script.min.js`, so that it can be switched off without a rebuild.

Both files get enqueued in `includes/meta.php` after `style` and `script`, controlled in three layers:

- **A Customizer setting, `athena_v1_compat`, on by default.** This is the switch a site admin uses once a site is clean.
- **A filter, `ucfwp_enable_athena_v1_compat`.** Child themes and plugins can force the layer on while their own markup is still v1, whatever the Customizer says.
- **The CLI command can turn the setting off, but only when asked.** It can verify just one of the three gates below, so it never switches compat off on its own. A person confirms the other two and passes an explicit flag.

The shim's load order is safe. Bootstrap 5 reads `data-bs-*` attributes when someone clicks, not when the page loads, so rewriting attributes in the footer is early enough. The shim also watches for content added after load.

## What a migration command can reach

The site is multisite, on WordPress 7.1.5, with Classic Editor. Eleven child themes are built on this theme. Stored v1 markup lives in five places:

- **Post content** for every post type, including sections, spotlights and landing pages. This is most of it.
- **ACF fields that hold HTML**, such as `page_header_content`, plus any WYSIWYG or textarea fields that plugins register.
- **Widgets and other options.** These are serialized PHP arrays.
- **Nav menu item CSS classes.** These are stored as a serialized array in `_menu_item_classes`.
- **Term descriptions.**

All of these can be rewritten. How we rewrite them matters more than whether we can.

## How it has to work

**Edit attributes in place, never re-serialize the document.** Classic Editor content is HTML fragments with shortcodes mixed in, not well-formed documents. Run through `DOMDocument` or a regex, it comes back with changed entities, quotes and whitespace, which makes thousands of noisy diffs, and sometimes broken shortcodes. WordPress's `WP_HTML_Tag_Processor` (in core since 6.2) changes only the `class` and `data-` attributes it touches and leaves every other byte alone. It also only looks at attributes, so the words "text-left" in a paragraph never get rewritten.

**Write to the database directly, not through `wp_update_post()`.** WP-CLI runs with no current user, so the `unfiltered_html` capability check fails and kses filters run on save. On a multisite only super admins have `unfiltered_html`, so `wp_update_post()` would strip iframes, scripts, `data-` attributes and form markup from every page it touches. That is the most dangerous failure mode in this whole project. Going through `wp_update_post()` would also bump every post's modified date and set off save hooks: Relevanssi reindexing, the Content Sanitizer's filters, and cache purges one post at a time. We should write with `$wpdb->update()`, clear the object cache per post, and purge the page cache once per site when the run finishes.

**Serialized data goes through the API, never through SQL replace.** Renaming `ml-3` to `ms-3` changes a string's length, which corrupts a serialized array if it is replaced in SQL. Widgets, options and menu classes have to be unserialized, rewritten and saved again.

**It runs once per site, and it records that it ran.** One mapping is ambiguous. In v1, `.bg-secondary` and `.card-secondary` meant white; in v2, `.bg-secondary` means black. A post an editor writes after the upgrade could use v2's `.bg-secondary` on purpose, and a second run would turn it white. The command should mark each site as migrated, store a per-post marker, and refuse to run again without `--force`.

**Dry run first, with a way to undo it.** The default mode should write a diff report per site and change nothing. A real run should save each original value to a backup meta key (`_athena_v1_original`), along with a hash of the value it wrote, and log what changed. A `revert` subcommand should restore those values. Pantheon's database backups are the fallback, but restoring one would also roll back every edit made since the run, so we shouldn't depend on them.

**`revert` must not undo later edits either.** If an editor changes a page after the migration, restoring its original value throws that edit away, the same problem a database restore has. So `revert` should restore a record only when its current value still matches the stored hash. It should list every record that has changed since the run and leave them alone unless it is run with `--force`.

## Where it can't fully work

Each item below is a reason the compat layer could stay switched on after the command has run.

- **Other plugins and the child themes generate markup when the page renders.** Twelve UCF plugins besides Athena Shortcodes (FAQ, News, Social, Resource Search, Spotlights, Post List, Degree Search and more) and the eleven child themes output v1 classes from PHP. This output is not stored anywhere, and each repository needs its own release. **This is the biggest limit, and it is outside the command's reach.**
- **Other plugins' shortcode attributes aren't HTML.** A shortcode like `[ucf-post-list class="ml-3"]` keeps its class inside a shortcode attribute, where the tag processor can't see it. Athena Shortcodes will handle its own attributes in its major release. For the other plugins, the command should report these attributes rather than rewrite them, because only each plugin knows which of its attributes end up as classes.
- **Some changes need a restructure, not a rename.** `.input-group-btn` and `.btn-block` need wrapper elements removed or added. `.close` buttons need their `×` text replaced with an `aria-label`. `.media`, `.card-deck` and `.card-columns` need their layout rebuilt. `.hidden-sm-down` becomes `d-none d-md-block`, which forces `display: block` on elements that may have been flex or inline. The command can handle the first three mechanically. It should report the rest for a person to fix rather than guess at layout.
- **Some changes need a brand decision.** `.bg-complementary`, the Metallic Gold classes and `.font-serif`/`.font-slab-serif` are retired. Whatever we map them to changes how the page looks, so the command should apply a mapping we have approved. It should not invent one.
- **`data-toggle` isn't only Bootstrap's.** Third-party scripts use the same attribute; lightbox libraries are the usual case. The command should rename `data-*` only when the toggle value is one of Bootstrap's: `collapse`, `modal`, `dropdown`, `tab`, `pill`, `button`, `tooltip` or `popover`. Those are the only values that turn up across our plugins and themes.
- **Stored CSS and JavaScript target v1 selectors.** Page Assets stores per-page stylesheets and scripts as uploaded files. Customizer "Additional CSS" sits in a `custom_css` post. Rules for `.card-block`, and scripts that call `$('.x').modal()`, will stop working after the markup changes. Rewriting selectors in CSS is possible for simple cases and risky for the rest, and rewriting JavaScript is not realistic. The command should list these files for review and leave them unchanged.
- **Content that comes from somewhere else.** News, events, the remote object field and RSS-fed content are rendered from other systems. They migrate when those systems do.
- **Block content, if any exists.** Block themes are installed on the network. If any site stores block markup, a `className` in a block's comment JSON has to change along with the HTML, or the editor will report the block as invalid. We believe Classic Editor covers nearly every site, but that is unverified.

## What follows

We should build the command as `wp ucfwp athena-migrate`, with three subcommands:

- **`audit`** reports v1 usage without changing anything. With `--render`, it also runs each post's content through `the_content` and scans the output. That pass catches what plugins, shortcodes and child themes emit at render time, which a database scan misses. Once Athena Shortcodes v2 is installed, any v1 markup still showing up in this pass comes from somewhere else.
- **`run`** applies the mechanical renames with the safeguards above. It defaults to a dry run.
- **`revert`** restores the original values from the backup meta, skipping and reporting any record edited since the run.

A site can switch the compat layer off when three things are true: `audit --render` comes back clean, the other plugins and the child theme it uses have shipped v2 markup, and its stored CSS and JS have been reviewed. The command can check only the first condition. When `audit --render` is clean, it should say so and print the command that turns compat off. That command takes an explicit `--disable-compat` flag, which someone runs after confirming the other two. Those are release work in other repositories, and turning compat off for a site whose child theme still outputs v1 markup would break it with no warning. Because of that, **the plugin and child-theme releases, not the command, set the timeline for retiring the compat layer.**
