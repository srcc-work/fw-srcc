"use client";

import { useState, useRef } from "react";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { IconUser, IconUsers, IconBooks, IconLock } from "@tabler/icons-react";
import { type TurnstileInstance } from "@marsidev/react-turnstile";
import { useOptionNames } from "@/hooks/useOptionNames";
import { useLandingModals } from "./LandingModalContext";
import { MultiStepFormModal, FormStepDef } from "./MultiStepFormModal";
import { DemoSuccessModal } from "./DemoSuccessModal";
import { StudentInfoStep } from "./book-demo/StudentInfoStep";
import { ParentDetailsStep } from "./book-demo/ParentDetailsStep";
import { SubjectsStep } from "./book-demo/SubjectsStep";
import { AccountStep } from "./book-demo/AccountStep";
import { BookDemoFormValues, BOOK_DEMO_STEP_FIELDS } from "./book-demo/types";
import { trackPixelEvent } from "@/lib/pixel";

const getApiBaseUrl = () => process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001";
const getAuthUrl = () => process.env.NEXT_PUBLIC_AUTH_URL || "http://localhost:3006";
const getStudentUrl = () => process.env.NEXT_PUBLIC_STUDENT_URL || "http://localhost:3008";

// Indian mobile: optional +91 prefix, then 10 digits starting 6-9. Applied
// against the value with all whitespace/dashes stripped first, so "+91
// 98765 43210", "9876543210", and "98765-43210" all validate the same way
// (placeholders across the codebase are all "+91 XXXXX XXXXX").
const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;
const isValidIndianPhone = (v: string) => INDIAN_PHONE_REGEX.test(v.replace(/[\s-]/g, ""));
const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

export default function BookDemoModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [successOpen, setSuccessOpen] = useState(false);
  const [redirectUrl, setRedirectUrl] = useState<string | null>(null);
  const [emailConfirmationRequired, setEmailConfirmationRequired] = useState(false);
  const turnstileRef = useRef<TurnstileInstance>(null);
  const { names: GRADES } = useOptionNames("grade");
  const { names: BOARDS } = useOptionNames("board");
  const { names: SUBJECT_OPTIONS } = useOptionNames("subject");
  const { names: TIME_SLOT_OPTIONS } = useOptionNames("timeSlot");
  const { triggerCelebrate } = useLandingModals();

  const form = useForm<BookDemoFormValues>({
    initialValues: {
      fullName: "",
      gender: "",
      grade: "",
      city: "",
      studentContact: "",
      parentName: "",
      parentPhone: "",
      subjects: [],
      demoTimeSlot: "",
      boardPreferred: "",
      email: "",
      password: "",
    },
    validate: {
      fullName: (v) => (v.trim().length < 2 ? "Name is required" : null),
      grade: (v) => (!v ? "Class is required" : null),
      parentName: (v) => (v.trim().length < 2 ? "Parent name is required" : null),
      parentPhone: (v) =>
        isValidIndianPhone(v)
          ? null
          : "Enter a valid 10-digit mobile number (e.g. 98765 43210)",
      studentContact: (v) =>
        !v.trim() || isValidIndianPhone(v)
          ? null
          : "Enter a valid 10-digit mobile number (e.g. 98765 43210)",
      subjects: (v) => (v.length === 0 ? "Pick at least one subject" : null),
      email: (v) => (EMAIL_REGEX.test(v) ? null : "Enter a valid email"),
      password: (v) => (v.length < 6 ? "Password must be at least 6 characters" : null),
    },
  });

  const goNext = () => {
    const fieldsToCheck = BOOK_DEMO_STEP_FIELDS[activeStep] || [];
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
      // Jump back to the earliest step containing an error field.
      const errorFields = Object.keys(result.errors);
      const stepIdx = BOOK_DEMO_STEP_FIELDS.findIndex((fields) =>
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
      const res = await fetch(`${getApiBaseUrl()}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: values.email,
          password: values.password,
          fullName: values.fullName,
          gender: values.gender || undefined,
          grade: values.grade,
          boardPreferred: values.boardPreferred || undefined,
          city: values.city || undefined,
          studentContact: values.studentContact || undefined,
          parentName: values.parentName,
          parentPhone: values.parentPhone,
          subjects: values.subjects,
          demoTimeSlot: values.demoTimeSlot || undefined,
          captchaToken,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Registration failed");

      trackPixelEvent("Lead");
      triggerCelebrate();

      if (data.session) {
        // Supabase issued a session immediately — email confirmation is either
        // off for this project, or this account was auto-confirmed already.
        setRedirectUrl(`${getStudentUrl()}/#access_token=${data.session.access_token}&refresh_token=${data.session.refresh_token}`);
        setEmailConfirmationRequired(false);
      } else {
        // Email confirmation is required — no session can exist yet.
        setRedirectUrl(`${getAuthUrl()}/`);
        setEmailConfirmationRequired(true);
      }
      setSuccessOpen(true);
      onClose();
    } catch (err: any) {
      notifications.show({ title: "Error", message: err.message, color: "red" });
    } finally {
      setSubmitting(false);
      // Turnstile tokens are single-use — if this attempt reached the backend at
      // all (even if it ultimately failed for an unrelated reason, e.g. "email
      // already registered"), Cloudflare has already consumed the token. Without
      // this, the widget still visually shows "checked" and a retry silently
      // resends the now-dead token, which Supabase then reports back as missing/
      // invalid — confusing since the user never unchecked anything. Always get a
      // fresh token before the next attempt.
      turnstileRef.current?.reset();
      setCaptchaToken(null);
    }
  };

  const steps: FormStepDef[] = [
    {
      label: "Student",
      description: "Basic details",
      icon: <IconUser size={16} />,
      content: <StudentInfoStep form={form} grades={GRADES} />,
    },
    {
      label: "Parent",
      description: "Contact info",
      icon: <IconUsers size={16} />,
      content: <ParentDetailsStep form={form} />,
    },
    {
      label: "Subjects",
      description: "What to study",
      icon: <IconBooks size={16} />,
      content: <SubjectsStep form={form} subjects={SUBJECT_OPTIONS} boards={BOARDS} timeSlots={TIME_SLOT_OPTIONS} />,
    },
    {
      label: "Account",
      description: "Sign-in details",
      icon: <IconLock size={16} />,
      content: <AccountStep form={form} onCaptchaChange={setCaptchaToken} turnstileRef={turnstileRef} />,
    },
  ];

  const handleContinue = () => {
    setSuccessOpen(false);
    if (redirectUrl) window.location.href = redirectUrl;
  };

  return (
    <>
      <MultiStepFormModal
        opened={opened}
        onClose={onClose}
        title="Book a Demo"
        steps={steps}
        activeStep={activeStep}
        onNext={goNext}
        onBack={goBack}
        onSubmit={handleSubmit}
        submitting={submitting}
        submitLabel="Book Demo"
      />
      <DemoSuccessModal
        opened={successOpen}
        onContinue={handleContinue}
        emailConfirmationRequired={emailConfirmationRequired}
        email={form.values.email}
      />
    </>
  );
}
