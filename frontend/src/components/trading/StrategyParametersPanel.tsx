'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Settings, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { StrategyParameter } from '@/lib/api';

interface StrategyParametersPanelProps {
    parameters: StrategyParameter[];
    values: Record<string, number | string | boolean>;
    onChange: (name: string, value: number | string | boolean) => void;
}

export function StrategyParametersPanel({
    parameters,
    values,
    onChange,
}: StrategyParametersPanelProps) {
    const [isExpanded, setIsExpanded] = useState(true);

    if (parameters.length === 0) {
        return null;
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-lg border border-border bg-card/50 backdrop-blur-sm overflow-hidden"
        >
            {/* Header */}
            <button
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-secondary/50 transition-colors"
            >
                <div className="flex items-center gap-2">
                    <Settings className="h-4 w-4 text-primary" />
                    <span className="text-sm font-medium">Strategy Parameters</span>
                    <span className="text-xs text-muted-foreground">({parameters.length})</span>
                </div>
                {isExpanded ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                )}
            </button>

            {/* Parameters Grid */}
            <AnimatePresence>
                {isExpanded && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                    >
                        <div className="px-4 pb-4 pt-2 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                            {parameters.map((param) => (
                                <div key={param.name} className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground capitalize">
                                        {param.name.replace(/_/g, ' ')}
                                    </Label>

                                    {param.type === 'bool' ? (
                                        <div className="flex items-center h-10">
                                            <Switch
                                                checked={Boolean(values[param.name] ?? param.value)}
                                                onCheckedChange={(checked) => onChange(param.name, checked)}
                                            />
                                            <span className="ml-2 text-xs text-muted-foreground">
                                                {(values[param.name] ?? param.value) ? 'On' : 'Off'}
                                            </span>
                                        </div>
                                    ) : param.type === 'str' ? (
                                        <Input
                                            type="text"
                                            value={String(values[param.name] ?? param.value)}
                                            onChange={(e) => onChange(param.name, e.target.value)}
                                            className="h-10 bg-secondary border-border text-sm"
                                        />
                                    ) : (
                                        <Input
                                            type="number"
                                            value={Number(values[param.name] ?? param.value)}
                                            onChange={(e) => {
                                                const val = param.type === 'int'
                                                    ? parseInt(e.target.value, 10)
                                                    : parseFloat(e.target.value);
                                                if (!isNaN(val)) {
                                                    onChange(param.name, val);
                                                }
                                            }}
                                            step={param.type === 'float' ? 0.1 : 1}
                                            className="h-10 bg-secondary border-border text-sm"
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
}
