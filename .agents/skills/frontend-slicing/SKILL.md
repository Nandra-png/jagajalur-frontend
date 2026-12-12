---
name: frontend-slicing
description: Use when slicing a design (Figma, screenshot, DESIGN.md, mockup or the design-ui skill's output) into production frontend code for web or app - React, Next.js, Vue, Tailwind, shadcn/ui, React Native/Expo or plain HTML/CSS - or when reviewing or polishing such UI code.
---

# frontend-slicing

Turn a planned design into code that matches it exactly, feels finished, and stays fast. One rulebook for Claude and Antigravity, distilled from:
- **vercel-labs/agent-skills**: `react-best-practices` (performance rules by impact), `composition-patterns` (component APIs), `react-native-skills`, `web-design-guidelines`.
- **pbakaus/impeccable**: modes, the "craft floor" checks and its list of refused patterns.
- **emilkowalski/skills** (`emil-design-eng`): the animation decision framework, easing and durations, press and hover polish.
- **design-ui** (companion skill): the DESIGN.md design system. If the project has no design yet, run design-ui first.

Talk to the user in their language (often Bahasa Indonesia). Code, identifiers and commit messages in English.

## 0. Before writing code

1. **Find the source of truth**, in this order: DESIGN.md / design tokens in the repo, Figma or screenshots the user gives, the design-ui output, an existing component library. If two disagree, ask once which wins.
2. **Read the project**: framework and version (`package.json`), styling (Tailwind v3/v4, CSS modules, styled), component library (shadcn/ui, Radix, NativeWind), routing, lint/format config, existing components. Reuse; never add a second UI library or a second styling approach.
3. **Next.js 16.3+**: `next dev` writes an `AGENTS.md`/`CLAUDE.md` pointing at the version-matched docs in `next/dist/docs/` - read and follow them. Older Next.js: `npx @next/codemod@canary agents-md` pulls the docs. (The old `next-best-practices` skill no longer exists.)
4. **Pick the mode of each screen** (from impeccable), because it sets how bold to be:
   - **Persuade** (landing, pricing, marketing): bold, distinct, real imagery.
   - **Operate** (apps, dashboards, tools): scan speed, consistency, known patterns, restraint.
   - **Read** (docs, articles): structure for comprehension.
   - **Experience** (portfolio, showcase): the work leads, chrome recedes.
5. **Plan the slice** in a short list before coding: pages/screens -> sections -> components (which exist, which are new), the tokens needed, data each component takes, and every state (section 6). Build in that order: tokens -> primitives -> composites -> screens.

## 1. Tokens first, then pixels

- Put every colour, font, size, spacing, radius, shadow and easing from DESIGN.md into tokens once: CSS custom properties, or `@theme` in Tailwind v4 / `theme.extend` in v3, or a `theme.ts` for React Native.
- Components use tokens only. No raw hex, no one-off `px` values, no arbitrary Tailwind values (`w-[437px]`) unless the design truly has that one size - then make it a token.
- Match the design's spacing scale exactly; measure in the source rather than eyeballing. More space above a heading than below it; tight within groups, generous between groups.
- Fonts: load the exact families and weights (`next/font`, Fontsource or self-hosted), preload the critical ones, `font-display: swap`, subset where possible. Never ship a fallback system font as the display face.
- Theme browser surfaces too: text selection colour, caret, scrollbars, focus ring, link underline offset, `theme-color` meta, `color-scheme` for dark themes.

## 2. Semantic, accessible structure

- Real elements first: `<button>` for actions, `<a>`/`<Link>` for navigation, `<nav> <main> <header> <footer> <section>`, one `<h1>`, headings in order, a "Skip to content" link. ARIA only where HTML has nothing.
- Every control has a visible or accessible name; icon-only buttons get `aria-label`; decorative icons `aria-hidden`.
- Full keyboard support; focus visible via `:focus-visible`; focus trapped in modals and drawers and returned on close; sticky headers never cover focused elements (`scroll-margin-top`).
- Hit targets: 24px minimum on desktop, 44px on touch. Inputs 16px+ font on mobile. Never disable zoom.
- Status never by colour alone - add an icon or text. Contrast: body 4.5:1+, large text 3:1+; on coloured surfaces tint secondary text from that hue rather than grey.
- Announce async changes (toasts, validation) with `aria-live="polite"`. Honour `prefers-reduced-motion`.

## 3. Components that scale (vercel composition-patterns)

- **No boolean-prop customisation.** Instead of `<Card compact bordered withIcon>`, compose (`<Card><Card.Header/>...`) or make explicit variants (`<CompactCard>`). Use a variant API (cva / tailwind-variants) for visual variants.
- **Compound components** with shared context for complex widgets (tabs, select, accordion, menus).
- **Provider owns state**: only the provider knows how state is stored; children read a small `{ state, actions, meta }` interface. Lift state into the provider when siblings need it.
- **`children` over `renderX` props.**
- React 19+: no `forwardRef` (ref is a prop); `use()` instead of `useContext()`.
- Never define a component inside another component. Keep components small and named for what they show.
- Prefer existing headless primitives (Radix / shadcn/ui, React Aria) for dialogs, menus, popovers, comboboxes - they get focus, ARIA and keyboard right.

## 4. Performance by impact (vercel react-best-practices)

Fix in this order; the top two are CRITICAL.

1. **No waterfalls**: run independent awaits with `Promise.all`; move `await` into the branch that needs it; check cheap sync conditions before awaiting; start promises early and await late; stream slow parts behind `<Suspense>`.
2. **Bundle size**: import directly, not through barrel files; `next/dynamic` / `React.lazy` for heavy components (charts, maps, editors); load analytics and third-party scripts after hydration; load feature modules only when used; preload on hover/focus.
3. **Server (RSC/SSR)**: authenticate server actions like API routes; `React.cache()` for per-request dedup; pass the minimum data to client components; fetch in parallel; no module-level mutable request state; `after()` for non-blocking work.
4. **Client data**: SWR / TanStack Query for dedup and caching; passive listeners for scroll/touch; version localStorage data.
5. **Re-renders**: derive state during render, not in effects; subscribe to derived booleans; functional `setState`; lazy `useState(() => ...)`; primitive effect deps; `startTransition` / `useDeferredValue` for non-urgent updates; refs for frequently changing transient values; put interaction logic in event handlers.
6. **Rendering**: `content-visibility: auto` or virtualisation for long lists; ternary instead of `&&` for conditional JSX; hoist static JSX; animate a wrapper `div`, not the SVG; `defer`/`async` scripts.
7. **Images & layout shift**: explicit width/height (or `next/image`), preload only above-the-fold images, lazy-load the rest, modern formats, `sizes` set correctly. Video instead of GIF.

## 5. Motion (emil-design-eng + Vercel guidelines)

Decide before animating:
- **Frequency**: used 100+ times a day (command palette, keyboard actions) -> no animation; tens of times (hover, list nav) -> minimal; occasional (modal, drawer, toast) -> standard; rare (onboarding, success) -> may delight.
- **Purpose**: spatial consistency, state change, feedback, explanation, or avoiding a jarring jump. "Looks cool" on a frequent element is not a purpose.
- **Easing**: entering/exiting -> ease-out; moving on screen -> ease-in-out; colour/hover -> ease; constant motion -> linear. Never ease-in for UI. Use strong curves as tokens:
  `--ease-out: cubic-bezier(0.23, 1, 0.32, 1); --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1); --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);`
- **Duration**: press 100-160ms, tooltip 125-200ms, dropdown 150-250ms, modal/drawer 200-500ms. UI animation stays under 300ms except modals, drawers, sheets, toasts.
- **Polish**: buttons `scale(0.97)` on `:active`; nothing appears from `scale(0)` (start at ~0.95 + opacity 0); popovers scale from their trigger (`transform-origin`), modals stay centred; animations are interruptible.
- **Implementation**: CSS first, then Web Animations API, then Motion/Framer. Animate `transform` and `opacity` (blur, clip-path, filter only when smooth). Never `transition: all` - list properties. Springs for drag and gestures.
- **Never**: identical fade-in on every section or card on scroll, parallax text, scroll-jacking, tilt cards, autoplay carousels. Loops over 5s get a pause control. Reduced-motion variant always.

## 6. Every state, real content

- Build and show: default, hover, active/pressed, focus, disabled, loading (skeleton that matches the final layout exactly; ~150-300ms show-delay, ~300-500ms minimum visible), empty, sparse, dense, error (with a way out), offline/stale (with last-updated time), success only after a real success.
- Loading buttons keep their label and add a spinner; never pre-disable submit; disable only while submitting.
- Test with real or realistic data: long names, long words, 0 / 1 / 1,000 items, missing images, slow network. Text never overflows its box at any breakpoint.
- No dead ends: every screen offers a next step or recovery. Destructive actions confirm or offer Undo; optimistic updates roll back on failure.
- State that should survive a refresh or be shareable (filters, tabs, pagination, open panels) lives in the URL.

## 7. Forms

- Visible labels; clicking a label focuses its input; no dead zones on checkboxes/radios.
- Correct `type`, `inputmode`, `autocomplete` and `name`; spellcheck off for emails, codes, usernames; paste always allowed; `autocomplete="one-time-code"` for OTP.
- Validate without blocking typing; each error next to its field; on submit focus the first error. Error text says what went wrong and how to fix it.
- Enter submits a single-field form; Cmd/Ctrl+Enter submits a textarea. Warn before leaving with unsaved changes.
- Placeholders show an example value and end with "…"; they never replace labels.

## 8. Responsive & platforms

- Build mobile-first; check 360/390, 768, 1024, 1440 and an ultra-wide (zoom out to 50%). No sideways scroll at 320px.
- Let the browser lay out: flex, grid, `clamp()`, container queries - no JS measuring for layout. Safe areas with `env(safe-area-inset-*)`.
- `touch-action: manipulation`; set `-webkit-tap-highlight-color`; `overscroll-behavior: contain` in modals/drawers.
- **React Native / Expo** (vercel react-native-skills): `FlatList`/`FlashList` for lists (never `map` inside `ScrollView` for long data), memoised list items and stable `keyExtractor`, Reanimated for animation on the UI thread, `expo-image` for images, Pressable with visible pressed state, respect platform conventions (iOS back swipe, Android back button), safe-area context.
- **PWA**: manifest, icons, `theme-color`, offline fallback screen, cached last data with its timestamp.

## 9. Refuse these (impeccable craft floor + design-ui)

Rewrite the element if any of these appear without the design explicitly asking for it:
- Same-size icon + heading + text card grids as the whole page structure; cards nested in cards.
- Hero-metric template (big number, small label, row of stats); invented stats, testimonials or logos.
- An eyebrow/kicker label above every heading; 01/02/03 section numbers that carry no meaning.
- Gradient text; glassmorphism and blur as decoration; neon glows and zero-offset coloured halos.
- A coloured stripe down one side of a rounded box (use a full border, tint or leading icon).
- Hard offset shadows outside a real neobrutalist design; a 1px border under a wide soft shadow (pick one elevation).
- Emoji or unicode glyphs as icons - use one icon library (Lucide, Phosphor, Tabler) in one stroke weight.
- Monospace as a "technical" costume rather than for code, data or numbers.
- Modals for tasks that need neither interruption nor protected focus.
- Light/dark chosen by habit instead of where and how the product is used.
- Lorem ipsum, `[Company Name]`, TODO text, or AI-slop copy (seamless, powerful, cutting-edge, unlock, elevate; "solusi terbaik", "revolusioner").

## 10. Verify before saying done

Look at the rendered result - never declare done from code alone. If a browser or screenshot tool is available, capture 390 and 1440 (plus 768 for tablet layouts) and compare against the design side by side.

- [ ] Pixel match: spacing, type sizes, weights, colours, radii and alignment equal the design/tokens; nothing off-grid.
- [ ] Every state from section 6 exists and was seen; real-length content does not break layout.
- [ ] Keyboard-only run works; focus visible; skip link; screen-reader names present; contrast passes.
- [ ] No waterfall, no barrel imports, heavy parts lazy-loaded, images sized, fonts preloaded; no layout shift on load.
- [ ] Animations: purposeful, right easing and duration, transform/opacity only, reduced-motion respected.
- [ ] Nothing from section 9; one icon set, one button family, one card style, tokens only.
- [ ] Lint, type-check and build pass; no console errors or hydration warnings.

When reviewing someone's UI code, report findings as one table with **Before | After | Why** columns, one row per issue, most severe first, each with `file:line`.

## 11. Hand-off

Reply briefly: what was built (screens/components), deviations from the design and why, anything still needing the user's assets (logo, photos, copy, API), and the one next step. Do not recap every step.
