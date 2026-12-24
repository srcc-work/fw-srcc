import { LabelPercent1 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ClassTools } from "@/components/tools/ClassTools";

export default function ToolsPage() {
    return <PageShell title="Class Tools" icon={<LabelPercent1 size={20} />}><ClassTools /></PageShell>;
}
