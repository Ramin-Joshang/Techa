'use client';

import React, { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { oneDark } from '@codemirror/theme-one-dark';
import { createTechaCodeMirrorExtensions } from '../../docs/content/codemirror-intellisense';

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
  const extensions = useMemo(
    () =>
      createTechaCodeMirrorExtensions({
        language,
        filePath: fileName,
        fontSize,
        wordWrap,
        placeholder,
        lineHeight: '1.65',
        contentPadding: '10px 0',
        onFormat,
      }),
    [fileName, fontSize, language, onFormat, placeholder, wordWrap]
  );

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
          drawSelection: false,
          autocompletion: false,
          closeBrackets: false,
          bracketMatching: true,
          indentOnInput: true,
          tabSize: 2,
        }}
      />
    </div>
  );
}
