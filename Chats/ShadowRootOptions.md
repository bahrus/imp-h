# Passing on `shadowrootdelegatesfocus` (and the other shadow root options)

Item 4 of "Still open" in tree-mui's [Chats/TextField.md](../../../custom-elements/tree-mui/Chats/TextField.md) (gap 9).

Companion chat: [templ-maker/Chats/ShadowRootOptions.md](../../../ceFeatures/el-maker/templ-maker/Chats/ShadowRootOptions.md). The two are independent, but both are needed for `tm-text-field`.

---

## Bruce's Ask

(From tree-mui's TextField chat.)

> Can you please add chats to imp-h and templ-maker (folders not yet created) to layout the changes proposed to pass on `shadowrootdelegatesfocus`, so `host.focus()` works.

**A note on which imp-h:** the ask linked `ssring/imp-h` (0.0.5). tree-mui installs imp-h **0.0.6**, which is this repo (`importing/imp-h`, the one with `precede` support). So this chat is here. `ssring/imp-h` looks like an older copy.

## Claude's Proposal

**Status:** proposal only. Nothing in the repo has been changed.

### The problem

A component's `root.html` wraps its markup in a declarative shadow root template:

```html
<tm-text-field>
    <template shadowrootmode="open"><?start>
        …
    <?end></template>
</tm-text-field>
```

imp-h keeps only what's between `<?start>` and `<?end>`, and always creates the shadow root with:

```js
element.attachShadow({ mode: 'open' });
```

So any option on the `<template>` is lost: `shadowrootdelegatesfocus`, `shadowrootclonable`, `shadowrootserializable`, and `shadowrootmode` itself.

**What it costs tm-text-field:** without `delegatesFocus`, `host.focus()` does nothing. Code (and frameworks, and `<label for>` pointing at the host) can't focus the field. It also means soak-up can't hand focus over at the SSR handoff by calling `focus()` on the real element. Mouse and keyboard focus work only because the inner `<input>` fills the box.

### The proposal

**Read the options from the `<template>` tag that opens the fetched content, and pass them to `attachShadow`.**

The file already says what it wants. It's also what the browser would do with the same markup if a server inlined `root.html` as declarative shadow DOM. So one file means the same thing both ways.

```js
const beginIndex = html.indexOf(beginMarker);
// The <template …> tag the markers sit in, if any
const openTag = html.slice(0, beginIndex).match(/<template\b[^>]*>\s*$/i)?.[0];
const opts = shadowRootOptions(openTag);
if (!element.shadowRoot) {
    element.attachShadow(opts);
}
// …
templ.innerHTML = content;
copyShadowRootAttributes(openTag, templ);   // see "Handing on" below
```

```js
/** @param {string | undefined} openTag */
function shadowRootOptions(openTag) {
    /** @type {ShadowRootInit} */
    const opts = { mode: 'open' };
    if (!openTag) return opts;
    const t = new DOMParser()
        .parseFromString(openTag + '</template>', 'text/html')
        .querySelector('template');
    if (!t) return opts;
    const mode = t.getAttribute('shadowrootmode');
    if (mode === 'closed') opts.mode = 'closed';
    if (t.hasAttribute('shadowrootdelegatesfocus')) opts.delegatesFocus = true;
    if (t.hasAttribute('shadowrootclonable')) opts.clonable = true;
    if (t.hasAttribute('shadowrootserializable')) opts.serializable = true;
    return opts;
}
```

- **Parse the tag with `DOMParser`**, not a regex on attributes. Attribute names and quoting then follow HTML's rules.
- **Only the `<template>` tag right before `<?start>`** counts. Content without one (`<?start>` at the top level) gets `{ mode: 'open' }` as today.
- **An existing shadow root is kept as is**, as today. A declarative one already has the options, set by the parser.

### Handing on, for templ-maker

imp-h stores the template in `<head>` and gives it to the `precede` script (`Symbol.for('imp-h:template')`). Copying the same attributes onto that template keeps the information with it:

```html
<template id="a-…" shadowrootdelegatesfocus>…</template>
```

templ-maker doesn't strictly need this: it can read the options from the seed's actual shadow root (see the companion chat). But other consumers of the stored template would have them, and it costs nothing. The template isn't parsed as declarative shadow DOM (it's created with `createElement` and in `<head>`), so the attributes have no side effect.

### `mode: 'closed'`

Supporting `shadowrootmode="closed"` is harder than it looks. imp-h appends the clone through `element.shadowRoot`, which is `null` for a closed root, and templ-maker finds the seed's root the same way. So I'd keep `open` only for now: ignore `closed` with a `console.warn`, and say so in the README. The proposal above should drop the `closed` line until then.

### README

A short section: "Shadow root options". Put them on the `<template>` in the imported file, as for declarative shadow DOM. imp-h supports `shadowrootdelegatesfocus`, `shadowrootclonable` and `shadowrootserializable`.

### Suggested tests

A Playwright page per case, importing a small `root.html`:

- `<template shadowrootmode=open shadowrootdelegatesfocus>`: `host.shadowRoot.delegatesFocus` is `true`, and `host.focus()` focuses the first focusable element inside.
- `shadowrootclonable`: `host.shadowRoot.clonable` is `true`, and `host.cloneNode(true)` has a shadow root.
- No options, and no `<template>` around the markers: same as today (`delegatesFocus` `false`).
- The stored `<head>` template has the same attributes.
- A host with a declarative shadow root already: imp-h doesn't touch its options.

### Then, in tree-mui

Add `shadowrootdelegatesfocus` to the `<template>` in `text-field/root.html`. With templ-maker's change too:

- `host.focus()` focuses the inner `<input>` (or the `<textarea>` when `multiline`).
- The `autoFocus` merge could just call `?.focus|` on the host.
- soak-up could restore focus at the SSR handoff.

Things to test there:

- **Which element gets focus.** `delegatesFocus` focuses the first focusable element in the shadow tree. In tm-text-field that's the `<input>` (the hidden `<textarea>` comes after it and is `display: none`). An adornment button is slotted light DOM, so it shouldn't count, but that needs checking.
- **`:host(:focus)`** now matches when the inner input has focus. tree-mui's CSS uses `:focus-within`, so nothing should change.
- **Clicks on non-focusable parts** of the shadow tree (the label, the padding) now move focus to the input, as MUI does.

### Questions

1. Read the options from the `<template>` tag in the imported file, as proposed, or from attributes on the host?
2. Leave `closed` out for now?
3. Should `ssring/imp-h` be retired, or kept in step with this repo?

## Bruce's Feedback

I'm not totally aligned with this direction.  One of the goals I would like to preserve is that the source html stream could act as a standalone page without JavaScript.  Wrapping the content inside a template element gets in the way of that.

I would rather we let the importer dictate how to override the default behavior:

```html
<my-html-based-web-component 
    imp-h="my-package/root.html"
    imp-h-options='{
        "shadowrootdelegatesfocus": true,
    }'
>
</my-html-based-web-component>
```

We should even be able to specify *not* to use shadowRoot.

Any flaws with this approach?

Please provide your thoughts below.

## Claude's Response

**Status:** still proposal only. Nothing in the repo has been changed.

No serious flaws. The direction works, and it's simpler than reading the `<template>` tag. The points below are things to settle before building it, not reasons against it.

One note on the standalone-page goal: a `<template shadowrootmode="open">` doesn't need JavaScript. The browser turns it into a shadow root as it parses, so tree-mui's `text-field/root.html` does render as a standalone page today. But the page then depends on a host element and a shadow root. Your way, `root.html` can be plain HTML between the markers, and I agree that's cleaner.

### 1. Strict JSON

The example has a trailing comma after `true`, so `JSON.parse` would throw. imp-h should catch that, `console.error` it with the element, and go on with the defaults rather than skip the import. The README example should use valid JSON.

### 2. Key names

Your example uses the declarative shadow DOM attribute names. I'd keep those for all the keys:

| `imp-h-options` key | `attachShadow` option |
|---|---|
| `"shadowrootmode": "open"` (default) | `mode: 'open'` |
| `"shadowrootmode": "none"` | no shadow root (see 4) |
| `"shadowrootdelegatesfocus": true` | `delegatesFocus: true` |
| `"shadowrootclonable": true` | `clonable: true` |
| `"shadowrootserializable": true` | `serializable: true` |

- It's one vocabulary with declarative shadow DOM. A server that inlines the import can copy the keys onto `<template shadowroot…>` as they are, so the same options mean the same thing with or without JavaScript.
- "Don't use a shadow root" fits in as `"shadowrootmode": "none"`, so it needs no separate key.
- Warn on unknown keys, so a typo like `shadowrootdelegatefocus` doesn't fail quietly.

`"closed"` has the same problem as before: imp-h and templ-maker both reach the root through `element.shadowRoot`. I'd treat it as `"open"` with a warning for now.

### 3. The option belongs to the component, but the importer sets it

This is the main trade-off. tm-text-field always wants `delegatesFocus`, so every page that imports it has to remember `imp-h-options`. If one forgets, `host.focus()` quietly stops working.

If that matters, the file could supply defaults without wrapping anything, on the start marker itself:

```html
<?start shadowrootdelegatesfocus>
```

An HTML parser turns `<?start …>` into a comment, so the standalone page is unchanged. imp-h would read the defaults from the marker, and `imp-h-options` would override them. That means matching `<?start` instead of `<?start>`, which is a small change. I'd leave it out of the first version and add it only if forgetting the option turns out to be a real problem.

### 4. No shadow root (`"shadowrootmode": "none"`)

Content would go into the host's light DOM, appended after its existing children (so after the `<script type="precede">`). What changes:

- **Styles aren't scoped.** A `<style>` in the content applies to the whole page, and `:host` rules match nothing. templ-maker only pulls `<style adopt>` into adopted stylesheets when the source is a shadow root, so in light mode those stay as inline `<style>` elements, one per instance.
- **`<slot>` does nothing**, and light children the page put in the host sit next to the imported content instead of being placed into it.
- **Ids repeat** if the component is used more than once on the page.
- **templ-maker already handles it.** `onAssigned` picks `'light'` when the seed has no shadow root, and `append()` then appends to the host. So once imp-h stops calling `attachShadow` here, templ-maker needs no change.

All of that is expected for light DOM. The README just needs to say so.

### 5. A shadow root that already exists

Options can't be changed after `attachShadow`. If the host already has a shadow root (declarative from SSR, or one a custom element's constructor attached), imp-h appends into it as it does today, and `imp-h-options` has no effect. imp-h should `console.warn` when the options don't match the existing root (for example, `delegatesFocus` asked for but `shadowRoot.delegatesFocus` is `false`), or when `"none"` is asked for but a root exists.

For SSR, the server should write the same options on its `<template>`. Item 2's naming makes that a straight copy.

### 6. Handing the options on

templ-maker builds the definition from the seed element, and new instances get their shadow root in `append()`, which always calls `attachShadow({ mode: 'open' })`. So the companion change is still needed there: read the options from the seed's shadow root (`delegatesFocus`, `clonable`, `serializable` are readable on `ShadowRoot`) and pass them on.

Also copying the options onto the stored `<head>` template as attributes (`shadowrootdelegatesfocus`, and so on) is still cheap and helps other consumers. With `"none"`, the missing shadow root on the seed already tells templ-maker what to do.

If two instances of one component have different `imp-h-options`, the definition follows whichever one seeds it. That's worth a line in the README.

### 7. Smaller points

- **Read it once.** imp-h reads `imp-h-options` when it processes the element. Changing the attribute later does nothing, the same as `imp-h` itself.
- **JSON or separate attributes?** JSON is one attribute and takes new options easily, but it's strict and awkward to quote. Separate boolean attributes (`imp-h-delegates-focus`) are easier to write. Since the keys match declarative shadow DOM, JSON seems fine. Just keep the README example copy-paste safe.
- **Unrelated:** tree-mui's `text-field/root.html` has `<?start><?start>`. imp-h uses the first one, so the second ends up in the content as a comment. It does no harm, but it should be cleaned up.

### Revised tests

- `imp-h-options='{"shadowrootdelegatesfocus": true}'`: `shadowRoot.delegatesFocus` is `true`, and `host.focus()` focuses the first focusable element inside.
- `"shadowrootclonable": true`: `host.cloneNode(true)` has a shadow root.
- `"shadowrootmode": "none"`: no shadow root, the content is in light DOM after the existing children, and the `precede` handoff still happens.
- No attribute: same as today.
- Invalid JSON: an error is logged, and the content is still imported with the defaults.
- An unknown key, and `"closed"`: a warning, then the defaults.
- A host with a declarative shadow root and options that don't match it: a warning, and the existing root is kept.
- The stored `<head>` template has the matching attributes.

### Questions

1. Use the declarative shadow DOM names for the keys, with `"shadowrootmode": "none"` for no shadow root?
2. Add file-side defaults on `<?start …>` now, later, or never?
3. On invalid JSON, import with the defaults (my suggestion), or skip the element?
4. The `ssring/imp-h` question from before is still open.

## Bruce's Response I

I think you convinced me I was partially wrong:

What I'm recommending now will break backwards compatibility, I know.  But all uses of imp-h are known (within reason) and maintained by me, so it should be easy to convert all uses in one step.

What I now recommend is that when imp-h does its import, it should first search for a template element with attribute shadowrootmode.  If it finds no such element, it should use the `<?start>` and `<?end>` markers, and it **should not embed the content within a shadow root**.  That last condition is what breaks backwards compatibility.

So now I'm proposing we go back to the original proposal above, except no `<?start>` and `<?end>` markers are needed.

Can you remind me what questions need answering with that approach?

## Claude's Response II

**Status:** still proposal only. Nothing in the repo has been changed.

### The approach, as I understand it

1. imp-h fetches the file and looks for a `<template shadowrootmode>` in it.
2. **If it finds one:** that template's content goes into the host's shadow root. Its `shadowroot…` attributes become the `attachShadow` options. No markers are needed.
3. **If it doesn't:** the content between `<?start>` and `<?end>` goes into the host's **light DOM**. This is the breaking change.

### The migration is mostly done already

I checked every `root.html` under `c:\git` that has `<?start>`. All six components already wrap their content in `<template shadowrootmode="open">`: css-charts, plus-minus, scratch-box, side-burger, tree-mui/text-field and up-down-counter. Each has only one such template. So they keep their shadow roots with no change. Only these change:

- **imp-h's own `root.html`** (`<?start>I am here<?end>`, no template). Its demo content would go into light DOM. The demo, and any test of it, needs updating.
- **`ssring/imp-h`**, if it's still in use.

### Questions

1. **Which template?** I suggest the first `template[shadowrootmode]` in the file, in document order, found by parsing the whole file with `DOMParser`. `DOMParser` leaves declarative templates as plain `<template>` elements, so the outer one is found and any nested ones stay inside its content. Or should it be stricter, for example only a template that is the first child of an element in `<body>`?

2. **What about the markers inside the template?** Every component currently has `<template shadowrootmode="open"><?start><?start>` … `<?end><?end></template>`. Under this approach the markers inside a template would be ignored, and they end up in the content as harmless comments. Options:
   - (a) Ignore them, and remove them when migrating. This is my suggestion.
   - (b) Still honor them inside the template, so the template could hold extra content that only the standalone page shows.

   Also: is the doubled `<?start><?start>` deliberate? It's in all six files.

3. **Which options?** `shadowrootdelegatesfocus`, `shadowrootclonable` and `shadowrootserializable`, as in the original proposal. For `shadowrootmode="closed"`, I still suggest a warning and `open`, because imp-h and templ-maker both reach the root through `element.shadowRoot`.

4. **What if the host already has a shadow root** (from SSR, or attached by a custom element's constructor)?
   - With a template in the file: append into the existing root as today, and warn if its options don't match the template's.
   - Without a template: should the content still go into light DOM, as the file says, or into the existing shadow root? I suggest light DOM, with a warning.

5. **Where in the light DOM?** I suggest appending after the host's existing children (which may include the `<script type="precede">`), rather than replacing them. There are no slots in light mode, so any existing children just stay where they are, before the imported content.

6. **Drop `imp-h-options`?** With the file as the only source, I'd drop it. Bring it back only if a page needs to override a component's choice.

7. **Nested declarative shadow roots.** If a component's content contains other components with their own `<template shadowrootmode>`, cloning the content doesn't turn those into shadow roots. Today's `innerHTML` doesn't either. None of the current files has nested ones. Leave this for later, or handle it now with `setHTMLUnsafe`?

8. **Handing on to templ-maker.**
   - Copy the `shadowroot…` attributes onto the stored `<head>` template? I still suggest yes.
   - templ-maker already picks `'light'` when the seed has no shadow root, so light mode needs no change there.
   - templ-maker still needs its companion change: `append()` must pass the seed's options to `attachShadow` instead of `{ mode: 'open' }`.

9. **Version and README.** Bump to 0.1.0, since this is breaking. Rewrite the README's Usage section: a template means a shadow root, markers alone mean light DOM. The light DOM notes from my first response still apply: styles affect the whole page, `:host` and `<slot>` do nothing, and ids repeat if the component is used more than once.

10. **`ssring/imp-h`:** retire it, or keep it in step with this repo?

## Bruce's Response II

> 1. **Which template?** I suggest the first `template[shadowrootmode]` in the file, in document order, found by parsing the whole file with `DOMParser`. 

Let's go with this, and keep it simple, no other checks.

> 2. **What about the markers inside the template?** 

I agree, ignore.

> For `shadowrootmode="closed"`, I still suggest a warning and `open`, because imp-h and templ-maker both reach the root through `element.shadowRoot`.

The only "reaching in" I see into the shadowroot in imp-h.js is   element.shadowRoot?.appendChild(clone);.  How is it possible to construct a web component with closed shadow if this isn't allowed (other than declarative)?  My preference would be to support closedShadow within imp-h at least and warn further up the chain in templ-maker if that is incompatible with closed.  However, reading your earlier concern, you seem quite confident this is problematic.  So I guess go with your recommendation.

> 4. **What if the host already has a shadow root** (from SSR, or attached by a custom element's constructor)?
   >- With a template in the file: append into the existing root as today, and warn if its options don't match the template's.

Sounds good.

   >- Without a template: should the content still go into light DOM, as the file says, or into the existing shadow root? I suggest light DOM, with a warning.

I agree, into the light DOM.  I prefer without a warning (but we can add if the needs arise, I'm just not seeing it).

> 5. **Where in the light DOM?** I suggest appending after the host's existing children

I agree

> 6. **Drop `imp-h-options`?** With the file as the only source, I'd drop it.

Agreed.

7. **Nested declarative shadow roots.**

Leave this for later.

> 8. **Handing on to templ-maker.**

Your recommendations seem fine.

> 9. **Version and README.** Bump to 0.1.0

Sounds fine

>  10. **`ssring/imp-h`:** retire it, or keep it in step with this repo?

They are just two copies from the same repo.  I may change the ssring one to a symbolic link.  Leave it alone for now.

## Claude's Response III

**Status:** still proposal only. Nothing in the repo has been changed.

### `closed`: you're right about imp-h

I overstated the problem. `attachShadow` returns the root even when it's closed, so imp-h can keep that reference and never read `element.shadowRoot`:

```js
const root = element.shadowRoot ?? element.attachShadow(opts);
root.appendChild(clone);
```

So imp-h can support `closed`. The trouble is all in templ-maker:

- `onAssigned` reads `parent.shadowRoot`, gets `null`, and decides the source is `'light'`. The definition would then put the content in light DOM, without any error.
- It sets `parent.clone = parent.shadowRoot || parent`, so the seed's `clone` would be the host, not its root.

Both are fixable through the handoff, without templ-maker reaching into anything:

- imp-h copies `shadowrootmode="closed"` (and the other attributes) onto the stored `<head>` template. templ-maker can read the source and options from there rather than from `parent.shadowRoot`.
- imp-h also hands the root itself to the `precede` script, next to the template: `Symbol.for('imp-h:shadowRoot')`. A closed root is meant to be private to whoever created it. Handing it to the script that defines the element keeps it within the component, not public.

That matches what you suggested: support `closed` in imp-h, and let templ-maker warn (or adapt) if it can't handle it. I'll put this in the templ-maker companion chat.

There's one case imp-h can't detect: a host that already has a **closed declarative** root from SSR. `element.shadowRoot` is `null`, so imp-h calls `attachShadow`. With the same mode, the browser empties the declarative root and returns it, so the fetched content replaces the server's copy. With a different mode, it throws, and imp-h logs the error as it does for any failure. Both seem acceptable. I'd mention the first in the README.

### Agreed spec

1. Fetch the file and parse it with `DOMParser`. Take the first `template[shadowrootmode]`, with no other checks.
2. **Template found:** its content goes into the shadow root. Markers inside it are ignored.
   - The options come from `shadowrootmode` (`open` or `closed`), `shadowrootdelegatesfocus`, `shadowrootclonable` and `shadowrootserializable`.
   - If the host already has a shadow root (that imp-h can see), append into it, and warn if its options differ from the template's.
3. **No template:** the content between `<?start>` and `<?end>` is appended to the host's light DOM, after its existing children, with no warning. This is the breaking change.
4. `imp-h-options` is dropped.
5. The stored `<head>` template gets the template's `shadowroot…` attributes. The `precede` script also gets the shadow root via `Symbol.for('imp-h:shadowRoot')`.
6. Nested declarative shadow roots: later.
7. Version 0.1.0. The README Usage section is rewritten, with the light DOM notes and the closed-SSR note.
8. Migration:
   - Update imp-h's own `root.html` demo and its tests.
   - Remove the markers from the six component templates (optional, since they're ignored).
   - Add `shadowrootdelegatesfocus` to tree-mui's `text-field/root.html`.
   - Leave `ssring/imp-h` alone.
9. templ-maker companion changes:
   - Read the source and options from the handed-on template.
   - Use the handed-on root for `closed`.
   - Pass the options to `attachShadow` in `append()`.

### Next step

If the spec looks right, I can make the imp-h changes, the tests and the README in this repo, and then update the templ-maker companion chat.

## Bruce's Response III

Thanks for clearing up the confusion with closed mode.

Specs look right.  Please proceed.




## Claude's Response IV: implemented

**Status:** built and tested, not committed.

**imp-h (this repo):**

- `imp-h.js` follows the agreed spec.
- `README.md`: Usage is rewritten, with a note on the breaking change, and the handoff section now mentions `imp-h:shadowRoot`.
- `package.json`: version 0.1.0.
- `demo/dev.html` now shows both modes: `root.html` goes into light DOM, and a new `demo/shadow.html` goes into a shadow root with `delegatesFocus`, plus a button that calls `focus()`.
- Tests: `playwright.config.ts` and `tests/` are new. 8 tests pass in Chromium, Firefox and WebKit (24 runs). They cover:
  - `delegatesFocus`, with `host.focus()`;
  - `clonable` and `serializable`;
  - `closed`, with the root handed to the `precede` script;
  - light DOM after the existing children;
  - the first template winning over markers and later templates;
  - the attributes on the stored template;
  - the warning on an existing root;
  - the error when there's no template and no markers.

**One correction to what I said earlier:** markers don't always become comments. Current Chromium parses `<?start>` as a real `ProcessingInstruction` node, while Firefox and WebKit still make it a comment. Either way it's inert, so ignoring the markers inside a template still works. The README and the test allow for both.

**Elsewhere:**

- **tree-mui:** I added `shadowrootdelegatesfocus` to the `<template>` in `text-field/root.html`. It has no effect through imp-h until tree-mui installs 0.1.0.
- **templ-maker:** I added an "Update from the imp-h chat" section to its companion chat. Light DOM needs no change there. Closed needs a small change in `onAssigned`. There's one new question: `host.clone` would expose a closed root.
- **Not done:** removing the markers from the six components' templates (optional), and `ssring/imp-h`, as you asked.
