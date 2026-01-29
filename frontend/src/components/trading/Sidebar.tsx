'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect } from 'react';
import {
  TrendingUp,
  History,
  Settings,
  Activity,
  Zap,
  BarChart3,
  Paintbrush,
  MoreHorizontal,
  X
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface SidebarProps {
  className?: string;
  activeView?: string;
  onViewChange?: (view: string) => void;
}

// Primary items shown directly in mobile navbar (max 4 for compact layout)
const primaryItems = [
  { icon: TrendingUp, label: 'Backtest', id: 'backtest' },
  { icon: History, label: 'History', id: 'history' },
  { icon: BarChart3, label: 'Analytics', id: 'analytics' },
  { icon: Paintbrush, label: 'Visualizer', id: 'candle-creator' },
];

// Secondary items shown in "More" menu
const secondaryItems = [
  { icon: Activity, label: 'Performance', id: 'performance' },
  { icon: Settings, label: 'Settings', id: 'settings' },
];

const allMenuItems = [...primaryItems, ...secondaryItems];

export function Sidebar({ className, activeView = 'backtest', onViewChange }: SidebarProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  // Detect mobile viewport
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Close more menu when view changes
  useEffect(() => {
    setShowMoreMenu(false);
  }, [activeView]);

  // Check if active view is in secondary items
  const isSecondaryActive = secondaryItems.some(item => item.id === activeView);

  // Mobile Bottom Navbar
  if (isMobile) {
    return (
      <>
        {/* More menu overlay */}
        <AnimatePresence>
          {showMoreMenu && (
            <>
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
                onClick={() => setShowMoreMenu(false)}
              />

              {/* More menu panel */}
              <motion.div
                initial={{ y: '100%', opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: '100%', opacity: 0 }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                className={cn(
                  'fixed left-4 right-4 z-50 rounded-2xl border border-border bg-card/95 backdrop-blur-xl shadow-2xl',
                  // Position above the navbar with safe area consideration
                  'bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px)+0.5rem)]'
                )}
              >
                <div className="p-2">
                  <div className="flex items-center justify-between px-3 py-2 mb-1">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">More Options</span>
                    <button
                      onClick={() => setShowMoreMenu(false)}
                      className="p-1.5 rounded-lg hover:bg-secondary transition-colors"
                    >
                      <X className="h-4 w-4 text-muted-foreground" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {secondaryItems.map((item) => {
                      const isActive = activeView === item.id;
                      return (
                        <motion.button
                          key={item.id}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => {
                            onViewChange?.(item.id);
                            setShowMoreMenu(false);
                          }}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-xl px-4 py-3 transition-all',
                            isActive
                              ? 'bg-primary/10 text-primary'
                              : 'text-foreground hover:bg-secondary active:bg-secondary/80'
                          )}
                        >
                          <item.icon className="h-5 w-5" />
                          <span className="font-medium">{item.label}</span>
                          {isActive && (
                            <motion.div
                              layoutId="more-menu-indicator"
                              className="ml-auto h-2 w-2 rounded-full bg-primary"
                            />
                          )}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Bottom Navigation Bar */}
        <motion.nav
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', damping: 20, stiffness: 300 }}
          className={cn(
            'fixed bottom-0 left-0 right-0 z-40',
            // Glass morphism effect with border
            'border-t border-border/50 bg-card/80 backdrop-blur-xl',
            // Safe area padding for mobile browsers (Safari notch, Chrome address bar)
            'pb-[env(safe-area-inset-bottom,0px)]',
            className
          )}
        >
          <div className="flex items-center justify-around px-2 py-2">
            {primaryItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <motion.button
                  key={item.id}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => onViewChange?.(item.id)}
                  className={cn(
                    'relative flex flex-1 flex-col items-center justify-center gap-1 py-2 rounded-xl transition-colors',
                    isActive
                      ? 'text-primary'
                      : 'text-muted-foreground active:text-foreground'
                  )}
                >
                  <div className="relative">
                    <item.icon className={cn(
                      'h-5 w-5 transition-transform',
                      isActive && 'scale-110'
                    )} />
                    {isActive && (
                      <motion.div
                        layoutId="mobile-nav-indicator"
                        transition={{ type: 'spring', damping: 20, stiffness: 300 }}
                        className="absolute -inset-2 rounded-xl bg-primary/10 -z-10"
                      />
                    )}
                  </div>
                  <span className={cn(
                    'text-[10px] font-medium transition-colors',
                    isActive ? 'text-primary' : 'text-muted-foreground'
                  )}>
                    {item.label}
                  </span>
                </motion.button>
              );
            })}

            {/* More button */}
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={() => setShowMoreMenu(prev => !prev)}
              className={cn(
                'relative flex flex-1 flex-col items-center justify-center gap-1 py-2 rounded-xl transition-colors',
                (showMoreMenu || isSecondaryActive)
                  ? 'text-primary'
                  : 'text-muted-foreground active:text-foreground'
              )}
            >
              <div className="relative">
                <MoreHorizontal className={cn(
                  'h-5 w-5 transition-transform',
                  (showMoreMenu || isSecondaryActive) && 'scale-110'
                )} />
                {isSecondaryActive && !showMoreMenu && (
                  <motion.div
                    layoutId="mobile-nav-indicator"
                    transition={{ type: 'spring', damping: 20, stiffness: 300 }}
                    className="absolute -inset-2 rounded-xl bg-primary/10 -z-10"
                  />
                )}
                {/* Notification dot when secondary item is active */}
                {isSecondaryActive && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-primary" />
                )}
              </div>
              <span className={cn(
                'text-[10px] font-medium transition-colors',
                (showMoreMenu || isSecondaryActive) ? 'text-primary' : 'text-muted-foreground'
              )}>
                More
              </span>
            </motion.button>
          </div>
        </motion.nav>
      </>
    );
  }

  // Desktop Sidebar (unchanged functionality, enhanced styling)
  return (
    <motion.aside
      initial={{ x: -80, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn(
        'fixed left-0 top-0 z-40 flex h-screen w-16 flex-col items-center border-r border-border bg-card py-4',
        className
      )}
    >
      <div className="mb-8 flex h-10 w-10 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/20">
        <Zap className="h-5 w-5 text-primary-foreground" />
      </div>

      <nav className="flex flex-1 flex-col gap-2">
        {allMenuItems.map((item, index) => {
          const isActive = activeView === item.id;
          return (
            <motion.button
              key={item.label}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 + index * 0.05 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => onViewChange?.(item.id)}
              className={cn(
                'group relative flex h-10 w-10 items-center justify-center rounded-xl transition-all',
                isActive
                  ? 'bg-primary/10 text-primary shadow-sm'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              )}
            >
              <item.icon className="h-5 w-5" />

              <span className="absolute left-14 z-50 hidden whitespace-nowrap rounded-lg bg-popover px-3 py-1.5 text-xs font-medium text-popover-foreground shadow-lg ring-1 ring-border/50 group-hover:block">
                {item.label}
              </span>

              {isActive && (
                <motion.div
                  layoutId="sidebar-indicator"
                  className="absolute -left-[1px] h-6 w-0.5 rounded-full bg-primary shadow-[0_0_8px_rgba(var(--primary),0.5)]"
                />
              )}
            </motion.button>
          );
        })}
      </nav>

      <div className="mt-auto">
        <div className="h-2 w-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)] animate-pulse" />
      </div>
    </motion.aside>
  );
}
