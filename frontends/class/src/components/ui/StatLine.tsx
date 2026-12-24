import { StatGrid, StatTile } from "./StatTile";

/** A row of figures above a list. */
export const StatLine = ({ items }: { items: { label: string; value: string | number }[] }) => (
    <StatGrid min={150}>{items.map((item) => <StatTile key={item.label} {...item} />)}</StatGrid>
);
