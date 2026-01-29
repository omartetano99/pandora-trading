'use client';

import { useRef, useState, useCallback } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import { motion } from 'framer-motion';
import {
  Copy,
  ClipboardPaste,
  Trash2,
  Undo2,
  Redo2,
  Download,
  Upload,
  RotateCcw,
  Check,
  FileCode
} from 'lucide-react';

interface StrategyEditorProps {
  code: string;
  onChange: (value: string) => void;
  isReadOnly?: boolean;
  defaultCode?: string;
}

// Default strategy template
const DEFAULT_STRATEGY = `from backtesting import Strategy
from backtesting.lib import crossover
import pandas_ta as ta

class MyStrategy(Strategy):
    # Define strategy parameters
    fast_period = 10
    slow_period = 20
    
    def init(self):
        # Initialize indicators
        close = self.data.Close
        self.sma_fast = self.I(ta.sma, close, length=self.fast_period)
        self.sma_slow = self.I(ta.sma, close, length=self.slow_period)
    
    def next(self):
        # Trading logic
        if crossover(self.sma_fast, self.sma_slow):
            if not self.position:
                self.buy()
        elif crossover(self.sma_slow, self.sma_fast):
            if self.position:
                self.sell()
`;

export function StrategyEditor({ code, onChange, isReadOnly = false, defaultCode }: StrategyEditorProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editorRef = useRef<any>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [pasteSuccess, setPasteSuccess] = useState(false);

  const templateCode = defaultCode || DEFAULT_STRATEGY;

  // Toolbar actions
  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch {
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = code;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    }
  }, [code]);

  const handlePaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      onChange(text);
      setPasteSuccess(true);
      setTimeout(() => setPasteSuccess(false), 2000);
    } catch {
      // Clipboard access denied - show message
      console.log('Clipboard access denied. Use Ctrl+V to paste.');
    }
  }, [onChange]);

  const handleClear = useCallback(() => {
    if (confirm('Are you sure you want to clear all code?')) {
      onChange('');
    }
  }, [onChange]);

  const handleReset = useCallback(() => {
    if (confirm('Reset to default strategy template?')) {
      onChange(templateCode);
    }
  }, [onChange, templateCode]);

  const handleUndo = useCallback(() => {
    editorRef.current?.trigger('keyboard', 'undo', null);
  }, []);

  const handleRedo = useCallback(() => {
    editorRef.current?.trigger('keyboard', 'redo', null);
  }, []);

  const handleDownload = useCallback(() => {
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'strategy.py';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [code]);

  const handleUpload = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.py,.txt';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        const text = await file.text();
        onChange(text);
      }
    };
    input.click();
  }, [onChange]);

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

  // Toolbar button component
  const ToolbarButton = ({
    onClick,
    icon: Icon,
    label,
    success = false,
    disabled = false,
    variant = 'default'
  }: {
    onClick: () => void;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    icon: any;
    label: string;
    success?: boolean;
    disabled?: boolean;
    variant?: 'default' | 'danger' | 'primary';
  }) => (
    <button
      onClick={onClick}
      disabled={disabled || isReadOnly}
      title={label}
      className={`
        flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md
        transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed
        ${variant === 'danger'
          ? 'hover:bg-red-500/20 hover:text-red-400'
          : variant === 'primary'
            ? 'hover:bg-primary/20 hover:text-primary'
            : 'hover:bg-white/10'}
        ${success ? 'text-green-400' : 'text-muted-foreground'}
      `}
    >
      {success ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
      <span className="hidden sm:inline">{success ? 'Done!' : label}</span>
    </button>
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="h-full w-full flex flex-col overflow-hidden rounded-lg border border-border"
    >
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 px-2 py-1.5 bg-[#0d1117] border-b border-border">
        <div className="flex items-center gap-1">
          <ToolbarButton onClick={handleCopy} icon={Copy} label="Copy" success={copySuccess} />
          <ToolbarButton onClick={handlePaste} icon={ClipboardPaste} label="Paste" success={pasteSuccess} />
          <div className="w-px h-4 bg-border mx-1" />
          <ToolbarButton onClick={handleUndo} icon={Undo2} label="Undo" />
          <ToolbarButton onClick={handleRedo} icon={Redo2} label="Redo" />
        </div>

        <div className="flex items-center gap-1">
          <ToolbarButton onClick={handleUpload} icon={Upload} label="Load" variant="primary" />
          <ToolbarButton onClick={handleDownload} icon={Download} label="Save" variant="primary" />
          <div className="w-px h-4 bg-border mx-1" />
          <ToolbarButton onClick={handleReset} icon={RotateCcw} label="Reset" />
          <ToolbarButton onClick={handleClear} icon={Trash2} label="Clear" variant="danger" />
        </div>
      </div>

      {/* Quick Templates Dropdown could go here */}

      {/* Editor */}
      <div className="flex-1 min-h-0">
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
      </div>

      {/* Status Bar */}
      <div className="flex items-center justify-between px-3 py-1 bg-[#0d1117] border-t border-border text-[10px] text-muted-foreground">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <FileCode className="h-3 w-3" />
            Python
          </span>
          <span>{code.split('\n').length} lines</span>
          <span>{code.length} chars</span>
        </div>
        <div className="flex items-center gap-2">
          <span>UTF-8</span>
          <span className="text-primary">●</span>
          <span>{isReadOnly ? 'Read Only' : 'Ready'}</span>
        </div>
      </div>
    </motion.div>
  );
}
