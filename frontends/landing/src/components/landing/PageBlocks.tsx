"use client";

import { Fragment, type ReactNode } from "react";
import { usePageLayout } from "@/hooks/useSiteContent";
import { resolveBlockOrder } from "@/lib/pageConfig";

/** Renders a page's blocks in the admin-chosen order, skipping blocks the
 * admin hid at layout level. `blocks` keys are the canonical block ids (see
 * DEFAULT_LAYOUT); a block missing from the saved order still renders, at the
 * end, so adding a block in code never makes it vanish. */
export function PageBlocks({ page, blocks }: { page: string; blocks: Record<string, ReactNode> }) {
    const layout = usePageLayout(page);
    const order = resolveBlockOrder(Object.keys(blocks), layout);
    return (
        <>
            {order.map((id) => (
                <Fragment key={id}>{blocks[id]}</Fragment>
            ))}
        </>
    );
}
