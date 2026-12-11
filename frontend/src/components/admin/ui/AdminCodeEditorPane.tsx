'use client';

import React, { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { sql } from '@codemirror/lang-sql';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView, keymap, placeholder as cmPlaceholder } from '@codemirror/view';

export interface AdminCodeEditorPaneProps {
  value: string;
  language?: string;
  fileName?: string;
  placeholder?: string;
  readOnly?: boolean;
  wordWrap?: boolean;
  fontSize?: number;
  onChange: (nextValue: string) => void;
  onFormat?: () => void;
}

function resolveLanguageExtension(language?: string, fileName?: string) {
  const normalizedLang = (language || '').trim().toLowerCase();
  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
  const key = normalizedLang || ext;

  if (key === 'html' || key === 'htm' || key === 'xml' || key === 'svg') {
    return html({ autoCloseTags: true, matchClosingTags: true });
  }
  if (key === 'css' || key === 'scss' || key === 'sass' || key === 'less') {
    return css();
  }
  if (key === 'sql' || key === 'postgres' || key === 'postgresql' || key === 'mysql') {
    return sql();
  }
  if (
    key === 'ts' ||
    key === 'tsx' ||
    key === 'typescript' ||
    ext === 'ts' ||
    ext === 'tsx'
  ) {
    return javascript({ jsx: true, typescript: true });
  }
  if (
    key === 'js' ||
    key === 'jsx' ||
    key === 'javascript' ||
    key === 'json' ||
    ext === 'js' ||
    ext === 'jsx' ||
    ext === 'json'
  ) {
    return javascript({ jsx: true, typescript: false });
  }

  // Fallback to lightweight JS syntax coloring for generic code snippets when applicable
  return null;
}

export default function AdminCodeEditorPane({
  value,
  language,
  fileName,
  placeholder,
  readOnly = false,
  wordWrap = false,
  fontSize = 13,
  onChange,
  onFormat,
}: AdminCodeEditorPaneProps) {
  const extensions = useMemo(() => {
    const langExt = resolveLanguageExtension(language, fileName);

    const techaEditorTheme = EditorView.theme({
      '&': {
        height: '100%',
        maxHeight: '100%',
        fontSize: `${fontSize}px`,
        backgroundColor: '#0d131a',
        direction: 'ltr',
        textAlign: 'left',
      },
      '.cm-scroller': {
        overflow: 'auto',
        direction: 'ltr',
        textAlign: 'left',
        fontFamily: 'var(--font-mono), ui-monospace, SFMono-Regular, Menlo, monospace',
        lineHeight: '1.65',
      },
      '.cm-content': {
        direction: 'ltr',
        textAlign: 'left',
        caretColor: '#7AE36A',
        padding: '10px 0',
      },
      '.cm-line': {
        direction: 'ltr',
        textAlign: 'left',
      },
      '.cm-gutters': {
        backgroundColor: '#0a0f15',
        borderRight: '1px solid rgba(30, 41, 59, 0.9)',
        color: '#64748b',
        direction: 'ltr',
        minWidth: '40px',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'rgba(122, 227, 106, 0.12)',
        color: '#7AE36A',
      },
      '.cm-activeLine': {
        backgroundColor: 'rgba(16, 185, 129, 0.06)',
      },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
        backgroundColor: 'rgba(16, 185, 129, 0.25) !important',
      },
      '.cm-placeholder': {
        color: '#475569',
        fontStyle: 'italic',
      },
    });

    const shortcutKeymap = keymap.of([
      {
        key: 'Mod-s',
        preventDefault: true,
        run: () => {
          onFormat?.();
          return true;
        },
      },
    ]);

    const list = [techaEditorTheme, shortcutKeymap];
    if (langExt) list.unshift(langExt);
    if (wordWrap) list.push(EditorView.lineWrapping);
    if (placeholder) list.push(cmPlaceholder(placeholder));
    return list;
  }, [fileName, fontSize, language, onFormat, placeholder, wordWrap]);

  return (
    <div className="h-full max-h-full w-full min-h-0 overflow-hidden text-left" dir="ltr">
      <CodeMirror
        value={value}
        height="100%"
        maxHeight="100%"
        className="h-full max-h-full"
        theme={oneDark}
        extensions={extensions}
        editable={!readOnly}
        readOnly={readOnly}
        onChange={(nextVal) => {
          if (!readOnly) {
            onChange(nextVal);
          }
        }}
        basicSetup={{
          lineNumbers: true,
          foldGutter: true,
          highlightActiveLine: true,
          highlightActiveLineGutter: true,
          highlightSelectionMatches: true,
          autocompletion: true,
          closeBrackets: true,
          bracketMatching: true,
          indentOnInput: true,
          tabSize: 2,
        }}
      />
    </div>
  );
}
