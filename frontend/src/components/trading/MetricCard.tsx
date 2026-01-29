'use client';

import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: 'up' | 'down' | 'neutral';
  delay?: number;
}

export function MetricCard({ title, value, subtitle, icon: Icon, trend = 'neutral', delay = 0 }: MetricCardProps) {
  const trendColors = {
    up: 'text-green-500 text-glow-green',
    down: 'text-red-500 text-glow-red',
    neutral: 'text-foreground',
  };

  const glowStyles = {
    up: 'glow-green',
    down: 'glow-red',
    neutral: '',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.4, delay, ease: 'easeOut' }}
      className={`relative overflow-hidden rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/50 ${glowStyles[trend]}`}
    >
      <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-gradient-to-br from-primary/10 to-transparent blur-2xl" />
      
      <div className="relative z-10">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {title}
          </span>
          <Icon className="h-4 w-4 text-muted-foreground" />
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3, delay: delay + 0.1 }}
          className={`mt-2 text-2xl font-bold tabular-nums ${trendColors[trend]}`}
        >
          {value}
        </motion.div>

        {subtitle && (
          <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
    </motion.div>
  );
}
