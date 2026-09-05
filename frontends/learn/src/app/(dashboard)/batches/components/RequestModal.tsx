"use client";

import { useState, useEffect } from "react";
import useSWR from "swr";
import {
  Modal,
  Select,
  MultiSelect,
  Stack,
  Group,
  Button,
  Text,
  Divider,
  useMantineColorScheme,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { IconCheck } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { useOptionNames } from "@/hooks/useOptionNames";
import { colors, radii, spacing } from "@/theme/tokens";
import { useStudent } from "@/modules/student/StudentContext";
import { ApiErrorState } from "@/components/ApiErrorState";

const TIME_SLOT_OPTIONS = ["7 - 10 am", "10 am - 12 pm", "3 - 6 pm", "6 - 9 pm", "9 pm - 12 am"];

interface FormValues {
  grade: string;
  subjects: string[];
  demoTimeSlot: string;
  boardPreferred: string;
}

interface RequestModalProps {
  opened: boolean;
  onClose: () => void;
  onCreated: () => void;
}

/**
 * "Request Demo" only — the old "Request Full Batch" mode was replaced by the
 * course-selection page (bundle purchase flow), which doesn't go through a
 * student-filled form anymore.
 */
export function RequestModal({ opened, onClose, onCreated }: RequestModalProps) {
  const { session } = useStudent();
  const [submitting, setSubmitting] = useState(false);
  const { colorScheme } = useMantineColorScheme();
  const c = colorScheme === "dark" ? colors.dark : colors;
  const { names: GRADES } = useOptionNames("grade");
  const { names: BOARDS } = useOptionNames("board");
  const { names: SUBJECT_OPTIONS } = useOptionNames("subject");

  // Name/gender/city/contact/parent details already live on the student's profile
  // from signup — don't ask again, just carry them through in the submit payload
  // (the backend upserts studentPreferences from whatever this form sends).
  const { mutate,  error,  data: prefsData } = useSWR(
    opened && session?.access_token ? ["/student/preferences", session.access_token] : null,
    ([url, token]: [string, string]) => apiFetch(url, token),
  );

  const form = useForm<FormValues>({
    initialValues: {
      grade: "",
      subjects: [],
      demoTimeSlot: "",
      boardPreferred: "",
    },
    validate: {
      grade: (v) => (!v ? "Class is required" : null),
      subjects: (v) => (v.length === 0 ? "Pick at least one subject" : null),
    },
  });

                                if (error) {
                                    return (
                                        <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                                            <ApiErrorState onRetry={() => mutate()} />
                                        </div>
                                    );
                                }

  const [profile, setProfile] = useState<Record<string, any>>({});
  useEffect(() => {
    if (!prefsData?.preference) return;
    setProfile(prefsData.preference);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsData]);

  const handleSubmit = async (values: FormValues) => {
    if (!session?.access_token) return;
    setSubmitting(true);
    try {
      await apiFetch("/student/requests", session.access_token, {
        method: "POST",
        body: JSON.stringify({
          requestType: "demo",
          officialName: profile.officialName || undefined,
          gender: profile.gender || undefined,
          grade: values.grade,
          city: profile.city || undefined,
          officialPhone: profile.officialPhone || undefined,
          parentName: profile.parentName || undefined,
          parentPhone: profile.parentPhone || undefined,
          subjects: values.subjects,
          demoTimeSlot: values.demoTimeSlot || undefined,
          boardPreferred: values.boardPreferred || undefined,
        }),
      });
      notifications.show({
        title: "Demo requested",
        message: "Our team will review your request shortly.",
        color: "teal",
        icon: <IconCheck size={16} />,
      });
      form.reset();
      onCreated();
    } catch (err: any) {
      notifications.show({ title: "Error", message: err.message, color: "red" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Text size="xl" fw={700} style={{ color: c.textPrimary }}>
          Request a Demo
        </Text>
      }
      size="lg"
      radius={radii.xl}
      centered
      styles={{
        content: {
          display: "flex",
          flexDirection: "column",
          maxHeight: "calc(100vh - 60px)",
          backgroundColor: c.surfaceCard,
          borderColor: c.border,
          borderWidth: 1,
          borderStyle: "solid",
        },
        header: { backgroundColor: c.surfaceCard, borderBottom: `1px solid ${c.border}` },
        body: { padding: 0, flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
      }}
    >
      <form onSubmit={form.onSubmit(handleSubmit)} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
        <div style={{ flex: 1, overflowY: "auto", padding: spacing[6] }}>
          <Stack gap="md">
            <Select label="Class" placeholder="Select grade" data={GRADES} required {...form.getInputProps("grade")} />

            <Divider label="What to study" labelPosition="left" />

            <MultiSelect
              label="Subjects"
              placeholder="Select one or more subjects"
              data={SUBJECT_OPTIONS}
              required
              {...form.getInputProps("subjects")}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select label="Board" placeholder="Select board" data={BOARDS} {...form.getInputProps("boardPreferred")} />
              <Select label="Time slot for Demo" placeholder="Select a slot" data={TIME_SLOT_OPTIONS} {...form.getInputProps("demoTimeSlot")} />
            </div>
          </Stack>
        </div>

        <Group
          justify="flex-end"
          p="md"
          style={{
            borderTop: `1px solid ${c.border}`,
            backgroundColor: c.surfaceCard,
            flexShrink: 0,
          }}
        >
          <Button variant="subtle" color="gray" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" color="ocean" loading={submitting}>
            Request Demo
          </Button>
        </Group>
      </form>
    </Modal>
  );
}
