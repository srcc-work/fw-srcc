"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Modal, Text, Stack, Button, ThemeIcon, Image as MantineImage, Skeleton } from "@mantine/core";
import { IconCircleCheck, IconBrandWhatsapp, IconExternalLink } from "@tabler/icons-react";

const WHATSAPP_BROADCAST_LINK = "https://chat.whatsapp.com/KBaEDaWZWC202UVnWys8bP";

interface DemoSuccessModalProps {
  opened: boolean;
  onContinue: () => void;
  emailConfirmationRequired: boolean;
  email: string;
}

export function DemoSuccessModal({ opened, onContinue, emailConfirmationRequired, email }: DemoSuccessModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!opened) return;
    let cancelled = false;
    QRCode.toDataURL(WHATSAPP_BROADCAST_LINK, { margin: 1, width: 220 }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [opened]);

  return (
    <Modal
      opened={opened}
      onClose={onContinue}
      centered
      size="sm"
      radius="lg"
      withCloseButton={false}
      closeOnClickOutside={false}
      closeOnEscape={false}
    >
      <Stack gap="md" align="center" py="sm">
        <ThemeIcon size={56} radius="xl" color="teal" variant="light">
          <IconCircleCheck size={32} />
        </ThemeIcon>

        <Stack gap={4} align="center">
          <Text fw={800} size="lg" ta="center">
            You're all set!
          </Text>
          <Text size="sm" c="dimmed" ta="center" maw={340}>
            {emailConfirmationRequired
              ? `We sent a confirmation link to ${email}. Confirm it to activate your account - our team is reviewing your demo request and will confirm your batch shortly.`
              : "Your demo request is in. Our team is reviewing it and will confirm your batch and teacher shortly."}
          </Text>
        </Stack>

        <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-5">
          <Stack gap="sm" align="center">
            <div className="flex items-center gap-2">
              <IconBrandWhatsapp size={18} className="text-[#25D366]" />
              <Text size="sm" fw={700}>
                Join our WhatsApp broadcast channel
              </Text>
            </div>
            <Text size="xs" c="dimmed" ta="center" maw={300}>
              Get demo reminders, batch updates, and announcements straight on WhatsApp.
            </Text>

            {qrDataUrl ? (
              <MantineImage src={qrDataUrl} alt="WhatsApp broadcast channel QR code" w={160} h={160} radius="md" />
            ) : (
              <Skeleton width={160} height={160} radius="md" />
            )}

            <Button
              component="a"
              href={WHATSAPP_BROADCAST_LINK}
              target="_blank"
              rel="noopener noreferrer"
              variant="light"
              color="teal"
              size="xs"
              rightSection={<IconExternalLink size={14} />}
            >
              Open channel link
            </Button>
          </Stack>
        </div>

        <Button fullWidth color="ocean" radius="md" onClick={onContinue}>
          Continue
        </Button>
      </Stack>
    </Modal>
  );
}
