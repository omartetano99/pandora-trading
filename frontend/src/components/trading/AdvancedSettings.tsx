'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings, ChevronDown, ChevronUp, Clock, Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TimeFilters {
    enabledDays: boolean[];  // [Sun, Mon, Tue, Wed, Thu, Fri, Sat]
    enabledHours: boolean[]; // [0, 1, 2, ..., 23] - true = enabled
}

interface AdvancedSettingsProps {
    filters: TimeFilters;
    onChange: (filters: TimeFilters) => void;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function AdvancedSettings({ filters, onChange }: AdvancedSettingsProps) {
    const [isExpanded, setIsExpanded] = useState(false);

    const toggleDay = (index: number) => {
        const newDays = [...filters.enabledDays];
        newDays[index] = !newDays[index];
        onChange({ ...filters, enabledDays: newDays });
    };

    const toggleHour = (index: number) => {
        const newHours = [...filters.enabledHours];
        newHours[index] = !newHours[index];
        onChange({ ...filters, enabledHours: newHours });
    };

    const formatHour = (hour: number) => {
        return `${hour.toString().padStart(2, '0')}`;
    };

    const hasActiveFilters =
        filters.enabledDays.some(d => !d) ||
        filters.enabledHours.some(h => !h);

    const disabledHoursCount = filters.enabledHours.filter(h => !h).length;

    return (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
            {/* Header - Collapsible Toggle */}
            <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-secondary/30 transition-colors"
            >
                <div className="flex items-center gap-2">
                    <Settings className={cn("h-4 w-4", hasActiveFilters ? "text-primary" : "text-muted-foreground")} />
                    <span className="text-sm font-medium">Advanced Settings</span>
                    {hasActiveFilters && (
                        <span className="rounded-full bg-primary/20 px-2 py-0.5 text-xs text-primary">
                            Active
                        </span>
                    )}
                </div>
                {isExpanded ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                )}
            </button>

            {/* Collapsible Content */}
            <AnimatePresence>
                {isExpanded && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="border-t border-border"
                    >
                        <div className="p-4 space-y-4">
                            {/* Trading Days */}
                            <div>
                                <div className="flex items-center gap-2 mb-2">
                                    <Calendar className="h-4 w-4 text-muted-foreground" />
                                    <span className="text-xs font-medium text-muted-foreground">Trading Days</span>
                                </div>
                                <div className="flex gap-2">
                                    {DAYS.map((day, index) => (
                                        <button
                                            key={day}
                                            onClick={() => toggleDay(index)}
                                            className={cn(
                                                "flex-1 py-2 px-1 rounded-lg text-xs font-medium transition-all",
                                                filters.enabledDays[index]
                                                    ? "bg-primary text-primary-foreground"
                                                    : "bg-secondary/50 text-muted-foreground hover:bg-secondary"
                                            )}
                                        >
                                            {day}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Trading Hours */}
                            <div>
                                <div className="flex items-center gap-2 mb-2">
                                    <Clock className="h-4 w-4 text-muted-foreground" />
                                    <span className="text-xs font-medium text-muted-foreground">
                                        Trading Hours (UTC)
                                        {disabledHoursCount > 0 && (
                                            <span className="ml-2 text-primary">
                                                {disabledHoursCount} excluded
                                            </span>
                                        )}
                                    </span>
                                </div>
                                {/* Hours Grid - 2 rows of 12 */}
                                <div className="space-y-1">
                                    <div className="grid grid-cols-12 gap-1">
                                        {HOURS.slice(0, 12).map((hour) => (
                                            <button
                                                key={hour}
                                                onClick={() => toggleHour(hour)}
                                                className={cn(
                                                    "py-1.5 rounded text-xs font-medium transition-all",
                                                    filters.enabledHours[hour]
                                                        ? "bg-primary text-primary-foreground"
                                                        : "bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                                )}
                                            >
                                                {formatHour(hour)}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="grid grid-cols-12 gap-1">
                                        {HOURS.slice(12, 24).map((hour) => (
                                            <button
                                                key={hour}
                                                onClick={() => toggleHour(hour)}
                                                className={cn(
                                                    "py-1.5 rounded text-xs font-medium transition-all",
                                                    filters.enabledHours[hour]
                                                        ? "bg-primary text-primary-foreground"
                                                        : "bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                                )}
                                            >
                                                {formatHour(hour)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="text-[10px] text-muted-foreground mt-1">
                                    Click hours to exclude from trading. Disabled hours shown in red.
                                </div>
                            </div>

                            {/* Quick Preset Buttons */}
                            <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                                <button
                                    onClick={() => onChange({
                                        enabledDays: [false, true, true, true, true, true, false],
                                        enabledHours: Array(24).fill(true),
                                    })}
                                    className="text-xs px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 transition-colors"
                                >
                                    Weekdays Only
                                </button>
                                <button
                                    onClick={() => {
                                        const hours = Array(24).fill(true);
                                        // Disable overnight: 22, 23, 0, 1, 2, 3, 4, 5, 6
                                        [22, 23, 0, 1, 2, 3, 4, 5, 6].forEach(h => hours[h] = false);
                                        onChange({
                                            enabledDays: [true, true, true, true, true, true, true],
                                            enabledHours: hours,
                                        });
                                    }}
                                    className="text-xs px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 transition-colors"
                                >
                                    Skip Overnight
                                </button>
                                <button
                                    onClick={() => {
                                        const hours = Array(24).fill(true);
                                        // NY session: 13:00-22:00 UTC only
                                        hours.fill(false);
                                        for (let h = 13; h <= 21; h++) hours[h] = true;
                                        onChange({
                                            enabledDays: [true, true, true, true, true, true, true],
                                            enabledHours: hours,
                                        });
                                    }}
                                    className="text-xs px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 transition-colors"
                                >
                                    NY Session
                                </button>
                                <button
                                    onClick={() => {
                                        const hours = Array(24).fill(true);
                                        // London session: 07:00-16:00 UTC
                                        hours.fill(false);
                                        for (let h = 7; h <= 15; h++) hours[h] = true;
                                        onChange({
                                            enabledDays: [true, true, true, true, true, true, true],
                                            enabledHours: hours,
                                        });
                                    }}
                                    className="text-xs px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 transition-colors"
                                >
                                    London Session
                                </button>
                                <button
                                    onClick={() => onChange({
                                        enabledDays: [true, true, true, true, true, true, true],
                                        enabledHours: Array(24).fill(true),
                                    })}
                                    className="text-xs px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 transition-colors"
                                >
                                    Reset All
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
