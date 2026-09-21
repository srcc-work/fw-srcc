"use client";

import { useCallback, useState } from "react";

type Validators<T> = Partial<{ [K in keyof T]: (value: T[K], values: T) => string | null }>;

export interface UseFormOptions<T> {
    initialValues: T;
    validate?: Validators<T>;
}

/**
 * Minimal replacement for `@mantine/form`'s `useForm` - same subset of the
 * API most pages here actually use (`values`, `errors`, `getInputProps`,
 * `setFieldValue`, `onSubmit`, `reset`), plain useState underneath.
 */
export function useForm<T extends Record<string, any>>({ initialValues, validate }: UseFormOptions<T>) {
    const [values, setValues] = useState<T>(initialValues);
    const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});

    const setFieldValue = useCallback(<K extends keyof T>(field: K, value: T[K]) => {
        setValues((prev) => ({ ...prev, [field]: value }));
        setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    }, []);

    const runValidation = useCallback(
        (currentValues: T) => {
            if (!validate) return {};
            const nextErrors: Partial<Record<keyof T, string>> = {};
            for (const key in validate) {
                const validator = validate[key];
                if (!validator) continue;
                const result = validator(currentValues[key], currentValues);
                if (result) nextErrors[key] = result;
            }
            return nextErrors;
        },
        [validate],
    );

    const onSubmit = useCallback(
        (handler: (values: T) => void) => (e?: React.FormEvent) => {
            e?.preventDefault();
            const nextErrors = runValidation(values);
            setErrors(nextErrors);
            if (Object.keys(nextErrors).length === 0) handler(values);
        },
        [values, runValidation],
    );

    const getInputProps = useCallback(
        <K extends keyof T>(field: K) => ({
            value: values[field],
            onChange: (value: T[K]) => setFieldValue(field, value),
            error: errors[field],
        }),
        [values, errors, setFieldValue],
    );

    const reset = useCallback(() => {
        setValues(initialValues);
        setErrors({});
    }, [initialValues]);

    return { values, errors, setValues, setFieldValue, getInputProps, onSubmit, reset };
}
