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


