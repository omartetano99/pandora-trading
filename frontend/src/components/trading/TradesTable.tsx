'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, ArrowDownRight, TrendingUp, TrendingDown, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import type { Trade } from '@/lib/api';

interface TradesTableProps {
  trades: Trade[];
  symbol?: string;
}

type SortField = 'index' | 'side' | 'size' | 'entry_time' | 'exit_time' | 'pnl' | 'return_pct';
type SortDirection = 'asc' | 'desc' | null;

// Lot size definitions (units per 1 standard lot)
const LOT_SIZES: Record<string, number> = {
  // Gold: 1 lot = 100 oz
  'XAUUSD': 100,
  'GC=F': 100,
  // Silver: 1 lot = 5000 oz
  'XAGUSD': 5000,
  'SI=F': 5000,
  // Forex pairs: 1 lot = 100,000 units
  'EURUSD': 100000,
  'GBPUSD': 100000,
  'USDJPY': 100000,
  'AUDUSD': 100000,
  'USDCAD': 100000,
  'USDCHF': 100000,
  'NZDUSD': 100000,
  // Crypto: 1 lot = 1 unit (BTC, ETH)
  'BTCUSD': 1,
  'ETHUSD': 1,
  'BTC-USD': 1,
  'ETH-USD': 1,
  // Oil: 1 lot = 1000 barrels
  'CL=F': 1000,
  'USOIL': 1000,
  // Default for stocks: 1 lot = 1 share
};

function getLotSize(symbol: string): number {
  // Check direct match
  if (LOT_SIZES[symbol]) {
    return LOT_SIZES[symbol];
  }
  // Check if symbol contains known patterns
  const upperSymbol = symbol.toUpperCase();
  if (upperSymbol.includes('XAU') || upperSymbol.includes('GOLD')) return 100;
  if (upperSymbol.includes('XAG') || upperSymbol.includes('SILVER')) return 5000;
  if (upperSymbol.includes('BTC')) return 1;
  if (upperSymbol.includes('ETH')) return 1;
  // Default for forex pairs (6 chars like EURUSD)
  if (upperSymbol.length === 6 && !upperSymbol.includes('=')) return 100000;
  // Default: 1 unit = 1 lot (stocks)
  return 1;
}

export function TradesTable({ trades, symbol = 'XAUUSD' }: TradesTableProps) {
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(null);

  const lotSize = getLotSize(symbol);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else if (sortDirection === 'desc') {
        setSortDirection(null);
        setSortField(null);
      } else {
        setSortDirection('asc');
      }
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const sortedTrades = useMemo(() => {
    if (!sortField || !sortDirection) {
      return trades.map((t, i) => ({ ...t, originalIndex: i }));
    }

    const tradesWithIndex = trades.map((t, i) => ({ ...t, originalIndex: i }));

    return [...tradesWithIndex].sort((a, b) => {
      let aVal: number | string;
      let bVal: number | string;

      switch (sortField) {
        case 'index':
          aVal = a.originalIndex;
          bVal = b.originalIndex;
          break;
        case 'side':
          aVal = a.side;
          bVal = b.side;
          break;
        case 'entry_time':
          aVal = a.entry_time;
          bVal = b.entry_time;
          break;
        case 'exit_time':
          aVal = a.exit_time;
          bVal = b.exit_time;
          break;
        case 'pnl':
          aVal = a.pnl;
          bVal = b.pnl;
          break;
        case 'size':
          aVal = Math.abs(a.size);
          bVal = Math.abs(b.size);
          break;
        case 'return_pct':
          aVal = a.return_pct;
          bVal = b.return_pct;
          break;
        default:
          return 0;
      }

      if (typeof aVal === 'string') {
        const cmp = aVal.localeCompare(bVal as string);
        return sortDirection === 'asc' ? cmp : -cmp;
      }

      return sortDirection === 'asc' ? (aVal as number) - (bVal as number) : (bVal as number) - (aVal as number);
    });
  }, [trades, sortField, sortDirection]);

  if (trades.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        No trades to display
      </div>
    );
  }

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp * 1000);
    const year = date.getUTCFullYear();
    const month = date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    const day = date.getUTCDate();
    const hours = date.getUTCHours().toString().padStart(2, '0');
    const minutes = date.getUTCMinutes().toString().padStart(2, '0');
    return `${month} ${day}, ${year} ${hours}:${minutes} UTC`;
  };

  const formatPrice = (price: number) => {
    return price.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  // Convert units to lots
  const formatLots = (size: number) => {
    const absSize = Math.abs(size);
    const lots = absSize / lotSize;
    // Format based on lot size
    if (lots >= 1) {
      return lots.toFixed(2);
    } else if (lots >= 0.1) {
      return lots.toFixed(2);
    } else {
      return lots.toFixed(3);
    }
  };

  const winningTrades = trades.filter(t => t.pnl >= 0).length;
  const losingTrades = trades.length - winningTrades;
  const totalPnL = trades.reduce((sum, t) => sum + t.pnl, 0);

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) {
      return <ChevronsUpDown className="h-3 w-3 opacity-50" />;
    }
    if (sortDirection === 'asc') {
      return <ChevronUp className="h-3 w-3" />;
    }
    return <ChevronDown className="h-3 w-3" />;
  };

  const HeaderButton = ({ field, children, className = '' }: { field: SortField; children: React.ReactNode; className?: string }) => (
    <button
      onClick={() => handleSort(field)}
      className={`flex items-center gap-1 hover:text-foreground transition-colors ${className}`}
    >
      {children}
      <SortIcon field={field} />
    </button>
  );

  return (
    <div className="flex flex-col h-full">
      {/* Summary Bar - Sticky */}
      <div className="sticky top-0 z-20 bg-card">
        <div className="flex items-center gap-4 rounded-lg bg-secondary/50 p-2 text-xs mb-1">
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground">Total:</span>
            <span className="font-medium">{trades.length}</span>
          </div>
          <div className="flex items-center gap-1">
            <TrendingUp className="h-3 w-3 text-green-500" />
            <span className="text-green-500">{winningTrades}W</span>
          </div>
          <div className="flex items-center gap-1">
            <TrendingDown className="h-3 w-3 text-red-500" />
            <span className="text-red-500">{losingTrades}L</span>
          </div>
          <div className="flex items-center gap-1 ml-auto">
            <span className="text-muted-foreground">P&L:</span>
            <span className={`font-medium ${totalPnL >= 0 ? 'text-green-500' : 'text-red-500'}`}>
              {totalPnL >= 0 ? '+' : ''}${totalPnL.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {/* Scrollable Table with sticky header */}
      <div className="overflow-auto flex-1">
        <table className="w-full text-sm table-fixed">
          <colgroup>
            <col className="w-10" />
            <col className="w-20" />
            <col className="w-44" />
            <col className="w-44" />
            <col className="w-16" />
            <col className="w-24" />
            <col className="w-20" />
          </colgroup>
          <thead className="sticky top-0 bg-card z-10">
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-2 font-medium">
                <HeaderButton field="index">#</HeaderButton>
              </th>
              <th className="py-2 font-medium">
                <HeaderButton field="side">Side</HeaderButton>
              </th>
              <th className="py-2 font-medium">
                <HeaderButton field="entry_time">Entry</HeaderButton>
              </th>
              <th className="py-2 font-medium">
                <HeaderButton field="exit_time">Exit</HeaderButton>
              </th>
              <th className="py-2 font-medium text-right">
                <HeaderButton field="size" className="justify-end ml-auto">Lots</HeaderButton>
              </th>
              <th className="py-2 font-medium text-right">
                <HeaderButton field="pnl" className="justify-end ml-auto">P&L</HeaderButton>
              </th>
              <th className="py-2 font-medium text-right pr-2">
                <HeaderButton field="return_pct" className="justify-end ml-auto">Return</HeaderButton>
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedTrades.map((trade, index) => (
              <motion.tr
                key={trade.originalIndex}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: Math.min(index * 0.02, 0.5) }}
                className="border-b border-border/50 hover:bg-secondary/30"
              >
                <td className="py-2 text-muted-foreground">{trade.originalIndex + 1}</td>
                <td className="py-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${trade.side === 'long'
                      ? 'bg-green-500/10 text-green-500'
                      : 'bg-red-500/10 text-red-500'
                      }`}
                  >
                    {trade.side === 'long' ? (
                      <ArrowUpRight className="h-3 w-3" />
                    ) : (
                      <ArrowDownRight className="h-3 w-3" />
                    )}
                    {trade.side.toUpperCase()}
                  </span>
                </td>
                <td className="py-2">
                  <div className="text-foreground">{formatPrice(trade.entry_price)}</div>
                  <div className="text-xs text-muted-foreground">{formatDate(trade.entry_time)}</div>
                </td>
                <td className="py-2">
                  <div className="text-foreground">{formatPrice(trade.exit_price)}</div>
                  <div className="text-xs text-muted-foreground">{formatDate(trade.exit_time)}</div>
                </td>
                <td className="py-2 text-right text-muted-foreground">
                  {formatLots(trade.size)}
                </td>
                <td className={`py-2 text-right font-medium ${trade.pnl >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {trade.pnl >= 0 ? '+' : ''}${trade.pnl.toFixed(2)}
                </td>
                <td className={`py-2 text-right font-medium pr-2 ${trade.return_pct >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {trade.return_pct >= 0 ? '+' : ''}{trade.return_pct.toFixed(2)}%
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
