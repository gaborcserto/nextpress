# ADR-011: UI foundation and component library policy

- Status: Accepted
- Date: 2026-12-13

## Context

UI-01C.0 reviewed whether daisyUI remains justified and whether a component library would reduce custom work before the UI-01C consolidation. Measurements below were taken from the repository at `3071b1a` with the installed versions: Next.js 16.4, React 19.3, TypeScript 5.9, Tailwind CSS 4.3 and daisyUI 5.7.47.

**daisyUI footprint.** daisyUI is an Admin-only devDependency with no runtime JavaScript and no transitive dependencies. Public Web, `@nextpress/media-ui` and `@nextpress/shared` do not use Tailwind or daisyUI. Admin markup uses daisyUI classes from 15 components: button, input, select, textarea, toggle, checkbox, table, loading, skeleton, progress, card, alert, link, divider and label. The `Buttons`, `Input`, `Select`, `Toggle` and `Checkbox` primitives map props to these classes, and about 120 selectors in `foundation.css`, `form-controls.css` and `shell.css` override them with project tokens. Admin also reads daisyUI theme variables in 26 TSX files (`bg-base-200`, `text-base-content/60` and similar utilities) and in `tokens.css` (`--surface-bg: var(--color-base-100)`). All interactive behavior (Dropdown, Tooltip, ConfirmDialog, native `<dialog>` overlays, tabs, ToastHost, TagMultiSelect and PublicationDatePicker) is project-owned; daisyUI provides none of it.

**Over-emission.** Tailwind emits a daisyUI component whenever its class name occurs as a word anywhere in the scanned sources. With the default configuration, Admin's global stylesheet contained CSS for about 40 daisyUI components, from words such as `menu`, `status`, `list`, `range`, `tooltip` and `hero` in data values, CSS Module class names and type unions. Some of that CSS also styled third-party Swagger UI markup on the development-only API docs page. The emitted tooltip and noise CSS contained `data:` URLs that the Admin image CSP blocks, which earlier required a local SVG workaround for a tooltip that Admin no longer renders, because the `Tooltip` primitive uses a CSS Module.

**Candidates.** Registry and package facts were checked on 2026-12-13. Minified and gzipped client cost was measured by bundling one representative widget with esbuild, with React excluded.

| Candidate                  | Version, license   | Fit                                                                                                                                                                                                         | Representative client cost                                                  |
| -------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| daisyUI (retain, narrowed) | 5.8.3, MIT         | CSS only, already integrated with project tokens; no behavior.                                                                                                                                              | 0 KB JS                                                                     |
| Base UI                    | 1.9.0, MIT         | Unstyled, React 17–19; Combobox with multiple selection and chips, Menu, Tooltip, Tabs, Toast; `CSPProvider` supplies a nonce for its inline styles. Floating UI and `@base-ui/utils` dependencies.         | Multi-select combobox ≈52 KB; Menu + Tooltip + Tabs ≈71 KB                  |
| React Aria Components      | 1.23.0, Apache-2.0 | Unstyled; strongest documented keyboard and screen-reader behavior; built-in Hungarian strings and `@internationalized/date`; DatePicker and Calendar. Imports `client-only`; several package dependencies. | ComboBox + TagGroup ≈73 KB; DatePicker ≈77 KB; Menu + Tooltip + Tabs ≈56 KB |
| Radix Primitives           | 1.8.4, MIT         | Unstyled, mature dialogs and menus; no combobox or date picker, so it does not cover the widgets that need help.                                                                                            | Not measured                                                                |
| Headless UI                | 2.2.10, MIT        | Small API surface; depends on React Aria and Floating UI internally; slower release activity (last publish 2026-04).                                                                                        | Not measured                                                                |
| HeroUI                     | 3.2.9, Apache-2.0  | Styled components on React Aria with its own Tailwind styles and `tailwind-variants`; would compete with the Admin tokens and overlap daisyUI.                                                              | Not measured; at least the React Aria cost                                  |
| shadcn/ui                  | Generator, MIT     | Copies styled source built on Radix or Base UI into the app; brings another styling vocabulary without adding capabilities beyond the underlying primitives.                                                | Underlying primitive cost                                                   |

## UI-01C.0 decision

- **Admin keeps daisyUI 5 as a narrowed CSS-only layer.** `globals.css` lists the rendered components with the plugin's `include` option, so source words no longer emit unused component CSS. Project tokens remain the source of truth; daisyUI theme blocks are an adapter. Adding a component to the allowlist requires a rendered consumer.
- **No headless component library is adopted in UI-01C.0.** The working native and project-owned overlays, dialogs, tabs and the tested PublicationDatePicker (27 component tests, site timezone rules from ADR-005) do not justify a 50–75 KB client cost per route or a migration.
- **Base UI is the designated candidate** if a widget meets the adoption gate: a missing or defective WAI-ARIA pattern that the project would otherwise build from scratch, a measured route-level cost, and no regression in CSP, localization or tests. It is preferred over React Aria Components because it is MIT-licensed, smaller for the Admin combobox case, supports a CSP nonce, and accepts host-supplied labels like `@nextpress/media-ui`. React Aria Components remains the fallback when date or locale behavior is the main need. Evaluate each proposed library against this gate and existing capabilities.
- **Public Web uses no component library or daisyUI.** It keeps CSS Modules, Server Components and small client islands. A library adopted for Admin is not added to Web without a separate measured need.
- **Shared code stays limited** to `@nextpress/media-ui` (modal lifecycle, image viewer) and CSS role names. Tokens stay app-owned per ADR-006.

### UI-01C implementation

Admin removed the daisyUI plugin, theme adapters and dependency. Tailwind and the existing primitives remain. Admin tokens now own the light, dark and system palette roles. The compiled stylesheet test checks the owned button selector and rejects disallowed image data URLs.

Tag selection remains project-owned. The editable input keeps focus, uses `aria-activedescendant` for Arrow-key navigation, and adds a tag on Enter. This uses the [ARIA combobox listbox interaction](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) for one suggestion at a time. Enter also retains the existing shortcut to accept the first result or create a tag when no suggestion is active. Selected tags use separate named removal controls and one localized count announcement. Existing search cancellation and pending guards remain. Base UI remains a candidate for a future requirement that meets this ADR's adoption criteria.

## UI-01C.0 alternatives

- **Remove daisyUI now.** It ships no JavaScript, so removal would only replace about 60 KB of retained component CSS with project CSS and repeat interaction and state parity checks on every Admin screen in both themes. It is the planned end state of UI-01C rather than a UI-01C.0 change.
- **Replace daisyUI with HeroUI or shadcn/ui.** Both bring a second styling vocabulary and design defaults that conflict with the Admin tokens. The behavior they add comes from the same primitives evaluated above.
- **Adopt React Aria Components or Base UI broadly.** Rejected for now: most Admin behavior already uses native elements (`<dialog>`, `<select>`, inputs) or tested owned primitives, and a broad migration would not change visible behavior.
- **Radix Primitives or Headless UI.** Radix lacks the combobox and date widgets that are the plausible adoption targets. Headless UI adds fewer capabilities than Base UI, with slower release activity.

## UI-01C.0 outcomes

- Admin global CSS shrank from 197.7 KB to 142.7 KB minified (31.8 KB to 24.3 KB gzip) with no change to computed styles of rendered Admin markup. On the development-only API docs page, Swagger UI's response tabs lose a 40 px minimum height that the dead Admin `.tab` override had added.
- `src/app/globals.test.ts` replaced the obsolete tooltip asset test. UI-01C subsequently removed the loading spinner exception when Admin moved to an owned spinner.
- The [design system plan](../design-system-plan.md#ui-01c-consolidation-sequence) records the sequence used to migrate Admin to owned tokens and primitive styles.
- A future headless-library adoption needs a proof of concept on its first widget and an update to this record.
