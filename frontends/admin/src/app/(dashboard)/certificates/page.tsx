"use client";
import { useScreen } from "@/hooks/useScreen";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { CertificateBadge1, Plus, Target3, Trash1, Brush2, Eye, Pencil1 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useAdminAction } from "@/hooks/useAdminApi";
import { Switch, Tabs } from "@/components/ui/FormFields";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useNotifications } from "@/lib/toast";
import { colors } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";
import { IssueCertificateModal } from "./components/IssueCertificateModal";
import { CreateRuleModal } from "./components/CreateRuleModal";
import { ViewCertificateModal } from "./components/ViewCertificateModal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface CertificateRow {
    id: string;
    studentId: string;
    studentName: string;
    isTeacher: boolean;
    batchId: string | null;
    batchName: string | null;
    title: string;
    description: string | null;
    trigger: "MANUAL" | "BATCH_COMPLETION" | "ATTENDANCE_THRESHOLD" | "SCORE_THRESHOLD";
    issuedAt: string;
    fileUrl: string | null;
}

interface RuleRow {
    id: string;
    batchId: string;
    batchName: string;
    trigger: string;
    thresholdPercent: number | null;
    title: string;
    isActive: boolean;
}

const TRIGGER_LABEL: Record<string, string> = {
    MANUAL: "Manual",
    BATCH_COMPLETION: "Batch completion",
    ATTENDANCE_THRESHOLD: "Attendance threshold",
    SCORE_THRESHOLD: "Score threshold",
};

export default function CertificatesPage() {
    const router = useRouter();
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const token = session?.access_token || "";

    const { data, isLoading, mutate } = useSWR(
        token ? ["/admin/certificates", token] : null,
        swrFetcher,
    );
    const { data: formData } = useSWR(token ? ["/admin/batch-form-data", token] : null, swrFetcher);
    const { data: batchesData } = useSWR(token ? ["/admin/batches?limit=100", token] : null, swrFetcher);

    const certificates: CertificateRow[] = data?.certificates || [];
    const rules: RuleRow[] = data?.rules || [];

    const studentOptions = useMemo(
        () => (formData?.students || []).map((s: any) => ({ value: s.id, label: `${s.fullName} (${s.email})` })),
        [formData],
    );
    const teacherOptions = useMemo(
        () => (formData?.teachers || []).map((t: any) => ({ value: t.id, label: `${t.fullName} (${t.email})` })),
        [formData],
    );
    const batchOptions = useMemo(
        () => (batchesData?.batches || []).map((b: any) => ({ value: b.id, label: b.name })),
        [batchesData],
    );

    const [activeTab, setActiveTab] = useState("issued");
    const [issueOpen, setIssueOpen] = useScreen("issue-certificate", false);
    const [ruleOpen, setRuleOpen] = useScreen("new-rule", false);
    const [editingRule, setEditingRule] = useScreen<RuleRow | null>("rule", null, (id) => rules.find((x) => x.id === id));
    const confirm = useConfirm();
    const { run, busy } = useAdminAction();
    const revoke = async (cert: CertificateRow) => {
        if (await confirm({ title: "Revoke certificate", message: `Revoke "${cert.title}" given to ${cert.studentName}? Its public check page will stop confirming it.`, confirmLabel: "Revoke" }) && await run("DELETE", `/admin/certificates/${cert.id}`, undefined, "Certificate revoked.")) mutate();
    };
    const toggleRule = async (rule: RuleRow) => {
        if (await run("PATCH", `/admin/certificate-rules/${rule.id}`, { isActive: !rule.isActive }, rule.isActive ? "Rule turned off." : "Rule turned on.")) mutate();
    };
    const [deletingRule, setDeletingRule] = useState<RuleRow | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [viewing, setViewing] = useScreen<CertificateRow | null>("certificate", null, (id) => certificates.find((x) => x.id === id));

    const stats = useMemo(() => {
        const now = new Date();
        const thisMonth = certificates.filter((cert) => {
            const d = new Date(cert.issuedAt);
            return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        }).length;
        const auto = certificates.filter((cert) => cert.trigger !== "MANUAL").length;
        return { total: certificates.length, thisMonth, auto, activeRules: rules.filter((r) => r.isActive).length };
    }, [certificates, rules]);

    const columns: ManagementTableColumn<CertificateRow>[] = [
        {
            key: "student",
            label: "Given to",
            render: (cert) => (
                <div>
                    <span className="text-sm font-semibold">{cert.studentName}</span>
                    <p className="text-xs" style={{ color: c.textMuted }}>{cert.isTeacher ? "Teacher" : cert.batchName || "No batch"}</p>
                </div>
            ),
        },
        { key: "title", label: "Certificate", render: (cert) => <span className="text-sm">{cert.title}</span> },
        {
            key: "trigger",
            label: "Issued via",
            render: (cert) => <span className="text-xs font-medium" style={{ color: c.textMuted }}>{TRIGGER_LABEL[cert.trigger] || cert.trigger}</span>,
        },
        { key: "issuedAt", label: "Issued", render: (cert) => new Date(cert.issuedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) },
        {
            key: "preview",
            label: "Generated cert",
            render: (cert) => (
                <Button
                    variant="outline"
                    color="gray"
                    size="xs"
                    leftSection={<Eye size={14} />}
                    onClick={(e) => { e.stopPropagation(); setViewing(cert); }}
                >
                    View
                </Button>
            ),
        },
        {
            key: "actions",
            label: "",
            render: (cert) => <Button variant="outline" color="red" size="xs" disabled={!!busy} onClick={(e) => { e.stopPropagation(); revoke(cert); }}>Revoke</Button>,
        },
    ];

    const doDeleteRule = async () => {
        if (!deletingRule) return;
        setDeleting(true);
        try {
            const res = await apiFetch(`/admin/certificate-rules/${deletingRule.id}`, token, { method: "DELETE" });
            if (!res.success) throw new Error(res.error || "Failed to delete rule");
            notifications.show({ color: "teal", message: "Rule deleted." });
            mutate();
            setDeletingRule(null);
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to delete rule." });
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1280px] w-full mx-auto space-y-6">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <Tabs
                        value={activeTab}
                        onChange={setActiveTab}
                        items={[
                            { value: "issued", label: "Issued certificates" },
                            { value: "rules", label: "Auto-issue rules" },
                        ]}
                    />
                    <div className="flex items-center gap-2">
                        <Button variant="outline" color="gray" leftSection={<Brush2 size={16} />} onClick={() => router.push("/certificate-templates")}>
                            Manage templates
                        </Button>
                    </div>
                </div>

                {activeTab === "issued" && (
                    <div className="pt-2 flex flex-col gap-5">
                        <StatStrip>
                            <StatCard label="Total issued" value={stats.total} icon={<CertificateBadge1 size={20} />} />
                            <StatCard label="Issued this month" value={stats.thisMonth} icon={<CertificateBadge1 size={20} />} />
                            <StatCard label="Auto-triggered" value={stats.auto} hint={`${stats.activeRules} active rule(s)`} icon={<Target3 size={20} />} />
                        </StatStrip>
                        {isLoading ? (
                            <p className="text-sm" style={{ color: c.textMuted }}>Loading certificates...</p>
                        ) : (
                            <ManagementTable
                                rows={certificates}
                                columns={columns}
                                getId={(cert) => cert.id}
                                getSearchText={(cert) => `${cert.studentName} ${cert.title} ${cert.batchName || ""} ${shortId(cert.studentId)}`}
                                searchPlaceholder="Search by name or certificate title..."
                                emptyMessage="No certificates issued yet."
                                toolbar={<Button leftSection={<Plus size={16} />} onClick={() => setIssueOpen(true)}>Issue certificate</Button>}
                            />
                        )}
                    </div>
                )}

                {activeTab === "rules" && (
                    <div className="pt-2 flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-4 flex-wrap">
                        <p className="text-sm max-w-2xl" style={{ color: c.textMuted }}>
                            Rules issue a certificate automatically the moment a student meets its trigger for the linked batch - review status/score thresholds before turning one on.
                        </p>
                        <Button leftSection={<Plus size={16} />} onClick={() => setRuleOpen(true)}>New auto-rule</Button>
                        </div>
                        {rules.length === 0 ? (
                            <EmptyState
                                icon={<Target3 size={32} />}
                                title="No auto-issue rules yet"
                                description="Create a rule to award certificates automatically on batch completion or a score/attendance threshold."
                                action={<Button leftSection={<Plus size={16} />} onClick={() => setRuleOpen(true)}>New auto-rule</Button>}
                            />
                        ) : (
                            <div className="rounded-2xl overflow-hidden" style={{ border: `1px solid ${c.border}` }}>
                                {rules.map((rule, i) => (
                                    <div
                                        key={rule.id}
                                        className="flex items-center justify-between gap-3 px-4 py-3.5"
                                        style={{ borderTop: i === 0 ? "none" : `1px solid ${c.border}` }}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: colors.primary }}>
                                                <Target3 size={16} className="text-white" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold truncate">{rule.title}</p>
                                                <p className="text-xs" style={{ color: c.textMuted }}>
                                                    {rule.batchName} · {TRIGGER_LABEL[rule.trigger] || rule.trigger}
                                                    {rule.thresholdPercent !== null ? ` · ${rule.thresholdPercent}%` : ""}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-2">
                                        <Switch label={rule.isActive ? "On" : "Off"} checked={rule.isActive} disabled={!!busy} onChange={() => toggleRule(rule)} />
                                        <button type="button" onClick={() => setEditingRule(rule)} className="rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10" aria-label={`Edit ${rule.title}`}><Pencil1 size={16} /></button>
                                        <button
                                            type="button"
                                            onClick={() => setDeletingRule(rule)}
                                            className="shrink-0 rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10"
                                            style={{ color: colors.danger }}
                                            aria-label="Delete rule"
                                        >
                                            <Trash1 size={16} />
                                        </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {issueOpen && token && (
                <IssueCertificateModal
                    token={token}
                    students={studentOptions}
                    teachers={teacherOptions}
                    batches={batchOptions}
                    onClose={() => setIssueOpen(false)}
                    onIssued={() => mutate()}
                />
            )}
            {viewing && (
                <ViewCertificateModal
                    title={viewing.title}
                    fileUrl={viewing.fileUrl}
                    onClose={() => setViewing(null)}
                />
            )}
            {(ruleOpen || editingRule) && token && (
                <CreateRuleModal
                    token={token}
                    batches={batchOptions}
                    rule={editingRule}
                    onClose={() => { setRuleOpen(false); setEditingRule(null); }}
                    onCreated={() => mutate()}
                />
            )}
            <ConfirmModal
                opened={!!deletingRule}
                onClose={() => setDeletingRule(null)}
                onConfirm={doDeleteRule}
                title="Delete auto-issue rule"
                message={deletingRule ? `Delete "${deletingRule.title}"? Students will no longer be auto-awarded this certificate.` : ""}
                confirmLabel="Delete rule"
                loading={deleting}
                danger
            />
        </div>
    );
}
