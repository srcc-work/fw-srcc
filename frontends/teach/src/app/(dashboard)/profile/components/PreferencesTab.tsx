"use client";
import { motion } from "motion/react";

export function PreferencesTab() {
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
        >
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-6">
                    Email Notifications
                </h3>
                <div className="space-y-4">
                    <label className="flex items-start gap-3 p-4 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <input type="checkbox" className="mt-1" defaultChecked />
                        <div>
                            <p className="font-medium text-slate-900 dark:text-white text-sm">
                                Class Reminders
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Receive emails 30 minutes before a class starts.
                            </p>
                        </div>
                    </label>
                    <label className="flex items-start gap-3 p-4 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <input type="checkbox" className="mt-1" defaultChecked />
                        <div>
                            <p className="font-medium text-slate-900 dark:text-white text-sm">
                                New Student Enrollments
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Get notified when a new student joins your class.
                            </p>
                        </div>
                    </label>
                </div>
            </div>
        </motion.div>
    );
}
