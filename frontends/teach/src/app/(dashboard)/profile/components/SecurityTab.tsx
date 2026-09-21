"use client";
import { Button } from "@/components/ui/Button";
import { motion } from "motion/react";

export function SecurityTab() {
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
        >
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-6">
                    Password &amp; Authentication
                </h3>
                <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-lg">
                        <div>
                            <p className="font-medium text-slate-900 dark:text-white text-sm">
                                Two-Factor Authentication
                            </p>
                            <p className="text-xs text-slate-500 mt-1">
                                Add an extra layer of security.
                            </p>
                        </div>
                        <Button variant="outline" size="sm">
                            Enable
                        </Button>
                    </div>
                    <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-lg">
                        <div>
                            <p className="font-medium text-slate-900 dark:text-white text-sm">
                                Change Password
                            </p>
                            <p className="text-xs text-slate-500 mt-1">Update your password.</p>
                        </div>
                        <Button variant="outline" size="sm">
                            Update
                        </Button>
                    </div>
                </div>
            </div>
        </motion.div>
    );
}
