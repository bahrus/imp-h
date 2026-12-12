# imp-h

For small, html based web components, the benefits of streaming and ShadowDOM support of [pipe-in](https://github.com/bahrus/pipe-in) is outweighed by all the dependencies / code needed.  But for declarative web components, the delay in just rendering the unhydrated html makes that delay not worth it.

So this is a bare bones version of be-importing.

## Usage

```html
<html>
    <head>
        <script type=importmap>
            {
                "imports": {
                    "my-package/": "/node_modules/my-package/"
                }
            }           
        </script>
    </head>
    <body>
        <my-html-based-web-component imp-h="my-package/root.html"></my-html-based-web-component>


        <script type=module>
            import './imp-h.js';
        </script>
    </body>
</html>
```

imp-h fetches `node_modules/my-package/root.html`. What it does with the file depends on whether the file contains a declarative shadow root template.

The imported file stays an ordinary HTML page, so it can be opened on its own, without JavaScript.

### With a `<template shadowrootmode>`: shadow DOM

If the file contains a `<template shadowrootmode>`, imp-h puts the content of the first one (in document order) into the element's shadow root:

```html
<html>
    <body>
        <my-html-based-web-component>
            <template shadowrootmode="open" shadowrootdelegatesfocus>
                <style>:host { display: block; }</style>
                <input>
            </template>
        </my-html-based-web-component>
    </body>
</html>
```

The shadow root is created with the options on that template, as the browser would for declarative shadow DOM:

| Attribute | `attachShadow` option |
|---|---|
| `shadowrootmode="open"` or `"closed"` | `mode` (any value other than `closed` means `open`) |
| `shadowrootdelegatesfocus` | `delegatesFocus: true` |
| `shadowrootclonable` | `clonable: true` |
| `shadowrootserializable` | `serializable: true` |

Notes:

- `<?start>` and `<?end>` markers inside the template are ignored. The parser makes them inert (comments, or processing instructions in browsers that support them).
- If the element already has a shadow root that imp-h can see (an open one, from server rendering or a custom element's constructor), imp-h appends into it. Shadow root options can't be changed after the root is created, so if the existing root's options differ from the template's, imp-h logs a warning and keeps the existing root.
- A closed shadow root from server rendering can't be seen, so imp-h calls `attachShadow`. If the mode matches, the browser empties the server-rendered root and reuses it, so the fetched content replaces the server's copy. If the mode differs, `attachShadow` throws, and imp-h logs the error.
- Declarative shadow root templates nested inside the content (other components' templates) are not turned into shadow roots.

### Without a template: light DOM

If the file has no `<template shadowrootmode>`, imp-h takes the content between the `<?start>` and `<?end>` markers and appends it to the element's light DOM, after any children the element already has:

```html
<html>
    <body>
        <?start>
        <div>my content</div>
        <?end>
    </body>
</html>
```

Light DOM has no encapsulation:

- A `<style>` in the content applies to the whole page, and `:host` rules match nothing.
- `<slot>` elements do nothing.
- Ids repeat if the element is used more than once on the page.

> [!NOTE]
> Before 0.1.0, content between the markers always went into a shadow root. To keep a shadow root, wrap the content in a `<template shadowrootmode="open">`.


## Custom element template handoff

When `imp-h` is used on a custom element (any tag with a dash in its name) that contains a `<script type="precede">` child, `imp-h` coordinates with custom element features such as [templ-maker](https://github.com/bahrus/templ-maker) to provide a template for the element's definition.

```html
<hello-world imp-h="my-package/hello-world.html">
    <script type="precede" data-extends="el-maker"></script>
</hello-world>
```

After importing the content, `imp-h`:

1. Builds a `<template>` from the imported HTML and stores it in `<head>`, with the id given in the element's `data-imp-h` attribute. If the content came from a `<template shadowrootmode>`, the stored template gets the same `shadowroot…` attributes, so consumers know how the shadow root was created.
2. Attaches the template to the script element via `Symbol.for('imp-h:template')`.
3. If the content went into a shadow root, also attaches that root via `Symbol.for('imp-h:shadowRoot')`. This is how a consumer reaches a closed shadow root, which `element.shadowRoot` doesn't expose.
4. Flips the script's `type` from `precede` to `cede`, triggering `mount-observer` or equivalent logic to proceed with custom element registration.

If the element has more than one instance with different shadow root options, the definition follows whichever instance seeds it.

This is the same coordination protocol used by [pipe-in](/pipe-in/README.md#custom-element-template-handoff), but `imp-h` uses a simpler import (no streaming, URL rewriting or deduplication of fetches).

## Testing

```
npm test
```

runs the Playwright tests in `tests/` in Chromium, Firefox and WebKit.
