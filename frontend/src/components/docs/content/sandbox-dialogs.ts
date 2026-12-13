/**
 * Secure in-iframe interactive dialog runtime and lightweight JS preprocessor
 * for `alert()`, `confirm()`, and `prompt()` inside strictly sandboxed iframes
 * (`sandbox="allow-scripts allow-modals"`, NEVER `allow-same-origin`).
 */

export interface DialogTransformResult {
  code: string;
  hasAsyncDialogs: boolean;
  transformedCount: number;
}

interface TextEdit {
  start: number;
  end: number;
  replacement: string;
}

interface FunctionScope {
  kind: 'block' | 'expr';
  braceDepth: number;
  asyncInsertPos: number;
  alreadyAsync: boolean;
  needsAsync: boolean;
}

function isIdentChar(ch: string): boolean {
  return /[A-Za-z0-9_$]/.test(ch);
}

function skipWhitespace(code: string, pos: number): number {
  let i = pos;
  while (i < code.length && /\s/.test(code[i])) i++;
  return i;
}

function skipWhitespaceBackward(code: string, pos: number): number {
  let i = pos;
  while (i >= 0 && /\s/.test(code[i])) i--;
  return i;
}

function readPrevWord(code: string, pos: number): { word: string; start: number } | null {
  const end = skipWhitespaceBackward(code, pos);
  if (end < 0 || !isIdentChar(code[end])) return null;
  let start = end;
  while (start > 0 && isIdentChar(code[start - 1])) start--;
  return { word: code.slice(start, end + 1), start };
}

function findMatchingParen(code: string, openPos: number): number {
  let depth = 0;
  let i = openPos;
  const len = code.length;

  while (i < len) {
    const ch = code[i];
    if (ch === '/' && code[i + 1] === '/') {
      const nl = code.indexOf('\n', i);
      i = nl === -1 ? len : nl + 1;
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      i++;
      while (i < len) {
        if (code[i] === '\\') {
          i += 2;
          continue;
        }
        if (code[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

function findArrowFunctionStart(
  code: string,
  arrowPos: number
): { insertPos: number; alreadyAsync: boolean } | null {
  const before = skipWhitespaceBackward(code, arrowPos - 1);
  if (before < 0) return null;

  let paramStart = -1;
  if (code[before] === ')') {
    let depth = 0;
    let i = before;
    while (i >= 0) {
      if (code[i] === ')') depth++;
      else if (code[i] === '(') {
        depth--;
        if (depth === 0) {
          paramStart = i;
          break;
        }
      }
      i--;
    }
  } else if (isIdentChar(code[before])) {
    let i = before;
    while (i > 0 && isIdentChar(code[i - 1])) i--;
    paramStart = i;
  }

  if (paramStart < 0) return null;

  const prev = readPrevWord(code, paramStart - 1);
  if (prev && prev.word === 'async') {
    return { insertPos: prev.start, alreadyAsync: true };
  }
  return { insertPos: paramStart, alreadyAsync: false };
}

/**
 * Rewrites standalone `alert(...)`, `confirm(...)`, `prompt(...)` (and `window.*` forms)
 * into awaited calls to `window.__techaAlert(...)`, `window.__techaConfirm(...)`, and
 * `window.__techaPrompt(...)`, while marking any enclosing user function/arrow scopes `async`.
 *
 * Skips comments, string literals, property accesses on non-window objects (e.g. `obj.prompt()`),
 * and function declarations (`function prompt() {}`).
 */
export function transformInteractiveDialogs(code: string): DialogTransformResult {
  if (!code || !/\b(?:alert|confirm|prompt)\s*\(/.test(code)) {
    return { code, hasAsyncDialogs: false, transformedCount: 0 };
  }

  const len = code.length;
  const edits: TextEdit[] = [];
  const scopes: FunctionScope[] = [];
  let braceDepth = 0;
  let transformedCount = 0;

  let pendingFunctionScope: { asyncInsertPos: number; alreadyAsync: boolean } | null = null;

  let i = 0;
  while (i < len) {
    const ch = code[i];

    // Skip single-line comments
    if (ch === '/' && code[i + 1] === '/') {
      const nl = code.indexOf('\n', i);
      i = nl === -1 ? len : nl + 1;
      continue;
    }

    // Skip multi-line comments
    if (ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }

    // Skip string literals ('...', "...", `...`)
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      i++;
      while (i < len) {
        if (code[i] === '\\') {
          i += 2;
          continue;
        }
        if (code[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    // Track arrow functions `=>`
    if (ch === '=' && code[i + 1] === '>') {
      const arrowInfo = findArrowFunctionStart(code, i);
      if (arrowInfo) {
        const afterArrow = skipWhitespace(code, i + 2);
        if (code[afterArrow] === '{') {
          pendingFunctionScope = {
            asyncInsertPos: arrowInfo.insertPos,
            alreadyAsync: arrowInfo.alreadyAsync,
          };
        } else {
          // Expression-bodied arrow function: active until top-level semicolon, newline, comma, or closing bracket
          scopes.push({
            kind: 'expr',
            braceDepth,
            asyncInsertPos: arrowInfo.insertPos,
            alreadyAsync: arrowInfo.alreadyAsync,
            needsAsync: false,
          });
        }
      }
      i += 2;
      continue;
    }

    // Track braces for block-scoped functions
    if (ch === '{') {
      braceDepth++;
      if (pendingFunctionScope) {
        scopes.push({
          kind: 'block',
          braceDepth,
          asyncInsertPos: pendingFunctionScope.asyncInsertPos,
          alreadyAsync: pendingFunctionScope.alreadyAsync,
          needsAsync: false,
        });
        pendingFunctionScope = null;
      }
      i++;
      continue;
    }

    if (ch === '}') {
      while (scopes.length > 0 && scopes[scopes.length - 1].kind === 'expr' && scopes[scopes.length - 1].braceDepth >= braceDepth) {
        const popped = scopes.pop()!;
        if (popped.needsAsync && !popped.alreadyAsync) {
          edits.push({ start: popped.asyncInsertPos, end: popped.asyncInsertPos, replacement: 'async ' });
        }
      }
      if (scopes.length > 0 && scopes[scopes.length - 1].kind === 'block' && scopes[scopes.length - 1].braceDepth === braceDepth) {
        const popped = scopes.pop()!;
        if (popped.needsAsync && !popped.alreadyAsync) {
          edits.push({ start: popped.asyncInsertPos, end: popped.asyncInsertPos, replacement: 'async ' });
        }
      }
      braceDepth = Math.max(0, braceDepth - 1);
      i++;
      continue;
    }

    if (ch === ';' || ch === '\n') {
      while (scopes.length > 0 && scopes[scopes.length - 1].kind === 'expr' && scopes[scopes.length - 1].braceDepth === braceDepth) {
        const popped = scopes.pop()!;
        if (popped.needsAsync && !popped.alreadyAsync) {
          edits.push({ start: popped.asyncInsertPos, end: popped.asyncInsertPos, replacement: 'async ' });
        }
      }
    }

    // Detect identifiers: `function` keyword or `alert`/`confirm`/`prompt`/`window.*`
    if (isIdentChar(ch)) {
      const wordStart = i;
      while (i < len && isIdentChar(code[i])) i++;
      const word = code.slice(wordStart, i);

      // Track `function ...(...) {`
      if (word === 'function') {
        const prev = readPrevWord(code, wordStart - 1);
        const alreadyAsync = prev?.word === 'async';
        const afterFn = skipWhitespace(code, i);
        // Handle generator `function*` safely by skipping async marking
        if (code[afterFn] !== '*') {
          let cursor = afterFn;
          if (cursor < len && isIdentChar(code[cursor])) {
            while (cursor < len && isIdentChar(code[cursor])) cursor++;
            cursor = skipWhitespace(code, cursor);
          }
          if (code[cursor] === '(') {
            const closeParen = findMatchingParen(code, cursor);
            if (closeParen !== -1) {
              const afterParen = skipWhitespace(code, closeParen + 1);
              if (code[afterParen] === '{') {
                pendingFunctionScope = {
                  asyncInsertPos: alreadyAsync ? prev!.start : wordStart,
                  alreadyAsync,
                };
              }
            }
          }
        }
        continue;
      }

      // Detect `window.alert(`, `window.confirm(`, `window.prompt(` or standalone `alert(`, `confirm(`, `prompt(`
      let targetDialog: 'alert' | 'confirm' | 'prompt' | null = null;
      let callStart = wordStart;
      let openParenPos = -1;

      if (word === 'window' || word === 'globalThis' || word === 'self') {
        const prevCharIdx = skipWhitespaceBackward(code, wordStart - 1);
        const isPropAccess = prevCharIdx >= 0 && code[prevCharIdx] === '.';
        if (!isPropAccess) {
          const afterWin = skipWhitespace(code, i);
          if (code[afterWin] === '.') {
            const propStart = skipWhitespace(code, afterWin + 1);
            let propEnd = propStart;
            while (propEnd < len && isIdentChar(code[propEnd])) propEnd++;
            const propName = code.slice(propStart, propEnd);
            if (propName === 'alert' || propName === 'confirm' || propName === 'prompt') {
              const maybeParen = skipWhitespace(code, propEnd);
              if (code[maybeParen] === '(') {
                targetDialog = propName;
                callStart = wordStart;
                openParenPos = maybeParen;
                i = propEnd;
              }
            }
          }
        }
      } else if (word === 'alert' || word === 'confirm' || word === 'prompt') {
        const prevCharIdx = skipWhitespaceBackward(code, wordStart - 1);
        const isPropAccess = prevCharIdx >= 0 && code[prevCharIdx] === '.';
        const prevWordInfo = readPrevWord(code, wordStart - 1);
        const isDeclaration =
          prevWordInfo?.word === 'function' ||
          prevWordInfo?.word === 'const' ||
          prevWordInfo?.word === 'let' ||
          prevWordInfo?.word === 'var';

        if (!isPropAccess && !isDeclaration) {
          const maybeParen = skipWhitespace(code, i);
          if (code[maybeParen] === '(') {
            const candidateClose = findMatchingParen(code, maybeParen);
            const afterCandidate =
              candidateClose !== -1 ? skipWhitespace(code, candidateClose + 1) : -1;
            const isMethodShorthand = afterCandidate !== -1 && code[afterCandidate] === '{';
            if (!isMethodShorthand) {
              targetDialog = word;
              callStart = wordStart;
              openParenPos = maybeParen;
            }
          }
        }
      }

      if (targetDialog && openParenPos !== -1) {
        const closeParen = findMatchingParen(code, openParenPos);
        if (closeParen !== -1) {
          const prevWordInfo = readPrevWord(code, callStart - 1);
          const alreadyAwaited = prevWordInfo?.word === 'await';
          const helperName =
            targetDialog === 'alert'
              ? 'window.__techaAlert'
              : targetDialog === 'confirm'
                ? 'window.__techaConfirm'
                : 'window.__techaPrompt';

          const rawArgs = code.slice(openParenPos + 1, closeParen);
          // Recursively transform nested dialog calls inside arguments (e.g. alert(prompt("name?")))
          const nestedArgs = transformInteractiveDialogs(rawArgs);
          const replacement = alreadyAwaited
            ? `${helperName}(${nestedArgs.code})`
            : `(await ${helperName}(${nestedArgs.code}))`;

          edits.push({
            start: callStart,
            end: closeParen + 1,
            replacement,
          });
          transformedCount += 1 + nestedArgs.transformedCount;

          // Mark innermost enclosing function scope (if any) as async
          if (scopes.length > 0) {
            scopes[scopes.length - 1].needsAsync = true;
          }

          i = closeParen + 1;
          continue;
        }
      }

      continue;
    }

    i++;
  }

  // Flush any remaining expression-bodied arrow scopes at EOF
  while (scopes.length > 0) {
    const popped = scopes.pop()!;
    if (popped.needsAsync && !popped.alreadyAsync) {
      edits.push({ start: popped.asyncInsertPos, end: popped.asyncInsertPos, replacement: 'async ' });
    }
  }

  if (edits.length === 0) {
    return { code, hasAsyncDialogs: false, transformedCount: 0 };
  }

  // Apply edits from end to start so offsets stay exact
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  let output = code;
  for (const edit of edits) {
    output = output.slice(0, edit.start) + edit.replacement + output.slice(edit.end);
  }

  return {
    code: output,
    hasAsyncDialogs: true,
    transformedCount,
  };
}

/**
 * Generates an ES5-compatible IIFE injected inside isolated sandbox iframes.
 * Provides interactive, accessible, RTL Persian modal dialogs for `alert()`,
 * `confirm()`, and `prompt()`, queues sequential dialogs cleanly, logs every
 * dialog event and user response to the sandbox console, and uses safe DOM text nodes
 * (never innerHTML) to prevent XSS.
 */
export function buildInteractiveDialogRuntimeScript(consoleLogExpr: string): string {
  return `
    (function() {
      var logConsole = ${consoleLogExpr};
      var queue = Promise.resolve();

      function toDisplayText(val) {
        if (val === undefined) return '';
        if (val === null) return 'null';
        if (typeof val === 'string') return val;
        try { return String(val); } catch (_) { return ''; }
      }

      function ensureDialogStyles() {
        if (document.getElementById('__techa-dialog-styles')) return;
        var style = document.createElement('style');
        style.id = '__techa-dialog-styles';
        style.textContent =
          '#__techa-dialog-backdrop{position:fixed;inset:0;z-index:2147483647;background:rgba(2,6,23,0.62);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Tahoma,sans-serif;direction:rtl;}' +
          '.__techa-dialog-card{width:100%;max-width:360px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:14px;box-shadow:0 24px 48px -12px rgba(2,6,23,0.65);overflow:hidden;}' +
          '.__techa-dialog-head{display:flex;align-items:center;justify-content:space-between;padding:11px 15px;background:#111c2d;border-bottom:1px solid #1e293b;font-size:12px;font-weight:700;color:#7ae36a;}' +
          '.__techa-dialog-body{padding:15px;font-size:13.5px;line-height:1.7;color:#e2e8f0;white-space:pre-wrap;word-break:break-word;}' +
          '.__techa-dialog-input{display:block;width:100%;margin-top:12px;padding:9px 11px;border-radius:9px;border:1px solid #334155;background:#090f18;color:#f8fafc;font-size:13px;outline:none;font-family:inherit;}' +
          '.__techa-dialog-input:focus{border-color:#38bdf8;box-shadow:0 0 0 2px rgba(56,189,248,0.22);}' +
          '.__techa-dialog-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:11px 15px;border-top:1px solid #1e293b;background:#0b1220;}' +
          '.__techa-dialog-btn{cursor:pointer;border:0;border-radius:8px;padding:7px 14px;font-size:12.5px;font-weight:700;font-family:inherit;transition:opacity 120ms ease;}' +
          '.__techa-dialog-btn:hover{opacity:0.92;}' +
          '.__techa-dialog-btn-primary{background:#7ae36a;color:#042a1b;}' +
          '.__techa-dialog-btn-secondary{background:#1e293b;color:#cbd5e1;border:1px solid #334155;}';
        (document.head || document.documentElement).appendChild(style);
      }

      function enqueueDialog(config) {
        var next = queue.then(function() {
          return new Promise(function(resolve) {
            ensureDialogStyles();

            var existing = document.getElementById('__techa-dialog-backdrop');
            if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

            var backdrop = document.createElement('div');
            backdrop.id = '__techa-dialog-backdrop';
            backdrop.setAttribute('role', 'dialog');
            backdrop.setAttribute('aria-modal', 'true');

            var card = document.createElement('div');
            card.className = '__techa-dialog-card';

            var head = document.createElement('div');
            head.className = '__techa-dialog-head';
            head.textContent = config.title;

            var body = document.createElement('div');
            body.className = '__techa-dialog-body';
            var msgEl = document.createElement('div');
            msgEl.textContent = config.message;
            body.appendChild(msgEl);

            var inputEl = null;
            if (config.kind === 'prompt') {
              inputEl = document.createElement('input');
              inputEl.type = 'text';
              inputEl.className = '__techa-dialog-input';
              inputEl.value = config.defaultValue || '';
              inputEl.setAttribute('autocomplete', 'off');
              body.appendChild(inputEl);
            }

            var actions = document.createElement('div');
            actions.className = '__techa-dialog-actions';

            var settled = false;
            function finish(result) {
              if (settled) return;
              settled = true;
              window.removeEventListener('keydown', onKeyDown, true);
              if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
              resolve(result);
            }

            function onKeyDown(e) {
              if (e.key === 'Escape') {
                e.preventDefault();
                finish(config.kind === 'confirm' ? false : config.kind === 'prompt' ? null : undefined);
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (config.kind === 'prompt' && inputEl) {
                  finish(inputEl.value);
                } else if (config.kind === 'confirm') {
                  finish(true);
                } else {
                  finish(undefined);
                }
              }
            }

            if (config.kind === 'confirm' || config.kind === 'prompt') {
              var cancelBtn = document.createElement('button');
              cancelBtn.type = 'button';
              cancelBtn.className = '__techa-dialog-btn __techa-dialog-btn-secondary';
              cancelBtn.textContent = 'انصراف';
              cancelBtn.onclick = function() {
                finish(config.kind === 'confirm' ? false : null);
              };
              actions.appendChild(cancelBtn);
            }

            var okBtn = document.createElement('button');
            okBtn.type = 'button';
            okBtn.className = '__techa-dialog-btn __techa-dialog-btn-primary';
            okBtn.textContent = config.kind === 'alert' ? 'باشه' : 'تایید';
            okBtn.onclick = function() {
              if (config.kind === 'prompt' && inputEl) {
                finish(inputEl.value);
              } else if (config.kind === 'confirm') {
                finish(true);
              } else {
                finish(undefined);
              }
            };
            actions.appendChild(okBtn);

            card.appendChild(head);
            card.appendChild(body);
            card.appendChild(actions);
            backdrop.appendChild(card);
            (document.body || document.documentElement).appendChild(backdrop);

            window.addEventListener('keydown', onKeyDown, true);
            setTimeout(function() {
              try {
                if (inputEl) {
                  inputEl.focus();
                  inputEl.select();
                } else {
                  okBtn.focus();
                }
              } catch (_) {}
            }, 0);
          });
        });
        queue = next.then(function() {}, function() {});
        return next;
      }

      window.__techaAlert = function(message) {
        var text = toDisplayText(message);
        logConsole('[alert] ' + text);
        return enqueueDialog({ kind: 'alert', title: 'پیام (alert)', message: text });
      };

      window.__techaConfirm = function(message) {
        var text = toDisplayText(message);
        return enqueueDialog({ kind: 'confirm', title: 'تاییدیه (confirm)', message: text }).then(function(result) {
          var boolVal = Boolean(result);
          logConsole('[confirm] ' + text + ' => ' + String(boolVal));
          return boolVal;
        });
      };

      window.__techaPrompt = function(message, defaultValue) {
        var text = toDisplayText(message);
        var initial = defaultValue === undefined || defaultValue === null ? '' : toDisplayText(defaultValue);
        return enqueueDialog({ kind: 'prompt', title: 'ورودی کاربر (prompt)', message: text, defaultValue: initial }).then(function(result) {
          var displayResult = result === null ? 'null' : JSON.stringify(result);
          logConsole('[prompt] ' + text + ' => ' + displayResult);
          return result;
        });
      };

      // Override native alert so direct un-transformed calls (e.g. inline HTML onclick) show our interactive modal + log to console
      window.alert = function(message) {
        window.__techaAlert(message);
      };

      var nativeConfirm = typeof window.confirm === 'function' ? window.confirm.bind(window) : null;
      window.confirm = function(message) {
        var text = toDisplayText(message);
        var res = false;
        try {
          res = nativeConfirm ? Boolean(nativeConfirm(text)) : false;
        } catch (_) {
          res = false;
        }
        logConsole('[confirm] ' + text + ' => ' + String(res));
        return res;
      };

      var nativePrompt = typeof window.prompt === 'function' ? window.prompt.bind(window) : null;
      window.prompt = function(message, defaultValue) {
        var text = toDisplayText(message);
        var res = null;
        try {
          res = nativePrompt ? nativePrompt(text, defaultValue) : null;
        } catch (_) {
          res = null;
        }
        logConsole('[prompt] ' + text + ' => ' + (res === null ? 'null' : JSON.stringify(res)));
        return res;
      };
    })();
  `;
}
