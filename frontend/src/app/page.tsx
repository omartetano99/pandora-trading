'use client';

import { useConvexAuth, useQuery, useMutation } from 'convex/react';
import { Loader2 } from 'lucide-react';
import { LoginPage, UserMenu } from '@/components/auth';
import TradingApp from './TradingApp';
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { type BacktestResult, type SavedStrategy } from '@/lib/storage';
import type { TimeFilters } from '@/components/trading';
import type { Candle, Trade, EquityPoint, Metrics, TradeSetup } from '@/lib/api';

export default function Home() {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();

  // Show loading spinner while checking auth
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Show login page if not authenticated
  if (!isAuthenticated) {
    return <LoginPage />;
  }

  // Render authenticated app with Convex data
  return <AuthenticatedContent />;
}

// Separate component to use Convex hooks (only rendered when authenticated)
function AuthenticatedContent() {
  // Fetch data from Convex
  const backtestsRaw = useQuery(api.backtests.list) ?? [];
  const strategiesRaw = useQuery(api.strategies.list) ?? [];

  // Get user info for UserMenu
  const userInfo = useQuery(api.users.getCurrentUser);

  // Mutations
  const saveBacktestMutation = useMutation(api.backtests.save);
  const renameBacktestMutation = useMutation(api.backtests.rename);
  const deleteBacktestMutation = useMutation(api.backtests.remove);
  const clearAllBacktestsMutation = useMutation(api.backtests.clearAll);
  const saveStrategyMutation = useMutation(api.strategies.save);
  const updateStrategyMutation = useMutation(api.strategies.update);
  const deleteStrategyMutation = useMutation(api.strategies.remove);

  // Transform Convex data to app format
  const backtests = backtestsRaw.map((bt) => ({
    id: bt._id,
    _id: bt._id,
    name: bt.name,
    timestamp: bt.timestamp,
    symbol: bt.symbol,
    timeframe: bt.timeframe,
    startDate: bt.startDate,
    endDate: bt.endDate,
    initialCapital: bt.initialCapital,
    strategyCode: bt.strategyCode,
    timeFilters: bt.timeFilters as TimeFilters | undefined,
    candles: bt.candles as Candle[] | undefined,
    trades: bt.trades as Trade[],
    equityCurve: bt.equityCurve as EquityPoint[] | undefined,
    metrics: bt.metrics as Metrics,
    tradeSetups: bt.tradeSetups as TradeSetup[] | undefined,
    candlesProcessed: bt.candlesProcessed,
    executionTimeSeconds: bt.executionTimeSeconds,
    dataSource: bt.dataSource,
  })) as (BacktestResult & { _id?: string })[];

  const strategies = strategiesRaw.map((s) => ({
    id: s._id,
    _id: s._id,
    name: s.name,
    code: s.code,
    createdAt: s.createdAt ?? 0,
    updatedAt: s.updatedAt ?? 0,
  })) as (SavedStrategy & { _id?: string })[];

  // Wrapped mutation handlers
  const handleSaveBacktest = async (args: Omit<BacktestResult, 'id' | 'name'> & { name?: string }) => {
    // Convert null to undefined for optional fields (Convex validators don't accept null)
    // Note: candles are not stored (too large, can be re-fetched when viewing)
    const id = await saveBacktestMutation({
      name: args.name ?? undefined,
      timestamp: args.timestamp,
      symbol: args.symbol,
      timeframe: args.timeframe,
      startDate: args.startDate,
      endDate: args.endDate,
      initialCapital: args.initialCapital,
      strategyCode: args.strategyCode,
      timeFilters: args.timeFilters ?? undefined,
      // candles excluded - too large, exceeds Convex 8192 array limit
      trades: args.trades,
      equityCurve: args.equityCurve ?? undefined,
      metrics: args.metrics ?? undefined,
      tradeSetups: args.tradeSetups ?? undefined,
      candlesProcessed: args.candlesProcessed ?? undefined,
      executionTimeSeconds: args.executionTimeSeconds ?? undefined,
      dataSource: args.dataSource ?? undefined,
    });
    return id;
  };

  const handleRenameBacktest = async (args: { id: string; name?: string }) => {
    try {
      await renameBacktestMutation({ id: args.id as Id<"backtests">, name: args.name });
      return true;
    } catch {
      return false;
    }
  };

  const handleDeleteBacktest = async (args: { id: string }) => {
    try {
      await deleteBacktestMutation({ id: args.id as Id<"backtests"> });
      return true;
    } catch {
      return false;
    }
  };

  const handleClearAllBacktests = async () => {
    try {
      await clearAllBacktestsMutation({});
      return true;
    } catch {
      return false;
    }
  };

  const handleSaveStrategy = async (args: { name: string; code: string }) => {
    const id = await saveStrategyMutation(args);
    return id;
  };

  const handleUpdateStrategy = async (args: { id: string; name?: string; code?: string }) => {
    try {
      await updateStrategyMutation({ id: args.id as Id<"strategies">, name: args.name, code: args.code });
      return true;
    } catch {
      return false;
    }
  };

  const handleDeleteStrategy = async (args: { id: string }) => {
    try {
      await deleteStrategyMutation({ id: args.id as Id<"strategies"> });
      return true;
    } catch {
      return false;
    }
  };

  // User menu component
  const userMenu = (
    <UserMenu
      userName={userInfo?.name || userInfo?.email?.split('@')[0] || 'User'}
      userEmail={userInfo?.email || ''}
    />
  );

  return (
    <TradingApp
      backtests={backtests}
      onSaveBacktest={handleSaveBacktest}
      onRenameBacktest={handleRenameBacktest}
      onDeleteBacktest={handleDeleteBacktest}
      onClearAllBacktests={handleClearAllBacktests}
      strategies={strategies}
      onSaveStrategy={handleSaveStrategy}
      onUpdateStrategy={handleUpdateStrategy}
      onDeleteStrategy={handleDeleteStrategy}
      userMenu={userMenu}
    />
  );
}
