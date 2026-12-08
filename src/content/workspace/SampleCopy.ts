const COPY_BTN_CLASS = 'cses-enh-copy-btn';

export interface SampleTest {
  input: string;
  output: string;
}

export function extractAllSampleTests(): SampleTest[] {
  const md = document.querySelector('.content .md');
  const exampleHeading = md?.querySelector('#example');
  if (!exampleHeading) return [];

  const pres: string[] = [];
  let el: Element | null = exampleHeading.nextElementSibling;
  while (el && el.tagName !== 'H1') {
    if (el.tagName === 'PRE') {
      pres.push(el.textContent ?? '');
    }
    el = el.nextElementSibling;
  }

  const tests: SampleTest[] = [];
  for (let i = 0; i < pres.length; i += 2) {
    tests.push({
      input: pres[i] ?? '',
      output: pres[i + 1] ?? '',
    });
  }
  return tests;
}

export function extractFirstSampleTest(): SampleTest {
  return extractAllSampleTests()[0] ?? { input: '', output: '' };
}

export function injectSampleCopyButtons(): () => void {
  const md = document.querySelector('.content .md');
  if (!md) return () => {};

  const exampleHeading = md.querySelector('#example');
  if (!exampleHeading) return () => {};

  const injected: HTMLButtonElement[] = [];
  let el: Element | null = exampleHeading.nextElementSibling;

  while (el) {
    if (el.tagName === 'H1') break;
    if (el.tagName === 'PRE') {
      const pre = el as HTMLPreElement;
      if (!pre.previousElementSibling?.classList.contains(COPY_BTN_CLASS)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = COPY_BTN_CLASS;
        btn.textContent = 'Copy';
        btn.style.cssText =
          'float:right;margin:2px 0 4px 8px;padding:2px 8px;font-size:11px;border-radius:4px;border:1px solid var(--cses-border-subtle, #30363d);background:var(--cses-bg-muted, #21262d);color:var(--cses-text-primary, #e6edf3);cursor:pointer;';
        btn.addEventListener('click', async () => {
          const text = pre.textContent ?? '';
          try {
            await navigator.clipboard.writeText(text);
            btn.textContent = 'Copied!';
            setTimeout(() => {
              btn.textContent = 'Copy';
            }, 1500);
          } catch {
            btn.textContent = 'Failed';
          }
        });
        pre.parentElement?.insertBefore(btn, pre);
        injected.push(btn);
      }
    }
    el = el.nextElementSibling;
  }

  return () => {
    for (const btn of injected) {
      btn.remove();
    }
  };
}
