'use client';

import React, { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { oneDark } from '@codemirror/theme-one-dark';
import { createTechaCodeMirrorExtensions } from './codemirror-intellisense';

interface CodeMirrorPaneProps {
  value: string;
  filePath: string;
  readOnly?: boolean;
  wordWrap?: boolean;
  fontSize?: number;
  onChange: (nextValue: string) => void;
  onRun?: () => void;
  onFormat?: () => void;
}

export default function CodeMirrorPane({
  value,
  filePath,
  readOnly = false,
  wordWrap = false,
  fontSize = 13,
  onChange,
  onRun,
  onFormat,
}: CodeMirrorPaneProps) {
  const extensions = useMemo(
    () =>
      createTechaCodeMirrorExtensions({
        filePath,
        fontSize,
        wordWrap,
        lineHeight: '1.6',
        onRun,
        onFormat,
      }),
    [filePath, fontSize, onFormat, onRun, wordWrap]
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
        onChange={(val) => {
          if (!readOnly) {
            onChange(val);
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
