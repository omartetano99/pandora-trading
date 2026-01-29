'use client';

import { motion } from 'framer-motion';
import { 
  DollarSign, 
  TrendingUp, 
  TrendingDown, 
  Target, 
  BarChart3, 
  Activity,
  Percent,
  Clock
} from 'lucide-react';
import { MetricCard } from './MetricCard';
import type { Metrics } from '@/lib/api';

interface MetricsGridProps {
  metrics: Metrics | null;
  isLoading?: boolean;
}

export function MetricsGrid({ metrics, isLoading }: MetricsGridProps) {
  if (!metrics && !isLoading) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex h-full items-center justify-center text-muted-foreground"
      >
        Run a backtest to see performance metrics
      </motion.div>
    );
  }

  const formatCurrency = (value: number) => {
    const formatted = Math.abs(value).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return value >= 0 ? `$${formatted}` : `-$${formatted}`;
  };

  const formatPercent = (value: number) => `${value.toFixed(2)}%`;

  const cards = metrics ? [
    {
      title: 'Net Profit',
      value: formatCurrency(metrics.net_profit),
      subtitle: `${metrics.net_profit_pct >= 0 ? '+' : ''}${metrics.net_profit_pct.toFixed(2)}%`,
      icon: DollarSign,
      trend: metrics.net_profit >= 0 ? 'up' as const : 'down' as const,
    },
    {
      title: 'Win Rate',
      value: formatPercent(metrics.win_rate),
      subtitle: `${metrics.winning_trades}W / ${metrics.losing_trades}L`,
      icon: Target,
      trend: metrics.win_rate >= 50 ? 'up' as const : 'down' as const,
    },
    {
      title: 'Max Drawdown',
      value: formatPercent(metrics.max_drawdown_pct),
      subtitle: formatCurrency(metrics.max_drawdown),
      icon: TrendingDown,
      trend: metrics.max_drawdown_pct <= 10 ? 'up' as const : 'down' as const,
    },
    {
      title: 'Sharpe Ratio',
      value: metrics.sharpe_ratio.toFixed(2),
      subtitle: metrics.sharpe_ratio >= 1 ? 'Good' : metrics.sharpe_ratio >= 0.5 ? 'Moderate' : 'Low',
      icon: BarChart3,
      trend: metrics.sharpe_ratio >= 1 ? 'up' as const : metrics.sharpe_ratio >= 0.5 ? 'neutral' as const : 'down' as const,
    },
    {
      title: 'Profit Factor',
      value: metrics.profit_factor.toFixed(2),
      subtitle: metrics.profit_factor >= 1.5 ? 'Strong' : metrics.profit_factor >= 1 ? 'Positive' : 'Negative',
      icon: Activity,
      trend: metrics.profit_factor >= 1.5 ? 'up' as const : metrics.profit_factor >= 1 ? 'neutral' as const : 'down' as const,
    },
    {
      title: 'Total Trades',
      value: metrics.total_trades.toString(),
      subtitle: `Best: ${metrics.best_trade.toFixed(1)}% | Worst: ${metrics.worst_trade.toFixed(1)}%`,
      icon: TrendingUp,
      trend: 'neutral' as const,
    },
    {
      title: 'Avg Return',
      value: formatPercent(metrics.avg_trade_return),
      subtitle: 'Per trade',
      icon: Percent,
      trend: metrics.avg_trade_return >= 0 ? 'up' as const : 'down' as const,
    },
    {
      title: 'Exposure',
      value: formatPercent(metrics.exposure_time),
      subtitle: `Avg duration: ${metrics.avg_trade_duration}`,
      icon: Clock,
      trend: 'neutral' as const,
    },
  ] : [];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {isLoading ? (
        Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-xl bg-secondary"
          />
        ))
      ) : (
        cards.map((card, index) => (
          <MetricCard
            key={card.title}
            title={card.title}
            value={card.value}
            subtitle={card.subtitle}
            icon={card.icon}
            trend={card.trend}
            delay={index * 0.05}
          />
        ))
      )}
    </div>
  );
}
