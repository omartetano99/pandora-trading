'use client';

import { useRef } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import { motion } from 'framer-motion';

interface StrategyEditorProps {
  code: string;
  onChange: (value: string) => void;
  isReadOnly?: boolean;
}

export function StrategyEditor({ code, onChange, isReadOnly = false }: StrategyEditorProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editorRef = useRef<any>(null);

  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;

    monaco.editor.defineTheme('trader-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '6b7280', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'c084fc' },
        { token: 'string', foreground: '22c55e' },
        { token: 'number', foreground: '0ea5e9' },
        { token: 'type', foreground: 'facc15' },
        { token: 'class', foreground: '22c55e' },
        { token: 'function', foreground: '0ea5e9' },
        { token: 'variable', foreground: 'f9fafb' },
        { token: 'operator', foreground: 'f97316' },
      ],
      colors: {
        'editor.background': '#0a0e14',
        'editor.foreground': '#f9fafb',
        'editor.lineHighlightBackground': '#1a1f2e',
        'editor.selectionBackground': '#22c55e33',
        'editor.inactiveSelectionBackground': '#22c55e22',
        'editorCursor.foreground': '#22c55e',
        'editorLineNumber.foreground': '#4b5563',
        'editorLineNumber.activeForeground': '#22c55e',
        'editorIndentGuide.background': '#1f2937',
        'editorIndentGuide.activeBackground': '#374151',
        'editor.selectionHighlightBackground': '#22c55e22',
        'editorBracketMatch.background': '#22c55e33',
        'editorBracketMatch.border': '#22c55e',
      },
    });

    monaco.editor.setTheme('trader-dark');

    monaco.languages.registerCompletionItemProvider('python', {
      provideCompletionItems: () => {
        const suggestions = [
          {
            label: 'self.buy()',
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: 'self.buy()',
            documentation: 'Open a long position',
          },
          {
            label: 'self.sell()',
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: 'self.sell()',
            documentation: 'Open a short position',
          },
          {
            label: 'self.position',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'self.position',
            documentation: 'Current position object',
          },
          {
            label: 'self.data.Close',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'self.data.Close',
            documentation: 'Close prices array',
          },
          {
            label: 'self.data.Open',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'self.data.Open',
            documentation: 'Open prices array',
          },
          {
            label: 'self.data.High',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'self.data.High',
            documentation: 'High prices array',
          },
          {
            label: 'self.data.Low',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'self.data.Low',
            documentation: 'Low prices array',
          },
          {
            label: 'crossover',
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: 'crossover(${1:series1}, ${2:series2})',
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            documentation: 'Check if series1 crosses above series2',
          },
          {
            label: 'self.I',
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: 'self.I(${1:func}, ${2:*args})',
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            documentation: 'Create an indicator',
          },
        ];

        return { suggestions };
      },
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="h-full w-full overflow-hidden rounded-lg border border-border"
    >
      <Editor
        height="100%"
        defaultLanguage="python"
        value={code}
        onChange={(value) => onChange(value || '')}
        onMount={handleEditorDidMount}
        options={{
          readOnly: isReadOnly,
          minimap: { enabled: false },
          fontSize: 13,
          fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          fontLigatures: true,
          lineNumbers: 'on',
          renderLineHighlight: 'all',
          scrollBeyondLastLine: false,
          automaticLayout: true,
          padding: { top: 16, bottom: 16 },
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          smoothScrolling: true,
          bracketPairColorization: { enabled: true },
          guides: {
            bracketPairs: true,
            indentation: true,
          },
          suggest: {
            showKeywords: true,
            showSnippets: true,
          },
        }}
        loading={
          <div className="flex h-full items-center justify-center bg-background">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        }
      />
    </motion.div>
  );
}
