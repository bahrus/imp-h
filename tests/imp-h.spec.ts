import { test, expect, Page, ConsoleMessage } from '@playwright/test';

/** Loads the test page and waits until imp-h has processed every element that should succeed. */
async function load(page: Page) {
    const messages: ConsoleMessage[] = [];
    page.on('console', msg => messages.push(msg));
    await page.goto('/tests/fixtures/page.html');
    await page.waitForFunction(() =>
        ['focus', 'clonable', 'closed', 'light', 'template-wins', 'existing-root']
            .every(id => (document.getElementById(id) as HTMLElement).dataset.impH)
    );
    await expect.poll(() => messages.some(m => m.type() === 'error')).toBe(true);
    return messages;
}

test('shadowrootdelegatesfocus: host.focus() focuses the first focusable element', async ({ page }) => {
    await load(page);
    const result = await page.evaluate(() => {
        const host = document.getElementById('focus')!;
        const root = host.shadowRoot!;
        host.focus();
        return {
            delegatesFocus: root.delegatesFocus,
            active: root.activeElement?.id,
            // Markers inside the template stay as inert nodes: comments,
            // or processing instructions where the parser supports them (Chromium)
            markersAreInert: Array.from(root.childNodes).some(n =>
                n.nodeType === Node.COMMENT_NODE || n.nodeType === Node.PROCESSING_INSTRUCTION_NODE),
        };
    });
    expect(result.delegatesFocus).toBe(true);
    expect(result.active).toBe('inner');
    expect(result.markersAreInert).toBe(true);
});

test('shadowrootclonable and shadowrootserializable', async ({ page }) => {
    await load(page);
    const result = await page.evaluate(() => {
        const host = document.getElementById('clonable')!;
        const root = host.shadowRoot as any;
        const copy = host.cloneNode(true) as HTMLElement;
        return {
            clonable: root.clonable,
            serializable: root.serializable,
            delegatesFocus: root.delegatesFocus,
            copyHasRoot: !!copy.shadowRoot?.getElementById('inner'),
        };
    });
    expect(result).toEqual({ clonable: true, serializable: true, delegatesFocus: false, copyHasRoot: true });
});

test('shadowrootmode="closed": root is handed to the precede script', async ({ page }) => {
    await load(page);
    const result = await page.evaluate(() => {
        const host = document.getElementById('closed')!;
        const script = host.querySelector('script') as any;
        const root = script[Symbol.for('imp-h:shadowRoot')] as ShadowRoot;
        const templ = script[Symbol.for('imp-h:template')] as HTMLTemplateElement;
        return {
            publicRoot: host.shadowRoot,
            mode: root.mode,
            inner: root.getElementById('inner')?.textContent,
            scriptType: script.type,
            templateMode: templ.getAttribute('shadowrootmode'),
        };
    });
    expect(result).toEqual({
        publicRoot: null, mode: 'closed', inner: 'closed', scriptType: 'cede', templateMode: 'closed',
    });
});

test('no template: content is appended to light DOM after existing children', async ({ page }) => {
    await load(page);
    const result = await page.evaluate(() => {
        const host = document.getElementById('light')!;
        const script = host.querySelector('script') as any;
        return {
            shadowRoot: host.shadowRoot,
            order: Array.from(host.children).map(el => el.id || el.localName),
            scriptType: script.type,
            hasTemplate: script[Symbol.for('imp-h:template')] instanceof HTMLTemplateElement,
            hasRoot: Symbol.for('imp-h:shadowRoot') in script,
        };
    });
    expect(result).toEqual({
        shadowRoot: null,
        order: ['existing', 'script', 'imported'],
        scriptType: 'cede',
        hasTemplate: true,
        hasRoot: false,
    });
});

test('the first template wins over markers and later templates', async ({ page }) => {
    await load(page);
    const result = await page.evaluate(() => {
        const host = document.getElementById('template-wins')!;
        const root = host.shadowRoot!;
        return {
            fromTemplate: !!root.getElementById('from-template'),
            fromSecond: !!root.getElementById('from-second'),
            delegatesFocus: root.delegatesFocus,
            lightChildren: host.children.length,
        };
    });
    expect(result).toEqual({ fromTemplate: true, fromSecond: false, delegatesFocus: false, lightChildren: 0 });
});

test('stored head template carries the shadowroot attributes', async ({ page }) => {
    await load(page);
    const attrs = await page.evaluate(() => {
        const host = document.getElementById('focus')!;
        const templ = document.getElementById(host.dataset.impH!) as HTMLTemplateElement;
        return templ.getAttributeNames().filter(n => n !== 'id').sort();
    });
    expect(attrs).toEqual(['shadowrootdelegatesfocus', 'shadowrootmode']);
});

test('existing shadow root is kept, with a warning when options differ', async ({ page }) => {
    const messages = await load(page);
    const result = await page.evaluate(() => {
        const root = document.getElementById('existing-root')!.shadowRoot!;
        return {
            delegatesFocus: root.delegatesFocus,
            ssr: !!root.getElementById('ssr'),
            imported: !!root.getElementById('inner'),
        };
    });
    expect(result).toEqual({ delegatesFocus: false, ssr: true, imported: true });
    const warnings = messages.filter(m => m.type() === 'warning').map(m => m.text());
    expect(warnings.some(w => w.includes('delegatesFocus'))).toBe(true);
});

test('no template and no markers: error logged, nothing imported', async ({ page }) => {
    const messages = await load(page);
    const result = await page.evaluate(() => {
        const host = document.getElementById('no-markers')!;
        return { shadowRoot: host.shadowRoot, children: host.childNodes.length, id: host.dataset.impH ?? null };
    });
    expect(result).toEqual({ shadowRoot: null, children: 0, id: null });
    expect(messages.some(m => m.type() === 'error' && m.text().includes('Error loading HTML'))).toBe(true);
});
