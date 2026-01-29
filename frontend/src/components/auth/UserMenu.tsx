"use client";

import { useState, useRef, useEffect } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth } from "convex/react";
import { motion, AnimatePresence } from "framer-motion";
import { User, LogOut, Settings, ChevronDown, Loader2 } from "lucide-react";

interface UserMenuProps {
    userName?: string | null;
    userEmail?: string | null;
}

export function UserMenu({ userName, userEmail }: UserMenuProps) {
    const { signOut } = useAuthActions();
    const { isAuthenticated } = useConvexAuth();
    const [isOpen, setIsOpen] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    // Close menu on outside click
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleSignOut = async () => {
        setIsLoggingOut(true);
        try {
            await signOut();
        } catch (err) {
            console.error("Sign out failed:", err);
        } finally {
            setIsLoggingOut(false);
        }
    };

    if (!isAuthenticated) return null;

    const displayName = userName || userEmail?.split("@")[0] || "User";
    const initials = displayName.slice(0, 2).toUpperCase();

    return (
        <div ref={menuRef} className="relative">
            <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-2 rounded-xl border border-border bg-card/50 px-3 py-1.5 text-sm transition-colors hover:bg-secondary"
            >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary font-medium text-xs">
                    {initials}
                </div>
                <span className="hidden sm:block text-foreground font-medium max-w-[120px] truncate">
                    {displayName}
                </span>
                <ChevronDown
                    className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}
                />
            </motion.button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-border bg-card shadow-xl z-50 overflow-hidden"
                    >
                        {/* User info header */}
                        <div className="border-b border-border px-4 py-3">
                            <p className="font-medium text-sm text-foreground truncate">{displayName}</p>
                            {userEmail && (
                                <p className="text-xs text-muted-foreground truncate">{userEmail}</p>
                            )}
                        </div>

                        {/* Menu items */}
                        <div className="p-1">
                            <button
                                onClick={() => {
                                    setIsOpen(false);
                                    // Could open settings modal here
                                }}
                                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-secondary transition-colors"
                            >
                                <User className="h-4 w-4 text-muted-foreground" />
                                Profile
                            </button>

                            <button
                                onClick={() => {
                                    setIsOpen(false);
                                    // Could open settings modal here
                                }}
                                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-secondary transition-colors"
                            >
                                <Settings className="h-4 w-4 text-muted-foreground" />
                                Settings
                            </button>

                            <div className="my-1 border-t border-border" />

                            <button
                                onClick={handleSignOut}
                                disabled={isLoggingOut}
                                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50"
                            >
                                {isLoggingOut ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <LogOut className="h-4 w-4" />
                                )}
                                Sign out
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
