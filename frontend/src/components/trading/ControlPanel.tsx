'use client';

import { motion } from 'framer-motion';
import { Play, RefreshCw, Calendar, Clock, DollarSign, Lock, Database, Cloud, BookOpen, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { OfflineSymbol } from '@/lib/api';
import type { SavedStrategy } from '@/lib/storage';

export interface StrategySettings {
  initial_capital?: number;
  preferred_timeframe?: string;
  required_timeframes?: string[];
}

interface ControlPanelProps {
  symbol: string;
  timeframe: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  isLoading: boolean;
  onSymbolChange: (value: string) => void;
  onTimeframeChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onInitialCapitalChange: (value: number) => void;
  onRunBacktest: () => void;
  // New: Strategy-defined settings that lock the controls
  strategySettings?: StrategySettings | null;
  // Data source props
  dataSource: 'online' | 'offline';
  onDataSourceChange: (value: 'online' | 'offline') => void;
  offlineSymbols: OfflineSymbol[];
  // Saved strategies props
  savedStrategies?: SavedStrategy[];
  selectedStrategyId?: string | null;
  onLoadStrategy?: (id: string) => void;
  onSaveStrategy?: () => void;
  onDeleteStrategy?: (id: string) => void;
  strategyName?: string;
  onStrategyNameChange?: (name: string) => void;
}

const onlineSymbols = [
  { id: 'XAUUSD', name: 'Gold / USD' },
  { id: 'EURUSD', name: 'Euro / USD' },
  { id: 'GBPUSD', name: 'GBP / USD' },
  { id: 'USDJPY', name: 'USD / JPY' },
  { id: 'BTCUSD', name: 'Bitcoin / USD' },
];

const defaultTimeframes = [
  { id: '1m', name: '1 Minute' },
  { id: '5m', name: '5 Minutes' },
  { id: '15m', name: '15 Minutes' },
  { id: '30m', name: '30 Minutes' },
  { id: '1h', name: '1 Hour' },
  { id: '4h', name: '4 Hours' },
  { id: '1d', name: '1 Day' },
];

// Helper to get timeframe display name
function getTimeframeName(id: string): string {
  const tf = defaultTimeframes.find(t => t.id === id);
  if (tf) return tf.name;
  // Handle additional timeframes
  const timeframeNames: Record<string, string> = {
    '1m': '1 Minute', '3m': '3 Minutes', '5m': '5 Minutes',
    '15m': '15 Minutes', '30m': '30 Minutes', '45m': '45 Minutes',
    '1h': '1 Hour', '2h': '2 Hours', '3h': '3 Hours', '4h': '4 Hours',
    '1d': '1 Day', '1w': '1 Week', '1M': '1 Month',
  };
  return timeframeNames[id] || id.toUpperCase();
}

export function ControlPanel({
  symbol,
  timeframe,
  startDate,
  endDate,
  initialCapital,
  isLoading,
  onSymbolChange,
  onTimeframeChange,
  onStartDateChange,
  onEndDateChange,
  onInitialCapitalChange,
  onRunBacktest,
  strategySettings,
  dataSource,
  onDataSourceChange,
  offlineSymbols,
  savedStrategies = [],
  selectedStrategyId,
  onLoadStrategy,
  onSaveStrategy,
  onDeleteStrategy,
  strategyName = '',
  onStrategyNameChange,
}: ControlPanelProps) {
  // State for save strategy dialog
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  // Determine what's locked
  const isCapitalLocked = strategySettings?.initial_capital !== undefined;
  const lockedCapital = strategySettings?.initial_capital;

  // Timeframe can be locked by either preferred_timeframe or required_timeframes
  const requiredTimeframes = strategySettings?.required_timeframes ||
    (strategySettings?.preferred_timeframe ? [strategySettings.preferred_timeframe] : null);
  const isTimeframeLocked = requiredTimeframes !== null && requiredTimeframes.length > 0;

  // Get symbols and timeframes based on data source
  const symbols = dataSource === 'offline'
    ? offlineSymbols.map(s => ({ id: s.id, name: s.name }))
    : onlineSymbols;

  // Get timeframes for selected symbol (for offline mode)
  const currentOfflineSymbol = dataSource === 'offline'
    ? offlineSymbols.find(s => s.id === symbol)
    : null;

  const timeframes = dataSource === 'offline' && currentOfflineSymbol
    ? currentOfflineSymbol.timeframes.map(tf => ({ id: tf, name: getTimeframeName(tf) }))
    : defaultTimeframes;

  // Handle timeframe change with auto-adjustment for offline mode
  // Only auto-adjust dates if they are OUT of the available range
  const handleTimeframeChange = (newTf: string) => {
    onTimeframeChange(newTf);

    if (dataSource === 'offline') {
      const offlineSymbol = offlineSymbols.find(s => s.id === symbol);
      if (offlineSymbol) {
        let minDate: string | null = null;
        let maxDate: string | null = null;

        if (offlineSymbol.timeframe_dates && offlineSymbol.timeframe_dates[newTf]) {
          minDate = offlineSymbol.timeframe_dates[newTf].start;
          maxDate = offlineSymbol.timeframe_dates[newTf].end;
        } else if (offlineSymbol.start_date && offlineSymbol.end_date) {
          minDate = offlineSymbol.start_date;
          maxDate = offlineSymbol.end_date;
        }

        if (minDate && maxDate) {
          // Only adjust if current dates are out of range
          const currentStart = startDate;
          const currentEnd = endDate;

          const needsStartAdjust = currentStart < minDate || currentStart > maxDate;
          const needsEndAdjust = currentEnd < minDate || currentEnd > maxDate;

          if (needsStartAdjust) {
            onStartDateChange(minDate);
          }
          if (needsEndAdjust) {
            onEndDateChange(maxDate);
          }
        }
      }
    }
  };

  const handleSymbolChange = (newSym: string) => {
    onSymbolChange(newSym);

    if (dataSource === 'offline') {
      const offlineSymbol = offlineSymbols.find(s => s.id === newSym);
      if (offlineSymbol) {
        let minDate: string | null = null;
        let maxDate: string | null = null;

        if (offlineSymbol.timeframe_dates && offlineSymbol.timeframe_dates[timeframe]) {
          minDate = offlineSymbol.timeframe_dates[timeframe].start;
          maxDate = offlineSymbol.timeframe_dates[timeframe].end;
        } else if (offlineSymbol.start_date && offlineSymbol.end_date) {
          minDate = offlineSymbol.start_date;
          maxDate = offlineSymbol.end_date;
        }

        if (minDate && maxDate) {
          // Only adjust if current dates are out of range
          const needsStartAdjust = startDate < minDate || startDate > maxDate;
          const needsEndAdjust = endDate < minDate || endDate > maxDate;

          if (needsStartAdjust) {
            onStartDateChange(minDate);
          }
          if (needsEndAdjust) {
            onEndDateChange(maxDate);
          }
        }
      }
    }
  };

  return (
    <TooltipProvider>
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4"
      >
        {/* Data Source Select */}
        <div className="min-w-[130px]">
          <Label className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            Data Source
          </Label>
          <Select value={dataSource} onValueChange={(value) => onDataSourceChange(value as 'online' | 'offline')}>
            <SelectTrigger className="h-10 bg-secondary border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="online">
                <span className="flex items-center gap-2">
                  <Cloud className="h-4 w-4 text-blue-400" />
                  <span>Online</span>
                </span>
              </SelectItem>
              <SelectItem value="offline">
                <span className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-emerald-400" />
                  <span>Offline</span>
                </span>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Capital Input */}
        <div className="min-w-[120px]">
          <Label className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            Capital
            {isCapitalLocked && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Lock className="h-3 w-3 text-primary" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[200px]">
                  <p className="text-xs">Set by strategy. The strategy requires ${lockedCapital?.toLocaleString()} initial capital.</p>
                </TooltipContent>
              </Tooltip>
            )}
          </Label>
          <div className="relative">
            <DollarSign className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            {isCapitalLocked ? (
              // Locked capital display
              <div className="h-10 flex items-center bg-secondary/50 border border-border rounded-md pl-10 pr-3 w-[120px] text-sm font-medium text-foreground/80">
                {lockedCapital?.toLocaleString()}
              </div>
            ) : (
              <Input
                type="number"
                min={1}
                step={1}
                value={initialCapital}
                onChange={(e) => {
                  const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                  if (!isNaN(val)) {
                    onInitialCapitalChange(Math.max(1, val));
                  }
                }}
                className="h-10 bg-secondary border-border pl-10 w-[120px]"
              />
            )}
          </div>
        </div>

        {/* Symbol Select */}
        <div className="min-w-[130px]">
          <Label className="mb-2 block text-xs text-muted-foreground">Symbol</Label>
          <Select value={symbol} onValueChange={handleSymbolChange}>
            <SelectTrigger className="h-10 bg-secondary border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {symbols.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  <span className="font-medium">{s.id}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{s.name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Timeframe Select or Locked Display */}
        <div className="flex-1 min-w-[120px]">
          <Label className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            Timeframe
            {isTimeframeLocked && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Lock className="h-3 w-3 text-primary" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[250px]">
                  <p className="text-xs">
                    Required by strategy.
                    {requiredTimeframes && requiredTimeframes.length > 1
                      ? ` This strategy uses multiple timeframes: ${requiredTimeframes.join(', ')}`
                      : ` This strategy requires ${requiredTimeframes?.[0]} timeframe.`
                    }
                  </p>
                </TooltipContent>
              </Tooltip>
            )}
          </Label>

          {isTimeframeLocked && requiredTimeframes ? (
            // Locked timeframe display
            <div className="h-10 flex items-center gap-2 bg-secondary/50 border border-border rounded-md px-3">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <div className="flex flex-wrap gap-1.5">
                {requiredTimeframes.map((tf) => (
                  <span
                    key={tf}
                    className="inline-flex items-center px-2 py-0.5 rounded-md bg-primary/20 text-primary text-xs font-medium"
                  >
                    {getTimeframeName(tf)}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <Select value={timeframe} onValueChange={handleTimeframeChange}>
              <SelectTrigger className="h-10 bg-secondary border-border">
                <Clock className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {timeframes.map((tf) => (
                  <SelectItem key={tf.id} value={tf.id}>
                    {tf.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Start Date */}
        <div className="flex-1 min-w-[140px]">
          <Label className="mb-2 block text-xs text-muted-foreground">Start Date</Label>
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="date"
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
              min={dataSource === 'offline' && currentOfflineSymbol?.timeframe_dates?.[timeframe]?.start || currentOfflineSymbol?.start_date || undefined}
              max={dataSource === 'offline' && currentOfflineSymbol?.timeframe_dates?.[timeframe]?.end || currentOfflineSymbol?.end_date || undefined}
              className="h-10 bg-secondary border-border pl-10"
            />
          </div>
        </div>

        {/* End Date */}
        <div className="flex-1 min-w-[140px]">
          <Label className="mb-2 block text-xs text-muted-foreground">End Date</Label>
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="date"
              value={endDate}
              onChange={(e) => onEndDateChange(e.target.value)}
              min={dataSource === 'offline' && currentOfflineSymbol?.timeframe_dates?.[timeframe]?.start || currentOfflineSymbol?.start_date || undefined}
              max={dataSource === 'offline' && currentOfflineSymbol?.timeframe_dates?.[timeframe]?.end || currentOfflineSymbol?.end_date || undefined}
              className="h-10 bg-secondary border-border pl-10"
            />
          </div>
        </div>

        {/* Saved Strategies Dropdown */}
        <div className="min-w-[180px]">
          <Label className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <BookOpen className="h-3 w-3" />
            Strategy
          </Label>
          <Select
            value={selectedStrategyId || 'current'}
            onValueChange={(v) => {
              if (v === '__save__') {
                setShowSaveDialog(true);
              } else if (v !== 'current') {
                onLoadStrategy?.(v);
              }
            }}
          >
            <SelectTrigger className="h-10 bg-secondary border-border">
              <SelectValue placeholder="Select strategy" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="current">
                <span className="text-muted-foreground">Current (Unsaved)</span>
              </SelectItem>
              {savedStrategies.map((s) => (
                <div key={s.id} className="relative group">
                  <SelectItem value={s.id} className="pr-8">
                    {s.name}
                  </SelectItem>
                  {onDeleteStrategy && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onDeleteStrategy(s.id);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 opacity-0 group-hover:opacity-100 hover:text-destructive transition-opacity"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
              {onSaveStrategy && (
                <SelectItem value="__save__">
                  <span className="flex items-center gap-2 text-primary">
                    <Plus className="h-3 w-3" />
                    Save Current
                  </span>
                </SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>

        {/* Save Strategy Dialog (Overlay) */}
        {showSaveDialog && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowSaveDialog(false)}>
            <div
              className="bg-card border border-border rounded-lg p-4 w-[300px] shadow-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium">Save Strategy</h3>
                <button
                  type="button"
                  onClick={() => setShowSaveDialog(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <Input
                type="text"
                value={strategyName}
                onChange={(e) => onStrategyNameChange?.(e.target.value)}
                placeholder="Enter strategy name"
                className="mb-3 bg-secondary border-border"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && strategyName.trim()) {
                    onSaveStrategy?.();
                    setShowSaveDialog(false);
                  }
                }}
              />
              <div className="flex gap-2 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowSaveDialog(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (strategyName.trim()) {
                      onSaveStrategy?.();
                      setShowSaveDialog(false);
                    }
                  }}
                  disabled={!strategyName.trim()}
                >
                  Save
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Run Backtest Button */}
        <Button
          onClick={onRunBacktest}
          disabled={isLoading}
          className="h-10 min-w-[140px] bg-primary text-primary-foreground hover:bg-primary/90 glow-green"
        >
          {isLoading ? (
            <>
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
              Running...
            </>
          ) : (
            <>
              <Play className="mr-2 h-4 w-4" />
              Run Backtest
            </>
          )}
        </Button>
      </motion.div>
    </TooltipProvider>
  );
}
