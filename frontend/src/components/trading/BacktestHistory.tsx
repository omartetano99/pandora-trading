'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Trash2, Eye, FileJson, FileSpreadsheet, CheckSquare, Square, Trash, Pencil, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { type BacktestResult, deleteBacktest, exportBacktestAsJSON, exportBacktestAsCSV, renameBacktest } from '@/lib/storage';

interface BacktestHistoryProps {
  backtests: BacktestResult[];
  onLoad: (backtest: BacktestResult) => void;
  onDelete: (id: string) => void;
  onRename?: (id: string, newName: string) => void;
}

export function BacktestHistory({ backtests, onLoad, onDelete, onRename }: BacktestHistoryProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const startEditing = (bt: BacktestResult) => {
    setEditingId(bt.id);
    setEditingName(bt.name || '');
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingName('');
  };

  const saveRename = (id: string) => {
    const trimmedName = editingName.trim();
    const success = renameBacktest(id, trimmedName);
    if (success && onRename) {
      onRename(id, trimmedName);
    }
    setEditingId(null);
    setEditingName('');
  };

  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  const selectAll = () => {
    if (selectedIds.size === backtests.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(backtests.map(bt => bt.id)));
    }
  };

  const deleteSelected = () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Delete ${selectedIds.size} backtest(s)?`)) return;

    selectedIds.forEach(id => {
      deleteBacktest(id);
      onDelete(id);
    });
    setSelectedIds(new Set());
  };

  if (backtests.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <p className="text-lg text-muted-foreground">No backtest history</p>
          <p className="text-sm text-muted-foreground/60">Run a backtest to save it here</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header with bulk actions */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">Backtest History</h2>
          <span className="text-sm text-muted-foreground">{backtests.length} saved</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={selectAll}
            className="gap-2"
          >
            {selectedIds.size === backtests.length ? (
              <CheckSquare className="h-4 w-4" />
            ) : (
              <Square className="h-4 w-4" />
            )}
            {selectedIds.size === backtests.length ? 'Deselect All' : 'Select All'}
          </Button>
          {selectedIds.size > 0 && (
            <Button
              size="sm"
              variant="destructive"
              onClick={deleteSelected}
              className="gap-2"
            >
              <Trash className="h-4 w-4" />
              Delete {selectedIds.size}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-3">
        {backtests.map((bt, index) => (
          <motion.div
            key={bt.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.03 }}
            className={`rounded-xl border bg-card p-4 transition-colors ${selectedIds.has(bt.id) ? 'border-primary bg-primary/5' : 'border-border'
              }`}
          >
            <div className="flex items-start gap-3">
              {/* Checkbox */}
              <button
                onClick={() => toggleSelect(bt.id)}
                className="mt-1 shrink-0"
              >
                {selectedIds.has(bt.id) ? (
                  <CheckSquare className="h-5 w-5 text-primary" />
                ) : (
                  <Square className="h-5 w-5 text-muted-foreground hover:text-primary" />
                )}
              </button>

              {/* Content */}
              <div className="flex-1 min-w-0">
                {/* Editable Name Row */}
                <div className="flex items-center gap-2 mb-1">
                  {editingId === bt.id ? (
                    <div className="flex items-center gap-2 flex-1">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        placeholder="Enter backtest name..."
                        className="flex-1 h-7 px-2 text-sm bg-background border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveRename(bt.id);
                          if (e.key === 'Escape') cancelEditing();
                        }}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => saveRename(bt.id)}
                        className="h-7 w-7 p-0 text-green-500 hover:text-green-600"
                        title="Save"
                      >
                        <Save className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={cancelEditing}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                        title="Cancel"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm truncate">
                        {bt.name || `${bt.symbol} ${bt.timeframe}`}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => startEditing(bt)}
                        className="h-6 w-6 p-0 opacity-50 hover:opacity-100"
                        title="Rename"
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 mb-2 flex-wrap">
                  <span className="font-semibold text-primary">{bt.symbol}</span>
                  <span className="text-xs text-muted-foreground bg-secondary px-2 py-0.5 rounded">
                    {bt.timeframe}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    ${bt.initialCapital.toLocaleString()}
                  </span>
                </div>

                <div className="text-xs text-muted-foreground mb-3">
                  {bt.startDate} → {bt.endDate} • {formatDate(bt.timestamp)}
                </div>

                {bt.metrics && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground block text-[10px] sm:text-xs">Net Profit</span>
                      <span className={`text-xs sm:text-sm ${bt.metrics.net_profit >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                        {bt.metrics.net_profit >= 0 ? '+' : ''}${bt.metrics.net_profit.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[10px] sm:text-xs">Return</span>
                      <span className={`text-xs sm:text-sm ${bt.metrics.net_profit_pct >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                        {bt.metrics.net_profit_pct >= 0 ? '+' : ''}{bt.metrics.net_profit_pct.toFixed(2)}%
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[10px] sm:text-xs">Win Rate</span>
                      <span className="text-xs sm:text-sm">{bt.metrics.win_rate.toFixed(1)}%</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[10px] sm:text-xs">Trades</span>
                      <span className="text-xs sm:text-sm">{bt.metrics.total_trades}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-3 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onLoad(bt)}
                  className="gap-2"
                >
                  <Eye className="h-3 w-3" />
                  Load
                </Button>

                <div className="flex flex-col gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => exportBacktestAsJSON(bt)}
                    className="justify-start gap-2 h-7 text-xs"
                  >
                    <FileJson className="h-3 w-3" />
                    JSON
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => exportBacktestAsCSV(bt)}
                    className="justify-start gap-2 h-7 text-xs"
                  >
                    <FileSpreadsheet className="h-3 w-3" />
                    CSV
                  </Button>
                </div>

                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (confirm('Delete this backtest?')) {
                      deleteBacktest(bt.id);
                      onDelete(bt.id);
                    }
                  }}
                  className="gap-2 text-destructive hover:text-destructive h-7 text-xs"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </Button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
