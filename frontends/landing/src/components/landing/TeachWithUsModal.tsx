"use client";

import { useState, useRef } from "react";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { IconCheck, IconUser, IconBooks, IconClock, IconMail } from "@tabler/icons-react";
import { type TurnstileInstance } from "@marsidev/react-turnstile";
import { useOptionNames } from "@/hooks/useOptionNames";
import { useLandingModals } from "./LandingModalContext";
import { MultiStepFormModal, FormStepDef } from "./MultiStepFormModal";
import { PersonalInfoStep } from "./teach-with-us/PersonalInfoStep";
import { SubjectsStep } from "./teach-with-us/SubjectsStep";
import { AvailabilityStep } from "./teach-with-us/AvailabilityStep";
import { ContactStep } from "./teach-with-us/ContactStep";
import { TeachWithUsFormValues, TEACH_STEP_FIELDS } from "./teach-with-us/types";
import { trackPixelEvent } from "@/lib/pixel";

const getApiBaseUrl = () => process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001";

// See the matching constant/comment in BookDemoModal.tsx.
const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;
const isValidIndianPhone = (v: string) => INDIAN_PHONE_REGEX.test(v.replace(/[\s-]/g, ""));
const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

export default function TeachWithUsModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileInstance>(null);
  const { names: SUBJECT_OPTIONS } = useOptionNames("subject");
  const { names: BOARDS } = useOptionNames("board");
  const { names: LANGUAGE_OPTIONS } = useOptionNames("language");
  const { names: DEGREE_OPTIONS } = useOptionNames("degree");
  const { names: GRADE_RANGE_OPTIONS } = useOptionNames("gradeRange");
  const { names: MEDIUM_OPTIONS } = useOptionNames("medium");
  const { names: TIME_SLOT_OPTIONS } = useOptionNames("timeSlot");
  const { triggerCelebrate } = useLandingModals();

  const form = useForm<TeachWithUsFormValues>({
    initialValues: {
      fullName: "",
      gender: "",
      qualification: [],
      city: "",
      contact: "",
      teachingExperience: "",
      subjects: [],
      gradeRange: [],
      flexibleHours: false,
      preferredTimeSlots: [],
      boards: [],
      medium: [],
      language: [],
      address: "",
      email: "",
    },
    validate: {
      fullName: (v) => (v.trim().length < 2 ? "Name is required" : null),
      contact: (v) =>
        isValidIndianPhone(v)
          ? null
          : "Enter a valid 10-digit mobile number (e.g. 98765 43210)",
      email: (v) => (EMAIL_REGEX.test(v) ? null : "Enter a valid email"),
    },
  });

  const steps: FormStepDef[] = [
    {
      label: "About You",
      description: "Personal details",
      icon: <IconUser size={16} />,
      content: <PersonalInfoStep form={form} degrees={DEGREE_OPTIONS} />,
    },
    {
      label: "Subjects",
      description: "What you teach",
      icon: <IconBooks size={16} />,
      content: <SubjectsStep form={form} subjects={SUBJECT_OPTIONS} gradeRanges={GRADE_RANGE_OPTIONS} />,
    },
    {
      label: "Availability",
      description: "When you can teach",
      icon: <IconClock size={16} />,
      content: <AvailabilityStep form={form} timeSlots={TIME_SLOT_OPTIONS} />,
    },
    {
      label: "Contact",
      description: "Boards & reach",
      icon: <IconMail size={16} />,
      content: <ContactStep form={form} boards={BOARDS} languages={LANGUAGE_OPTIONS} mediums={MEDIUM_OPTIONS} onCaptchaChange={setCaptchaToken} turnstileRef={turnstileRef} />,
    },
  ];

  const goNext = () => {
    const fieldsToCheck = TEACH_STEP_FIELDS[activeStep] || [];
    const hasError = fieldsToCheck
      .map((field) => form.validateField(field).hasError)
      .some(Boolean);
    if (hasError) return;
    setActiveStep((s) => Math.min(s + 1, steps.length - 1));
  };

  const goBack = () => setActiveStep((s) => Math.max(s - 1, 0));

  const handleSubmit = async () => {
    const result = form.validate();
    if (result.hasErrors) {
      const errorFields = Object.keys(result.errors);
      const stepIdx = TEACH_STEP_FIELDS.findIndex((fields) =>
        fields.some((f) => errorFields.includes(f)),
      );
      if (stepIdx >= 0) setActiveStep(stepIdx);
      return;
    }

    if (!captchaToken) {
      notifications.show({ title: "Verify you're human", message: "Please complete the captcha check.", color: "red" });
      return;
    }

    setSubmitting(true);
    try {
      const values = form.values;
      const res = await fetch(`${getApiBaseUrl()}/auth/teacher-application`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, captchaToken }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Submission failed");

      trackPixelEvent("Lead");
      triggerCelebrate();
      notifications.show({
        title: "Thanks for applying!",
        message: "We'll review your application and get in touch.",
        color: "teal",
        icon: <IconCheck size={16} />,
      });
      form.reset();
      setActiveStep(0);
      onClose();
    } catch (err: any) {
      notifications.show({ title: "Error", message: err.message, color: "red" });
    } finally {
      setSubmitting(false);
      // Turnstile tokens are single-use — see the matching comment in
      // BookDemoModal.tsx. Always get a fresh one before the next attempt.
      turnstileRef.current?.reset();
      setCaptchaToken(null);
    }
  };

  return (
    <MultiStepFormModal
      opened={opened}
      onClose={onClose}
      title="Teach With Us"
      steps={steps}
      activeStep={activeStep}
      onNext={goNext}
      onBack={goBack}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel="Submit Application"
    />
  );
}
