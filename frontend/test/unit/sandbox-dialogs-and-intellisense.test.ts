import { describe, expect, it } from 'vitest';
import { CompletionContext } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import {
  buildInteractiveDialogRuntimeScript,
  transformInteractiveDialogs,
} from '../../src/components/docs/content/sandbox-dialogs';
import { buildIsolatedSandboxDocument } from '../../src/components/docs/content/sandbox-compiler';
import { buildIsolatedExerciseSrcDoc } from '../../src/lib/exercises-client';
import {
  cssExtraCompletionSource,
  htmlExtraCompletionSource,
  jsCompletionSource,
  tailwindCompletionSource,
} from '../../src/components/docs/content/codemirror-intellisense';

function makeCompletionContext(doc: string, pos?: number, explicit = true): CompletionContext {
  const state = EditorState.create({ doc });
  return new CompletionContext(state, pos ?? doc.length, explicit);
}

describe('Sandbox interactive dialogs preprocessor & runtime', () => {
  it('rewrites top-level alert, confirm, and prompt calls to awaited techa dialog helpers', () => {
    const input = [
      'const name = prompt("نام خود را وارد کنید", "تکا");',
      'const ok = confirm("ادامه می‌دهید؟");',
      'alert("سلام " + name + " - " + ok);',
    ].join('\n');

    const result = transformInteractiveDialogs(input);
    expect(result.hasAsyncDialogs).toBe(true);
    expect(result.transformedCount).toBe(3);
    expect(result.code).toContain('(await window.__techaPrompt("نام خود را وارد کنید", "تکا"))');
    expect(result.code).toContain('(await window.__techaConfirm("ادامه می‌دهید؟"))');
    expect(result.code).toContain('(await window.__techaAlert("سلام " + name + " - " + ok))');
  });

  it('handles window.prompt, globalThis.alert, and nested calls', () => {
    const input = 'window.alert(globalThis.prompt("عدد؟"));';
    const result = transformInteractiveDialogs(input);
    expect(result.hasAsyncDialogs).toBe(true);
    expect(result.transformedCount).toBe(2);
    expect(result.code).toContain('await window.__techaAlert');
    expect(result.code).toContain('await window.__techaPrompt');
  });

  it('marks enclosing named and arrow functions as async when they invoke dialogs', () => {
    const input = [
      'function greet() {',
      '  const n = prompt("نام؟");',
      '  alert(n);',
      '}',
      'const ask = () => {',
      '  return confirm("مطمئنید؟");',
      '};',
    ].join('\n');

    const result = transformInteractiveDialogs(input);
    expect(result.hasAsyncDialogs).toBe(true);
    expect(result.transformedCount).toBe(3);
    expect(result.code).toContain('async function greet()');
    expect(result.code).toContain('const ask = async () =>');
  });

  it('ignores strings, comments, member methods, and function declarations named prompt/alert', () => {
    const input = [
      '// alert("in line comment")',
      '/* confirm("in block comment") */',
      'const text = "prompt(\'inside string\')";',
      'const obj = { prompt() { return 1; } };',
      'obj.prompt();',
      'function alert(x) { return x; }',
    ].join('\n');

    const result = transformInteractiveDialogs(input);
    expect(result.hasAsyncDialogs).toBe(false);
    expect(result.transformedCount).toBe(0);
    expect(result.code).toBe(input);
  });

  it('avoids inserting duplicate await when call is already awaited', () => {
    const input = 'async function run() { await alert("Hi"); }';
    const result = transformInteractiveDialogs(input);
    expect(result.transformedCount).toBe(1);
    expect(result.code).not.toContain('await (await');
    expect(result.code).not.toContain('await await');
  });

  it('builds a safe RTL Persian in-iframe dialog runtime without innerHTML', () => {
    const script = buildInteractiveDialogRuntimeScript('function(msg) { console.log(msg); }');
    expect(script).toContain('__techaAlert');
    expect(script).toContain('__techaConfirm');
    expect(script).toContain('__techaPrompt');
    expect(script).not.toContain('innerHTML');
  });

  it('injects interactive dialog runtime into lesson sandbox documents', () => {
    const built = buildIsolatedSandboxDocument({
      instanceId: 'test-instance',
      environment: 'html-css-js',
      files: [
        { path: 'index.html', language: 'html', content: '<div id="app"></div>', entryPoint: true },
        { path: 'script.js', language: 'js', content: 'const v = prompt("نام؟"); alert(v);', entryPoint: false },
      ],
    });

    expect(built.ok).toBe(true);
    expect(built.html).toContain('__techaPrompt');
    expect(built.html).toContain('__techaAlert');
    expect(built.html).toContain('async function');
  });

  it('keeps Admin Exercise Review srcDoc free of interactive dialogs by default and enables them for students when opted in', () => {
    const adminHtml = buildIsolatedExerciseSrcDoc(
      { html: '<p>Test</p>', css: '', js: 'alert("hi");' },
      'admin-chan'
    );
    expect(adminHtml).not.toContain('__techaAlert');

    const studentHtml = buildIsolatedExerciseSrcDoc(
      { html: '<p>Test</p>', css: '', js: 'alert("hi");' },
      'student-chan',
      { enableInteractiveDialogs: true }
    );
    expect(studentHtml).toContain('__techaAlert');
    expect(studentHtml).toContain('async function');
  });
});

describe('CodeMirror 6 IntelliSense completion sources', () => {
  it('provides Tailwind utility and variant completions inside HTML class and JSX className attributes', () => {
    const htmlCtx = makeCompletionContext('<div class="flex hover:bg-">', '<div class="flex hover:bg-'.length);
    const htmlRes = tailwindCompletionSource(htmlCtx);
    expect(htmlRes).not.toBeNull();
    expect(htmlRes?.options.some((opt) => opt.label.startsWith('hover:bg-'))).toBe(true);

    const jsxCtx = makeCompletionContext('<button className="px-">', '<button className="px-'.length);
    const jsxRes = tailwindCompletionSource(jsxCtx);
    expect(jsxRes).not.toBeNull();
    expect(jsxRes?.options.some((opt) => opt.label === 'px-4')).toBe(true);
  });

  it('provides JavaScript DOM, console, and snippet completions', () => {
    const docCtx = makeCompletionContext('document.qu');
    const docRes = jsCompletionSource(docCtx);
    expect(docRes).not.toBeNull();
    expect(docRes?.options.some((opt) => opt.label === 'querySelector')).toBe(true);

    const consoleCtx = makeCompletionContext('console.l');
    const consoleRes = jsCompletionSource(consoleCtx);
    expect(consoleRes).not.toBeNull();
    expect(consoleRes?.options.some((opt) => opt.label === 'log')).toBe(true);

    const clgCtx = makeCompletionContext('clg');
    const clgRes = jsCompletionSource(clgCtx);
    expect(clgRes).not.toBeNull();
    expect(clgRes?.options.some((opt) => opt.label === 'clg')).toBe(true);
  });

  it('provides HTML5 boilerplate & CSS property value completions', () => {
    const htmlBoilerplateRes = htmlExtraCompletionSource(makeCompletionContext('!'));
    expect(htmlBoilerplateRes).not.toBeNull();
    expect(htmlBoilerplateRes?.options.some((opt) => opt.label === '!')).toBe(true);

    const cssRes = cssExtraCompletionSource(makeCompletionContext('display: fl'));
    expect(cssRes).not.toBeNull();
    expect(cssRes?.options.some((opt) => opt.label === 'flex')).toBe(true);
  });
});
