"use client";

import { Text, Stack, Group, Button } from "@mantine/core";
import { IconMapPin, IconExternalLink } from "@tabler/icons-react";

// Fallback office coordinates (Gandhi Maidan, Patna, Bihar) — used only until
// site_settings has real values or the DB is unreachable; the actual admin-set
// address/lat/lng come in as props from callers that fetched /site-content.
const FALLBACK_LAT = 25.6203;
const FALLBACK_LNG = 85.1376;
const FALLBACK_ADDRESS = "Flextudy Pvt. Ltd., Gandhi Maidan, Patna, Bihar 800001, India";

interface AddressMapProps {
  compact?: boolean;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
}

export function AddressMap({ compact = false, address, lat, lng }: AddressMapProps) {
  const officeAddress = address || FALLBACK_ADDRESS;
  const officeLat = lat ?? FALLBACK_LAT;
  const officeLng = lng ?? FALLBACK_LNG;
  const EMBED_SRC = `https://www.google.com/maps?q=${officeLat},${officeLng}&z=15&output=embed`;
  const DIRECTIONS_URL = `https://www.google.com/maps/dir/?api=1&destination=${officeLat},${officeLng}`;

  return (
    <Stack gap="xs">
      <Group gap={6} wrap="wrap" align="flex-start">
        <IconMapPin size={16} className="shrink-0 mt-0.5 text-sky-500" />
        <Text size="sm" c="dimmed">
          {officeAddress}
        </Text>
      </Group>
      <div className={`w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 ${compact ? "h-40" : "h-64"}`}>
        <iframe
          src={EMBED_SRC}
          title="Flextudy office location"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="w-full h-full grayscale-[15%] dark:invert dark:hue-rotate-180"
          style={{ border: 0 }}
        />
      </div>
      <Button
        component="a"
        href={DIRECTIONS_URL}
        target="_blank"
        rel="noopener noreferrer"
        variant="subtle"
        color="ocean"
        size="xs"
        rightSection={<IconExternalLink size={14} />}
        w="fit-content"
        px={0}
      >
        Get directions
      </Button>
    </Stack>
  );
}
